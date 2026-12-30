const jwt = require("jsonwebtoken");
const { z } = require("zod");
const User = require("../models/User");
const Otp = require("../models/Otp");
const SignupChallenge = require("../models/SignupChallenge");
const { generateOtp, hashOtp, safeHashMatch } = require("../utils/otp");

const mobileSchema = z.string().regex(/^\+[1-9]\d{7,14}$/, "Use international format, e.g. +919876543210");
const roleSchema = z.enum(["DOCTOR", "EVENT_ORGANIZER"]);
const purposeSchema = z.enum(["SIGN_IN", "SIGN_UP"]);
const otpRequestSchema = z.object({ mobile: mobileSchema, role: roleSchema, purpose: purposeSchema }).strict();
const medicalCouncils = {
  "1": "Telangana State Medical Council",
  "2": "Karnataka Medical Council",
  "3": "Andhra Pradesh Medical Council",
  "4": "Maharashtra Medical Council"
};
const medicalCouncilSchema = z.union([z.string(), z.number()])
  .transform((value) => String(value).trim())
  .transform((value) => medicalCouncils[value] || value)
  .pipe(z.string().max(150))
  .optional()
  .transform((value) => value || undefined);

const doctorSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  designation: z.string().trim().max(100).optional().transform((value) => value || undefined),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  specialty: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(100),
  medicalCouncil: medicalCouncilSchema,
  medicalCouncilNumber: z.string().trim().max(80).optional().transform((value) => value || undefined),
  isStudent: z.boolean().optional().default(false),
  collegeId: z.string().min(1).max(10_000_000).optional()
}).strict().superRefine((data, ctx) => {
  if (data.isStudent && !data.collegeId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["collegeId"], message: "College ID is required for student registration" });
  }
  if (!data.isStudent) {
    for (const field of ["designation", "medicalCouncil", "medicalCouncilNumber"]) {
      if (!data[field]) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: `${field} is required for doctor registration` });
    }
  }
});

const organizerSchema = z.object({
  organizationName: z.string().trim().min(2).max(150),
  organizationType: z.string().trim().min(2).max(100),
  gstin: z.string().trim().max(15).optional().transform((value) => value ? value.toUpperCase() : undefined),
  pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/, "Enter a valid PAN").max(10),
  city: z.string().trim().min(2).max(100),
  fullName: z.string().trim().min(2).max(100),
  mobileNumber: mobileSchema,
  designation: z.string().trim().max(100).optional().transform((value) => value || undefined),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  societyRegistration: z.string().min(1).max(10_000_000),
  panCard: z.string().min(1).max(10_000_000),
  cancelledCheque: z.string().min(1).max(10_000_000).optional(),
  agreeToTerms: z.literal(true)
}).strict();

const otpVerifySchema = z.object({
  mobile: mobileSchema,
  role: roleSchema,
  purpose: purposeSchema,
  otp: z.string().regex(/^\d{6}$/, "OTP must be exactly 6 digits"),
  profile: z.unknown().optional()
}).strict().superRefine((data, ctx) => {
  if (data.purpose === "SIGN_IN" && data.profile !== undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["profile"], message: "Profile must not be sent when signing in" });
  }
});

const signupCompleteSchema = z.object({
  registrationToken: z.string().min(1),
  profile: z.unknown()
}).strict();

function profileFor(role, profile) {
  const result = (role === "DOCTOR" ? doctorSchema : organizerSchema).safeParse(profile);
  if (!result.success) {
    return { error: { message: `${role === "DOCTOR" ? "Doctor" : "Organizer"} profile is incomplete`, errors: result.error.flatten() } };
  }
  return { data: result.data };
}

function createToken(user, activeRole) {
  return jwt.sign(
    { activeRole },
    process.env.JWT_SECRET,
    { subject: user._id.toString(), expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
}

function createRegistrationToken(mobile, role) {
  return jwt.sign(
    { purpose: "SIGN_UP", role },
    process.env.JWT_SECRET,
    { subject: mobile, expiresIn: "10m" }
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
    const parsed = otpRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ success: false, errors: parsed.error.flatten() });
    }

    const { mobile, role, purpose } = parsed.data;

    // Do not create or invalidate codes unless delivery is available.
    if (process.env.NODE_ENV !== "development") {
      return res.status(503).json({ success: false, message: "OTP delivery is not configured" });
    }

    const existingUser = await User.findOne({ mobile });

    if (purpose === "SIGN_IN" && (!existingUser || !existingUser.roles.includes(role))) {
      return res.status(404).json({ success: false, message: "No account found for this mobile number and role. Please create an account." });
    }
    if (purpose === "SIGN_IN" && !existingUser.isActive) {
      return res.status(403).json({ success: false, message: "Your account is inactive. Contact support." });
    }

    if (purpose === "SIGN_UP" && existingUser?.roles.includes(role)) {
      return res.status(409).json({ success: false, message: "An account already exists for this mobile number and role. Please sign in." });
    }

    const resendCooldownSeconds = Number(process.env.OTP_RESEND_COOLDOWN_SECONDS || 60);
    const recentOtp = await Otp.findOne({ mobile, role, purpose }).sort({ createdAt: -1 });
    if (recentOtp) {
      const elapsedSeconds = Math.floor((Date.now() - recentOtp.createdAt.getTime()) / 1000);
      if (elapsedSeconds < resendCooldownSeconds) {
        const retryAfterSeconds = resendCooldownSeconds - elapsedSeconds;
        res.set("Retry-After", String(retryAfterSeconds));
        return res.status(429).json({ success: false, message: "Please wait before requesting another OTP", retryAfterSeconds });
      }
    }

    if (purpose === "SIGN_UP") {
      await SignupChallenge.deleteOne({ mobile, role });
    }
    await Otp.deleteMany({ mobile, role, purpose });

    const otp = generateOtp();
    const ttlSeconds = Number(process.env.OTP_TTL_SECONDS || 30);
    const now = Date.now();

    await Otp.create({
      mobile,
      role,
      purpose,
      otpHash: hashOtp(otp),
      otpExpiresAt: new Date(now + ttlSeconds * 1000),
      expiresAt: new Date(now + Math.max(ttlSeconds, resendCooldownSeconds) * 1000)
    });

    return res.json({
      success: true,
      message: "OTP generated for local development",
      developmentOtp: otp,
      expiresInSeconds: ttlSeconds,
      resendAvailableInSeconds: resendCooldownSeconds
    });
  } catch (error) {
    next(error);
  }
};

exports.verifyOtp = async (req, res, next) => {
  try {
    const parsed = otpVerifySchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ success: false, errors: parsed.error.flatten() });
    }

    const { mobile, role, purpose, otp, profile } = parsed.data;

    // Validate registration data before looking up or consuming the OTP.
    let profileData;
    if (purpose === "SIGN_UP" && profile !== undefined) {
      const result = profileFor(role, profile);
      if (result.error) {
        return res.status(400).json({ success: false, ...result.error });
      }
      profileData = result.data;
    }

    const otpRecord = await Otp.findOne({ mobile, role, purpose }).sort({ createdAt: -1 });

    if (!otpRecord || !otpRecord.otpExpiresAt || otpRecord.otpExpiresAt <= new Date()) {
      return res.status(400).json({ success: false, message: "OTP expired or not found. Request a new OTP." });
    }

    if (!safeHashMatch(otp, otpRecord.otpHash)) {
      return res.status(400).json({ success: false, message: "Incorrect OTP" });
    }

    const consumedOtp = await Otp.deleteOne({ _id: otpRecord._id, otpHash: otpRecord.otpHash });
    if (consumedOtp.deletedCount !== 1) {
      return res.status(409).json({ success: false, message: "This OTP has already been used. Request a new OTP." });
    }

    let user = await User.findOne({ mobile });

    if (purpose === "SIGN_UP" && profile === undefined) {
      const registrationToken = createRegistrationToken(mobile, role);
      await SignupChallenge.findOneAndUpdate(
        { mobile, role },
        {
          tokenHash: hashOtp(registrationToken),
          expiresAt: new Date(Date.now() + 10 * 60 * 1000)
        },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
      );
      return res.json({
        success: true,
        message: "Mobile number verified. Complete your profile to finish sign-up.",
        registrationToken,
        expiresInSeconds: 600
      });
    }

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

      if (!user) user = new User({ mobile, roles: [] });
      user.roles.push(role);
      if (role === "DOCTOR") {
        user.doctorProfile = {
          ...profileData,
          medicalCouncilStatus: profileData.medicalCouncilNumber ? "UNVERIFIED" : "NOT_REQUIRED"
        };
      }
      if (role === "EVENT_ORGANIZER") user.organizerProfile = { ...profileData, mobile };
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

exports.completeSignup = async (req, res, next) => {
  try {
    const parsed = signupCompleteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, errors: parsed.error.flatten() });
    }

    let challenge;
    try {
      challenge = jwt.verify(parsed.data.registrationToken, process.env.JWT_SECRET);
    } catch (_error) {
      return res.status(401).json({ success: false, message: "Registration session is invalid or expired. Verify your mobile again." });
    }
    if (challenge.purpose !== "SIGN_UP" || !["DOCTOR", "EVENT_ORGANIZER"].includes(challenge.role) || !/^\+[1-9]\d{7,14}$/.test(challenge.sub || "")) {
      return res.status(401).json({ success: false, message: "Invalid registration session" });
    }

    const profileResult = profileFor(challenge.role, parsed.data.profile);
    if (profileResult.error) {
      return res.status(400).json({ success: false, ...profileResult.error });
    }

    const verifiedChallenge = await SignupChallenge.findOneAndDelete({
      mobile: challenge.sub,
      role: challenge.role,
      tokenHash: hashOtp(parsed.data.registrationToken),
      expiresAt: { $gt: new Date() }
    });
    if (!verifiedChallenge) {
      return res.status(401).json({ success: false, message: "Registration session is invalid, expired, or already used. Verify your mobile again." });
    }

    let user = await User.findOne({ mobile: challenge.sub });
    if (user?.roles.includes(challenge.role)) {
      return res.status(409).json({ success: false, message: "This role is already registered for this mobile number. Please sign in." });
    }
    if (!user) user = new User({ mobile: challenge.sub, roles: [] });
    user.roles.push(challenge.role);
    if (challenge.role === "DOCTOR") {
      user.doctorProfile = {
        ...profileResult.data,
        medicalCouncilStatus: profileResult.data.medicalCouncilNumber ? "UNVERIFIED" : "NOT_REQUIRED"
      };
    }
    else user.organizerProfile = { ...profileResult.data, mobile: challenge.sub };
    user.isActive = true;
    user.activeRole = challenge.role;
    await user.save();

    return res.status(201).json({
      success: true,
      message: "Account created successfully",
      token: createToken(user, challenge.role),
      user: publicUser(user)
    });
  } catch (error) {
    next(error);
  }
};
