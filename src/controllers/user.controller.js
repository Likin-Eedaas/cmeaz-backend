const jwt = require("jsonwebtoken");
const { z } = require("zod");

const activeRoleSchema = z.object({ role: z.enum(["DOCTOR", "EVENT_ORGANIZER", "ADMIN"]) }).strict();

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

exports.getMe = (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
};

exports.switchRole = async (req, res, next) => {
  try {
    const parsed = activeRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, errors: parsed.error.flatten() });
    }
    const { role } = parsed.data;
    if (!req.user.roles.includes(role)) {
      return res.status(403).json({ success: false, message: "You are not registered for this role" });
    }

    req.user.activeRole = role;
    await req.user.save();

    const token = jwt.sign(
      { activeRole: role },
      process.env.JWT_SECRET,
      { subject: req.user._id.toString(), expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
    );

    res.json({
      success: true,
      message: "Active role changed",
      token,
      user: publicUser(req.user)
    });
  } catch (error) {
    next(error);
  }
};
