const mongoose = require("mongoose");

const academyPaymentSchema = new mongoose.Schema(
  {
    subscription: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademySubscription",
      required: true,
    },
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
    paymentReference: {
      type: String,
      required: true,
      unique: true,
    },
    paymentCategory: {
      type: String,
      enum: [
        "online_initial",
        "cash_initial",
        "cash_remaining",
        "sibling_difference",
      ],
      default: "online_initial",
    },
    method: {
      type: String,
      enum: ["vodafone_cash", "instapay", "cash"],
      required: true,
    },
    baseAmount: {
      type: Number,
      required: true,
    },
    expectedAmount: {
      type: Number,
      required: true,
    },
    amountReceived: {
      type: Number,
      default: 0,
    },
    // تُسجل عمولة المنصة على الدفعة الأولى فقط لمنع التكرار
    platformCommission: {
      type: Number,
      default: 0,
    },
    paymentAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PaymentAccount",
      default: null,
    },
    status: {
      type: String,
      enum: [
        "pending",
        "pending_verification",
        "verified",
        "rejected",
        "expired",
      ],
      default: "pending",
    },
    proofImage: {
      type: String,
      default: "",
    },
    manualTransactionId: {
      type: String,
      default: "",
    },
    senderPhone: {
      type: String,
      default: "",
    },
    senderName: {
      type: String,
      default: "",
    },
    transactionId: {
      type: String,
      unique: true,
      sparse: true,
    },
    smsEventId: {
      type: String,
      unique: true,
      sparse: true,
    },
    receivedAt: {
      type: Date,
      default: null,
    },
    verificationMethod: {
      type: String,
      enum: ["sms_auto", "admin", "cash_manual"],
      default: null,
    },
    rawPaymentData: {
      type: String,
      select: false,
      default: "",
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    verificationNotes: {
      type: String,
      default: "",
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    isSettledWithVenue: {
      type: Boolean,
      default: false,
    },
    settledAt: {
      type: Date,
      default: null,
    },
    settledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true },
);

academyPaymentSchema.index({ venue: 1, status: 1, verifiedAt: -1 });
academyPaymentSchema.index({ subscription: 1 });
academyPaymentSchema.index({
  expectedAmount: 1,
  method: 1,
  status: 1,
  expiresAt: 1,
});

const AcademyPayment = mongoose.model("AcademyPayment", academyPaymentSchema);
module.exports = AcademyPayment;
