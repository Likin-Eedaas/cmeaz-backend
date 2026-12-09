const mongoose = require("mongoose");

const signupChallengeSchema = new mongoose.Schema({
  mobile: { type: String, required: true },
  role: { type: String, enum: ["DOCTOR", "EVENT_ORGANIZER"], required: true },
  tokenHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, { timestamps: true });

signupChallengeSchema.index({ mobile: 1, role: 1 }, { unique: true });

module.exports = mongoose.model("SignupChallenge", signupChallengeSchema);
