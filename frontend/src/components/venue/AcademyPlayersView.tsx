import React, { useEffect, useState, useCallback, useMemo } from "react";
import { io } from "socket.io-client";
import {
  Users,
  Search,
  Download,
  Edit3,
  MessageCircle,
  HeartPulse,
  Shirt,
  UserCheck,
  X,
  Save,
  Loader2,
  CheckCircle2,
  Clock,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
// @ts-expect-error: untyped module
import { BACKEND_URL } from "@/api/axiosConfig";
import {
  fetchVenueAcademySubscriptions,
  updateAcademyPlayerDetails,
  // @ts-expect-error: untyped module
} from "@/api/academyApi";

interface CoachRef {
  _id: string;
  name: string;
  phone?: string;
  specialty?: string;
  isActive?: boolean;
}

interface AcademyRef {
  _id: string;
  name: string;
}

interface SubPlayer {
  _id: string;
  name: string;
  age?: number;
  attendedCount: number;
  assignedCoach?: CoachRef | string | null;
  coachNotes?: string;
  level?: "" | "beginner" | "intermediate" | "advanced";
  position?: string;
  kitSize?: string;
  kitDelivered?: boolean;
  medicalNotes?: string;
}

interface SubscriptionDoc {
  _id: string;
  academy?: AcademyRef;
  guardianName: string;
  guardianPhone: string;
  players: SubPlayer[];
  isSiblingOffer: boolean;
  trackingMode: "days" | "sessions";
  totalSessions: number;
  startDate?: string;
  endDate?: string;
  remainingAmount: number;
  computedStatus: string;
  daysRemaining: number;
  attendedTodayPlayerIds: string[];
  notes?: string;
}

interface FlattenedPlayerRow {
  rowKey: string;
  subscriptionId: string;
  playerId: string;
  playerName: string;
  age?: number | undefined;
  attendedCount: number;
  attendedToday: boolean;
  assignedCoachId: string;
  assignedCoachName: string;
  coachNotes: string;
  level: "" | "beginner" | "intermediate" | "advanced";
  position: string;
  kitSize: string;
  kitDelivered: boolean;
  medicalNotes: string;
  guardianName: string;
  guardianPhone: string;
  customerNotes: string;
  academyId: string;
  academyName: string;
  isSiblingOffer: boolean;
  trackingMode: "days" | "sessions";
  totalSessions: number;
  startDate?: string | undefined;
  endDate?: string | undefined;
  remainingAmount: number;
  computedStatus: string;
  daysRemaining: number;
}

const LEVEL_LABELS: Record<string, string> = {
  beginner: "مبتدئ",
  intermediate: "متوسط",
  advanced: "متقدم",
};

const formatDate = (d?: string) => {
  if (!d) return "---";
  return new Date(d).toLocaleDateString("ar-EG", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const buildWhatsAppLink = (row: FlattenedPlayerRow) => {
  const digits = row.guardianPhone.replace(/\D/g, "");
  const intlPhone = digits.startsWith("0") ? `2${digits}` : digits;
  let text = `أهلاً أ/ ${row.guardianName}، بخصوص اشتراك اللاعب ${row.playerName} في ${row.academyName}`;
  if (row.computedStatus === "active" && row.daysRemaining <= 5) {
    text += ` — نذكرك بأن الاشتراك سينتهي خلال ${row.daysRemaining} يوم (${formatDate(row.endDate)}).`;
  } else if (row.remainingAmount > 0) {
    text += ` — نذكرك بوجود مبلغ متبقي ${row.remainingAmount} ج.م.`;
  }
  return `https://wa.me/${intlPhone}?text=${encodeURIComponent(text)}`;
};

function EditPlayerModal({
  row,
  coaches,
  onClose,
  onSaved,
}: {
  row: FlattenedPlayerRow | null;
  coaches: CoachRef[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [assignedCoach, setAssignedCoach] = useState("");
  const [coachNotes, setCoachNotes] = useState("");
  const [level, setLevel] = useState<"" | "beginner" | "intermediate" | "advanced">("");
  const [position, setPosition] = useState("");
  const [kitSize, setKitSize] = useState("");
  const [kitDelivered, setKitDelivered] = useState(false);
  const [medicalNotes, setMedicalNotes] = useState("");
  const [age, setAge] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!row) return;
    setAssignedCoach(row.assignedCoachId || "");
    setCoachNotes(row.coachNotes || "");
    setLevel(row.level || "");
    setPosition(row.position || "");
    setKitSize(row.kitSize || "");
    setKitDelivered(Boolean(row.kitDelivered));
    setMedicalNotes(row.medicalNotes || "");
    setAge(row.age !== undefined ? String(row.age) : "");
  }, [row]);

  if (!row) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateAcademyPlayerDetails(row.subscriptionId, row.playerId, {
        assignedCoach: assignedCoach || null,
        coachNotes,
        level,
        position,
        kitSize,
        kitDelivered,
        medicalNotes,
        ...(age.trim() !== "" ? { age: Number(age) } : {}),
      });
      toast.success("تم حفظ ملاحظات وبيانات اللاعب بنجاح ✅");
      onSaved();
      onClose();
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-5 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4 animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h3 className="font-display text-lg font-extrabold text-primary flex items-center gap-2">
              <Edit3 className="size-5" /> ملف وملاحظات اللاعب
            </h3>
            <p className="text-xs font-bold text-muted-foreground mt-0.5">
              {row.playerName} • {row.academyName}
            </p>
          </div>
          <button onClick={onClose} className="rounded-xl p-1.5 hover:bg-muted">
            <X className="size-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground">المدرب المسؤول</label>
              <select
                value={assignedCoach}
                onChange={(e) => setAssignedCoach(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:border-primary"
              >
                <option value="">-- غير محدد --</option>
                {coaches.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} {c.specialty ? `(${c.specialty})` : ""}
                    {c.isActive === false ? " [متوقف]" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground">السن</label>
              <input
                type="number"
                min="3"
                max="80"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="السن بالسنوات"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:border-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground">المستوى الفني</label>
              <select
                value={level}
                onChange={(e) =>
                  setLevel(e.target.value as "" | "beginner" | "intermediate" | "advanced")
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:border-primary"
              >
                <option value="">-- غير محدد --</option>
                <option value="beginner">مبتدئ</option>
                <option value="intermediate">متوسط</option>
                <option value="advanced">متقدم</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground">المركز / المجموعة</label>
              <input
                type="text"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="مثال: مهاجم / حارس مرمى / مجموعة أ"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:border-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground">مقاس الطقم</label>
              <input
                type="text"
                value={kitSize}
                onChange={(e) => setKitSize(e.target.value)}
                placeholder="مثال: S / M / L / مقاس 10"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:border-primary"
              />
            </div>

            <div className="flex items-end">
              <label className="flex items-center gap-2 cursor-pointer rounded-xl border border-border bg-muted/30 px-3 py-2.5 w-full">
                <input
                  type="checkbox"
                  checked={kitDelivered}
                  onChange={(e) => setKitDelivered(e.target.checked)}
                  className="size-4 accent-primary"
                />
                <span className="text-xs font-bold text-foreground">تم تسليم طقم الأكاديمية</span>
              </label>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-destructive flex items-center gap-1">
              <HeartPulse className="size-3.5" /> تنبيهات طبية أو صحية (اختياري)
            </label>
            <input
              type="text"
              value={medicalNotes}
              onChange={(e) => setMedicalNotes(e.target.value)}
              placeholder="مثال: حساسية صدر / إصابة قديمة / يرتدي نظارة..."
              className="w-full rounded-xl border border-destructive/30 bg-background px-3 py-2 text-xs font-bold outline-none focus:border-destructive"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-muted-foreground">
              ملاحظات الكابتن / الإدارة (تظهر لولي الأمر واللاعب في حجوزاتي)
            </label>
            <textarea
              rows={3}
              value={coachNotes}
              onChange={(e) => setCoachNotes(e.target.value)}
              placeholder="اكتب تقييم الأداء، السلوك، الالتزام بالمواعيد، أو أي ملاحظة للإدارة..."
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold outline-none focus:border-primary resize-none"
            />
          </div>

          {row.customerNotes && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-2.5 text-xs">
              <span className="font-extrabold text-amber-800 dark:text-warning block mb-0.5">
                ملاحظة ولي الأمر وقت التسجيل:
              </span>
              <p className="font-semibold text-foreground">{row.customerNotes}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="gradient-primary w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold text-primary-foreground disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <>
                <Save className="size-4" /> حفظ التعديلات والملاحظات
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

export function AcademyPlayersView({ venueId }: { venueId: string }) {
  const [academies, setAcademies] = useState<AcademyRef[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionDoc[]>([]);
  const [coaches, setCoaches] = useState<CoachRef[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedAcademyId, setSelectedAcademyId] = useState("all");
  const [selectedCoachId, setSelectedCoachId] = useState("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "expiring" | "expired" | "remaining"
  >("all");
  const [search, setSearch] = useState("");
  const [editingRow, setEditingRow] = useState<FlattenedPlayerRow | null>(null);

  const loadData = useCallback(async () => {
    if (!venueId) return;
    setLoading(true);
    try {
      const res = await fetchVenueAcademySubscriptions(venueId);
      setAcademies(res.academies || []);
      setSubscriptions(res.subscriptions || []);
      setCoaches(res.coaches || []);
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

  const allPlayerRows = useMemo<FlattenedPlayerRow[]>(() => {
    const rows: FlattenedPlayerRow[] = [];
    subscriptions.forEach((sub) => {
      (sub.players || []).forEach((pl) => {
        const coachObj =
          pl.assignedCoach && typeof pl.assignedCoach === "object" ? pl.assignedCoach : null;
        const coachId = coachObj
          ? coachObj._id
          : typeof pl.assignedCoach === "string"
            ? pl.assignedCoach
            : "";
        const matchedCoach = coachObj || coaches.find((c) => c._id === coachId) || null;

        rows.push({
          rowKey: `${sub._id}-${pl._id}`,
          subscriptionId: sub._id,
          playerId: pl._id,
          playerName: pl.name,
          age: pl.age,
          attendedCount: pl.attendedCount || 0,
          attendedToday: (sub.attendedTodayPlayerIds || []).includes(pl._id),
          assignedCoachId: coachId,
          assignedCoachName: matchedCoach?.name || "",
          coachNotes: pl.coachNotes || "",
          level: pl.level || "",
          position: pl.position || "",
          kitSize: pl.kitSize || "",
          kitDelivered: Boolean(pl.kitDelivered),
          medicalNotes: pl.medicalNotes || "",
          guardianName: sub.guardianName,
          guardianPhone: sub.guardianPhone,
          customerNotes: sub.notes || "",
          academyId: sub.academy?._id || "",
          academyName: sub.academy?.name || "أكاديمية",
          isSiblingOffer: Boolean(sub.isSiblingOffer),
          trackingMode: sub.trackingMode,
          totalSessions: sub.totalSessions,
          startDate: sub.startDate,
          endDate: sub.endDate,
          remainingAmount: sub.remainingAmount || 0,
          computedStatus: sub.computedStatus,
          daysRemaining: sub.daysRemaining || 0,
        });
      });
    });
    return rows;
  }, [subscriptions, coaches]);

  const filteredRows = useMemo(() => {
    return allPlayerRows.filter((row) => {
      if (selectedAcademyId !== "all" && row.academyId !== selectedAcademyId) return false;
      if (selectedCoachId === "unassigned" && row.assignedCoachId !== "") return false;
      if (
        selectedCoachId !== "all" &&
        selectedCoachId !== "unassigned" &&
        row.assignedCoachId !== selectedCoachId
      ) {
        return false;
      }

      if (statusFilter === "active" && row.computedStatus !== "active") return false;
      if (statusFilter === "expired" && !["expired", "completed"].includes(row.computedStatus)) {
        return false;
      }
      if (
        statusFilter === "expiring" &&
        !(row.computedStatus === "active" && row.daysRemaining <= 5)
      ) {
        return false;
      }
      if (statusFilter === "remaining" && row.remainingAmount <= 0) return false;

      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        row.playerName.toLowerCase().includes(q) ||
        row.guardianName.toLowerCase().includes(q) ||
        row.guardianPhone.includes(q) ||
        row.coachNotes.toLowerCase().includes(q) ||
        row.customerNotes.toLowerCase().includes(q) ||
        row.position.toLowerCase().includes(q)
      );
    });
  }, [allPlayerRows, selectedAcademyId, selectedCoachId, statusFilter, search]);

  const totalPlayersCount = allPlayerRows.length;
  const activePlayersCount = allPlayerRows.filter((r) => r.computedStatus === "active").length;
  const unassignedCount = allPlayerRows.filter(
    (r) => r.computedStatus === "active" && !r.assignedCoachId,
  ).length;
  const expiringCount = allPlayerRows.filter(
    (r) => r.computedStatus === "active" && r.daysRemaining <= 5,
  ).length;

  const handleExportCsv = () => {
    if (filteredRows.length === 0) {
      toast.error("لا يوجد لاعبين لتصديرهم");
      return;
    }
    const headers = [
      "اسم اللاعب",
      "السن",
      "ولي الأمر",
      "الموبايل",
      "الأكاديمية",
      "المدرب المسؤول",
      "المستوى",
      "المركز",
      "مقاس الطقم",
      "استلام الطقم",
      "الحضور",
      "بداية الشهر",
      "نهاية الشهر",
      "الحالة",
      "المتبقي بالنادي",
      "تنبيهات طبية",
      "ملاحظات الإدارة/الكابتن",
      "ملاحظات ولي الأمر",
    ];

    const escapeCsv = (val: unknown) => `"${String(val ?? "").replace(/"/g, '""')}"`;

    const csvLines = [
      headers.map(escapeCsv).join(","),
      ...filteredRows.map((r) =>
        [
          r.playerName,
          r.age ?? "",
          r.guardianName,
          r.guardianPhone,
          r.academyName,
          r.assignedCoachName || "غير محدد",
          r.level ? LEVEL_LABELS[r.level] || r.level : "",
          r.position,
          r.kitSize,
          r.kitDelivered ? "تم الاستلام" : "لم يستلم",
          r.trackingMode === "sessions"
            ? `${r.attendedCount}/${r.totalSessions}`
            : `${r.attendedCount}`,
          formatDate(r.startDate),
          formatDate(r.endDate),
          r.computedStatus === "active" ? "ساري" : "منتهي",
          r.remainingAmount,
          r.medicalNotes,
          r.coachNotes,
          r.customerNotes,
        ]
          .map(escapeCsv)
          .join(","),
      ),
    ];

    const blob = new Blob(["\uFEFF" + csvLines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `academy-players-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("تم تحميل كشف اللاعيبة (Excel/CSV) بنجاح");
  };

  return (
    <div className="flex flex-col gap-6 animate-in fade-in pb-10">
      {/* الهيدر */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
            <Users className="size-6 text-primary" /> جدول اللاعيبة المشتركين
          </h2>
          <p className="text-xs font-bold text-muted-foreground mt-0.5">
            إجمالي اللاعيبة المؤكدين مع إسناد المدربين وإضافة ملاحظات الأداء والمتابعة لكل لاعب
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-primary hover:bg-primary hover:text-white transition"
        >
          <Download className="size-4" /> تصدير كشف Excel
        </button>
      </div>

      {/* ملخص إحصائي */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card-surface p-4 border-b-4 border-b-primary">
          <p className="text-xs font-bold text-muted-foreground">إجمالي اللاعيبة المسجلين</p>
          <p className="font-display text-2xl font-black text-primary mt-1">{totalPlayersCount}</p>
        </div>
        <div className="card-surface p-4 border-b-4 border-b-success">
          <p className="text-xs font-bold text-muted-foreground">اللاعيبة النشطين حالياً</p>
          <p className="font-display text-2xl font-black text-success mt-1">{activePlayersCount}</p>
        </div>
        <div className="card-surface p-4 border-b-4 border-b-warning">
          <p className="text-xs font-bold text-muted-foreground">قرب انتهاء الشهر (≤ 5 أيام)</p>
          <p className="font-display text-2xl font-black text-warning mt-1">{expiringCount}</p>
        </div>
        <div className="card-surface p-4 border-b-4 border-b-info">
          <p className="text-xs font-bold text-muted-foreground">بدون مدرب مسند</p>
          <p className="font-display text-2xl font-black text-info mt-1">{unassignedCount}</p>
        </div>
      </div>

      {/* الفلاتر */}
      <div className="card-surface p-4 flex flex-col gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="size-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث باللاعب، ولي الأمر، الملاحظات..."
              className="w-full rounded-xl border border-border bg-background pr-9 pl-3 py-2 text-xs font-bold outline-none focus:border-primary"
            />
          </div>

          <select
            value={selectedAcademyId}
            onChange={(e) => setSelectedAcademyId(e.target.value)}
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
          >
            <option value="all">كل الأكاديميات ({academies.length})</option>
            {academies.map((a) => (
              <option key={a._id} value={a._id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            value={selectedCoachId}
            onChange={(e) => setSelectedCoachId(e.target.value)}
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
          >
            <option value="all">كل المدربين</option>
            <option value="unassigned">بدون مدرب محدد</option>
            {coaches.map((c) => (
              <option key={c._id} value={c._id}>
                كابتن {c.name}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-1.5 items-center">
            {[
              { id: "all", label: "الكل" },
              { id: "active", label: "ساري" },
              { id: "expiring", label: "قرب ينتهي" },
              { id: "remaining", label: "عليه باقي" },
              { id: "expired", label: "منتهي" },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() =>
                  setStatusFilter(f.id as "all" | "active" | "expiring" | "expired" | "remaining")
                }
                className={cn(
                  "rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold transition",
                  statusFilter === f.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* جدول اللاعيبة */}
      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm font-bold text-muted-foreground border border-dashed border-border">
          لا يوجد لاعبين مطابقين للبحث حالياً.
        </div>
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-right text-xs sm:text-sm min-w-[980px]">
            <thead className="bg-muted/50 text-muted-foreground text-xs">
              <tr>
                <th className="px-4 py-3 font-bold">اللاعب والبيانات</th>
                <th className="px-4 py-3 font-bold">ولي الأمر والتواصل</th>
                <th className="px-4 py-3 font-bold">الأكاديمية والمدرب</th>
                <th className="px-4 py-3 font-bold">الاشتراك والحضور</th>
                <th className="px-4 py-3 font-bold w-64">الملاحظات (الإدارة / العميل)</th>
                <th className="px-4 py-3 font-bold text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row) => (
                <tr
                  key={row.rowKey}
                  className="border-t border-border/60 hover:bg-muted/20 transition align-top"
                >
                  {/* 1. اللاعب والسن والطقم والصحة */}
                  <td className="px-4 py-3 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold text-foreground">{row.playerName}</span>
                      {row.age !== undefined && (
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                          {row.age} سنة
                        </span>
                      )}
                      {row.isSiblingOffer && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                          إخوات
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {row.level && (
                        <span className="rounded bg-primary/10 text-primary px-1.5 py-0.5 text-[10px] font-bold">
                          {LEVEL_LABELS[row.level] || row.level}
                        </span>
                      )}
                      {row.position && (
                        <span className="rounded bg-info/10 text-info px-1.5 py-0.5 text-[10px] font-bold">
                          {row.position}
                        </span>
                      )}
                      {row.kitSize && (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold",
                            row.kitDelivered
                              ? "bg-success/15 text-success"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          <Shirt className="size-3" /> {row.kitSize}
                          {row.kitDelivered ? " ✓" : ""}
                        </span>
                      )}
                    </div>

                    {row.medicalNotes && (
                      <p className="inline-flex items-center gap-1 rounded-md bg-destructive/10 text-destructive px-2 py-0.5 text-[10px] font-extrabold">
                        <HeartPulse className="size-3 shrink-0" /> {row.medicalNotes}
                      </p>
                    )}
                  </td>

                  {/* 2. ولي الأمر */}
                  <td className="px-4 py-3 space-y-1">
                    <p className="font-bold text-foreground">{row.guardianName}</p>
                    <p className="text-xs text-muted-foreground font-bold" dir="ltr">
                      {row.guardianPhone}
                    </p>
                    <a
                      href={buildWhatsAppLink(row)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 text-emerald-700 px-2 py-1 text-[10px] font-extrabold hover:bg-emerald-600 hover:text-white transition"
                    >
                      <MessageCircle className="size-3" /> تواصل واتساب
                    </a>
                  </td>

                  {/* 3. الأكاديمية والمدرب */}
                  <td className="px-4 py-3 space-y-1.5">
                    <p className="font-bold text-xs text-foreground">{row.academyName}</p>
                    {row.assignedCoachName ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-extrabold">
                        <UserCheck className="size-3.5" /> ك/ {row.assignedCoachName}
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-muted-foreground">
                        لم يُحدد مدرب
                      </span>
                    )}
                  </td>

                  {/* 4. الاشتراك والحضور */}
                  <td className="px-4 py-3 space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded-md px-2 py-0.5 text-[10px] font-extrabold",
                          row.computedStatus === "active"
                            ? row.daysRemaining <= 5
                              ? "bg-warning/20 text-amber-700"
                              : "bg-success/15 text-success"
                            : "bg-destructive/15 text-destructive",
                        )}
                      >
                        {row.computedStatus === "active"
                          ? row.daysRemaining <= 5
                            ? `ينتهي خلال ${row.daysRemaining} يوم`
                            : "ساري"
                          : "منتهي"}
                      </span>
                      {row.attendedToday && (
                        <span className="rounded-md bg-success/15 text-success px-1.5 py-0.5 text-[10px] font-bold flex items-center gap-0.5">
                          <CheckCircle2 className="size-3" /> حضر اليوم
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground font-bold flex items-center gap-1">
                      <Clock className="size-3" /> ينتهي: {formatDate(row.endDate)}
                    </p>
                    <p className="text-[11px] font-extrabold text-primary">
                      الحضور: {row.attendedCount}
                      {row.trackingMode === "sessions" ? ` / ${row.totalSessions} حصة` : " مرة"}
                    </p>
                    {row.remainingAmount > 0 && (
                      <p className="text-[10px] font-black text-destructive">
                        متبقي: {row.remainingAmount} ج.م
                      </p>
                    )}
                  </td>

                  {/* 5. الملاحظات */}
                  <td className="px-4 py-3 space-y-1.5 max-w-xs">
                    {row.coachNotes ? (
                      <div className="rounded-lg bg-primary/5 border border-primary/20 p-2 text-[11px]">
                        <span className="font-extrabold text-primary block mb-0.5">
                          ملاحظة الإدارة/الكابتن:
                        </span>
                        <p className="text-foreground font-semibold whitespace-pre-wrap leading-relaxed">
                          {row.coachNotes}
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingRow(row)}
                        className="text-[11px] font-bold text-primary hover:underline flex items-center gap-1"
                      >
                        <MessageSquare className="size-3" /> + إضافة ملاحظة للاعب
                      </button>
                    )}

                    {row.customerNotes && (
                      <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-2 text-[10px]">
                        <span className="font-extrabold text-amber-800 dark:text-warning">
                          ملاحظة ولي الأمر:{" "}
                        </span>
                        <span className="font-semibold text-foreground">{row.customerNotes}</span>
                      </div>
                    )}
                  </td>

                  {/* 6. إجراءات */}
                  <td className="px-4 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => setEditingRow(row)}
                      className="inline-flex items-center gap-1 rounded-xl bg-primary/10 border border-primary/25 px-3 py-1.5 text-xs font-extrabold text-primary hover:bg-primary hover:text-white transition"
                    >
                      <Edit3 className="size-3.5" /> تعديل / ملاحظة
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <EditPlayerModal
        row={editingRow}
        coaches={coaches}
        onClose={() => setEditingRow(null)}
        onSaved={loadData}
      />
    </div>
  );
}
