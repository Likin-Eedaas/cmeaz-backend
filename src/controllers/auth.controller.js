const jwt = require("jsonwebtoken");
const { z } = require("zod");
const User = require("../models/User");
const Otp = require("../models/Otp");
const { generateOtp, hashOtp, safeHashMatch } = require("../utils/otp");

const mobileSchema = z.string().regex(/^\+[1-9]\d{7,14}$/, "Use international format, e.g. +919876543210");
const roleSchema = z.enum(["DOCTOR", "EVENT_ORGANIZER"]);
const purposeSchema = z.enum(["SIGN_IN", "SIGN_UP"]);

const doctorSchema = z.object({
  fullName: z.string().trim().min(2),
  designation: z.string().trim().min(2),
  email: z.string().trim().email(),
  specialty: z.string().trim().min(2),
  city: z.string().trim().min(2),
  medicalCouncil: z.string().trim().min(2),
  medicalCouncilNumber: z.string().trim().min(2),
  isStudent: z.boolean().optional().default(false),
  collegeId: z.string().trim().optional()
}).superRefine((data, ctx) => {
  if (data.isStudent && !data.collegeId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["collegeId"], message: "College ID is required for student registration" });
  }
});

const organizerSchema = z.object({
  organizationName: z.string().trim().min(2),
  contactName: z.string().trim().min(2),
  designation: z.string().trim().optional(),
  email: z.string().trim().email(),
  city: z.string().trim().min(2)
});

function createToken(user, activeRole) {
  return jwt.sign(
    { activeRole },
    process.env.JWT_SECRET,
    { subject: user._id.toString(), expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
}

function publicUser(user) {
  return {
    id: user._id,
    mobile: user.mobile,
    roles: user.roles,
    activeRole: user.activeRole,
    doctorProfile: user.doctorProfile,
    organizerProfile: user.organizerProfile,
    isActive: user.isActive
  };
}

exports.requestOtp = async (req, res, next) => {
  try {
    const parsed = z.object({
      mobile: mobileSchema,
      role: roleSchema,
      purpose: purposeSchema
    }).safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ success: false, errors: parsed.error.flatten() });
    }

    const { mobile, role, purpose } = parsed.data;
    const existingUser = await User.findOne({ mobile });

    if (purpose === "SIGN_IN" && (!existingUser || !existingUser.roles.includes(role))) {
      return res.status(404).json({ success: false, message: "No account found for this mobile number and role. Please create an account." });
    }

    if (purpose === "SIGN_UP" && existingUser?.roles.includes(role)) {
      return res.status(409).json({ success: false, message: "An account already exists for this mobile number and role. Please sign in." });
    }

    await Otp.deleteMany({ mobile, role, purpose });

    const otp = generateOtp();
    const ttlMinutes = Number(process.env.OTP_TTL_MINUTES || 5);

    await Otp.create({
      mobile,
      role,
      purpose,
      otpHash: hashOtp(otp),
      expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000)
    });

    // Development only: expose the OTP for local testing.
    // Production: integrate an SMS provider and never return the OTP in the API response.
    if (process.env.NODE_ENV === "production") {
      return res.status(503).json({
        success: false,
        message: "SMS delivery is not configured. Connect an approved SMS provider before production."
      });
    }

    return res.json({
      success: true,
      message: "OTP generated for local development",
      ...(process.env.NODE_ENV !== "production" ? { developmentOtp: otp } : {}),
      expiresInMinutes: ttlMinutes
    });
  } catch (error) {
    next(error);
  }
};

exports.verifyOtp = async (req, res, next) => {
  try {
    const parsed = z.object({
      mobile: mobileSchema,
      role: roleSchema,
      purpose: purposeSchema,
      otp: z.string().regex(/^\d{6}$/),
      profile: z.unknown().optional()
    }).safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ success: false, errors: parsed.error.flatten() });
    }

    const { mobile, role, purpose, otp, profile } = parsed.data;
    const otpRecord = await Otp.findOne({ mobile, role, purpose }).sort({ createdAt: -1 });

    if (!otpRecord || otpRecord.expiresAt <= new Date()) {
      return res.status(400).json({ success: false, message: "OTP expired or not found. Request a new OTP." });
    }

    if (otpRecord.attempts >= 5) {
      await Otp.deleteMany({ mobile, role, purpose });
      return res.status(429).json({ success: false, message: "Too many incorrect attempts. Request a new OTP." });
    }

    if (!safeHashMatch(otp, otpRecord.otpHash)) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      return res.status(400).json({ success: false, message: "Incorrect OTP" });
    }

    await Otp.deleteMany({ mobile, role, purpose });

    let user = await User.findOne({ mobile });

    if (purpose === "SIGN_IN") {
      if (!user || !user.roles.includes(role)) {
        return res.status(404).json({ success: false, message: "Account not found for the selected role" });
      }
      if (!user.isActive) {
        return res.status(403).json({ success: false, message: "Your account is inactive. Contact support." });
      }
    } else {
      if (user?.roles.includes(role)) {
        return res.status(409).json({ success: false, message: "This role is already registered for this mobile number" });
      }

      let profileData;
      if (role === "DOCTOR") {
        const result = doctorSchema.safeParse(profile);
        if (!result.success) {
          return res.status(400).json({ success: false, message: "Doctor profile is incomplete", errors: result.error.flatten() });
        }
        profileData = result.data;
      } else {
        const result = organizerSchema.safeParse(profile);
        if (!result.success) {
          return res.status(400).json({ success: false, message: "Organizer profile is incomplete", errors: result.error.flatten() });
        }
        profileData = result.data;
      }

      if (!user) user = new User({ mobile, roles: [] });
      user.roles.push(role);
      if (role === "DOCTOR") user.doctorProfile = profileData;
      if (role === "EVENT_ORGANIZER") user.organizerProfile = profileData;
      user.isActive = true;
      await user.save();
    }

    user.activeRole = role;
    await user.save();

    const token = createToken(user, role);
    return res.json({
      success: true,
      message: purpose === "SIGN_UP" ? "Account created successfully" : "Signed in successfully",
      token,
      user: publicUser(user)
    });
  } catch (error) {
    next(error);
  }
};
