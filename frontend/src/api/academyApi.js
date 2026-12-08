import apiClient from "./axiosConfig";

const getErrorMessage = (error, fallback) => error?.response?.data?.message || fallback;

// --- 1. عام / العميل ---
export const fetchPublicAcademies = async (params = {}) => {
  try {
    const res = await apiClient.get("/academies", { params });
    return res.data.data.academies;
  } catch (error) {
    throw getErrorMessage(error, "فشل جلب قائمة الأكاديميات");
  }
};

export const fetchAcademyById = async (id) => {
  try {
    const res = await apiClient.get(`/academies/${id}`);
    return res.data.data.academy;
  } catch (error) {
    throw getErrorMessage(error, "فشل جلب بيانات الأكاديمية");
  }
};

export const subscribeToAcademy = async (academyId, formData) => {
  try {
    const res = await apiClient.post(`/academies/${academyId}/subscribe`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل إنشاء طلب الاشتراك");
  }
};

export const submitAcademyPaymentProof = async (
  paymentId,
  file,
  manualTransactionId,
  senderPhone,
) => {
  try {
    const formData = new FormData();
    if (file) formData.append("proofImage", file);
    if (manualTransactionId) formData.append("manualTransactionId", manualTransactionId);
    if (senderPhone) formData.append("senderPhone", senderPhone);

    const res = await apiClient.patch(`/academies/payments/${paymentId}/proof`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل رفع إثبات التحويل");
  }
};

export const fetchAcademyPaymentStatus = async (paymentId) => {
  try {
    const res = await apiClient.get(`/academies/payments/${paymentId}/status`);
    return res.data.data.payment;
  } catch (error) {
    throw getErrorMessage(error, "فشل فحص حالة الدفع");
  }
};

export const fetchMyAcademySubscriptions = async () => {
  try {
    const res = await apiClient.get("/academies/my-subscriptions");
    return res.data.data.subscriptions;
  } catch (error) {
    throw getErrorMessage(error, "فشل جلب اشتراكات الأكاديميات");
  }
};

// --- 2. إدارة الأكاديميات (أدمن فقط) ---
export const fetchAdminAcademies = async () => {
  try {
    const res = await apiClient.get("/academies/admin/all");
    return res.data.data.academies;
  } catch (error) {
    throw getErrorMessage(error, "فشل جلب الأكاديميات للإدارة");
  }
};

export const createAcademyByAdmin = async (formData) => {
  try {
    const res = await apiClient.post("/academies", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل إنشاء الأكاديمية");
  }
};

export const updateAcademyByAdmin = async (id, formData) => {
  try {
    const res = await apiClient.patch(`/academies/${id}`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل تحديث بيانات الأكاديمية");
  }
};

export const deleteAcademyByAdmin = async (id) => {
  try {
    const res = await apiClient.delete(`/academies/${id}`);
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل حذف الأكاديمية");
  }
};

// --- 3. ماليات الأكاديميات المنفصلة (أدمن فقط) ---
export const fetchAdminAcademyFinances = async (params = {}) => {
  try {
    const res = await apiClient.get("/academies/admin/finance", { params });
    return res.data.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل جلب ماليات الأكاديميات");
  }
};

export const verifyAcademyPaymentByAdmin = async (paymentId, notes = "") => {
  try {
    const res = await apiClient.patch(`/academies/admin/payments/${paymentId}/verify`, {
      notes,
    });
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل تأكيد دفعة الأكاديمية");
  }
};

export const toggleAcademyPaymentSettlement = async (paymentId, isSettled) => {
  try {
    const res = await apiClient.patch(`/academies/admin/payments/${paymentId}/settle`, {
      isSettled,
    });
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل تحديث حالة التصفية");
  }
};

// --- 4. المالك / الموظف / الأدمن (متابعة المشتركين، اللاعيبة، المدربين، والماليات) ---
export const fetchVenueAcademySubscriptions = async (venueId, params = {}) => {
  try {
    const res = await apiClient.get(`/academies/venue/${venueId}/subscriptions`, { params });
    return res.data.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل جلب مشتركي الأكاديمية");
  }
};

export const fetchVenueAcademyFinances = async (venueId, params = {}) => {
  try {
    const res = await apiClient.get(`/academies/venue/${venueId}/finance`, { params });
    return res.data.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل جلب ماليات الأكاديمية");
  }
};

export const fetchVenueCoaches = async (venueId) => {
  try {
    const res = await apiClient.get(`/academies/venue/${venueId}/coaches`);
    return res.data.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل جلب قائمة المدربين");
  }
};

export const createAcademyCoach = async (venueId, payload) => {
  try {
    const res = await apiClient.post(`/academies/venue/${venueId}/coaches`, payload);
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل إضافة المدرب");
  }
};

export const updateAcademyCoach = async (coachId, payload) => {
  try {
    const res = await apiClient.patch(`/academies/coaches/${coachId}`, payload);
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل تحديث بيانات المدرب");
  }
};

export const deleteAcademyCoach = async (coachId) => {
  try {
    const res = await apiClient.delete(`/academies/coaches/${coachId}`);
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل حذف المدرب");
  }
};

export const updateAcademyPlayerDetails = async (subId, playerId, payload) => {
  try {
    const res = await apiClient.patch(
      `/academies/subscriptions/${subId}/players/${playerId}`,
      payload,
    );
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل تحديث بيانات اللاعب");
  }
};

export const createManualAcademySubscription = async (academyId, payload) => {
  try {
    const res = await apiClient.post(`/academies/${academyId}/manual-subscribe`, payload);
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل تسجيل المشترك يدوياً");
  }
};

export const scanAcademyAttendance = async (payload) => {
  try {
    const res = await apiClient.post("/academies/attendance/scan", payload);
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل تسجيل الحضور");
  }
};

export const collectAcademyRemainingCash = async (subId, payload = {}) => {
  try {
    const res = await apiClient.patch(
      `/academies/subscriptions/${subId}/collect-remaining`,
      payload,
    );
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل تحصيل المبلغ المتبقي");
  }
};

export const verifyAcademySiblingOffer = async (subId, decision, note = "") => {
  try {
    const res = await apiClient.patch(`/academies/subscriptions/${subId}/verify-sibling`, {
      decision,
      note,
    });
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل تحديث حالة عرض الإخوات");
  }
};

export const renewAcademySubscription = async (subId, payload = {}) => {
  try {
    const res = await apiClient.post(`/academies/subscriptions/${subId}/renew`, payload);
    return res.data;
  } catch (error) {
    throw getErrorMessage(error, "فشل تجديد الاشتراك");
  }
};
