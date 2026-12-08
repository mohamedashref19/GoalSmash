const mongoose = require("mongoose");

const academyCoachSchema = new mongoose.Schema(
  {
    venue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Venue",
      required: [true, "يرجى ربط المدرب بنادي"],
    },
    academies: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Academy",
      },
    ],
    name: {
      type: String,
      required: [true, "يرجى إدخال اسم المدرب"],
      trim: true,
    },
    phone: {
      type: String,
      required: [true, "يرجى إدخال رقم هاتف المدرب"],
      trim: true,
    },
    specialty: {
      type: String,
      trim: true,
      default: "",
    },
    salaryType: {
      type: String,
      enum: ["monthly", "per_session", "percentage"],
      default: "monthly",
    },
    salaryAmount: {
      type: Number,
      default: 0,
      min: [0, "قيمة الراتب لا يمكن أن تكون سالبة"],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    notes: {
      type: String,
      trim: true,
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true },
);

academyCoachSchema.index({ venue: 1, isActive: 1 });

const AcademyCoach = mongoose.model("AcademyCoach", academyCoachSchema);
module.exports = AcademyCoach;
