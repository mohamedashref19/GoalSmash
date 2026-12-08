const express = require("express");
const academyController = require("../controllers/academyController");
const authController = require("../controllers/authControllers");

const router = express.Router();

// 1. مسارات عامة للعملاء لاستعراض الأكاديميات
router.get("/", academyController.getAllAcademies);

// حماية جميع المسارات التالية بتسجيل الدخول
router.use(authController.protect);

// 2. مسارات العميل (اشتراكاتي + رفع إثبات الدفع + فحص الحالة)
router.get("/my-subscriptions", academyController.getMyAcademySubscriptions);
router.patch(
  "/payments/:paymentId/proof",
  academyController.uploadAcademyPaymentProof,
  academyController.submitAcademyPaymentProof,
);
router.get(
  "/payments/:paymentId/status",
  academyController.getAcademyPaymentStatus,
);

// 3. مسارات الإدارة العليا (الأدمن فقط)
router.get(
  "/admin/all",
  authController.restrictTo("admin"),
  academyController.getAllAcademiesForAdmin,
);
router.get(
  "/admin/finance",
  authController.restrictTo("admin"),
  academyController.getAdminAcademyFinances,
);
router.patch(
  "/admin/payments/:paymentId/verify",
  authController.restrictTo("admin"),
  academyController.verifyAcademyPayment,
);
router.patch(
  "/admin/payments/:paymentId/settle",
  authController.restrictTo("admin"),
  academyController.toggleAcademyPaymentSettlement,
);

router.post(
  "/",
  authController.restrictTo("admin"),
  academyController.uploadAcademyImage,
  academyController.createAcademy,
);

// 4. مسارات المالك والموظف والأدمن (المشتركين، اللاعيبة، المدربين، الماليات، الحضور، الكاش، التجديد)
router.get(
  "/venue/:venueId/subscriptions",
  authController.restrictTo("admin", "owner", "employee"),
  academyController.getVenueAcademySubscriptions,
);
router.get(
  "/venue/:venueId/finance",
  authController.restrictTo("admin", "owner", "employee"),
  academyController.getVenueAcademyFinances,
);
router.get(
  "/venue/:venueId/coaches",
  authController.restrictTo("admin", "owner", "employee"),
  academyController.getVenueCoaches,
);
router.post(
  "/venue/:venueId/coaches",
  authController.restrictTo("admin", "owner", "employee"),
  academyController.createCoach,
);
router.patch(
  "/coaches/:coachId",
  authController.restrictTo("admin", "owner", "employee"),
  academyController.updateCoach,
);
router.delete(
  "/coaches/:coachId",
  authController.restrictTo("admin", "owner", "employee"),
  academyController.deleteCoach,
);
router.patch(
  "/subscriptions/:subId/players/:playerId",
  authController.restrictTo("admin", "owner", "employee"),
  academyController.updatePlayerDetails,
);
router.post(
  "/attendance/scan",
  authController.restrictTo("admin", "owner", "employee"),
  academyController.scanOrMarkAttendance,
);
router.patch(
  "/subscriptions/:subId/collect-remaining",
  authController.restrictTo("admin", "owner", "employee"),
  academyController.collectRemainingCash,
);
router.patch(
  "/subscriptions/:subId/verify-sibling",
  authController.restrictTo("admin", "owner", "employee"),
  academyController.verifySiblingOffer,
);
router.post(
  "/subscriptions/:subId/renew",
  authController.restrictTo("admin", "owner", "employee"),
  academyController.renewSubscription,
);

// 5. مسارات مرتبطة بمعرف الأكاديمية (:id)
router.get("/:id", academyController.getAcademyById);
router.post(
  "/:id/subscribe",
  authController.restrictTo("customer", "admin"),
  academyController.uploadSiblingProof,
  academyController.subscribeToAcademy,
);
router.post(
  "/:id/manual-subscribe",
  authController.restrictTo("admin", "owner", "employee"),
  academyController.createManualSubscription,
);
router.patch(
  "/:id",
  authController.restrictTo("admin"),
  academyController.uploadAcademyImage,
  academyController.updateAcademy,
);
router.delete(
  "/:id",
  authController.restrictTo("admin"),
  academyController.deleteAcademy,
);

module.exports = router;
