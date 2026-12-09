const router = require("express").Router();
const rateLimit = require("express-rate-limit");
const authController = require("../controllers/auth.controller");

const otpRequestLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false, message: { success: false, message: "Too many OTP requests. Try again later." } });
const otpVerifyLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { success: false, message: "Too many OTP verification attempts. Try again later." } });
const signupCompleteLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { success: false, message: "Too many registration attempts. Try again later." } });

router.post("/otp/request", otpRequestLimiter, authController.requestOtp);
router.post("/otp/verify", otpVerifyLimiter, authController.verifyOtp);
router.post("/signup/complete", signupCompleteLimiter, authController.completeSignup);

module.exports = router;
