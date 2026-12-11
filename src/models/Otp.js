const mongoose = require("mongoose");

const otpSchema = new mongoose.Schema({
  mobile: { type: String, required: true, index: true },
  role: { type: String, enum: ["DOCTOR", "EVENT_ORGANIZER"], required: true },
  purpose: { type: String, enum: ["SIGN_IN", "SIGN_UP"], required: true },
  otpHash: { type: String, required: true },
  otpExpiresAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, { timestamps: true });

module.exports = mongoose.model("Otp", otpSchema);
