const mongoose = require("mongoose");

const doctorProfileSchema = new mongoose.Schema({
  fullName: { type: String, trim: true },
  designation: { type: String, trim: true },
  email: { type: String, trim: true, lowercase: true },
  specialty: { type: String, trim: true },
  city: { type: String, trim: true },
  medicalCouncil: { type: String, trim: true },
  medicalCouncilNumber: { type: String, trim: true },
  medicalCouncilStatus: {
    type: String,
    enum: ["UNVERIFIED", "PENDING", "VERIFIED", "REJECTED", "NOT_REQUIRED"],
    default: "UNVERIFIED"
  },
  medicalCouncilCheckedAt: { type: Date },
  isStudent: { type: Boolean, default: false },
  collegeId: { type: String, trim: true }
}, { _id: false });

const organizerProfileSchema = new mongoose.Schema({
  organizationName: { type: String, trim: true },
  organizationType: { type: String, trim: true },
  gstin: { type: String, trim: true, uppercase: true },
  pan: { type: String, trim: true, uppercase: true },
  city: { type: String, trim: true },
  fullName: { type: String, trim: true },
  mobileNumber: { type: String, trim: true },
  designation: { type: String, trim: true },
  email: { type: String, trim: true, lowercase: true },
  mobile: { type: String, trim: true },
  societyRegistration: { type: String },
  panCard: { type: String },
  cancelledCheque: { type: String },
  agreeToTerms: { type: Boolean }
}, { _id: false });

const userSchema = new mongoose.Schema({
  mobile: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    index: true
  },
  roles: {
    type: [String],
    enum: ["DOCTOR", "EVENT_ORGANIZER", "ADMIN"],
    default: []
  },
  activeRole: {
    type: String,
    enum: ["DOCTOR", "EVENT_ORGANIZER", "ADMIN"]
  },
  doctorProfile: doctorProfileSchema,
  organizerProfile: organizerProfileSchema,
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);
