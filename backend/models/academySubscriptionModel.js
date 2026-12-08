const mongoose = require("mongoose");

const playerSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, "يرجى إدخال اسم اللاعب"],
    trim: true,
  },
  age: {
    type: Number,
    min: 3,
    max: 80,
  },
  attendedCount: {
    type: Number,
    default: 0,
  },
  // --- بيانات المتابعة الإدارية والفنية لكل لاعب ---
  assignedCoach: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "AcademyCoach",
    default: null,
  },
  coachNotes: {
    type: String,
    trim: true,
    default: "",
  },
  level: {
    type: String,
    enum: ["", "beginner", "intermediate", "advanced"],
    default: "",
  },
  position: {
    type: String,
    trim: true,
    default: "",
  },
  kitSize: {
    type: String,
    trim: true,
    default: "",
  },
  kitDelivered: {
    type: Boolean,
    default: false,
  },
  medicalNotes: {
    type: String,
    trim: true,
    default: "",
  },
});

const attendanceLogSchema = new mongoose.Schema({
  playerId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
  },
  playerName: {
    type: String,
    required: true,
  },
  dateString: {
    type: String, // YYYY-MM-DD بتوقيت القاهرة لمنع تكرار السكان في نفس اليوم لنفس اللاعب
    required: true,
  },
  checkedInAt: {
    type: Date,
    default: Date.now,
  },
  method: {
    type: String,
    enum: ["qr", "manual"],
    default: "qr",
  },
  scannedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },
  notes: {
    type: String,
    default: "",
  },
});

const academySubscriptionSchema = new mongoose.Schema(
  {
    academy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Academy",
      required: true,
    },
    venue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Venue",
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null, // قد يكون null في حالة التسجيل اليدوي كاش داخل النادي
    },
    subscriptionSource: {
      type: String,
      enum: ["app", "manual"],
      default: "app",
    },
    guardianName: {
      type: String,
      required: [true, "يرجى إدخال اسم ولي الأمر أو المشترك"],
      trim: true,
    },
    guardianPhone: {
      type: String,
      required: [true, "يرجى إدخال رقم الهاتف"],
      trim: true,
    },
    players: {
      type: [playerSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: "يجب إضافة لاعب واحد على الأقل",
      },
    },

    // --- تفاصيل عرض الإخوات والتحقق منه ---
    isSiblingOffer: {
      type: Boolean,
      default: false,
    },
    siblingDiscountAmount: {
      type: Number,
      default: 0,
    },
    siblingProofImage: {
      type: String,
      default: "",
    },
    siblingVerificationStatus: {
      type: String,
      enum: ["not_applicable", "pending_venue_check", "verified", "rejected"],
      default: "not_applicable",
    },
    siblingVerificationNote: {
      type: String,
      default: "",
    },

    // --- تفاصيل مدة الاشتراك والحصص ---
    trackingMode: {
      type: String,
      enum: ["days", "sessions"],
      required: true,
    },
    durationDays: {
      type: Number,
      default: 30,
    },
    totalSessions: {
      type: Number,
      default: 8,
    },
    startDate: {
      type: Date,
      default: null, // يبدأ تلقائياً عند تأكيد الدفع
    },
    endDate: {
      type: Date,
      default: null, // startDate + durationDays
    },

    // --- الماليات (منفصلة عن حجوزات الملاعب) ---
    originalPrice: {
      type: Number,
      required: true,
    },
    totalPrice: {
      type: Number,
      required: true,
    },
    amountPaid: {
      type: Number,
      default: 0,
    },
    remainingAmount: {
      type: Number,
      default: 0,
    },
    platformCommission: {
      type: Number,
      default: 0,
    },
    commissionType: {
      type: String,
      enum: ["percentage", "fixed"],
      default: "percentage",
    },
    commissionValue: {
      type: Number,
      default: 10,
    },
    paymentMode: {
      type: String,
      enum: ["full", "deposit"],
      default: "full",
    },
    paymentMethod: {
      type: String,
      enum: ["vodafone_cash", "instapay", "cash"],
      default: "vodafone_cash",
    },

    status: {
      type: String,
      enum: ["pending_payment", "active", "completed", "expired", "cancelled"],
      default: "pending_payment",
    },
    expiresAt: {
      type: Date,
      default: null, // مهلة الدفع للاشتراكات المعلقة
    },
    qrCodeValue: {
      type: String,
      unique: true,
      sparse: true,
    },
    attendanceLogs: [attendanceLogSchema],
    notes: {
      type: String,
      default: "",
    },
  },
  { timestamps: true },
);

academySubscriptionSchema.index({ venue: 1, status: 1, createdAt: -1 });
academySubscriptionSchema.index({ user: 1, createdAt: -1 });
academySubscriptionSchema.index({ academy: 1, status: 1 });
academySubscriptionSchema.index({ venue: 1, "players.assignedCoach": 1 });

const AcademySubscription = mongoose.model(
  "AcademySubscription",
  academySubscriptionSchema,
);
module.exports = AcademySubscription;
