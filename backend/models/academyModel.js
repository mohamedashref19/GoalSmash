const mongoose = require("mongoose");

const academySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "يرجى إدخال اسم الأكاديمية"],
      trim: true,
    },
    venue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Venue",
      required: [true, "يرجى ربط الأكاديمية بنادي"],
    },
    sportType: {
      type: String,
      enum: [
        "football",
        "padel",
        "swimming",
        "basketball",
        "tennis",
        "fitness",
        "other",
      ],
      default: "football",
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    ageGroup: {
      type: String,
      trim: true,
      default: "جميع الأعمار",
    },
    minAge: {
      type: Number,
      min: [3, "الحد الأدنى للعمر يجب ألا يقل عن 3 سنوات"],
      max: [80, "الحد الأدنى للعمر يجب ألا يزيد عن 80 سنة"],
      default: null,
    },
    maxAge: {
      type: Number,
      min: [3, "الحد الأقصى للعمر يجب ألا يقل عن 3 سنوات"],
      max: [80, "الحد الأقصى للعمر يجب ألا يزيد عن 80 سنة"],
      default: null,
    },
    scheduleText: {
      type: String,
      trim: true,
      default: "",
    },
    trainingDays: {
      type: [Number], // 0 (الأحد) إلى 6 (السبت)
      default: [],
    },
    image: {
      type: String,
      default: "",
    },
    images: {
      type: [String],
      default: [],
    },

    // --- إعدادات السعر والدفع ---
    monthlyPrice: {
      type: Number,
      required: [true, "يرجى تحديد سعر الاشتراك الشهري"],
      min: [1, "سعر الاشتراك يجب أن يكون أكبر من صفر"],
    },
    paymentMode: {
      type: String,
      enum: ["full", "deposit"],
      default: "full", // الافتراضي: دفع الاشتراك بالكامل أونلاين
    },
    depositType: {
      type: String,
      enum: ["percentage", "fixed"],
      default: "percentage",
    },
    depositValue: {
      type: Number,
      default: 50, // يُستخدم فقط لو paymentMode === "deposit" (مثلاً 50% أو مبلغ ثابت بالجنيه)
      min: 0,
    },

    // --- إعدادات عمولة المنصة (منفصلة تماماً عن الملاعب) ---
    commissionType: {
      type: String,
      enum: ["percentage", "fixed"],
      default: "percentage", // الافتراضي: نسبة 10%
    },
    commissionValue: {
      type: Number,
      default: 10, // 10% افتراضياً أو مبلغ ثابت بالجنيه
      min: 0,
    },

    // --- إعدادات مدة الاشتراك (بالأيام أو بعدد الحصص) ---
    trackingMode: {
      type: String,
      enum: ["days", "sessions"],
      default: "days", // "days" = 30 يوم من تاريخ الدفع، "sessions" = عدد حصص محدد (مثلاً 8 حصص)
    },
    durationDays: {
      type: Number,
      default: 30,
      min: 1,
    },
    sessionsPerMonth: {
      type: Number,
      default: 8,
      min: 1,
    },

    // --- إعدادات عرض الإخوات ---
    siblingOffer: {
      enabled: {
        type: Boolean,
        default: false,
      },
      twoSiblingsPrice: {
        type: Number,
        default: 0, // مثال: 450 بدلاً من 500
        min: 0,
      },
      extraSiblingPrice: {
        type: Number,
        default: 0, // سعر الأخ الثالث فأكثر (لو 0 يُحسب تلقائياً نصف سعر الاثنين)
        min: 0,
      },
      requireProofImage: {
        type: Boolean,
        default: false, // هل رفع صورة شهادة الميلاد/الإثبات إجباري؟
      },
    },

    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true },
);

academySchema.index({ venue: 1, isActive: 1 });

const Academy = mongoose.model("Academy", academySchema);
module.exports = Academy;
