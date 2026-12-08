import React, { useEffect, useState } from "react";
import {
  Medal,
  Plus,
  Edit2,
  Trash2,
  Users,
  CheckCircle2,
  XCircle,
  Loader2,
  Upload,
  Save,
  X,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { AdminSetupState } from "./useAdminSetup";
import type { Academy } from "./types";
// @ts-expect-error: API lacks TypeScript definitions
import { BACKEND_URL } from "@/api/axiosConfig";
import {
  fetchAdminAcademies,
  createAcademyByAdmin,
  updateAcademyByAdmin,
  deleteAcademyByAdmin,
  // @ts-expect-error: API lacks TypeScript definitions
} from "@/api/academyApi";

const MAX_ACADEMY_IMAGES = 8;

const SPORT_OPTIONS = [
  { value: "football", label: "كرة قدم" },
  { value: "padel", label: "بادل" },
  { value: "swimming", label: "سباحة" },
  { value: "basketball", label: "كرة سلة" },
  { value: "tennis", label: "تنس" },
  { value: "fitness", label: "لياقة بدنية" },
  { value: "other", label: "رياضة أخرى" },
];

const DAYS_OF_WEEK = [
  { id: 6, label: "السبت" },
  { id: 0, label: "الأحد" },
  { id: 1, label: "الاثنين" },
  { id: 2, label: "الثلاثاء" },
  { id: 3, label: "الأربعاء" },
  { id: 4, label: "الخميس" },
  { id: 5, label: "الجمعة" },
];

interface NewImagePreview {
  file: File;
  previewUrl: string;
}

const buildAgeGroupLabel = (minStr: string, maxStr: string) => {
  const minVal = minStr.trim();
  const maxVal = maxStr.trim();
  if (minVal && maxVal) {
    return minVal === maxVal ? `عمر ${minVal} سنة` : `من ${minVal} إلى ${maxVal} سنة`;
  }
  if (minVal) return `${minVal} سنة فأكثر`;
  if (maxVal) return `حتى ${maxVal} سنة`;
  return "جميع الأعمار";
};

const getInitialForm = () => ({
  name: "",
  venue: "",
  sportType: "football",
  minAge: "6",
  maxAge: "16",
  ageGroup: "من 6 إلى 16 سنة",
  scheduleText: "",
  description: "",
  trainingDays: [6, 1, 3] as number[],
  monthlyPrice: "",
  paymentMode: "full" as "full" | "deposit",
  depositType: "percentage" as "percentage" | "fixed",
  depositValue: "50",
  commissionType: "percentage" as "percentage" | "fixed",
  commissionValue: "10",
  trackingMode: "days" as "days" | "sessions",
  durationDays: "30",
  sessionsPerMonth: "8",
  siblingEnabled: false,
  twoSiblingsPrice: "",
  extraSiblingPrice: "",
  requireProofImage: false,
});

export function AcademiesTab({ s }: { s: AdminSetupState }) {
  const { venuesList, loadVenues, confirm } = s;

  const [academies, setAcademies] = useState<Academy[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState(getInitialForm());
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [newImages, setNewImages] = useState<NewImagePreview[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);

  const loadAcademies = async () => {
    setLoadingList(true);
    try {
      const data = await fetchAdminAcademies();
      setAcademies(data || []);
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (venuesList.length === 0) {
      loadVenues();
    }
    loadAcademies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearNewImagePreviews = (items: NewImagePreview[]) => {
    items.forEach((item) => URL.revokeObjectURL(item.previewUrl));
  };

  const toggleDay = (dayId: number) => {
    setForm((prev) => ({
      ...prev,
      trainingDays: prev.trainingDays.includes(dayId)
        ? prev.trainingDays.filter((d) => d !== dayId)
        : [...prev.trainingDays, dayId],
    }));
  };

  const resetForm = () => {
    setForm(getInitialForm());
    clearNewImagePreviews(newImages);
    setNewImages([]);
    setExistingImages([]);
    setEditingId(null);
  };

  const handleAgeBoundChange = (field: "minAge" | "maxAge", value: string) => {
    setForm((prev) => {
      const nextMin = field === "minAge" ? value : prev.minAge;
      const nextMax = field === "maxAge" ? value : prev.maxAge;
      return {
        ...prev,
        [field]: value,
        ageGroup: buildAgeGroupLabel(nextMin, nextMax),
      };
    });
  };

  const handleImagesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0) return;

    const currentTotal = existingImages.length + newImages.length;
    const remainingSlots = MAX_ACADEMY_IMAGES - currentTotal;

    if (remainingSlots <= 0) {
      toast.error(`الحد الأقصى لصور الأكاديمية هو ${MAX_ACADEMY_IMAGES} صور`);
      e.target.value = "";
      return;
    }

    const accepted = picked.slice(0, remainingSlots);
    if (picked.length > remainingSlots) {
      toast.info(`تمت إضافة ${accepted.length} صور فقط للوصول للحد الأقصى (${MAX_ACADEMY_IMAGES})`);
    }

    const previews: NewImagePreview[] = accepted.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setNewImages((prev) => [...prev, ...previews]);
    e.target.value = "";
  };

  const removeExistingImage = (idx: number) => {
    setExistingImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const makeExistingCover = (idx: number) => {
    setExistingImages((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      return [target, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const removeNewImage = (idx: number) => {
    setNewImages((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const makeNewCover = (idx: number) => {
    setNewImages((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      return [target, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const handleEdit = (ac: Academy) => {
    setEditingId(ac._id);
    clearNewImagePreviews(newImages);
    setNewImages([]);

    const currentImgs =
      Array.isArray(ac.images) && ac.images.length > 0 ? ac.images : ac.image ? [ac.image] : [];
    setExistingImages(currentImgs);

    setForm({
      name: ac.name || "",
      venue: ac.venue?._id || "",
      sportType: ac.sportType || "football",
      minAge: ac.minAge !== undefined && ac.minAge !== null ? String(ac.minAge) : "",
      maxAge: ac.maxAge !== undefined && ac.maxAge !== null ? String(ac.maxAge) : "",
      ageGroup: ac.ageGroup || "",
      scheduleText: ac.scheduleText || "",
      description: ac.description || "",
      trainingDays: ac.trainingDays || [],
      monthlyPrice: String(ac.monthlyPrice || ""),
      paymentMode: ac.paymentMode || "full",
      depositType: ac.depositType || "percentage",
      depositValue: String(ac.depositValue ?? 50),
      commissionType: ac.commissionType || "percentage",
      commissionValue: String(ac.commissionValue ?? 10),
      trackingMode: ac.trackingMode || "days",
      durationDays: String(ac.durationDays ?? 30),
      sessionsPerMonth: String(ac.sessionsPerMonth ?? 8),
      siblingEnabled: Boolean(ac.siblingOffer?.enabled),
      twoSiblingsPrice: ac.siblingOffer?.twoSiblingsPrice
        ? String(ac.siblingOffer.twoSiblingsPrice)
        : "",
      extraSiblingPrice: ac.siblingOffer?.extraSiblingPrice
        ? String(ac.siblingOffer.extraSiblingPrice)
        : "",
      requireProofImage: Boolean(ac.siblingOffer?.requireProofImage),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.venue || !form.monthlyPrice) {
      toast.error("يرجى إدخال اسم الأكاديمية، النادي، وسعر الاشتراك الشهري");
      return;
    }

    const minNum = form.minAge.trim() !== "" ? Number(form.minAge) : null;
    const maxNum = form.maxAge.trim() !== "" ? Number(form.maxAge) : null;
    if (minNum !== null && maxNum !== null && minNum > maxNum) {
      toast.error("الحد الأدنى للعمر لا يمكن أن يكون أكبر من الحد الأقصى");
      return;
    }

    const monthlyNum = Number(form.monthlyPrice);
    if (form.siblingEnabled) {
      const twoPrice = Number(form.twoSiblingsPrice);
      if (!twoPrice || twoPrice <= 0 || twoPrice >= monthlyNum * 2) {
        toast.error(
          `سعر الأخين في عرض الإخوات يجب أن يكون أقل من ${monthlyNum * 2} ج.م وأكبر من صفر`,
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("name", form.name.trim());
      fd.append("venue", form.venue);
      fd.append("sportType", form.sportType);
      fd.append("minAge", form.minAge.trim());
      fd.append("maxAge", form.maxAge.trim());
      fd.append("ageGroup", form.ageGroup.trim() || buildAgeGroupLabel(form.minAge, form.maxAge));
      fd.append("scheduleText", form.scheduleText.trim());
      fd.append("description", form.description.trim());
      fd.append("trainingDays", JSON.stringify(form.trainingDays));
      fd.append("monthlyPrice", String(monthlyNum));
      fd.append("paymentMode", form.paymentMode);
      fd.append("depositType", form.depositType);
      fd.append("depositValue", String(form.depositValue || 0));
      fd.append("commissionType", form.commissionType);
      fd.append("commissionValue", String(form.commissionValue || 0));
      fd.append("trackingMode", form.trackingMode);
      fd.append("durationDays", String(form.durationDays || 30));
      fd.append("sessionsPerMonth", String(form.sessionsPerMonth || 8));
      fd.append(
        "siblingOffer",
        JSON.stringify({
          enabled: form.siblingEnabled,
          twoSiblingsPrice: form.siblingEnabled ? Number(form.twoSiblingsPrice || 0) : 0,
          extraSiblingPrice: form.siblingEnabled ? Number(form.extraSiblingPrice || 0) : 0,
          requireProofImage: form.siblingEnabled ? form.requireProofImage : false,
        }),
      );

      if (editingId) {
        fd.append("existingImages", JSON.stringify(existingImages));
      }
      newImages.forEach((item) => {
        fd.append("images", item.file);
      });

      if (editingId) {
        await updateAcademyByAdmin(editingId, fd);
        toast.success("تم تحديث بيانات الأكاديمية بنجاح");
      } else {
        await createAcademyByAdmin(fd);
        toast.success("تم إنشاء الأكاديمية بنجاح");
      }

      resetForm();
      loadAcademies();
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (ac: Academy) => {
    try {
      const fd = new FormData();
      fd.append("isActive", String(!ac.isActive));
      await updateAcademyByAdmin(ac._id, fd);
      toast.success(ac.isActive ? "تم إيقاف الأكاديمية مؤقتاً" : "تم تفعيل الأكاديمية");
      loadAcademies();
    } catch (err: unknown) {
      toast.error(err as string);
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await confirm("هل أنت متأكد من حذف هذه الأكاديمية نهائياً؟");
    if (!ok) return;
    try {
      await deleteAcademyByAdmin(id);
      toast.success("تم حذف الأكاديمية بنجاح");
      loadAcademies();
    } catch (err: unknown) {
      toast.error(err as string);
    }
  };

  const totalImagesSelected = existingImages.length + newImages.length;

  return (
    <div className="space-y-8">
      {/* فورم إضافة / تعديل أكاديمية */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-border bg-muted/20 p-4 sm:p-6 space-y-6"
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="font-display text-lg font-extrabold flex items-center gap-2 text-primary">
            <Medal className="size-5" />
            {editingId ? "تعديل بيانات الأكاديمية" : "إضافة أكاديمية جديدة"}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="flex items-center gap-1 rounded-xl bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive"
            >
              <X className="size-4" /> إلغاء التعديل
            </button>
          )}
        </div>

        {/* البيانات الأساسية */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground">اسم الأكاديمية *</label>
            <input
              type="text"
              required
              placeholder="مثال: أكاديمية شباب الحضرة لكرة القدم"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-bold outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground">النادي التابع لها *</label>
            <select
              required
              value={form.venue}
              onChange={(e) => setForm({ ...form, venue: e.target.value })}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-bold outline-none focus:border-primary"
            >
              <option value="">-- اختر النادي --</option>
              {venuesList.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.name} {v.address?.area ? `(${v.address.area})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground">نوع الرياضة</label>
            <select
              value={form.sportType}
              onChange={(e) => setForm({ ...form, sportType: e.target.value })}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-bold outline-none focus:border-primary"
            >
              {SPORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground">
              النطاق العمري المسموح (اتركه فارغاً لجميع الأعمار)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="3"
                max="80"
                placeholder="من عمر (مثلاً 6)"
                value={form.minAge}
                onChange={(e) => handleAgeBoundChange("minAge", e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-bold outline-none focus:border-primary"
              />
              <input
                type="number"
                min="3"
                max="80"
                placeholder="إلى عمر (مثلاً 16)"
                value={form.maxAge}
                onChange={(e) => handleAgeBoundChange("maxAge", e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-bold outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground">
              وصف الفئة العمرية للعرض
            </label>
            <input
              type="text"
              placeholder="مثال: من 6 إلى 16 سنة"
              value={form.ageGroup}
              onChange={(e) => setForm({ ...form, ageGroup: e.target.value })}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-bold outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground">
              سعر الاشتراك الشهري (ج.م) *
            </label>
            <input
              type="number"
              min="1"
              required
              placeholder="مثال: 250"
              value={form.monthlyPrice}
              onChange={(e) => setForm({ ...form, monthlyPrice: e.target.value })}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-bold outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-1.5 md:col-span-2 lg:col-span-3">
            <label className="text-xs font-bold text-muted-foreground">
              مواعيد التمرين (نص واضح)
            </label>
            <input
              type="text"
              placeholder="مثال: السبت والاثنين والأربعاء - 5:00 م"
              value={form.scheduleText}
              onChange={(e) => setForm({ ...form, scheduleText: e.target.value })}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-bold outline-none focus:border-primary"
            />
          </div>
        </div>

        {/* أيام التمرين */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-muted-foreground block">
            أيام التمرين الأسبوعية
          </label>
          <div className="flex flex-wrap gap-2">
            {DAYS_OF_WEEK.map((day) => {
              const active = form.trainingDays.includes(day.id);
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => toggleDay(day.id)}
                  className={cn(
                    "rounded-xl px-3 py-1.5 text-xs font-bold border transition",
                    active
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:border-primary/40",
                  )}
                >
                  {day.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* إعدادات الدفع + العمولة + نظام الاشتراك */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2 border-t border-border">
          {/* 1. طريقة الدفع */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <h4 className="text-xs font-extrabold text-primary">1. نظام دفع الاشتراك</h4>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm({ ...form, paymentMode: "full" })}
                className={cn(
                  "rounded-xl py-2 px-2 text-xs font-bold border transition",
                  form.paymentMode === "full"
                    ? "bg-primary text-white border-primary"
                    : "bg-muted/50 text-muted-foreground border-border",
                )}
              >
                كامل أونلاين (افتراضي)
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, paymentMode: "deposit" })}
                className={cn(
                  "rounded-xl py-2 px-2 text-xs font-bold border transition",
                  form.paymentMode === "deposit"
                    ? "bg-primary text-white border-primary"
                    : "bg-muted/50 text-muted-foreground border-border",
                )}
              >
                عربون + باقي بالنادي
              </button>
            </div>
            {form.paymentMode === "deposit" && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <select
                  value={form.depositType}
                  onChange={(e) =>
                    setForm({ ...form, depositType: e.target.value as "percentage" | "fixed" })
                  }
                  className="rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold"
                >
                  <option value="percentage">نسبة (%)</option>
                  <option value="fixed">مبلغ ثابت (ج.م)</option>
                </select>
                <input
                  type="number"
                  min="1"
                  value={form.depositValue}
                  onChange={(e) => setForm({ ...form, depositValue: e.target.value })}
                  placeholder={form.depositType === "percentage" ? "50%" : "100 ج.م"}
                  className="rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold"
                />
              </div>
            )}
          </div>

          {/* 2. عمولة المنصة */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <h4 className="text-xs font-extrabold text-warning">2. عمولة المنصة (منفصلة)</h4>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setForm({ ...form, commissionType: "percentage", commissionValue: "10" })
                }
                className={cn(
                  "rounded-xl py-2 px-2 text-xs font-bold border transition",
                  form.commissionType === "percentage"
                    ? "bg-warning text-white border-warning"
                    : "bg-muted/50 text-muted-foreground border-border",
                )}
              >
                نسبة % (افتراضي 10%)
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, commissionType: "fixed", commissionValue: "30" })}
                className={cn(
                  "rounded-xl py-2 px-2 text-xs font-bold border transition",
                  form.commissionType === "fixed"
                    ? "bg-warning text-white border-warning"
                    : "bg-muted/50 text-muted-foreground border-border",
                )}
              >
                مبلغ ثابت / شهر
              </button>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground">
                {form.commissionType === "percentage"
                  ? "نسبة العمولة (%)"
                  : "مبلغ العمولة الثابت لكل لاعب (ج.م)"}
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={form.commissionValue}
                onChange={(e) => setForm({ ...form, commissionValue: e.target.value })}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
              />
            </div>
          </div>

          {/* 3. مدة الاشتراك (أيام أو حصص) */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <h4 className="text-xs font-extrabold text-info">3. نظام احتساب الشهر</h4>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm({ ...form, trackingMode: "days" })}
                className={cn(
                  "rounded-xl py-2 px-2 text-xs font-bold border transition",
                  form.trackingMode === "days"
                    ? "bg-info text-white border-info"
                    : "bg-muted/50 text-muted-foreground border-border",
                )}
              >
                بالمدة (30 يوم)
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, trackingMode: "sessions" })}
                className={cn(
                  "rounded-xl py-2 px-2 text-xs font-bold border transition",
                  form.trackingMode === "sessions"
                    ? "bg-info text-white border-info"
                    : "bg-muted/50 text-muted-foreground border-border",
                )}
              >
                بعدد الحصص (مثلاً 8)
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-muted-foreground">عدد الأيام</label>
                <input
                  type="number"
                  min="1"
                  value={form.durationDays}
                  onChange={(e) => setForm({ ...form, durationDays: e.target.value })}
                  className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-muted-foreground">عدد الحصص</label>
                <input
                  type="number"
                  min="1"
                  value={form.sessionsPerMonth}
                  onChange={(e) => setForm({ ...form, sessionsPerMonth: e.target.value })}
                  className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 4. عرض الإخوات */}
        <div className="rounded-2xl border-2 border-dashed border-primary/30 bg-primary/5 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="size-5 text-primary" />
              <div>
                <h4 className="text-sm font-extrabold text-foreground">
                  عرض الإخوات (خصم لتسجيل أخين أو أكثر معاً)
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  النظام يتحقق تلقائياً من تطابق الاسم الثلاثي (الأب والجد) ويظهر تنبيه للمالك
                  للتحقق في النادي
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.siblingEnabled}
                onChange={(e) => setForm({ ...form, siblingEnabled: e.target.checked })}
                className="size-4 accent-primary"
              />
              <span className="text-xs font-extrabold text-primary">تفعيل عرض الإخوات</span>
            </label>
          </div>

          {form.siblingEnabled && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-primary/20">
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">
                  سعر الاثنين الإخوات معاً (ج.م) *
                </label>
                <input
                  type="number"
                  min="1"
                  required={form.siblingEnabled}
                  placeholder={
                    form.monthlyPrice
                      ? `أقل من ${Number(form.monthlyPrice) * 2} (مثلاً ${Number(form.monthlyPrice) * 2 - 50})`
                      : "مثال: 450"
                  }
                  value={form.twoSiblingsPrice}
                  onChange={(e) => setForm({ ...form, twoSiblingsPrice: e.target.value })}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-muted-foreground">
                  سعر الأخ الثالث فأكثر (اختياري)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="اتركه فارغاً ليحسب نصف سعر الاثنين"
                  value={form.extraSiblingPrice}
                  onChange={(e) => setForm({ ...form, extraSiblingPrice: e.target.value })}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold"
                />
              </div>

              <div className="flex items-center">
                <label className="flex items-center gap-2 cursor-pointer rounded-xl border border-border bg-background px-3 py-2.5 w-full">
                  <input
                    type="checkbox"
                    checked={form.requireProofImage}
                    onChange={(e) => setForm({ ...form, requireProofImage: e.target.checked })}
                    className="size-4 accent-primary"
                  />
                  <span className="text-xs font-bold text-foreground">
                    إلزام العميل برفع صورة إثبات (شهادة ميلاد / بطاقة)
                  </span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* الوصف ومعرض صور الأكاديمية (متعدد) */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground">وصف وتفاصيل إضافية</label>
            <textarea
              rows={2}
              placeholder="مثال: يشمل طقم التدريب، مدربين معتمدين، وتقييم شهري للمستوى..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-muted-foreground">
                صور الأكاديمية ({totalImagesSelected} / {MAX_ACADEMY_IMAGES}) — أول صورة هي الغلاف
              </label>
            </div>

            <label
              className={cn(
                "flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-background p-4 text-xs font-bold text-muted-foreground hover:border-primary/50 transition",
                totalImagesSelected >= MAX_ACADEMY_IMAGES && "opacity-50 pointer-events-none",
              )}
            >
              <Upload className="size-4 text-primary" />
              <span>
                {totalImagesSelected >= MAX_ACADEMY_IMAGES
                  ? `تم الوصول للحد الأقصى (${MAX_ACADEMY_IMAGES} صور)`
                  : "اضغط لاختيار صورة أو عدة صور للأكاديمية (JPG, PNG, WebP)"}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleImagesSelected}
              />
            </label>

            {/* معاينة الصور الحالية والجديدة */}
            {totalImagesSelected > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {existingImages.map((imgUrl, idx) => (
                  <div
                    key={`existing-${imgUrl}-${idx}`}
                    className="relative group aspect-video rounded-xl overflow-hidden border border-border bg-muted"
                  >
                    <img
                      src={imgUrl.startsWith("http") ? imgUrl : `${BACKEND_URL}${imgUrl}`}
                      alt={`صورة ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {idx === 0 ? (
                      <span className="absolute right-1.5 top-1.5 rounded-md bg-primary px-2 py-0.5 text-[10px] font-extrabold text-primary-foreground shadow">
                        الغلاف
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => makeExistingCover(idx)}
                        title="تعيين كصورة الغلاف"
                        className="absolute right-1.5 top-1.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-primary transition flex items-center gap-0.5"
                      >
                        <Star className="size-3" /> غلاف
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeExistingImage(idx)}
                      title="حذف الصورة"
                      className="absolute left-1.5 top-1.5 rounded-full bg-destructive p-1 text-white shadow hover:bg-destructive/90 transition"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}

                {newImages.map((item, idx) => {
                  const isCover = existingImages.length === 0 && idx === 0;
                  return (
                    <div
                      key={`new-${item.previewUrl}`}
                      className="relative group aspect-video rounded-xl overflow-hidden border-2 border-primary/40 bg-muted"
                    >
                      <img
                        src={item.previewUrl}
                        alt={`صورة جديدة ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {isCover ? (
                        <span className="absolute right-1.5 top-1.5 rounded-md bg-primary px-2 py-0.5 text-[10px] font-extrabold text-primary-foreground shadow">
                          الغلاف
                        </span>
                      ) : existingImages.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => makeNewCover(idx)}
                          title="تعيين كصورة الغلاف"
                          className="absolute right-1.5 top-1.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-primary transition flex items-center gap-0.5"
                        >
                          <Star className="size-3" /> غلاف
                        </button>
                      ) : (
                        <span className="absolute right-1.5 top-1.5 rounded-md bg-success px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          جديدة
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeNewImage(idx)}
                        title="إزالة الصورة"
                        className="absolute left-1.5 top-1.5 rounded-full bg-destructive p-1 text-white shadow hover:bg-destructive/90 transition"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-primary px-8 py-3 text-sm font-extrabold text-primary-foreground hover:bg-primary/90 transition disabled:opacity-50"
        >
          {submitting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : editingId ? (
            <>
              <Save className="size-4" /> حفظ التعديلات
            </>
          ) : (
            <>
              <Plus className="size-4" /> إنشاء الأكاديمية
            </>
          )}
        </button>
      </form>

      {/* قائمة الأكاديميات المسجلة */}
      <div className="space-y-3">
        <h3 className="font-display text-lg font-extrabold flex items-center gap-2">
          الأكاديميات الحالية ({academies.length})
        </h3>

        {loadingList ? (
          <div className="flex justify-center py-10">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        ) : academies.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm font-bold text-muted-foreground">
            لم يتم إضافة أي أكاديميات بعد.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {academies.map((ac) => {
              const imagesCount =
                Array.isArray(ac.images) && ac.images.length > 0
                  ? ac.images.length
                  : ac.image
                    ? 1
                    : 0;
              const coverImg = (ac.images && ac.images[0]) || ac.image;

              return (
                <div
                  key={ac._id}
                  className={cn(
                    "rounded-2xl border bg-card p-4 flex flex-col justify-between gap-4 transition",
                    ac.isActive ? "border-border" : "border-destructive/30 opacity-75",
                  )}
                >
                  <div className="flex items-start gap-3">
                    {coverImg ? (
                      <div className="relative size-16 shrink-0">
                        <img
                          src={coverImg.startsWith("http") ? coverImg : `${BACKEND_URL}${coverImg}`}
                          alt={ac.name}
                          className="size-16 rounded-xl object-cover border border-border"
                        />
                        {imagesCount > 1 && (
                          <span className="absolute -bottom-1 -left-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                            +{imagesCount - 1}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="size-16 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0">
                        <Medal className="size-7" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-extrabold text-sm sm:text-base truncate">{ac.name}</h4>
                        <span
                          className={cn(
                            "rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0",
                            ac.isActive
                              ? "bg-success/15 text-success"
                              : "bg-destructive/15 text-destructive",
                          )}
                        >
                          {ac.isActive ? "نشطة" : "متوقفة"}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-muted-foreground">
                        النادي: <span className="text-foreground">{ac.venue?.name || "---"}</span>
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-bold">
                        <span className="rounded bg-primary/10 text-primary px-2 py-0.5">
                          {ac.monthlyPrice} ج.م / شهر
                        </span>
                        {ac.ageGroup && (
                          <span className="rounded bg-muted px-2 py-0.5">{ac.ageGroup}</span>
                        )}
                        <span className="rounded bg-muted px-2 py-0.5">
                          {ac.paymentMode === "full"
                            ? "دفع كامل أونلاين"
                            : `عربون ${ac.depositValue}${ac.depositType === "percentage" ? "%" : " ج.م"}`}
                        </span>
                        <span className="rounded bg-warning/15 text-amber-700 dark:text-warning px-2 py-0.5">
                          عمولة: {ac.commissionValue}
                          {ac.commissionType === "percentage" ? "%" : " ج.م ثابت"}
                        </span>
                        <span className="rounded bg-info/10 text-info px-2 py-0.5">
                          {ac.trackingMode === "sessions"
                            ? `${ac.sessionsPerMonth} حصص`
                            : `${ac.durationDays} يوم`}
                        </span>
                        {ac.siblingOffer?.enabled && (
                          <span className="rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 px-2 py-0.5">
                            عرض الإخوات: {ac.siblingOffer.twoSiblingsPrice} ج.م للاثنين
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(ac)}
                      className="flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-xs font-bold hover:bg-muted transition"
                    >
                      {ac.isActive ? (
                        <>
                          <XCircle className="size-3.5 text-destructive" /> إيقاف
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="size-3.5 text-success" /> تفعيل
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEdit(ac)}
                      className="flex items-center gap-1 rounded-xl bg-info/10 text-info px-3 py-1.5 text-xs font-bold hover:bg-info hover:text-white transition"
                    >
                      <Edit2 className="size-3.5" /> تعديل
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ac._id)}
                      className="flex items-center gap-1 rounded-xl bg-destructive/10 text-destructive px-3 py-1.5 text-xs font-bold hover:bg-destructive hover:text-white transition"
                    >
                      <Trash2 className="size-3.5" /> حذف
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
