import React, { useEffect, useState, useCallback } from "react";
import { io } from "socket.io-client";
import {
  UserCheck,
  Plus,
  Edit2,
  Trash2,
  Phone,
  Users,
  CheckCircle2,
  XCircle,
  Loader2,
  X,
  Save,
  Banknote,
  MessageCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useConfirm } from "./useConfirm";
// @ts-expect-error: untyped module
import { BACKEND_URL } from "@/api/axiosConfig";
import {
  fetchVenueCoaches,
  createAcademyCoach,
  updateAcademyCoach,
  deleteAcademyCoach,
  // @ts-expect-error: untyped module
} from "@/api/academyApi";

interface AcademyOption {
  _id: string;
  name: string;
  sportType?: string;
}

interface CoachItem {
  _id: string;
  name: string;
  phone: string;
  specialty?: string;
  academies: AcademyOption[];
  salaryType: "monthly" | "per_session" | "percentage";
  salaryAmount: number;
  isActive: boolean;
  notes?: string;
  assignedPlayersCount: number;
}

const SALARY_LABELS: Record<string, string> = {
  monthly: "ج.م / شهرياً",
  per_session: "ج.م / للحصة",
  percentage: "% من الاشتراك",
};

const getEmptyForm = () => ({
  name: "",
  phone: "",
  specialty: "",
  academies: [] as string[],
  salaryType: "monthly" as "monthly" | "per_session" | "percentage",
  salaryAmount: "",
  notes: "",
});

export function AcademyCoachesView({ venueId }: { venueId: string }) {
  const [coaches, setCoaches] = useState<CoachItem[]>([]);
  const [academies, setAcademies] = useState<AcademyOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(getEmptyForm());
  const [submitting, setSubmitting] = useState(false);

  const { confirm, ConfirmDialog } = useConfirm();

  const loadData = useCallback(async () => {
    if (!venueId) return;
    setLoading(true);
    try {
      const res = await fetchVenueCoaches(venueId);
      setCoaches(res.coaches || []);
      setAcademies(res.academies || []);
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setLoading(false);
    }
  }, [venueId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!venueId) return;
    const socket = io(BACKEND_URL, {
      auth: (cb) => cb({ token: localStorage.getItem("token") || sessionStorage.getItem("token") }),
    });
    socket.on(`academy-update-${venueId}`, () => {
      loadData();
    });
    return () => {
      socket.disconnect();
    };
  }, [venueId, loadData]);

  const openAddModal = () => {
    setEditingId(null);
    setForm({
      ...getEmptyForm(),
      academies: academies.length === 1 && academies[0] ? [academies[0]._id] : [],
    });
    setShowModal(true);
  };

  const openEditModal = (c: CoachItem) => {
    setEditingId(c._id);
    setForm({
      name: c.name || "",
      phone: c.phone || "",
      specialty: c.specialty || "",
      academies: (c.academies || []).map((a) => a._id),
      salaryType: c.salaryType || "monthly",
      salaryAmount: c.salaryAmount ? String(c.salaryAmount) : "",
      notes: c.notes || "",
    });
    setShowModal(true);
  };

  const toggleAcademy = (academyId: string) => {
    setForm((prev) => ({
      ...prev,
      academies: prev.academies.includes(academyId)
        ? prev.academies.filter((id) => id !== academyId)
        : [...prev.academies, academyId],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("يرجى إدخال اسم المدرب");
      return;
    }
    if (!/^01[0125][0-9]{8}$/.test(form.phone.trim())) {
      toast.error("يرجى إدخال رقم هاتف مصري صحيح (11 رقم يبدأ بـ 01)");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        specialty: form.specialty.trim(),
        academies: form.academies,
        salaryType: form.salaryType,
        salaryAmount: Number(form.salaryAmount || 0),
        notes: form.notes.trim(),
      };

      if (editingId) {
        await updateAcademyCoach(editingId, payload);
        toast.success("تم تحديث بيانات المدرب بنجاح ✅");
      } else {
        await createAcademyCoach(venueId, payload);
        toast.success("تم إضافة المدرب بنجاح ✅");
      }

      setShowModal(false);
      setEditingId(null);
      setForm(getEmptyForm());
      loadData();
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (coach: CoachItem) => {
    try {
      await updateAcademyCoach(coach._id, { isActive: !coach.isActive });
      toast.success(coach.isActive ? "تم إيقاف المدرب مؤقتاً" : "تم تفعيل المدرب ✅");
      loadData();
    } catch (err: unknown) {
      toast.error(err as string);
    }
  };

  const handleDelete = async (coach: CoachItem) => {
    const ok = await confirm(
      `هل أنت متأكد من حذف المدرب "${coach.name}"؟ سيتم فك ارتباطه بأي لاعبين مسندين إليه.`,
    );
    if (!ok) return;
    try {
      await deleteAcademyCoach(coach._id);
      toast.success("تم حذف المدرب بنجاح");
      loadData();
    } catch (err: unknown) {
      toast.error(err as string);
    }
  };

  const activeCoachesCount = coaches.filter((c) => c.isActive).length;
  const totalAssignedPlayers = coaches.reduce((sum, c) => sum + (c.assignedPlayersCount || 0), 0);

  return (
    <div className="flex flex-col gap-6 animate-in fade-in pb-10">
      <ConfirmDialog />

      {/* الهيدر */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
            <UserCheck className="size-6 text-primary" /> إدارة مدربي الأكاديمية
          </h2>
          <p className="text-xs font-bold text-muted-foreground mt-0.5">
            أضف مدربي الأكاديمية وحدد تخصصاتهم ورواتبهم لربطهم باللاعيبة في جدول اللاعيبة
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="gradient-primary flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-extrabold text-primary-foreground shadow-sm"
        >
          <Plus className="size-4" /> إضافة مدرب جديد
        </button>
      </div>

      {/* ملخص سريع */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card-surface p-4 border-b-4 border-b-primary">
          <p className="text-xs font-bold text-muted-foreground">إجمالي المدربين</p>
          <p className="font-display text-2xl font-black text-primary mt-1">{coaches.length}</p>
        </div>
        <div className="card-surface p-4 border-b-4 border-b-success">
          <p className="text-xs font-bold text-muted-foreground">المدربين النشطين</p>
          <p className="font-display text-2xl font-black text-success mt-1">{activeCoachesCount}</p>
        </div>
        <div className="card-surface p-4 border-b-4 border-b-info">
          <p className="text-xs font-bold text-muted-foreground">إجمالي اللاعيبة المسندين</p>
          <p className="font-display text-2xl font-black text-info mt-1">{totalAssignedPlayers}</p>
        </div>
      </div>

      {/* قائمة المدربين */}
      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : coaches.length === 0 ? (
        <div className="card-surface p-10 text-center space-y-3 border border-dashed border-border">
          <UserCheck className="size-12 text-muted-foreground/30 mx-auto" />
          <p className="text-sm font-bold text-muted-foreground">
            لم تقم بإضافة أي مدربين للأكاديمية بعد.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="gradient-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-extrabold text-primary-foreground"
          >
            <Plus className="size-4" /> أضف أول مدرب الآن
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {coaches.map((c) => {
            const digits = c.phone.replace(/\D/g, "");
            const waPhone = digits.startsWith("0") ? `2${digits}` : digits;

            return (
              <div
                key={c._id}
                className={cn(
                  "card-surface p-4 flex flex-col justify-between gap-4 border-r-4",
                  c.isActive ? "border-r-primary" : "border-r-destructive opacity-75",
                )}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary font-display text-base font-black">
                        {c.name.substring(0, 2)}
                      </div>
                      <div>
                        <h3 className="font-extrabold text-sm sm:text-base">{c.name}</h3>
                        {c.specialty && (
                          <p className="text-xs font-bold text-muted-foreground">{c.specialty}</p>
                        )}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "rounded-lg px-2 py-0.5 text-[10px] font-extrabold shrink-0",
                        c.isActive
                          ? "bg-success/15 text-success"
                          : "bg-destructive/15 text-destructive",
                      )}
                    >
                      {c.isActive ? "نشط" : "متوقف"}
                    </span>
                  </div>

                  <div className="rounded-xl bg-muted/40 p-3 space-y-2 text-xs border border-border/60">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground font-bold flex items-center gap-1">
                        <Phone className="size-3.5" /> الموبايل:
                      </span>
                      <div className="flex items-center gap-2">
                        <a
                          href={`tel:${c.phone}`}
                          dir="ltr"
                          className="font-extrabold text-foreground hover:underline"
                        >
                          {c.phone}
                        </a>
                        <a
                          href={`https://wa.me/${waPhone}`}
                          target="_blank"
                          rel="noreferrer"
                          title="واتساب"
                          className="rounded-md bg-emerald-500/15 p-1 text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
                        >
                          <MessageCircle className="size-3.5" />
                        </a>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground font-bold flex items-center gap-1">
                        <Users className="size-3.5" /> اللاعيبة المسندين:
                      </span>
                      <span className="font-black text-primary">
                        {c.assignedPlayersCount} لاعب نشط
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground font-bold flex items-center gap-1">
                        <Banknote className="size-3.5" /> الراتب / الأجر:
                      </span>
                      <span className="font-extrabold text-foreground">
                        {c.salaryAmount > 0
                          ? `${c.salaryAmount} ${SALARY_LABELS[c.salaryType] || ""}`
                          : "غير محدد"}
                      </span>
                    </div>
                  </div>

                  {c.academies && c.academies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {c.academies.map((ac) => (
                        <span
                          key={ac._id}
                          className="rounded-md bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-extrabold"
                        >
                          {ac.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {c.notes && (
                    <p className="rounded-xl bg-muted/30 p-2.5 text-[11px] font-semibold text-muted-foreground leading-relaxed">
                      {c.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(c)}
                    className="flex items-center gap-1 rounded-xl border border-border px-2.5 py-1.5 text-[11px] font-bold hover:bg-muted transition"
                  >
                    {c.isActive ? (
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
                    onClick={() => openEditModal(c)}
                    className="flex items-center gap-1 rounded-xl bg-info/10 text-info px-2.5 py-1.5 text-[11px] font-bold hover:bg-info hover:text-white transition"
                  >
                    <Edit2 className="size-3.5" /> تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c)}
                    className="flex items-center gap-1 rounded-xl bg-destructive/10 text-destructive px-2.5 py-1.5 text-[11px] font-bold hover:bg-destructive hover:text-white transition"
                  >
                    <Trash2 className="size-3.5" /> حذف
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* نافذة إضافة / تعديل مدرب */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
          dir="rtl"
        >
          <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-5 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-display text-lg font-extrabold text-primary flex items-center gap-2">
                <UserCheck className="size-5" />
                {editingId ? "تعديل بيانات المدرب" : "إضافة مدرب جديد"}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-xl p-1.5 hover:bg-muted"
              >
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted-foreground">اسم المدرب *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="مثال: كابتن طارق محمود"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold outline-none focus:border-primary"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted-foreground">رقم الموبايل *</label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="01xxxxxxxxx"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-muted-foreground">
                  التخصص / الدور التدريبي
                </label>
                <input
                  type="text"
                  value={form.specialty}
                  onChange={(e) => setForm({ ...form, specialty: e.target.value })}
                  placeholder="مثال: مدرب كرة قدم ناشئين / مدرب حراس مرمى / لياقة بدنية"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:border-primary"
                />
              </div>

              {academies.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground block">
                    الأكاديميات التابع لها
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {academies.map((ac) => {
                      const checked = form.academies.includes(ac._id);
                      return (
                        <button
                          key={ac._id}
                          type="button"
                          onClick={() => toggleAcademy(ac._id)}
                          className={cn(
                            "rounded-xl border px-3 py-1.5 text-xs font-bold transition",
                            checked
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background text-muted-foreground border-border hover:border-primary/40",
                          )}
                        >
                          {ac.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted-foreground">نظام الراتب</label>
                  <select
                    value={form.salaryType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        salaryType: e.target.value as "monthly" | "per_session" | "percentage",
                      })
                    }
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
                  >
                    <option value="monthly">راتب شهري ثابت</option>
                    <option value="per_session">أجر بالحصة / التمرينة</option>
                    <option value="percentage">نسبة مئوية (%)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted-foreground">
                    القيمة ({form.salaryType === "percentage" ? "%" : "ج.م"})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.salaryAmount}
                    onChange={(e) => setForm({ ...form, salaryAmount: e.target.value })}
                    placeholder="0"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-muted-foreground">ملاحظات (اختياري)</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="أيام العمل، الشهادات، أو أي ملاحظات إضافية..."
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold outline-none focus:border-primary resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="gradient-primary w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold text-primary-foreground disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <>
                    <Save className="size-4" />
                    {editingId ? "حفظ التعديلات" : "إضافة المدرب"}
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
