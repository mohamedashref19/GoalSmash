const fs = require("fs");
const crypto = require("crypto");
const multer = require("multer");
const mongoose = require("mongoose");
const Academy = require("../models/academyModel");
const AcademySubscription = require("../models/academySubscriptionModel");
const AcademyPayment = require("../models/academyPaymentModel");
const AcademyCoach = require("../models/academyCoachModel");
const Payment = require("../models/paymentModel");
const PaymentAccount = require("../models/paymentAccountModel");
const Venue = require("../models/venueModel");
const Notification = require("../models/notificationModel");
const catchAsync = require("../utils/catchAsync");
const AppError = require("../utils/appError");
const { emitToUser } = require("../utils/socketEmit");
const {
  getTodayCairoDateString,
  getCairoCalendarDayRange,
} = require("../utils/accountingDay");

const idOf = (v) => ((v && v._id) || v)?.toString();

const isVenueAuthorized = (user, venueDoc) => {
  if (!user || !venueDoc) return false;
  if (user.role === "admin") return true;
  if (user.role === "owner") {
    return idOf(venueDoc.owner) === user.id;
  }
  if (user.role === "employee") {
    return Boolean(user.venue && idOf(user.venue) === idOf(venueDoc));
  }
  return false;
};

// --- إعدادات رفع الصور (صور الأكاديمية / إثبات الدفع / إثبات القرابة) ---
const ALLOWED_IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const createUploader = (folderName, prefix, maxFiles = 1) => {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      const uploadPath = `public/uploads/${folderName}`;
      if (!fs.existsSync(uploadPath)) {
        fs.mkdirSync(uploadPath, { recursive: true });
      }
      cb(null, uploadPath);
    },
    filename: (req, file, cb) => {
      const ext = ALLOWED_IMAGE_TYPES[file.mimetype];
      cb(null, `${prefix}-${crypto.randomBytes(12).toString("hex")}.${ext}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024, files: maxFiles },
    fileFilter: (req, file, cb) =>
      ALLOWED_IMAGE_TYPES[file.mimetype]
        ? cb(null, true)
        : cb(
            new AppError("الصور المسموحة: JPG أو PNG أو WebP فقط", 400),
            false,
          ),
  });
};

const extractUploadedAcademyImages = (req) => {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) {
    files.push(...req.files);
  } else if (req.files && typeof req.files === "object") {
    if (Array.isArray(req.files.images)) files.push(...req.files.images);
    if (Array.isArray(req.files.image)) files.push(...req.files.image);
  }
  return files.map((f) => `/uploads/academies/${f.filename}`);
};

const discardUpload = (req) => {
  if (req.file) fs.unlink(req.file.path, () => {});
  if (Array.isArray(req.files)) {
    req.files.forEach((f) => fs.unlink(f.path, () => {}));
  } else if (req.files && typeof req.files === "object") {
    Object.values(req.files).forEach((arr) => {
      if (Array.isArray(arr)) {
        arr.forEach((f) => fs.unlink(f.path, () => {}));
      }
    });
  }
};

exports.uploadAcademyImage = createUploader("academies", "academy", 8).fields([
  { name: "images", maxCount: 8 },
  { name: "image", maxCount: 1 },
]);
exports.uploadSiblingProof = createUploader("academy-proofs", "sibling").single(
  "siblingProofImage",
);
exports.uploadAcademyPaymentProof = createUploader(
  "academy-payments",
  "ac-pay",
).single("proofImage");

// --- دوال التحقق من عرض الإخوات (منع التلاعب بأسماء أصدقاء) ---
const normalizeArabicWord = (word = "") =>
  String(word)
    .trim()
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .toLowerCase();

const validateSiblingsNames = (players) => {
  if (!Array.isArray(players) || players.length < 2) {
    return "عرض الإخوات يتطلب تسجيل لاعبين اثنين على الأقل";
  }

  const tokenized = players.map((p) =>
    String(p.name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(normalizeArabicWord),
  );

  for (const tokens of tokenized) {
    if (tokens.length < 3) {
      return "للاستفادة من عرض الإخوات، يجب كتابة الاسم ثلاثياً على الأقل لكل لاعب (الاسم + الأب + الجد)";
    }
  }

  const baseFather = tokenized[0][1];
  const baseGrandfather = tokenized[0][2];

  for (let i = 1; i < tokenized.length; i++) {
    if (tokenized[i][1] !== baseFather || tokenized[i][2] !== baseGrandfather) {
      return "يجب أن يتطابق اسم الأب والجد بين اللاعبين للاستفادة من عرض الإخوات";
    }
  }

  return null;
};

// --- دوال التحقق من مطابقة سن اللاعبين للفئة العمرية للأكاديمية ---
const toEnglishDigits = (str = "") =>
  String(str).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));

const parseOptionalAge = (val) => {
  if (val === undefined || val === null || String(val).trim() === "") {
    return null;
  }
  const num = Number(val);
  return Number.isFinite(num) ? num : NaN;
};

const resolveAcademyAgeRange = (academy) => {
  const hasMin =
    academy?.minAge !== undefined &&
    academy?.minAge !== null &&
    academy?.minAge !== "";
  const hasMax =
    academy?.maxAge !== undefined &&
    academy?.maxAge !== null &&
    academy?.maxAge !== "";

  if (hasMin || hasMax) {
    const min = hasMin ? Number(academy.minAge) : null;
    const max = hasMax ? Number(academy.maxAge) : null;
    if (min !== null && max !== null && min > max) {
      return { min: max, max: min };
    }
    return { min, max };
  }

  // دعم تلقائي للأكاديميات الحالية عبر قراءة الأرقام من نص ageGroup
  const normalized = toEnglishDigits(academy?.ageGroup || "");
  const nums = (normalized.match(/\d+/g) || [])
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 100);

  if (nums.length >= 2) {
    return { min: Math.min(nums[0], nums[1]), max: Math.max(nums[0], nums[1]) };
  }
  if (nums.length === 1) {
    if (/(\+|أكبر|فوق|أكثر|اكبر|اكثر)/.test(normalized)) {
      return { min: nums[0], max: null };
    }
    if (/(أقل|اقل|تحت|حتى|حتي)/.test(normalized)) {
      return { min: null, max: nums[0] };
    }
    return { min: nums[0], max: nums[0] };
  }

  return { min: null, max: null };
};

const validatePlayersAges = (players, academy) => {
  const { min, max } = resolveAcademyAgeRange(academy);
  const hasAgeLimit = min !== null || max !== null;

  for (const p of players) {
    const playerName = String(p.name || "").trim() || "اللاعب";
    const isEmpty =
      p.age === undefined || p.age === null || String(p.age).trim() === "";

    if (!hasAgeLimit) {
      if (!isEmpty) {
        const ageNum = Number(p.age);
        if (!Number.isFinite(ageNum) || ageNum < 3 || ageNum > 80) {
          return `يرجى إدخال سن صحيح للاعب "${playerName}" (بين 3 و 80 سنة)`;
        }
      }
      continue;
    }

    const ageNum = Number(p.age);
    if (isEmpty || !Number.isFinite(ageNum)) {
      return `يرجى إدخال سن اللاعب "${playerName}" للتحقق من ملاءمته للفئة العمرية للأكاديمية`;
    }

    if (min !== null && max !== null) {
      if (min === max && ageNum !== min) {
        return `عذراً، سن اللاعب "${playerName}" (${ageNum}) غير مطابق؛ الأكاديمية مخصصة لعمر ${min} سنة فقط`;
      }
      if (ageNum < min || ageNum > max) {
        return `عذراً، سن اللاعب "${playerName}" (${ageNum}) خارج الفئة العمرية للأكاديمية (من ${min} إلى ${max} سنة)`;
      }
    } else if (min !== null && ageNum < min) {
      return `عذراً، سن اللاعب "${playerName}" (${ageNum}) أقل من الحد الأدنى المسموح (${min} سنة)`;
    } else if (max !== null && ageNum > max) {
      return `عذراً، سن اللاعب "${playerName}" (${ageNum}) أكبر من الحد الأقصى المسموح (${max} سنة)`;
    }
  }

  return null;
};

// --- حساب الأسعار والعمولة والعربون بدقة ---
const calculateSubscriptionPricing = (
  academy,
  playersCount,
  useSiblingOffer,
) => {
  const count = Math.max(Number(playersCount) || 1, 1);
  const originalPrice = Number((academy.monthlyPrice * count).toFixed(2));
  let totalPrice = originalPrice;
  let siblingDiscountAmount = 0;

  if (
    useSiblingOffer &&
    count >= 2 &&
    academy.siblingOffer?.enabled &&
    academy.siblingOffer?.twoSiblingsPrice > 0
  ) {
    const twoPrice = Number(academy.siblingOffer.twoSiblingsPrice);
    const extraPrice =
      academy.siblingOffer.extraSiblingPrice > 0
        ? Number(academy.siblingOffer.extraSiblingPrice)
        : Number((twoPrice / 2).toFixed(2));

    const discountedTotal =
      count === 2 ? twoPrice : twoPrice + (count - 2) * extraPrice;

    if (discountedTotal < originalPrice) {
      totalPrice = Number(discountedTotal.toFixed(2));
      siblingDiscountAmount = Number((originalPrice - totalPrice).toFixed(2));
    }
  }

  let dueNowOnline = totalPrice;
  if (academy.paymentMode === "deposit") {
    if (academy.depositType === "fixed") {
      dueNowOnline = Math.min(
        Number(academy.depositValue || 0) * count,
        totalPrice,
      );
    } else {
      const pct = Math.min(
        Math.max(Number(academy.depositValue || 50), 1),
        100,
      );
      dueNowOnline = Number(((totalPrice * pct) / 100).toFixed(2));
    }
  }

  let platformCommission = 0;
  if (academy.commissionType === "fixed") {
    platformCommission = Number(
      (Number(academy.commissionValue || 0) * count).toFixed(2),
    );
  } else {
    const rate = Number(academy.commissionValue ?? 10);
    platformCommission = Number(((totalPrice * rate) / 100).toFixed(2));
  }

  return {
    originalPrice,
    totalPrice,
    siblingDiscountAmount,
    dueNowOnline,
    platformCommission,
  };
};

// توليد مبلغ فريد بكسور عشوائية غير متعارض مع دفعات الملاعب ولا الأكاديميات
const generateUniqueAcademyAmount = async (baseAmount) => {
  for (let i = 0; i < 100; i++) {
    const fraction = Math.floor(Math.random() * 99 + 1) / 100;
    const expectedAmount = Number((baseAmount + fraction).toFixed(2));

    const [existsBookingPay, existsAcademyPay] = await Promise.all([
      Payment.exists({
        expectedAmount,
        status: { $in: ["pending", "pending_verification"] },
        expiresAt: { $gt: new Date() },
      }),
      AcademyPayment.exists({
        expectedAmount,
        status: { $in: ["pending", "pending_verification"] },
        expiresAt: { $gt: new Date() },
      }),
    ]);

    if (!existsBookingPay && !existsAcademyPay) {
      return expectedAmount;
    }
  }
  throw new AppError("تعذر إنشاء مبلغ دفع فريد، حاول مرة أخرى", 503);
};

// إرسال تحديث لحظي للـ Socket لصاحب النادي والأدمن
const emitAcademyUpdate = (req, venueDoc, payload) => {
  try {
    const io = req.app.get("io");
    if (!io) return;
    const venueId = idOf(venueDoc);
    io.emit(`academy-update-${venueId}`, payload);
    io.emit("admin-academy-update", payload);

    if (venueDoc?.owner && payload?.notification) {
      emitToUser(
        io,
        idOf(venueDoc.owner),
        `notification-${idOf(venueDoc.owner)}`,
        payload.notification,
      );
    }
  } catch (err) {
    console.error("Academy socket emit error:", err);
  }
};

// ============================================================================
// 1. إدارة الأكاديميات (للأدمن فقط + العرض للعميل)
// ============================================================================

exports.createAcademy = catchAsync(async (req, res, next) => {
  const {
    name,
    venue,
    sportType,
    description,
    ageGroup,
    scheduleText,
    monthlyPrice,
    paymentMode,
    depositType,
    depositValue,
    commissionType,
    commissionValue,
    trackingMode,
    durationDays,
    sessionsPerMonth,
  } = req.body;

  if (!venue || !mongoose.isValidObjectId(venue)) {
    discardUpload(req);
    return next(new AppError("يرجى اختيار نادي صالح لربط الأكاديمية به", 400));
  }

  const venueDoc = await Venue.findById(venue);
  if (!venueDoc) {
    discardUpload(req);
    return next(new AppError("النادي المختار غير موجود", 404));
  }

  const parsedMinAge = parseOptionalAge(req.body.minAge);
  const parsedMaxAge = parseOptionalAge(req.body.maxAge);

  if (Number.isNaN(parsedMinAge) || Number.isNaN(parsedMaxAge)) {
    discardUpload(req);
    return next(new AppError("يرجى إدخال أرقام صحيحة للفئة العمرية", 400));
  }
  if (
    parsedMinAge !== null &&
    parsedMaxAge !== null &&
    parsedMinAge > parsedMaxAge
  ) {
    discardUpload(req);
    return next(
      new AppError(
        "الحد الأدنى للعمر لا يمكن أن يكون أكبر من الحد الأقصى",
        400,
      ),
    );
  }

  let finalAgeGroup = String(ageGroup || "").trim();
  if (!finalAgeGroup) {
    if (parsedMinAge !== null && parsedMaxAge !== null) {
      finalAgeGroup =
        parsedMinAge === parsedMaxAge
          ? `عمر ${parsedMinAge} سنة`
          : `من ${parsedMinAge} إلى ${parsedMaxAge} سنة`;
    } else if (parsedMinAge !== null) {
      finalAgeGroup = `${parsedMinAge} سنة فأكثر`;
    } else if (parsedMaxAge !== null) {
      finalAgeGroup = `حتى ${parsedMaxAge} سنة`;
    } else {
      finalAgeGroup = "جميع الأعمار";
    }
  }

  let trainingDays = [];
  if (req.body.trainingDays) {
    trainingDays =
      typeof req.body.trainingDays === "string"
        ? JSON.parse(req.body.trainingDays)
        : req.body.trainingDays;
  }

  let siblingOffer = {
    enabled: false,
    twoSiblingsPrice: 0,
    extraSiblingPrice: 0,
    requireProofImage: false,
  };
  if (req.body.siblingOffer) {
    const parsedOffer =
      typeof req.body.siblingOffer === "string"
        ? JSON.parse(req.body.siblingOffer)
        : req.body.siblingOffer;
    siblingOffer = {
      enabled: Boolean(parsedOffer.enabled),
      twoSiblingsPrice: Number(parsedOffer.twoSiblingsPrice || 0),
      extraSiblingPrice: Number(parsedOffer.extraSiblingPrice || 0),
      requireProofImage: Boolean(parsedOffer.requireProofImage),
    };
  }

  const uploadedImages = extractUploadedAcademyImages(req).slice(0, 8);

  const academy = await Academy.create({
    name,
    venue,
    sportType: sportType || "football",
    description: description || "",
    ageGroup: finalAgeGroup,
    minAge: parsedMinAge,
    maxAge: parsedMaxAge,
    scheduleText: scheduleText || "",
    trainingDays,
    image: uploadedImages[0] || "",
    images: uploadedImages,
    monthlyPrice: Number(monthlyPrice),
    paymentMode: paymentMode === "deposit" ? "deposit" : "full",
    depositType: depositType === "fixed" ? "fixed" : "percentage",
    depositValue:
      depositValue !== undefined && depositValue !== ""
        ? Number(depositValue)
        : 50,
    commissionType: commissionType === "fixed" ? "fixed" : "percentage",
    commissionValue:
      commissionValue !== undefined && commissionValue !== ""
        ? Number(commissionValue)
        : 10,
    trackingMode: trackingMode === "sessions" ? "sessions" : "days",
    durationDays: Number(durationDays || 30),
    sessionsPerMonth: Number(sessionsPerMonth || 8),
    siblingOffer,
    createdBy: req.user.id,
  });

  res.status(201).json({
    status: "success",
    message: "تم إنشاء الأكاديمية بنجاح",
    data: { academy },
  });
});

exports.updateAcademy = catchAsync(async (req, res, next) => {
  const academy = await Academy.findById(req.params.id);
  if (!academy) {
    discardUpload(req);
    return next(new AppError("الأكاديمية غير موجودة", 404));
  }

  const allowedFields = [
    "name",
    "venue",
    "sportType",
    "description",
    "ageGroup",
    "scheduleText",
    "monthlyPrice",
    "paymentMode",
    "depositType",
    "depositValue",
    "commissionType",
    "commissionValue",
    "trackingMode",
    "durationDays",
    "sessionsPerMonth",
    "isActive",
  ];

  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      academy[field] = req.body[field];
    }
  });

  if (req.body.minAge !== undefined) {
    const parsedMin = parseOptionalAge(req.body.minAge);
    if (Number.isNaN(parsedMin)) {
      discardUpload(req);
      return next(new AppError("قيمة الحد الأدنى للعمر غير صالحة", 400));
    }
    academy.minAge = parsedMin;
  }

  if (req.body.maxAge !== undefined) {
    const parsedMax = parseOptionalAge(req.body.maxAge);
    if (Number.isNaN(parsedMax)) {
      discardUpload(req);
      return next(new AppError("قيمة الحد الأقصى للعمر غير صالحة", 400));
    }
    academy.maxAge = parsedMax;
  }

  if (
    academy.minAge !== null &&
    academy.maxAge !== null &&
    academy.minAge > academy.maxAge
  ) {
    discardUpload(req);
    return next(
      new AppError(
        "الحد الأدنى للعمر لا يمكن أن يكون أكبر من الحد الأقصى",
        400,
      ),
    );
  }

  if (req.body.trainingDays !== undefined) {
    academy.trainingDays =
      typeof req.body.trainingDays === "string"
        ? JSON.parse(req.body.trainingDays)
        : req.body.trainingDays;
  }

  if (req.body.siblingOffer !== undefined) {
    const parsedOffer =
      typeof req.body.siblingOffer === "string"
        ? JSON.parse(req.body.siblingOffer)
        : req.body.siblingOffer;
    academy.siblingOffer = {
      enabled: Boolean(parsedOffer.enabled),
      twoSiblingsPrice: Number(parsedOffer.twoSiblingsPrice || 0),
      extraSiblingPrice: Number(parsedOffer.extraSiblingPrice || 0),
      requireProofImage: Boolean(parsedOffer.requireProofImage),
    };
  }

  const newlyUploadedImages = extractUploadedAcademyImages(req);

  if (req.body.existingImages !== undefined || newlyUploadedImages.length > 0) {
    let keptImages =
      Array.isArray(academy.images) && academy.images.length > 0
        ? academy.images
        : academy.image
          ? [academy.image]
          : [];

    if (req.body.existingImages !== undefined) {
      try {
        const parsedExisting =
          typeof req.body.existingImages === "string"
            ? JSON.parse(req.body.existingImages)
            : req.body.existingImages;
        if (Array.isArray(parsedExisting)) {
          keptImages = parsedExisting.filter(
            (img) => typeof img === "string" && img.trim() !== "",
          );
        }
      } catch {
        // تجاهل صيغة غير صالحة
      }
    }

    const mergedImages = Array.from(
      new Set([...keptImages, ...newlyUploadedImages]),
    ).slice(0, 8);

    academy.images = mergedImages;
    academy.image = mergedImages[0] || "";
  }

  await academy.save();

  res.status(200).json({
    status: "success",
    message: "تم تحديث بيانات الأكاديمية بنجاح",
    data: { academy },
  });
});

exports.deleteAcademy = catchAsync(async (req, res, next) => {
  const academy = await Academy.findByIdAndDelete(req.params.id);
  if (!academy) return next(new AppError("الأكاديمية غير موجودة", 404));

  res.status(200).json({
    status: "success",
    message: "تم حذف الأكاديمية بنجاح",
    data: null,
  });
});

// عرض الأكاديميات النشطة للعملاء (صفحة explore)
exports.getAllAcademies = catchAsync(async (req, res, next) => {
  const filter = { isActive: true };
  if (req.query.venue && mongoose.isValidObjectId(req.query.venue)) {
    filter.venue = req.query.venue;
  }
  if (req.query.sportType && req.query.sportType !== "all") {
    filter.sportType = req.query.sportType;
  }

  const academies = await Academy.find(filter)
    .populate({ path: "venue", select: "name address phone locationUrl image" })
    .sort("-createdAt");

  res.status(200).json({
    status: "success",
    results: academies.length,
    data: { academies },
  });
});

// عرض كل الأكاديميات للأدمن (النشطة وغير النشطة)
exports.getAllAcademiesForAdmin = catchAsync(async (req, res, next) => {
  const academies = await Academy.find()
    .populate({ path: "venue", select: "name address phone" })
    .sort("-createdAt");

  res.status(200).json({
    status: "success",
    results: academies.length,
    data: { academies },
  });
});

exports.getAcademyById = catchAsync(async (req, res, next) => {
  const academy = await Academy.findById(req.params.id).populate({
    path: "venue",
    select: "name address phone locationUrl image",
  });
  if (!academy) return next(new AppError("الأكاديمية غير موجودة", 404));

  res.status(200).json({
    status: "success",
    data: { academy },
  });
});

// ============================================================================
// 2. اشتراك العميل في أكاديمية (أونلاين: كامل أو عربون + دعم عرض الإخوات)
// ============================================================================

exports.subscribeToAcademy = catchAsync(async (req, res, next) => {
  const academy = await Academy.findById(req.params.id).populate("venue");
  if (!academy || !academy.isActive) {
    discardUpload(req);
    return next(new AppError("هذه الأكاديمية غير متاحة حالياً", 404));
  }

  const { guardianName, guardianPhone, paymentMethod, notes } = req.body;
  const useSiblingOffer =
    req.body.useSiblingOffer === true || req.body.useSiblingOffer === "true";

  let players = [];
  try {
    players =
      typeof req.body.players === "string"
        ? JSON.parse(req.body.players)
        : req.body.players || [];
  } catch {
    discardUpload(req);
    return next(new AppError("صيغة بيانات اللاعبين غير صحيحة", 400));
  }

  if (!Array.isArray(players) || players.length === 0) {
    discardUpload(req);
    return next(new AppError("يرجى إدخال بيانات لاعب واحد على الأقل", 400));
  }

  const ageError = validatePlayersAges(players, academy);
  if (ageError) {
    discardUpload(req);
    return next(new AppError(ageError, 400));
  }

  if (!["vodafone_cash", "instapay"].includes(paymentMethod)) {
    discardUpload(req);
    return next(
      new AppError(
        "يرجى اختيار طريقة دفع صحيحة (فودافون كاش أو إنستا باي)",
        400,
      ),
    );
  }

  const finalGuardianName = (guardianName || req.user.name || "").trim();
  const finalGuardianPhone = (guardianPhone || req.user.phone || "").trim();

  if (!finalGuardianName || !/^01[0125][0-9]{8}$/.test(finalGuardianPhone)) {
    discardUpload(req);
    return next(
      new AppError(
        "يرجى إدخال اسم ولي الأمر ورقم هاتف مصري صحيح (11 رقم يبدأ بـ 01)",
        400,
      ),
    );
  }

  let siblingVerificationStatus = "not_applicable";
  if (useSiblingOffer) {
    if (!academy.siblingOffer?.enabled) {
      discardUpload(req);
      return next(new AppError("عرض الإخوات غير مفعل لهذه الأكاديمية", 400));
    }
    const siblingError = validateSiblingsNames(players);
    if (siblingError) {
      discardUpload(req);
      return next(new AppError(siblingError, 400));
    }
    if (academy.siblingOffer.requireProofImage && !req.file) {
      discardUpload(req);
      return next(
        new AppError(
          "يرجى رفع صورة إثبات القرابة (شهادة الميلاد أو بطاقة ولي الأمر) لتفعيل عرض الإخوات",
          400,
        ),
      );
    }
    siblingVerificationStatus = "pending_venue_check";
  }

  const pricing = calculateSubscriptionPricing(
    academy,
    players.length,
    useSiblingOffer,
  );

  const activePaymentAccount = await PaymentAccount.findOneAndUpdate(
    { type: paymentMethod, isActive: true },
    { lastUsedAt: new Date() },
    { sort: { lastUsedAt: 1 }, returnDocument: "after" },
  );

  if (!activePaymentAccount) {
    discardUpload(req);
    return next(
      new AppError("عذراً، لا توجد حسابات دفع متاحة حالياً. حاول لاحقاً.", 404),
    );
  }

  const expirationTime = new Date(Date.now() + 15 * 60 * 1000);
  const expectedAmount = await generateUniqueAcademyAmount(
    pricing.dueNowOnline,
  );

  const subscription = await AcademySubscription.create({
    academy: academy._id,
    venue: academy.venue._id,
    user: req.user.id,
    subscriptionSource: "app",
    guardianName: finalGuardianName,
    guardianPhone: finalGuardianPhone,
    players: players.map((p) => ({
      name: String(p.name || "").trim(),
      age:
        p.age !== undefined && p.age !== null && String(p.age).trim() !== ""
          ? Number(p.age)
          : undefined,
      attendedCount: 0,
    })),
    isSiblingOffer: Boolean(
      useSiblingOffer && pricing.siblingDiscountAmount > 0,
    ),
    siblingDiscountAmount: pricing.siblingDiscountAmount,
    siblingProofImage: req.file
      ? `/uploads/academy-proofs/${req.file.filename}`
      : "",
    siblingVerificationStatus,
    trackingMode: academy.trackingMode,
    durationDays: academy.durationDays,
    totalSessions: academy.sessionsPerMonth,
    originalPrice: pricing.originalPrice,
    totalPrice: pricing.totalPrice,
    amountPaid: 0,
    remainingAmount: pricing.totalPrice,
    platformCommission: pricing.platformCommission,
    commissionType: academy.commissionType,
    commissionValue: academy.commissionValue,
    paymentMode: academy.paymentMode,
    paymentMethod,
    status: "pending_payment",
    expiresAt: expirationTime,
    notes: String(notes || "").trim(),
  });

  subscription.qrCodeValue = `ACADEMY-SUB:${subscription._id}`;
  await subscription.save();

  const paymentReference = `AC-PAY-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  const payment = await AcademyPayment.create({
    subscription: subscription._id,
    academy: academy._id,
    venue: academy.venue._id,
    paymentReference,
    paymentCategory: "online_initial",
    method: paymentMethod,
    baseAmount: pricing.dueNowOnline,
    expectedAmount,
    platformCommission: pricing.platformCommission,
    paymentAccount: activePaymentAccount._id,
    status: "pending",
    expiresAt: expirationTime,
  });

  res.status(201).json({
    status: "success",
    message: "تم إنشاء طلب الاشتراك، يرجى إتمام التحويل لتفعيل اشتراكك",
    data: {
      subscription,
      payment: {
        id: payment._id,
        method: payment.method,
        baseAmount: payment.baseAmount,
        amount: payment.expectedAmount,
        expiresAt: payment.expiresAt,
        instructions: {
          identifier: activePaymentAccount.identifier,
          accountName: activePaymentAccount.accountName,
        },
      },
    },
  });
});

// رفع إثبات دفع الاشتراك من العميل
exports.submitAcademyPaymentProof = catchAsync(async (req, res, next) => {
  const payment = await AcademyPayment.findById(req.params.paymentId).populate({
    path: "subscription",
    populate: ["academy", "venue"],
  });

  if (!payment) {
    discardUpload(req);
    return next(new AppError("عملية الدفع غير موجودة", 404));
  }

  if (idOf(payment.subscription?.user) !== req.user.id) {
    discardUpload(req);
    return next(new AppError("ليس لديك صلاحية", 403));
  }

  if (payment.status !== "pending") {
    discardUpload(req);
    return next(new AppError("هذه العملية ليست قيد الانتظار", 400));
  }

  if (req.file) {
    payment.proofImage = `/uploads/academy-payments/${req.file.filename}`;
  }
  if (typeof req.body.manualTransactionId === "string") {
    payment.manualTransactionId = req.body.manualTransactionId.slice(0, 100);
  }
  if (typeof req.body.senderPhone === "string" && req.body.senderPhone) {
    payment.senderPhone = req.body.senderPhone.slice(0, 20);
  }

  payment.status = "pending_verification";
  await payment.save();

  res.status(200).json({
    status: "success",
    message: "تم رفع إثبات الدفع بنجاح، سيتم مراجعته وتفعيل الاشتراك فوراً",
    data: { payment },
  });
});

// عرض اشتراكات العميل الحالية والسابقة (في صفحة حجوزاتي)
exports.getMyAcademySubscriptions = catchAsync(async (req, res, next) => {
  const subscriptions = await AcademySubscription.find({ user: req.user.id })
    .populate({
      path: "academy",
      select: "name sportType scheduleText ageGroup minAge maxAge image images",
    })
    .populate({ path: "venue", select: "name address phone" })
    .populate({ path: "players.assignedCoach", select: "name specialty" })
    .sort("-createdAt")
    .lean();

  const subIds = subscriptions.map((s) => s._id);
  const payments = await AcademyPayment.find({
    subscription: { $in: subIds },
  })
    .populate("paymentAccount", "identifier accountName type")
    .sort("-createdAt")
    .lean();

  const paymentsBySub = {};
  payments.forEach((p) => {
    const key = p.subscription.toString();
    if (!paymentsBySub[key]) paymentsBySub[key] = [];
    paymentsBySub[key].push(p);
  });

  const now = new Date();
  const enriched = subscriptions.map((sub) => {
    const isDateExpired =
      sub.status === "active" &&
      sub.trackingMode === "days" &&
      sub.endDate &&
      new Date(sub.endDate) < now;

    return {
      ...sub,
      computedStatus: isDateExpired ? "expired" : sub.status,
      payments: paymentsBySub[sub._id.toString()] || [],
    };
  });

  res.status(200).json({
    status: "success",
    results: enriched.length,
    data: { subscriptions: enriched },
  });
});

// ============================================================================
// 3. إدارة المالك والموظف والأدمن لمشتركي الأكاديمية والحضور والغياب
// ============================================================================

// تسجيل مشترك يدوياً (كاش) من لوحة المالك أو الأدمن
exports.createManualSubscription = catchAsync(async (req, res, next) => {
  const academy = await Academy.findById(req.params.id).populate("venue");
  if (!academy) return next(new AppError("الأكاديمية غير موجودة", 404));

  if (!isVenueAuthorized(req.user, academy.venue)) {
    return next(
      new AppError("غير مصرح لك بإضافة مشتركين لهذه الأكاديمية", 403),
    );
  }

  const {
    guardianName,
    guardianPhone,
    players,
    useSiblingOffer,
    amountPaidNow,
    startDate,
    notes,
  } = req.body;

  if (!Array.isArray(players) || players.length === 0) {
    return next(new AppError("يرجى إدخال بيانات لاعب واحد على الأقل", 400));
  }

  const ageError = validatePlayersAges(players, academy);
  if (ageError) {
    return next(new AppError(ageError, 400));
  }

  if (
    !guardianName ||
    !/^01[0125][0-9]{8}$/.test(String(guardianPhone || ""))
  ) {
    return next(new AppError("يرجى إدخال اسم ولي الأمر ورقم هاتف صحيح", 400));
  }

  const isSibling = Boolean(useSiblingOffer);
  if (isSibling) {
    if (!academy.siblingOffer?.enabled) {
      return next(new AppError("عرض الإخوات غير مفعل لهذه الأكاديمية", 400));
    }
    const siblingErr = validateSiblingsNames(players);
    if (siblingErr) return next(new AppError(siblingErr, 400));
  }

  const pricing = calculateSubscriptionPricing(
    academy,
    players.length,
    isSibling,
  );

  let paidCash =
    amountPaidNow !== undefined && amountPaidNow !== ""
      ? Number(amountPaidNow)
      : pricing.totalPrice;
  if (!Number.isFinite(paidCash) || paidCash < 0) paidCash = 0;
  if (paidCash > pricing.totalPrice) paidCash = pricing.totalPrice;

  const remaining = Number((pricing.totalPrice - paidCash).toFixed(2));
  const subStart = startDate ? new Date(startDate) : new Date();
  const subEnd = new Date(
    subStart.getTime() + academy.durationDays * 24 * 60 * 60 * 1000,
  );

  const subscription = await AcademySubscription.create({
    academy: academy._id,
    venue: academy.venue._id,
    subscriptionSource: "manual",
    guardianName: guardianName.trim(),
    guardianPhone: guardianPhone.trim(),
    players: players.map((p) => ({
      name: String(p.name || "").trim(),
      age:
        p.age !== undefined && p.age !== null && String(p.age).trim() !== ""
          ? Number(p.age)
          : undefined,
      attendedCount: 0,
    })),
    isSiblingOffer: Boolean(isSibling && pricing.siblingDiscountAmount > 0),
    siblingDiscountAmount: pricing.siblingDiscountAmount,
    siblingVerificationStatus: isSibling ? "verified" : "not_applicable",
    trackingMode: academy.trackingMode,
    durationDays: academy.durationDays,
    totalSessions: academy.sessionsPerMonth,
    startDate: subStart,
    endDate: subEnd,
    originalPrice: pricing.originalPrice,
    totalPrice: pricing.totalPrice,
    amountPaid: paidCash,
    remainingAmount: remaining,
    platformCommission: pricing.platformCommission,
    commissionType: academy.commissionType,
    commissionValue: academy.commissionValue,
    paymentMode: remaining > 0 ? "deposit" : "full",
    paymentMethod: "cash",
    status: "active",
    notes: String(notes || "").trim(),
  });

  subscription.qrCodeValue = `ACADEMY-SUB:${subscription._id}`;
  await subscription.save();

  if (paidCash > 0) {
    await AcademyPayment.create({
      subscription: subscription._id,
      academy: academy._id,
      venue: academy.venue._id,
      paymentReference: `AC-CASH-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      paymentCategory: "cash_initial",
      method: "cash",
      baseAmount: paidCash,
      expectedAmount: paidCash,
      amountReceived: paidCash,
      platformCommission: pricing.platformCommission,
      status: "verified",
      verificationMethod: "cash_manual",
      verifiedAt: new Date(),
      verifiedBy: req.user.id,
      verificationNotes: "اشتراك أكاديمية يدوي (كاش في النادي)",
    });
  }

  emitAcademyUpdate(req, academy.venue, {
    type: "new_subscription",
    subscriptionId: subscription._id,
    venueId: academy.venue._id,
  });

  res.status(201).json({
    status: "success",
    message: "تم تسجيل المشترك في الأكاديمية وتفعيل الاشتراك بنجاح",
    data: { subscription },
  });
});

// جلب كل مشتركي الأكاديميات المؤكدين فقط لنادي معين (إخفاء pending_payment و cancelled عن المالك تماماً)
exports.getVenueAcademySubscriptions = catchAsync(async (req, res, next) => {
  const { venueId } = req.params;
  if (!mongoose.isValidObjectId(venueId)) {
    return next(new AppError("معرف النادي غير صالح", 400));
  }

  const venueDoc = await Venue.findById(venueId);
  if (!venueDoc) return next(new AppError("النادي غير موجود", 404));

  if (!isVenueAuthorized(req.user, venueDoc)) {
    return next(new AppError("غير مصرح لك بعرض مشتركي هذا النادي", 403));
  }

  const ALLOWED_OWNER_STATUSES = ["active", "completed", "expired"];
  const filter = {
    venue: venueId,
    status: { $in: ALLOWED_OWNER_STATUSES },
  };

  if (req.query.academy && mongoose.isValidObjectId(req.query.academy)) {
    filter.academy = req.query.academy;
  }
  if (
    req.query.status &&
    req.query.status !== "all" &&
    ALLOWED_OWNER_STATUSES.includes(req.query.status)
  ) {
    filter.status = req.query.status;
  }

  const [academies, subscriptions, coaches] = await Promise.all([
    Academy.find({ venue: venueId }).sort("-createdAt").lean(),
    AcademySubscription.find(filter)
      .populate({
        path: "academy",
        select:
          "name sportType monthlyPrice trackingMode durationDays sessionsPerMonth scheduleText ageGroup minAge maxAge",
      })
      .populate({ path: "user", select: "name phone" })
      .populate({
        path: "players.assignedCoach",
        select: "name phone specialty isActive",
      })
      .sort("-createdAt")
      .lean(),
    AcademyCoach.find({ venue: venueId }).sort("-createdAt").lean(),
  ]);

  const now = new Date();
  const todayStr = getTodayCairoDateString(now);

  const enriched = subscriptions.map((sub) => {
    const isDateExpired =
      sub.status === "active" &&
      sub.trackingMode === "days" &&
      sub.endDate &&
      new Date(sub.endDate) < now;

    const allPlayersFinished =
      sub.status === "active" &&
      sub.trackingMode === "sessions" &&
      sub.players.every(
        (p) => (p.attendedCount || 0) >= (sub.totalSessions || 8),
      );

    const computedStatus =
      isDateExpired || allPlayersFinished ? "expired" : sub.status;

    const daysRemaining = sub.endDate
      ? Math.max(
          Math.ceil(
            (new Date(sub.endDate).getTime() - now.getTime()) /
              (1000 * 60 * 60 * 24),
          ),
          0,
        )
      : 0;

    const attendedTodayPlayerIds = (sub.attendanceLogs || [])
      .filter((log) => log.dateString === todayStr)
      .map((log) => log.playerId.toString());

    return {
      ...sub,
      computedStatus,
      daysRemaining,
      attendedTodayPlayerIds,
    };
  });

  res.status(200).json({
    status: "success",
    results: enriched.length,
    data: {
      academies,
      subscriptions: enriched,
      coaches,
      todayDateString: todayStr,
    },
  });
});

// تحديث بيانات وملاحظات لاعب محدد (من جدول اللاعيبة للمالك/المدرب)
exports.updatePlayerDetails = catchAsync(async (req, res, next) => {
  const { subId, playerId } = req.params;
  if (!mongoose.isValidObjectId(subId) || !mongoose.isValidObjectId(playerId)) {
    return next(new AppError("معرف الاشتراك أو اللاعب غير صالح", 400));
  }

  const subscription =
    await AcademySubscription.findById(subId).populate("venue");
  if (!subscription) {
    return next(new AppError("الاشتراك غير موجود", 404));
  }

  if (!isVenueAuthorized(req.user, subscription.venue)) {
    return next(
      new AppError("غير مصرح لك بتعديل بيانات لاعبي هذا النادي", 403),
    );
  }

  const player = subscription.players.id(playerId);
  if (!player) {
    return next(new AppError("اللاعب غير موجود في هذا الاشتراك", 404));
  }

  const {
    assignedCoach,
    coachNotes,
    level,
    position,
    kitSize,
    kitDelivered,
    medicalNotes,
    age,
  } = req.body;

  if (assignedCoach !== undefined) {
    if (assignedCoach === null || assignedCoach === "") {
      player.assignedCoach = null;
    } else {
      if (!mongoose.isValidObjectId(assignedCoach)) {
        return next(new AppError("معرف المدرب غير صالح", 400));
      }
      const coachExists = await AcademyCoach.findOne({
        _id: assignedCoach,
        venue: idOf(subscription.venue),
      });
      if (!coachExists) {
        return next(new AppError("المدرب المختار غير تابع لهذا النادي", 404));
      }
      player.assignedCoach = coachExists._id;
    }
  }

  if (coachNotes !== undefined) {
    player.coachNotes = String(coachNotes || "")
      .trim()
      .slice(0, 1000);
  }

  if (level !== undefined) {
    const allowedLevels = ["", "beginner", "intermediate", "advanced"];
    if (!allowedLevels.includes(String(level))) {
      return next(new AppError("قيمة المستوى غير صالحة", 400));
    }
    player.level = String(level);
  }

  if (position !== undefined) {
    player.position = String(position || "")
      .trim()
      .slice(0, 100);
  }

  if (kitSize !== undefined) {
    player.kitSize = String(kitSize || "")
      .trim()
      .slice(0, 30);
  }

  if (kitDelivered !== undefined) {
    player.kitDelivered = Boolean(kitDelivered);
  }

  if (medicalNotes !== undefined) {
    player.medicalNotes = String(medicalNotes || "")
      .trim()
      .slice(0, 500);
  }

  if (age !== undefined && age !== "") {
    const ageNum = Number(age);
    if (!Number.isFinite(ageNum) || ageNum < 3 || ageNum > 80) {
      return next(new AppError("يرجى إدخال سن صحيح بين 3 و 80 سنة", 400));
    }
    player.age = ageNum;
  }

  await subscription.save();
  await subscription.populate({
    path: "players.assignedCoach",
    select: "name phone specialty isActive",
  });

  emitAcademyUpdate(req, subscription.venue, {
    type: "player_updated",
    subscriptionId: subscription._id,
    playerId: player._id,
  });

  res.status(200).json({
    status: "success",
    message: "تم تحديث بيانات وملاحظات اللاعب بنجاح ✅",
    data: {
      player: subscription.players.id(playerId),
      subscription,
    },
  });
});

// مسح QR Code أو تسجيل حضور يدوي (لكل مرة يحضر فيها المتدرب)
exports.scanOrMarkAttendance = catchAsync(async (req, res, next) => {
  const {
    qrCode,
    subscriptionId,
    playerId,
    method = "qr",
    notes = "",
  } = req.body;

  let subId = subscriptionId;
  if (!subId && qrCode) {
    const cleanQr = String(qrCode).trim();
    subId = cleanQr.startsWith("ACADEMY-SUB:")
      ? cleanQr.replace("ACADEMY-SUB:", "").trim()
      : cleanQr;
  }

  if (!subId || !mongoose.isValidObjectId(subId)) {
    return next(new AppError("كود الاشتراك غير صالح", 400));
  }

  const subscription = await AcademySubscription.findById(subId)
    .populate("venue")
    .populate("academy", "name trackingMode sessionsPerMonth durationDays");

  if (!subscription) {
    return next(new AppError("اشتراك الأكاديمية غير موجود", 404));
  }

  if (!isVenueAuthorized(req.user, subscription.venue)) {
    return next(new AppError("غير مصرح لك بتسجيل حضور لهذه الأكاديمية", 403));
  }

  if (subscription.status !== "active") {
    return next(
      new AppError(
        "عذراً، هذا الاشتراك غير مفعل حالياً (بانتظار الدفع أو ملغي)",
        400,
      ),
    );
  }

  const now = new Date();
  const todayStr = getTodayCairoDateString(now);

  if (
    subscription.trackingMode === "days" &&
    subscription.endDate &&
    now > new Date(subscription.endDate)
  ) {
    subscription.status = "expired";
    await subscription.save();
    return next(
      new AppError(
        "انتهت مدة الشهر لهذا الاشتراك، يرجى تجديد الاشتراك أولاً!",
        400,
      ),
    );
  }

  if (subscription.players.length > 1 && !playerId) {
    const attendedTodayIds = subscription.attendanceLogs
      .filter((l) => l.dateString === todayStr)
      .map((l) => l.playerId.toString());

    return res.status(200).json({
      status: "select_player",
      message: "هذا اشتراك عائلي (عرض إخوات)، اختر اللاعب الذي حضر اليوم",
      data: {
        subscriptionId: subscription._id,
        academyName: subscription.academy?.name,
        isSiblingOffer: subscription.isSiblingOffer,
        siblingVerificationStatus: subscription.siblingVerificationStatus,
        remainingAmount: subscription.remainingAmount,
        startDate: subscription.startDate,
        endDate: subscription.endDate,
        trackingMode: subscription.trackingMode,
        totalSessions: subscription.totalSessions,
        players: subscription.players.map((p) => ({
          _id: p._id,
          name: p.name,
          age: p.age,
          attendedCount: p.attendedCount,
          attendedToday: attendedTodayIds.includes(p._id.toString()),
        })),
      },
    });
  }

  const targetPlayer = playerId
    ? subscription.players.id(playerId)
    : subscription.players[0];

  if (!targetPlayer) {
    return next(new AppError("اللاعب المحدد غير موجود في هذا الاشتراك", 404));
  }

  const alreadyCheckedInToday = subscription.attendanceLogs.some(
    (log) =>
      log.playerId.toString() === targetPlayer._id.toString() &&
      log.dateString === todayStr,
  );

  if (alreadyCheckedInToday) {
    return next(
      new AppError(
        `تم تسجيل حضور "${targetPlayer.name}" بالفعل اليوم (${todayStr})`,
        409,
      ),
    );
  }

  if (
    subscription.trackingMode === "sessions" &&
    targetPlayer.attendedCount >= subscription.totalSessions
  ) {
    return next(
      new AppError(
        `انتهى رصيد الحصص للاعب "${targetPlayer.name}" (${targetPlayer.attendedCount}/${subscription.totalSessions})، يرجى تجديد الاشتراك!`,
        400,
      ),
    );
  }

  targetPlayer.attendedCount += 1;
  subscription.attendanceLogs.push({
    playerId: targetPlayer._id,
    playerName: targetPlayer.name,
    dateString: todayStr,
    checkedInAt: now,
    method: method === "manual" ? "manual" : "qr",
    scannedBy: req.user.id,
    notes: String(notes || "").slice(0, 200),
  });

  if (
    subscription.trackingMode === "sessions" &&
    subscription.players.every(
      (p) => p.attendedCount >= subscription.totalSessions,
    )
  ) {
    subscription.status = "completed";
  }

  await subscription.save();

  emitAcademyUpdate(req, subscription.venue, {
    type: "attendance_marked",
    subscriptionId: subscription._id,
    playerName: targetPlayer.name,
  });

  res.status(200).json({
    status: "success",
    message: `تم تسجيل حضور "${targetPlayer.name}" بنجاح ✅`,
    data: {
      subscription,
      checkedInPlayer: targetPlayer,
      warningRemainingCash:
        subscription.remainingAmount > 0
          ? `تنبيه: متبقي على هذا الاشتراك ${subscription.remainingAmount} ج.م كاش في النادي`
          : null,
      warningSiblingCheck:
        subscription.siblingVerificationStatus === "pending_venue_check"
          ? "تنبيه: اشتراك بعرض الإخوات (يرجى التأكد من صلة القرابة وتأكيدها من النظام)"
          : null,
    },
  });
});

// تحصيل باقي الاشتراك كاش في النادي (في حالة نظام العربون أو فرق عرض الإخوات)
exports.collectRemainingCash = catchAsync(async (req, res, next) => {
  const subscription = await AcademySubscription.findById(
    req.params.subId,
  ).populate("venue");
  if (!subscription) return next(new AppError("الاشتراك غير موجود", 404));

  if (!isVenueAuthorized(req.user, subscription.venue)) {
    return next(new AppError("غير مصرح لك بتحصيل مدفوعات هذا النادي", 403));
  }

  if (subscription.remainingAmount <= 0) {
    return next(new AppError("هذا الاشتراك مدفوع بالكامل بالفعل", 400));
  }

  const amountToCollect =
    req.body.amount !== undefined
      ? Math.min(Number(req.body.amount), subscription.remainingAmount)
      : subscription.remainingAmount;

  if (!Number.isFinite(amountToCollect) || amountToCollect <= 0) {
    return next(new AppError("يرجى إدخال مبلغ صحيح للتحصيل", 400));
  }

  subscription.amountPaid = Number(
    (subscription.amountPaid + amountToCollect).toFixed(2),
  );
  subscription.remainingAmount = Number(
    Math.max(subscription.totalPrice - subscription.amountPaid, 0).toFixed(2),
  );
  await subscription.save();

  await AcademyPayment.create({
    subscription: subscription._id,
    academy: subscription.academy,
    venue: subscription.venue._id,
    paymentReference: `AC-REST-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    paymentCategory: "cash_remaining",
    method: "cash",
    baseAmount: amountToCollect,
    expectedAmount: amountToCollect,
    amountReceived: amountToCollect,
    platformCommission: 0,
    status: "verified",
    verificationMethod: "cash_manual",
    verifiedAt: new Date(),
    verifiedBy: req.user.id,
    verificationNotes:
      req.body.notes || "تحصيل باقي اشتراك الأكاديمية كاش في النادي",
  });

  emitAcademyUpdate(req, subscription.venue, {
    type: "remaining_collected",
    subscriptionId: subscription._id,
  });

  res.status(200).json({
    status: "success",
    message: `تم تحصيل ${amountToCollect} ج.م كاش وتوثيقها بنجاح`,
    data: { subscription },
  });
});

// قبول أو رفض عرض الإخوات بعد التحقق في النادي
exports.verifySiblingOffer = catchAsync(async (req, res, next) => {
  const { decision, note } = req.body;
  if (!["verified", "rejected"].includes(decision)) {
    return next(new AppError("القرار يجب أن يكون verified أو rejected", 400));
  }

  const subscription = await AcademySubscription.findById(
    req.params.subId,
  ).populate(["venue", "academy"]);

  if (!subscription) return next(new AppError("الاشتراك غير موجود", 404));
  if (!isVenueAuthorized(req.user, subscription.venue)) {
    return next(new AppError("غير مصرح لك بتعديل هذا الاشتراك", 403));
  }
  if (!subscription.isSiblingOffer) {
    return next(new AppError("هذا الاشتراك ليس بعرض الإخوات", 400));
  }

  if (decision === "verified") {
    subscription.siblingVerificationStatus = "verified";
    subscription.siblingVerificationNote = note || "تم التحقق من صلة القرابة";
  } else if (
    decision === "rejected" &&
    subscription.siblingVerificationStatus !== "rejected"
  ) {
    const diff = Number(subscription.siblingDiscountAmount || 0);
    subscription.siblingVerificationStatus = "rejected";
    subscription.siblingVerificationNote =
      note || "تم رفض عرض الإخوات وإضافة فرق السعر على المتبقي";
    subscription.totalPrice = subscription.originalPrice;
    subscription.remainingAmount = Number(
      (subscription.remainingAmount + diff).toFixed(2),
    );

    if (subscription.commissionType === "percentage") {
      subscription.platformCommission = Number(
        (
          (subscription.totalPrice * (subscription.commissionValue ?? 10)) /
          100
        ).toFixed(2),
      );
    }
  }

  await subscription.save();

  res.status(200).json({
    status: "success",
    message:
      decision === "verified"
        ? "تم تأكيد صلة القرابة واعتماد عرض الإخوات ✅"
        : "تم رفض عرض الإخوات وإضافة فرق الخصم على المبلغ المتبقي في النادي",
    data: { subscription },
  });
});

// تجديد اشتراك لشهر جديد (كاش من النادي أو عبر الأدمن) مع حفظ بيانات اللاعبين والمدرب
exports.renewSubscription = catchAsync(async (req, res, next) => {
  const oldSub = await AcademySubscription.findById(req.params.subId).populate([
    "academy",
    "venue",
  ]);
  if (!oldSub || !oldSub.academy) {
    return next(new AppError("الاشتراك أو الأكاديمية غير موجودة", 404));
  }

  if (!isVenueAuthorized(req.user, oldSub.venue)) {
    return next(new AppError("غير مصرح لك بتجديد هذا الاشتراك", 403));
  }

  const academy = oldSub.academy;
  const keepSiblingOffer =
    oldSub.isSiblingOffer &&
    oldSub.siblingVerificationStatus !== "rejected" &&
    academy.siblingOffer?.enabled;

  const pricing = calculateSubscriptionPricing(
    academy,
    oldSub.players.length,
    keepSiblingOffer,
  );

  const amountPaidNow =
    req.body.amountPaidNow !== undefined
      ? Math.min(
          Math.max(Number(req.body.amountPaidNow), 0),
          pricing.totalPrice,
        )
      : pricing.totalPrice;

  const remaining = Number((pricing.totalPrice - amountPaidNow).toFixed(2));
  const subStart = new Date();
  const subEnd = new Date(
    subStart.getTime() + academy.durationDays * 24 * 60 * 60 * 1000,
  );

  const newSub = await AcademySubscription.create({
    academy: academy._id,
    venue: oldSub.venue._id,
    user: oldSub.user,
    subscriptionSource: "manual",
    guardianName: oldSub.guardianName,
    guardianPhone: oldSub.guardianPhone,
    players: oldSub.players.map((p) => ({
      name: p.name,
      age: p.age,
      attendedCount: 0,
      assignedCoach: p.assignedCoach || null,
      coachNotes: p.coachNotes || "",
      level: p.level || "",
      position: p.position || "",
      kitSize: p.kitSize || "",
      kitDelivered: Boolean(p.kitDelivered),
      medicalNotes: p.medicalNotes || "",
    })),
    isSiblingOffer: Boolean(
      keepSiblingOffer && pricing.siblingDiscountAmount > 0,
    ),
    siblingDiscountAmount: pricing.siblingDiscountAmount,
    siblingProofImage: oldSub.siblingProofImage,
    siblingVerificationStatus: keepSiblingOffer
      ? oldSub.siblingVerificationStatus
      : "not_applicable",
    trackingMode: academy.trackingMode,
    durationDays: academy.durationDays,
    totalSessions: academy.sessionsPerMonth,
    startDate: subStart,
    endDate: subEnd,
    originalPrice: pricing.originalPrice,
    totalPrice: pricing.totalPrice,
    amountPaid: amountPaidNow,
    remainingAmount: remaining,
    platformCommission: pricing.platformCommission,
    commissionType: academy.commissionType,
    commissionValue: academy.commissionValue,
    paymentMode: remaining > 0 ? "deposit" : "full",
    paymentMethod: "cash",
    status: "active",
    notes: req.body.notes || "تجديد اشتراك شهر جديد",
  });

  newSub.qrCodeValue = `ACADEMY-SUB:${newSub._id}`;
  await newSub.save();

  if (amountPaidNow > 0) {
    await AcademyPayment.create({
      subscription: newSub._id,
      academy: academy._id,
      venue: oldSub.venue._id,
      paymentReference: `AC-RENEW-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      paymentCategory: "cash_initial",
      method: "cash",
      baseAmount: amountPaidNow,
      expectedAmount: amountPaidNow,
      amountReceived: amountPaidNow,
      platformCommission: pricing.platformCommission,
      status: "verified",
      verificationMethod: "cash_manual",
      verifiedAt: new Date(),
      verifiedBy: req.user.id,
      verificationNotes: "تجديد اشتراك أكاديمية (كاش)",
    });
  }

  emitAcademyUpdate(req, oldSub.venue, {
    type: "subscription_renewed",
    subscriptionId: newSub._id,
    venueId: oldSub.venue._id,
  });

  res.status(201).json({
    status: "success",
    message: "تم تجديد الاشتراك لشهر جديد بنجاح ✅",
    data: { subscription: newSub },
  });
});

// ============================================================================
// 4. إدارة مدربي الأكاديمية وماليات المالك (للمالك والموظف والأدمن)
// ============================================================================

// جلب مدربي النادي مع عدد اللاعبين المسندين لكل مدرب
exports.getVenueCoaches = catchAsync(async (req, res, next) => {
  const { venueId } = req.params;
  if (!mongoose.isValidObjectId(venueId)) {
    return next(new AppError("معرف النادي غير صالح", 400));
  }

  const venueDoc = await Venue.findById(venueId);
  if (!venueDoc) return next(new AppError("النادي غير موجود", 404));

  if (!isVenueAuthorized(req.user, venueDoc)) {
    return next(new AppError("غير مصرح لك بعرض مدربي هذا النادي", 403));
  }

  const [coaches, academies, activeSubs] = await Promise.all([
    AcademyCoach.find({ venue: venueId })
      .populate({ path: "academies", select: "name sportType" })
      .sort("-createdAt")
      .lean(),
    Academy.find({ venue: venueId }).select("name sportType").lean(),
    AcademySubscription.find({
      venue: venueId,
      status: "active",
    })
      .select("players.assignedCoach")
      .lean(),
  ]);

  const playersCountByCoach = {};
  activeSubs.forEach((sub) => {
    (sub.players || []).forEach((pl) => {
      if (pl.assignedCoach) {
        const key = pl.assignedCoach.toString();
        playersCountByCoach[key] = (playersCountByCoach[key] || 0) + 1;
      }
    });
  });

  const enrichedCoaches = coaches.map((c) => ({
    ...c,
    assignedPlayersCount: playersCountByCoach[c._id.toString()] || 0,
  }));

  res.status(200).json({
    status: "success",
    results: enrichedCoaches.length,
    data: {
      coaches: enrichedCoaches,
      academies,
    },
  });
});

// إضافة مدرب جديد للأكاديمية
exports.createCoach = catchAsync(async (req, res, next) => {
  const { venueId } = req.params;
  if (!mongoose.isValidObjectId(venueId)) {
    return next(new AppError("معرف النادي غير صالح", 400));
  }

  const venueDoc = await Venue.findById(venueId);
  if (!venueDoc) return next(new AppError("النادي غير موجود", 404));

  if (!isVenueAuthorized(req.user, venueDoc)) {
    return next(new AppError("غير مصرح لك بإضافة مدربين لهذا النادي", 403));
  }

  const { name, phone, specialty, academies, salaryType, salaryAmount, notes } =
    req.body;

  if (!name || !String(name).trim()) {
    return next(new AppError("يرجى إدخال اسم المدرب", 400));
  }
  const cleanPhone = String(phone || "").trim();
  if (!/^01[0125][0-9]{8}$/.test(cleanPhone)) {
    return next(
      new AppError(
        "يرجى إدخال رقم هاتف مصري صحيح للمدرب (11 رقم يبدأ بـ 01)",
        400,
      ),
    );
  }

  let validAcademies = [];
  if (Array.isArray(academies) && academies.length > 0) {
    const validIds = academies.filter((id) => mongoose.isValidObjectId(id));
    const found = await Academy.find({
      _id: { $in: validIds },
      venue: venueId,
    }).select("_id");
    validAcademies = found.map((a) => a._id);
  }

  const allowedSalaryTypes = ["monthly", "per_session", "percentage"];
  const finalSalaryType = allowedSalaryTypes.includes(salaryType)
    ? salaryType
    : "monthly";
  const finalSalaryAmount = Math.max(Number(salaryAmount || 0) || 0, 0);

  const coach = await AcademyCoach.create({
    venue: venueId,
    academies: validAcademies,
    name: String(name).trim(),
    phone: cleanPhone,
    specialty: String(specialty || "").trim(),
    salaryType: finalSalaryType,
    salaryAmount: finalSalaryAmount,
    notes: String(notes || "").trim(),
    createdBy: req.user.id,
  });

  await coach.populate({ path: "academies", select: "name sportType" });

  emitAcademyUpdate(req, venueDoc, {
    type: "coach_created",
    coachId: coach._id,
    venueId,
  });

  res.status(201).json({
    status: "success",
    message: "تم إضافة المدرب بنجاح ✅",
    data: { coach },
  });
});

// تعديل بيانات مدرب
exports.updateCoach = catchAsync(async (req, res, next) => {
  const { coachId } = req.params;
  if (!mongoose.isValidObjectId(coachId)) {
    return next(new AppError("معرف المدرب غير صالح", 400));
  }

  const coach = await AcademyCoach.findById(coachId).populate("venue");
  if (!coach) return next(new AppError("المدرب غير موجود", 404));

  if (!isVenueAuthorized(req.user, coach.venue)) {
    return next(new AppError("غير مصرح لك بتعديل هذا المدرب", 403));
  }

  const {
    name,
    phone,
    specialty,
    academies,
    salaryType,
    salaryAmount,
    isActive,
    notes,
  } = req.body;

  if (name !== undefined) {
    const cleanName = String(name).trim();
    if (!cleanName)
      return next(new AppError("اسم المدرب لا يمكن أن يكون فارغاً", 400));
    coach.name = cleanName;
  }

  if (phone !== undefined) {
    const cleanPhone = String(phone).trim();
    if (!/^01[0125][0-9]{8}$/.test(cleanPhone)) {
      return next(new AppError("يرجى إدخال رقم هاتف مصري صحيح للمدرب", 400));
    }
    coach.phone = cleanPhone;
  }

  if (specialty !== undefined) coach.specialty = String(specialty || "").trim();
  if (notes !== undefined) coach.notes = String(notes || "").trim();
  if (isActive !== undefined) coach.isActive = Boolean(isActive);

  if (salaryType !== undefined) {
    const allowedSalaryTypes = ["monthly", "per_session", "percentage"];
    if (!allowedSalaryTypes.includes(salaryType)) {
      return next(new AppError("نوع الراتب غير صالح", 400));
    }
    coach.salaryType = salaryType;
  }

  if (salaryAmount !== undefined) {
    const num = Number(salaryAmount);
    if (!Number.isFinite(num) || num < 0) {
      return next(new AppError("قيمة الراتب غير صالحة", 400));
    }
    coach.salaryAmount = num;
  }

  if (academies !== undefined && Array.isArray(academies)) {
    const validIds = academies.filter((id) => mongoose.isValidObjectId(id));
    const found = await Academy.find({
      _id: { $in: validIds },
      venue: idOf(coach.venue),
    }).select("_id");
    coach.academies = found.map((a) => a._id);
  }

  await coach.save();
  await coach.populate({ path: "academies", select: "name sportType" });

  emitAcademyUpdate(req, coach.venue, {
    type: "coach_updated",
    coachId: coach._id,
  });

  res.status(200).json({
    status: "success",
    message: "تم تحديث بيانات المدرب بنجاح ✅",
    data: { coach },
  });
});

// حذف مدرب وفك ارتباطه بأي لاعب مسند إليه
exports.deleteCoach = catchAsync(async (req, res, next) => {
  const { coachId } = req.params;
  if (!mongoose.isValidObjectId(coachId)) {
    return next(new AppError("معرف المدرب غير صالح", 400));
  }

  const coach = await AcademyCoach.findById(coachId).populate("venue");
  if (!coach) return next(new AppError("المدرب غير موجود", 404));

  if (!isVenueAuthorized(req.user, coach.venue)) {
    return next(new AppError("غير مصرح لك بحذف هذا المدرب", 403));
  }

  await AcademySubscription.updateMany(
    {
      venue: idOf(coach.venue),
      "players.assignedCoach": coach._id,
    },
    {
      $set: { "players.$[elem].assignedCoach": null },
    },
    {
      arrayFilters: [{ "elem.assignedCoach": coach._id }],
    },
  );

  await AcademyCoach.findByIdAndDelete(coach._id);

  emitAcademyUpdate(req, coach.venue, {
    type: "coach_deleted",
    coachId: coach._id,
  });

  res.status(200).json({
    status: "success",
    message: "تم حذف المدرب بنجاح",
    data: null,
  });
});

// ملخص ماليات الأكاديمية للمالك (دفعات مؤكدة فقط - منفصلة 100% عن الملاعب)
exports.getVenueAcademyFinances = catchAsync(async (req, res, next) => {
  const { venueId } = req.params;
  const { startDate, endDate, academy } = req.query;

  if (!mongoose.isValidObjectId(venueId)) {
    return next(new AppError("معرف النادي غير صالح", 400));
  }

  const venueDoc = await Venue.findById(venueId);
  if (!venueDoc) return next(new AppError("النادي غير موجود", 404));

  if (!isVenueAuthorized(req.user, venueDoc)) {
    return next(new AppError("غير مصرح لك بعرض ماليات هذا النادي", 403));
  }

  const paymentFilter = {
    venue: new mongoose.Types.ObjectId(venueId),
    status: "verified", // لا يرى المالك أي دفعة معلقة أو غير مؤكدة
  };

  const subFilter = {
    venue: new mongoose.Types.ObjectId(venueId),
    status: { $in: ["active", "completed", "expired"] },
  };

  if (academy && academy !== "all" && mongoose.isValidObjectId(academy)) {
    paymentFilter.academy = new mongoose.Types.ObjectId(academy);
    subFilter.academy = new mongoose.Types.ObjectId(academy);
  }

  if (startDate || endDate) {
    const start = startDate
      ? getCairoCalendarDayRange(startDate).startOfDay
      : new Date("2020-01-01");
    const end = endDate
      ? getCairoCalendarDayRange(endDate).endOfDay
      : new Date();
    paymentFilter.$or = [
      { verifiedAt: { $gte: start, $lte: end } },
      { verifiedAt: null, createdAt: { $gte: start, $lte: end } },
    ];
  }

  const [payments, confirmedSubs, venueAcademies] = await Promise.all([
    AcademyPayment.find(paymentFilter)
      .populate({
        path: "subscription",
        select:
          "guardianName guardianPhone players isSiblingOffer siblingDiscountAmount startDate endDate totalPrice amountPaid remainingAmount status",
      })
      .populate({ path: "academy", select: "name sportType" })
      .sort("-verifiedAt -createdAt")
      .lean(),
    AcademySubscription.find(subFilter)
      .select("remainingAmount status players academy")
      .lean(),
    Academy.find({ venue: venueId }).select("name sportType").lean(),
  ]);

  let totalOnline = 0;
  let totalCash = 0;
  let totalManualCash = 0;
  let totalRestCash = 0;
  let totalCommission = 0;
  let settledNetAmount = 0;
  let unsettledNetAmount = 0;

  const academyBreakdownMap = {};

  payments.forEach((p) => {
    const aId = p.academy?._id?.toString() || "unknown";
    const aName = p.academy?.name || "غير محدد";
    if (!academyBreakdownMap[aId]) {
      academyBreakdownMap[aId] = {
        academyId: aId,
        academyName: aName,
        totalOnline: 0,
        totalCash: 0,
        totalRevenue: 0,
        totalCommission: 0,
        netSettlement: 0,
        verifiedPaymentsCount: 0,
      };
    }

    const amount = Number(p.baseAmount || 0);
    const comm = Number(p.platformCommission || 0);

    if (p.method === "cash") {
      totalCash += amount;
      academyBreakdownMap[aId].totalCash += amount;
      if (p.paymentCategory === "cash_remaining") {
        totalRestCash += amount;
      } else {
        totalManualCash += amount;
      }
    } else {
      totalOnline += amount;
      academyBreakdownMap[aId].totalOnline += amount;
    }

    totalCommission += comm;
    academyBreakdownMap[aId].totalRevenue += amount;
    academyBreakdownMap[aId].totalCommission += comm;
    academyBreakdownMap[aId].verifiedPaymentsCount += 1;

    const paymentNet = (p.method === "cash" ? 0 : amount) - comm;
    if (p.isSettledWithVenue) {
      settledNetAmount += paymentNet;
    } else {
      unsettledNetAmount += paymentNet;
    }
  });

  const academiesBreakdown = Object.values(academyBreakdownMap).map((a) => ({
    ...a,
    totalOnline: Number(a.totalOnline.toFixed(2)),
    totalCash: Number(a.totalCash.toFixed(2)),
    totalRevenue: Number(a.totalRevenue.toFixed(2)),
    totalCommission: Number(a.totalCommission.toFixed(2)),
    netSettlement: Number((a.totalOnline - a.totalCommission).toFixed(2)),
  }));

  const totalRemainingInClub = confirmedSubs.reduce(
    (sum, s) => sum + Number(s.remainingAmount || 0),
    0,
  );
  const totalConfirmedPlayers = confirmedSubs.reduce(
    (sum, s) => sum + (s.players?.length || 0),
    0,
  );

  res.status(200).json({
    status: "success",
    data: {
      summary: {
        totalOverall: Number((totalOnline + totalCash).toFixed(2)),
        totalOnline: Number(totalOnline.toFixed(2)),
        totalCash: Number(totalCash.toFixed(2)),
        totalManualCash: Number(totalManualCash.toFixed(2)),
        totalRestCash: Number(totalRestCash.toFixed(2)),
        totalCommission: Number(totalCommission.toFixed(2)),
        netSettlement: Number((totalOnline - totalCommission).toFixed(2)),
        settledNetAmount: Number(settledNetAmount.toFixed(2)),
        unsettledNetAmount: Number(unsettledNetAmount.toFixed(2)),
        totalRemainingInClub: Number(totalRemainingInClub.toFixed(2)),
        verifiedPaymentsCount: payments.length,
        totalConfirmedPlayers,
      },
      academies: venueAcademies,
      academiesBreakdown,
      payments,
    },
  });
});

// ============================================================================
// 5. لوحة ماليات ومدفوعات الأكاديميات للأدمن (منفصلة 100% عن حجوزات الملاعب)
// ============================================================================

// تأكيد تحويل أونلاين للاشتراك وتفعيل الشهر تلقائياً
exports.verifyAcademyPayment = catchAsync(async (req, res, next) => {
  const payment = await AcademyPayment.findById(req.params.paymentId).populate({
    path: "subscription",
    populate: ["academy", "venue", "user"],
  });

  if (!payment) return next(new AppError("عملية الدفع غير موجودة", 404));
  if (payment.status === "verified") {
    return next(new AppError("هذه الدفعة مؤكدة بالفعل", 400));
  }

  payment.status = "verified";
  payment.amountReceived = payment.expectedAmount;
  payment.verificationMethod = "admin";
  payment.verifiedAt = new Date();
  payment.verifiedBy = req.user.id;
  payment.verificationNotes =
    req.body.notes || "تم تأكيد تحويل اشتراك الأكاديمية من الإدارة";
  await payment.save();

  if (payment.paymentAccount) {
    await PaymentAccount.findByIdAndUpdate(payment.paymentAccount, {
      lastTransferReceivedAt: new Date(),
      $inc: { totalMoneyCollected: payment.expectedAmount },
    });
  }

  const sub = payment.subscription;
  const now = new Date();
  sub.status = "active";
  sub.startDate = now;
  sub.endDate = new Date(
    now.getTime() + (sub.durationDays || 30) * 24 * 60 * 60 * 1000,
  );
  sub.amountPaid = Number((sub.amountPaid + payment.baseAmount).toFixed(2));
  sub.remainingAmount = Number(
    Math.max(sub.totalPrice - sub.amountPaid, 0).toFixed(2),
  );
  await sub.save();

  try {
    const io = req.app.get("io");
    if (sub.user) {
      const userId = idOf(sub.user);
      const notif = await Notification.create({
        recipient: userId,
        title: "تم تفعيل اشتراك الأكاديمية ✅",
        message: `تم تأكيد اشتراكك في ${sub.academy?.name} بنادي ${sub.venue?.name}. يمكنك الآن فتح تذكرة الـ QR من صفحة حجوزاتي.`,
        type: "booking",
        relatedId: sub._id,
      });
      if (io) {
        emitToUser(io, userId, `notification-${userId}`, notif);
        emitToUser(io, userId, `academy-subscription-confirmed-${userId}`, {
          subscriptionId: sub._id,
          paymentId: payment._id,
          academyName: sub.academy?.name,
          status: "active",
        });
      }
    }

    if (sub.venue?.owner) {
      const ownerId = idOf(sub.venue.owner);
      const ownerNotif = await Notification.create({
        recipient: ownerId,
        title: "مشترك جديد في الأكاديمية 🏅",
        message: `انضم ${sub.guardianName} (${sub.players.length} لاعب${sub.isSiblingOffer ? " - عرض إخوات" : ""}) إلى ${sub.academy?.name}.`,
        type: "booking",
        relatedId: sub._id,
      });
      emitAcademyUpdate(req, sub.venue, {
        type: "subscription_activated",
        subscriptionId: sub._id,
        venueId: sub.venue._id,
        notification: ownerNotif,
      });
    }
  } catch (err) {
    console.error("Academy verification notification error:", err);
  }

  res.status(200).json({
    status: "success",
    message: "تم تأكيد الدفع وتفعيل اشتراك الأكاديمية بنجاح ✅",
    data: { payment, subscription: sub },
  });
});

// لوحة الماليات الشاملة والمنفصلة للأكاديميات (للأدمن فقط)
exports.getAdminAcademyFinances = catchAsync(async (req, res, next) => {
  const { startDate, endDate, venue, status } = req.query;

  const filter = {};
  if (venue && venue !== "all" && mongoose.isValidObjectId(venue)) {
    filter.venue = new mongoose.Types.ObjectId(venue);
  }
  if (status && status !== "all") {
    filter.status = status;
  }

  if (startDate || endDate) {
    const start = startDate
      ? getCairoCalendarDayRange(startDate).startOfDay
      : new Date("2020-01-01");
    const end = endDate
      ? getCairoCalendarDayRange(endDate).endOfDay
      : new Date();
    filter.$or = [
      { verifiedAt: { $gte: start, $lte: end } },
      { verifiedAt: null, createdAt: { $gte: start, $lte: end } },
    ];
  }

  const [payments, subscriptions] = await Promise.all([
    AcademyPayment.find(filter)
      .populate({
        path: "subscription",
        select:
          "guardianName guardianPhone players isSiblingOffer siblingDiscountAmount siblingVerificationStatus siblingProofImage startDate endDate totalPrice amountPaid remainingAmount trackingMode totalSessions status notes",
      })
      .populate({
        path: "academy",
        select: "name sportType commissionType commissionValue",
      })
      .populate({ path: "venue", select: "name" })
      .sort("-createdAt")
      .lean(),
    AcademySubscription.find(
      venue && venue !== "all" && mongoose.isValidObjectId(venue)
        ? { venue }
        : {},
    )
      .populate({ path: "academy", select: "name sportType" })
      .populate({ path: "venue", select: "name" })
      .sort("-createdAt")
      .lean(),
  ]);

  let totalOnline = 0;
  let totalCash = 0;
  let totalCommission = 0;
  let pendingOnlineCount = 0;
  let unsettledNetAmount = 0;

  const venueBreakdownMap = {};

  payments.forEach((p) => {
    if (p.status === "pending" || p.status === "pending_verification") {
      pendingOnlineCount += 1;
      return;
    }
    if (p.status !== "verified") return;

    const vId = p.venue?._id?.toString() || "unknown";
    const vName = p.venue?.name || "غير محدد";
    if (!venueBreakdownMap[vId]) {
      venueBreakdownMap[vId] = {
        venueId: vId,
        venueName: vName,
        totalOnline: 0,
        totalCash: 0,
        totalRevenue: 0,
        totalCommission: 0,
        netSettlement: 0,
        verifiedPaymentsCount: 0,
      };
    }

    const amount = Number(p.baseAmount || 0);
    const comm = Number(p.platformCommission || 0);

    if (p.method === "cash") {
      totalCash += amount;
      venueBreakdownMap[vId].totalCash += amount;
    } else {
      totalOnline += amount;
      venueBreakdownMap[vId].totalOnline += amount;
    }

    totalCommission += comm;
    venueBreakdownMap[vId].totalRevenue += amount;
    venueBreakdownMap[vId].totalCommission += comm;
    venueBreakdownMap[vId].verifiedPaymentsCount += 1;

    if (!p.isSettledWithVenue) {
      unsettledNetAmount += (p.method === "cash" ? 0 : amount) - comm;
    }
  });

  const venuesBreakdown = Object.values(venueBreakdownMap).map((v) => ({
    ...v,
    totalOnline: Number(v.totalOnline.toFixed(2)),
    totalCash: Number(v.totalCash.toFixed(2)),
    totalRevenue: Number(v.totalRevenue.toFixed(2)),
    totalCommission: Number(v.totalCommission.toFixed(2)),
    netSettlement: Number((v.totalOnline - v.totalCommission).toFixed(2)),
  }));

  const siblingOfferSubscriptionsCount = subscriptions.filter(
    (s) => s.isSiblingOffer,
  ).length;
  const activeSubscriptionsCount = subscriptions.filter(
    (s) => s.status === "active",
  ).length;

  res.status(200).json({
    status: "success",
    data: {
      summary: {
        totalOverall: Number((totalOnline + totalCash).toFixed(2)),
        totalOnline: Number(totalOnline.toFixed(2)),
        totalCash: Number(totalCash.toFixed(2)),
        totalCommission: Number(totalCommission.toFixed(2)),
        netSettlement: Number((totalOnline - totalCommission).toFixed(2)),
        unsettledNetAmount: Number(unsettledNetAmount.toFixed(2)),
        pendingOnlineCount,
        activeSubscriptionsCount,
        siblingOfferSubscriptionsCount,
      },
      venuesBreakdown,
      payments,
      subscriptions,
    },
  });
});

// تصفية دفعة أكاديمية مع النادي (منفصلة عن تصفية الملاعب)
exports.toggleAcademyPaymentSettlement = catchAsync(async (req, res, next) => {
  const payment = await AcademyPayment.findById(req.params.paymentId);
  if (!payment) return next(new AppError("عملية الدفع غير موجودة", 404));

  const nextState =
    req.body.isSettled !== undefined
      ? Boolean(req.body.isSettled)
      : !payment.isSettledWithVenue;

  payment.isSettledWithVenue = nextState;
  payment.settledAt = nextState ? new Date() : null;
  payment.settledBy = nextState ? req.user.id : null;
  await payment.save();

  res.status(200).json({
    status: "success",
    message: nextState
      ? "تم تأكيد تصفية دفعة الأكاديمية مع النادي"
      : "تم إلغاء تصفية الدفعة",
    data: { payment },
  });
});

// فحص حالة دفعة اشتراك الأكاديمية (للتحديث التلقائي في شاشة الدفع)
exports.getAcademyPaymentStatus = catchAsync(async (req, res, next) => {
  const payment = await AcademyPayment.findById(req.params.paymentId).populate(
    "subscription",
    "user status",
  );
  if (!payment) return next(new AppError("عملية الدفع غير موجودة", 404));

  if (
    req.user.role === "customer" &&
    idOf(payment.subscription?.user) !== req.user.id
  ) {
    return next(new AppError("ليس لديك صلاحية", 403));
  }

  res.status(200).json({
    status: "success",
    data: {
      payment: {
        status: payment.status,
        subscriptionStatus: payment.subscription?.status,
        amount: payment.expectedAmount,
        expiresAt: payment.expiresAt,
      },
    },
  });
});
