import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { io } from "socket.io-client";
import {
  Medal,
  Users,
  Search,
  QrCode,
  Camera,
  CameraOff,
  ImagePlus,
  CheckCircle2,
  Clock,
  CalendarDays,
  UserPlus,
  RefreshCw,
  Banknote,
  FileImage,
  X,
  ClipboardCheck,
  AlertTriangle,
  Loader2,
  Plus,
  Trash2,
  Sparkles,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useConfirm } from "./useConfirm";
// @ts-expect-error: untyped module
import { BACKEND_URL } from "@/api/axiosConfig";
import {
  fetchVenueAcademySubscriptions,
  createManualAcademySubscription,
  scanAcademyAttendance,
  collectAcademyRemainingCash,
  verifyAcademySiblingOffer,
  renewAcademySubscription,
  // @ts-expect-error: untyped module
} from "@/api/academyApi";

interface VenueAcademy {
  _id: string;
  name: string;
  sportType: string;
  monthlyPrice: number;
  ageGroup?: string;
  minAge?: number | null;
  maxAge?: number | null;
  trackingMode: "days" | "sessions";
  durationDays: number;
  sessionsPerMonth: number;
  scheduleText?: string;
  siblingOffer?: {
    enabled: boolean;
    twoSiblingsPrice: number;
    extraSiblingPrice: number;
    requireProofImage: boolean;
  };
}

interface SubPlayer {
  _id: string;
  name: string;
  age?: number;
  attendedCount: number;
}

interface AttendanceLog {
  _id: string;
  playerId: string;
  playerName: string;
  dateString: string;
  checkedInAt: string;
  method: "qr" | "manual";
  notes?: string;
}

interface SubscriptionItem {
  _id: string;
  academy?: {
    _id: string;
    name: string;
    trackingMode: "days" | "sessions";
    totalSessions?: number;
  };
  subscriptionSource: "app" | "manual";
  guardianName: string;
  guardianPhone: string;
  players: SubPlayer[];
  isSiblingOffer: boolean;
  siblingDiscountAmount: number;
  siblingProofImage?: string;
  siblingVerificationStatus: string;
  trackingMode: "days" | "sessions";
  durationDays: number;
  totalSessions: number;
  startDate?: string;
  endDate?: string;
  totalPrice: number;
  amountPaid: number;
  remainingAmount: number;
  status: string;
  computedStatus: string;
  daysRemaining: number;
  attendedTodayPlayerIds: string[];
  attendanceLogs: AttendanceLog[];
  notes?: string;
}

interface SelectPlayerPrompt {
  subscriptionId: string;
  academyName?: string;
  isSiblingOffer: boolean;
  siblingVerificationStatus: string;
  remainingAmount: number;
  players: {
    _id: string;
    name: string;
    age?: number;
    attendedCount: number;
    attendedToday: boolean;
  }[];
}

const formatDate = (d?: string) => {
  if (!d) return "لم يبدأ بعد";
  return new Date(d).toLocaleDateString("ar-EG", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const formatDateTime = (d?: string) => {
  if (!d) return "---";
  return new Date(d).toLocaleString("ar-EG", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const toEnglishDigits = (str = "") =>
  String(str).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

const resolveAcademyAgeRange = (academy?: {
  minAge?: number | null;
  maxAge?: number | null;
  ageGroup?: string;
}) => {
  if (!academy) return { min: null as number | null, max: null as number | null };

  const hasMin = academy.minAge !== undefined && academy.minAge !== null;
  const hasMax = academy.maxAge !== undefined && academy.maxAge !== null;

  if (hasMin || hasMax) {
    const min = hasMin ? Number(academy.minAge) : null;
    const max = hasMax ? Number(academy.maxAge) : null;
    if (min !== null && max !== null && min > max) {
      return { min: max, max: min };
    }
    return { min, max };
  }

  const normalized = toEnglishDigits(academy.ageGroup || "");
  const nums = (normalized.match(/\d+/g) || [])
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 100);

  const first = nums[0];
  const second = nums[1];
  if (first !== undefined && second !== undefined) {
    return { min: Math.min(first, second), max: Math.max(first, second) };
  }
  if (first !== undefined) {
    if (/(\+|أكبر|فوق|أكثر|اكبر|اكثر)/.test(normalized)) return { min: first, max: null };
    if (/(أقل|اقل|تحت|حتى|حتي)/.test(normalized)) return { min: null, max: first };
    return { min: first, max: first };
  }

  return { min: null, max: null };
};

// --- نافذة سكانر حضور الأكاديمية ---
function AcademyScannerModal({
  isOpen,
  onClose,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [isScanning, setIsScanning] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [selectPrompt, setSelectPrompt] = useState<SelectPlayerPrompt | null>(null);
  const [lastSuccess, setLastSuccess] = useState<{
    message: string;
    warningRemainingCash?: string | null;
    warningSiblingCheck?: string | null;
  } | null>(null);

  const qrRef = useRef<Html5Qrcode | null>(null);
  const busyRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(async () => {
    if (qrRef.current && qrRef.current.isScanning) {
      try {
        await qrRef.current.stop();
        qrRef.current.clear();
      } catch {
        // ignore stop errors
      }
    }
    setIsScanning(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setSelectPrompt(null);
      setLastSuccess(null);
      return;
    }
    const timer = setTimeout(() => {
      if (document.getElementById("academy-qr-reader")) {
        qrRef.current = new Html5Qrcode("academy-qr-reader");
      }
    }, 100);

    return () => {
      clearTimeout(timer);
      stopCamera();
    };
  }, [isOpen, stopCamera]);

  const submitScan = async (payload: {
    qrCode?: string;
    subscriptionId?: string;
    playerId?: string;
  }) => {
    setProcessing(true);
    setLastSuccess(null);
    try {
      const res = await scanAcademyAttendance({ ...payload, method: "qr" });
      if (res.status === "select_player") {
        setSelectPrompt(res.data);
        toast.info("اشتراك عائلي (إخوات): اختر اللاعب الحاضر اليوم");
      } else {
        setSelectPrompt(null);
        setLastSuccess({
          message: res.message || "تم تسجيل الحضور بنجاح ✅",
          warningRemainingCash: res.data?.warningRemainingCash,
          warningSiblingCheck: res.data?.warningSiblingCheck,
        });
        toast.success(res.message || "تم تسجيل الحضور بنجاح ✅");
        onSuccess();
      }
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setProcessing(false);
      busyRef.current = false;
    }
  };

  const startCamera = async () => {
    if (!qrRef.current) {
      if (document.getElementById("academy-qr-reader")) {
        qrRef.current = new Html5Qrcode("academy-qr-reader");
      } else {
        return;
      }
    }
    setLastSuccess(null);
    setSelectPrompt(null);
    try {
      if (qrRef.current.isScanning) await qrRef.current.stop();
      await qrRef.current.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        async (decodedText) => {
          if (busyRef.current) return;
          busyRef.current = true;
          await stopCamera();
          await submitScan({ qrCode: decodedText });
        },
        () => {},
      );
      setIsScanning(true);
    } catch {
      toast.error("تعذر فتح الكاميرا، تأكد من إعطاء صلاحية الكاميرا");
      setIsScanning(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!qrRef.current && document.getElementById("academy-qr-reader")) {
      qrRef.current = new Html5Qrcode("academy-qr-reader");
    }
    if (!qrRef.current) return;
    try {
      await stopCamera();
      const decoded = await qrRef.current.scanFile(file, true);
      await submitScan({ qrCode: decoded });
    } catch {
      toast.error("لم يتم العثور على كود QR واضح في الصورة");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="font-display text-lg font-extrabold flex items-center gap-2 text-primary">
            <QrCode className="size-5" /> مسح حضور الأكاديمية (QR)
          </h3>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded-xl p-1.5 hover:bg-muted text-muted-foreground"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="relative overflow-hidden rounded-2xl border-2 border-border bg-black/5 min-h-[220px] flex items-center justify-center">
          <div id="academy-qr-reader" className="w-full" />
          {!isScanning && !processing && !selectPrompt && !lastSuccess && (
            <div className="flex flex-col items-center gap-2 p-6 text-center text-muted-foreground">
              <Camera className="size-10 text-primary opacity-70" />
              <p className="text-xs font-bold">
                وجّه الكاميرا على كود اشتراك الأكاديمية لتسجيل حضور اليوم فوراً
              </p>
            </div>
          )}
        </div>

        {processing && (
          <div className="flex items-center justify-center gap-2 text-sm font-bold text-primary">
            <Loader2 className="size-5 animate-spin" /> جاري التحقق من الاشتراك وتسجيل الحضور...
          </div>
        )}

        {selectPrompt && (
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-primary flex items-center gap-1">
                <Users className="size-4" /> اشتراك عرض الإخوات ({selectPrompt.academyName})
              </span>
              {selectPrompt.remainingAmount > 0 && (
                <span className="rounded bg-destructive/15 px-2 py-0.5 text-[10px] font-black text-destructive">
                  باقي: {selectPrompt.remainingAmount} ج.م
                </span>
              )}
            </div>
            <p className="text-xs font-bold text-muted-foreground">
              اضغط على اسم اللاعب لتسجيل حضوره اليوم:
            </p>
            <div className="space-y-2">
              {selectPrompt.players.map((pl) => (
                <button
                  key={pl._id}
                  disabled={pl.attendedToday || processing}
                  onClick={() =>
                    submitScan({
                      subscriptionId: selectPrompt.subscriptionId,
                      playerId: pl._id,
                    })
                  }
                  className={cn(
                    "w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-extrabold transition",
                    pl.attendedToday
                      ? "bg-success/10 border-success/30 text-success cursor-default"
                      : "bg-card border-border hover:border-primary hover:bg-primary/5",
                  )}
                >
                  <span>
                    {pl.name} ({pl.attendedCount} حضور)
                  </span>
                  <span>{pl.attendedToday ? "حضر اليوم ✅" : "تسجيل حضور الآن"}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {lastSuccess && (
          <div className="rounded-2xl bg-success/10 border border-success/30 p-4 space-y-2 text-center">
            <CheckCircle2 className="size-9 text-success mx-auto" />
            <p className="text-sm font-extrabold text-success">{lastSuccess.message}</p>
            {lastSuccess.warningRemainingCash && (
              <p className="rounded-lg bg-destructive/15 p-2 text-xs font-bold text-destructive">
                {lastSuccess.warningRemainingCash}
              </p>
            )}
            {lastSuccess.warningSiblingCheck && (
              <p className="rounded-lg bg-warning/20 p-2 text-xs font-bold text-amber-800 dark:text-warning">
                {lastSuccess.warningSiblingCheck}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {!isScanning ? (
            <button
              type="button"
              onClick={startCamera}
              className="gradient-primary w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold text-primary-foreground"
            >
              <Camera className="size-4" />{" "}
              {lastSuccess ? "مسح متدرب آخر" : "افتح الكاميرا وابدأ Scan"}
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-destructive py-3 text-sm font-extrabold text-white"
            >
              <CameraOff className="size-4" /> إغلاق الكاميرا
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileUpload}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-border bg-muted/40 py-2.5 text-xs font-bold hover:bg-muted transition"
          >
            <ImagePlus className="size-4 text-primary" /> أو اختر صورة QR من الجهاز
          </button>
        </div>
      </div>
    </div>
  );
}

// --- نافذة إضافة مشترك كاش يدوياً ---
function ManualSubscribeModal({
  academies,
  isOpen,
  onClose,
  onSuccess,
}: {
  academies: VenueAcademy[];
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [academyId, setAcademyId] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [useSiblingOffer, setUseSiblingOffer] = useState(false);
  const [players, setPlayers] = useState<{ name: string; age: string }[]>([{ name: "", age: "" }]);
  const [amountPaidNow, setAmountPaidNow] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selectedAcademy = academies.find((a) => a._id === academyId);
  const ageRange = useMemo(() => resolveAcademyAgeRange(selectedAcademy), [selectedAcademy]);
  const isAgeRequired = ageRange.min !== null || ageRange.max !== null;

  useEffect(() => {
    const firstAcademy = academies[0];
    if (isOpen && firstAcademy && !academyId) {
      setAcademyId(firstAcademy._id);
    }
  }, [isOpen, academies, academyId]);

  const computedTotal = useMemo(() => {
    if (!selectedAcademy) return 0;
    const count = players.length;
    if (
      useSiblingOffer &&
      count >= 2 &&
      selectedAcademy.siblingOffer?.enabled &&
      selectedAcademy.siblingOffer.twoSiblingsPrice > 0
    ) {
      const two = selectedAcademy.siblingOffer.twoSiblingsPrice;
      const extra =
        selectedAcademy.siblingOffer.extraSiblingPrice > 0
          ? selectedAcademy.siblingOffer.extraSiblingPrice
          : two / 2;
      return count === 2 ? two : two + (count - 2) * extra;
    }
    return selectedAcademy.monthlyPrice * count;
  }, [selectedAcademy, players.length, useSiblingOffer]);

  useEffect(() => {
    if (computedTotal > 0) setAmountPaidNow(String(computedTotal));
  }, [computedTotal]);

  const ageHintText = (() => {
    if (ageRange.min !== null && ageRange.max !== null) {
      return ageRange.min === ageRange.max
        ? `العمر المسموح: ${ageRange.min} سنة فقط`
        : `العمر المسموح: من ${ageRange.min} إلى ${ageRange.max} سنة`;
    }
    if (ageRange.min !== null) return `الحد الأدنى للعمر: ${ageRange.min} سنة`;
    if (ageRange.max !== null) return `الحد الأقصى للعمر: ${ageRange.max} سنة`;
    return "";
  })();

  const handleToggleSibling = (checked: boolean) => {
    setUseSiblingOffer(checked);
    if (checked && players.length < 2) {
      setPlayers((prev) => [...prev, { name: "", age: "" }]);
    } else if (!checked && players.length > 1) {
      setPlayers((prev) => [prev[0] ?? { name: "", age: "" }]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!academyId) {
      toast.error("اختر الأكاديمية");
      return;
    }
    if (players.some((p) => !p.name.trim())) {
      toast.error("اكتب اسم كل لاعب");
      return;
    }

    for (const p of players) {
      const pName = p.name.trim();
      const rawAge = p.age.trim();
      if (isAgeRequired) {
        const ageNum = Number(rawAge);
        if (!rawAge || !Number.isFinite(ageNum)) {
          toast.error(`يرجى إدخال سن اللاعب "${pName}"`);
          return;
        }
        if (ageRange.min !== null && ageRange.max !== null) {
          if (ageRange.min === ageRange.max && ageNum !== ageRange.min) {
            toast.error(`سن اللاعب "${pName}" يجب أن يكون ${ageRange.min} سنة فقط`);
            return;
          }
          if (ageNum < ageRange.min || ageNum > ageRange.max) {
            toast.error(
              `سن اللاعب "${pName}" (${ageNum}) يجب أن يكون بين ${ageRange.min} و ${ageRange.max} سنة`,
            );
            return;
          }
        } else if (ageRange.min !== null && ageNum < ageRange.min) {
          toast.error(`سن اللاعب "${pName}" (${ageNum}) لا يقل عن ${ageRange.min} سنة`);
          return;
        } else if (ageRange.max !== null && ageNum > ageRange.max) {
          toast.error(`سن اللاعب "${pName}" (${ageNum}) لا يزيد عن ${ageRange.max} سنة`);
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      await createManualAcademySubscription(academyId, {
        guardianName,
        guardianPhone,
        useSiblingOffer,
        players: players.map((p) => ({
          name: p.name.trim(),
          age: p.age.trim() ? Number(p.age) : undefined,
        })),
        amountPaidNow: Number(amountPaidNow || 0),
        notes: notes.trim(),
      });
      toast.success("تم تسجيل المشترك وتفعيل اشتراكه بنجاح ✅");
      setGuardianName("");
      setGuardianPhone("");
      setPlayers([{ name: "", age: "" }]);
      setUseSiblingOffer(false);
      setNotes("");
      onSuccess();
      onClose();
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
          <h3 className="font-display text-lg font-extrabold flex items-center gap-2 text-primary">
            <UserPlus className="size-5" /> تسجيل مشترك أكاديمية يدوياً (كاش)
          </h3>
          <button onClick={onClose} className="rounded-xl p-1.5 hover:bg-muted">
            <X className="size-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-muted-foreground">الأكاديمية</label>
            <select
              value={academyId}
              onChange={(e) => {
                setAcademyId(e.target.value);
                setUseSiblingOffer(false);
              }}
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-bold"
            >
              {academies.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.name} ({a.monthlyPrice} ج.م)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground">
                اسم ولي الأمر / المشترك *
              </label>
              <input
                type="text"
                required
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="الاسم الكامل"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground">رقم الموبايل *</label>
              <input
                type="text"
                required
                dir="ltr"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                placeholder="01xxxxxxxxx"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold"
              />
            </div>
          </div>

          {selectedAcademy?.siblingOffer?.enabled && (
            <label className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 cursor-pointer">
              <div>
                <span className="text-xs font-extrabold text-emerald-700 block">
                  تطبيق عرض الإخوات ({selectedAcademy.siblingOffer.twoSiblingsPrice} ج.م للاثنين)
                </span>
                <span className="text-[10px] text-muted-foreground">
                  يشترط كتابة الاسم ثلاثياً (الاسم + الأب + الجد) لكل أخ
                </span>
              </div>
              <input
                type="checkbox"
                checked={useSiblingOffer}
                onChange={(e) => handleToggleSibling(e.target.checked)}
                className="size-4 accent-emerald-600"
              />
            </label>
          )}

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <div>
                <label className="text-xs font-bold text-muted-foreground block">
                  بيانات اللاعبين
                </label>
                {ageHintText && (
                  <span className="text-[11px] font-bold text-primary">{ageHintText}</span>
                )}
              </div>
              {useSiblingOffer && (
                <button
                  type="button"
                  onClick={() => setPlayers((prev) => [...prev, { name: "", age: "" }])}
                  className="flex items-center gap-1 text-xs font-bold text-primary"
                >
                  <Plus className="size-3.5" /> إضافة أخ آخر
                </button>
              )}
            </div>
            {players.map((pl, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder={useSiblingOffer ? `اسم الأخ ${idx + 1} ثلاثياً` : "اسم اللاعب"}
                  value={pl.name}
                  onChange={(e) =>
                    setPlayers((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item)),
                    )
                  }
                  className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
                />
                <input
                  type="number"
                  required={isAgeRequired}
                  min={ageRange.min ?? 3}
                  max={ageRange.max ?? 80}
                  placeholder={isAgeRequired ? "السن *" : "السن"}
                  value={pl.age}
                  onChange={(e) =>
                    setPlayers((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, age: e.target.value } : item)),
                    )
                  }
                  className="w-24 rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold"
                />
                {players.length > (useSiblingOffer ? 2 : 1) && (
                  <button
                    type="button"
                    onClick={() => setPlayers((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-xl bg-destructive/10 p-2 text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted/40 p-3 border border-border">
            <div>
              <span className="text-[11px] font-bold text-muted-foreground block">
                الإجمالي المطلوب:
              </span>
              <span className="font-display text-lg font-black text-primary">
                {computedTotal} ج.م
              </span>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground">
                المدفوع كاش الآن (ج.م)
              </label>
              <input
                type="number"
                min="0"
                max={computedTotal}
                value={amountPaidNow}
                onChange={(e) => setAmountPaidNow(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm font-black"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-muted-foreground">ملاحظات (اختياري)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="أي ملاحظة عن المشترك أو الدفع..."
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="gradient-primary w-full rounded-xl py-3 text-sm font-extrabold text-primary-foreground disabled:opacity-50"
          >
            {submitting ? "جاري التسجيل..." : "تأكيد الاشتراك وتفعيل الشهر"}
          </button>
        </form>
      </div>
    </div>
  );
}

// --- نافذة سجل الحضور والغياب لكل مشترك ---
function AttendanceHistoryModal({
  sub,
  onClose,
  onManualCheckIn,
}: {
  sub: SubscriptionItem | null;
  onClose: () => void;
  onManualCheckIn: (subId: string, playerId: string) => Promise<void>;
}) {
  const [markingId, setMarkingId] = useState<string | null>(null);
  if (!sub) return null;

  const logs = [...(sub.attendanceLogs || [])].sort(
    (a, b) => new Date(b.checkedInAt).getTime() - new Date(a.checkedInAt).getTime(),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-5 shadow-2xl max-h-[88vh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h3 className="font-display text-base sm:text-lg font-extrabold flex items-center gap-2 text-primary">
              <ClipboardCheck className="size-5" /> سجل الحضور والمتابعة
            </h3>
            <p className="text-xs font-bold text-muted-foreground mt-0.5">
              {sub.guardianName} — {sub.academy?.name}
            </p>
          </div>
          <button onClick={onClose} className="rounded-xl p-1.5 hover:bg-muted">
            <X className="size-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-2xl bg-muted/40 p-3.5 text-xs border border-border">
          <div>
            <span className="text-muted-foreground block">بداية الشهر:</span>
            <strong className="text-foreground">{formatDate(sub.startDate)}</strong>
          </div>
          <div>
            <span className="text-muted-foreground block">نهاية الشهر:</span>
            <strong className="text-foreground">{formatDate(sub.endDate)}</strong>
          </div>
        </div>

        {sub.notes && sub.notes.trim() !== "" && (
          <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs">
            <span className="font-extrabold text-amber-800 dark:text-warning flex items-center gap-1.5 mb-1">
              <MessageSquare className="size-3.5 shrink-0" /> ملاحظات العميل:
            </span>
            <p className="font-semibold text-foreground leading-relaxed whitespace-pre-wrap">
              {sub.notes}
            </p>
          </div>
        )}

        <div className="space-y-2">
          <h4 className="text-xs font-extrabold text-muted-foreground">اللاعبون وتسجيل اليوم:</h4>
          {sub.players.map((pl) => {
            const attendedToday = sub.attendedTodayPlayerIds.includes(pl._id);
            const remainingSessions =
              sub.trackingMode === "sessions"
                ? Math.max((sub.totalSessions || 8) - pl.attendedCount, 0)
                : null;

            return (
              <div
                key={pl._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background p-3"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-extrabold">{pl.name}</p>
                    {pl.age !== undefined && pl.age !== null && (
                      <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                        {pl.age} سنة
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-bold text-muted-foreground">
                    حضر: <span className="text-primary">{pl.attendedCount}</span> مرة
                    {remainingSessions !== null && ` • متبقي ${remainingSessions} حصة`}
                  </p>
                </div>
                {sub.computedStatus === "active" &&
                  (attendedToday ? (
                    <span className="rounded-lg bg-success/15 px-3 py-1.5 text-xs font-extrabold text-success">
                      حضر اليوم ✅
                    </span>
                  ) : (
                    <button
                      disabled={markingId === pl._id}
                      onClick={async () => {
                        setMarkingId(pl._id);
                        await onManualCheckIn(sub._id, pl._id);
                        setMarkingId(null);
                      }}
                      className="rounded-lg bg-primary/10 border border-primary/25 px-3 py-1.5 text-xs font-extrabold text-primary hover:bg-primary hover:text-white transition"
                    >
                      {markingId === pl._id ? "جاري..." : "+ تسجيل حضور اليوم"}
                    </button>
                  ))}
              </div>
            );
          })}
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-extrabold text-muted-foreground">
            سجل أيام الحضور ({logs.length}):
          </h4>
          {logs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border py-6 text-center text-xs font-bold text-muted-foreground">
              لم يتم تسجيل أي حضور لهذا الاشتراك بعد.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {logs.map((log) => (
                <div
                  key={log._id}
                  className="flex items-center justify-between rounded-xl bg-muted/30 px-3 py-2 text-xs border border-border/60"
                >
                  <div>
                    <span className="font-extrabold text-foreground">{log.playerName}</span>
                    <span className="mx-2 text-muted-foreground">•</span>
                    <span className="text-muted-foreground font-bold">
                      {formatDateTime(log.checkedInAt)}
                    </span>
                  </div>
                  <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-extrabold text-primary">
                    {log.method === "qr" ? "QR Scan" : "يدوي"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- المكون الرئيسي لصفحة الأكاديميات للمالك ---
export function VenueAcademiesView({ venueId }: { venueId: string }) {
  const [academies, setAcademies] = useState<VenueAcademy[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedAcademyId, setSelectedAcademyId] = useState("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "expiring" | "expired" | "siblings"
  >("all");
  const [search, setSearch] = useState("");

  const [showScanner, setShowScanner] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [historySub, setHistorySub] = useState<SubscriptionItem | null>(null);

  const { confirm, ConfirmDialog } = useConfirm();

  const loadData = useCallback(async () => {
    if (!venueId) return;
    setLoading(true);
    try {
      const res = await fetchVenueAcademySubscriptions(venueId);
      setAcademies(res.academies || []);
      setSubscriptions(res.subscriptions || []);
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setLoading(false);
    }
  }, [venueId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // تحديث لحظي بالناس اللي بتشترك أو بتحضر في الأكاديمية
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

  // تحديث نافذة السجل تلقائياً لو مفتوحة
  useEffect(() => {
    if (historySub) {
      const fresh = subscriptions.find((s) => s._id === historySub._id);
      if (fresh) setHistorySub(fresh);
    }
  }, [subscriptions, historySub]);

  const handleManualCheckIn = async (subId: string, playerId: string) => {
    try {
      const res = await scanAcademyAttendance({
        subscriptionId: subId,
        playerId,
        method: "manual",
      });
      toast.success(res.message || "تم تسجيل الحضور بنجاح ✅");
      await loadData();
    } catch (err: unknown) {
      toast.error(err as string);
    }
  };

  const handleCollectRemaining = async (sub: SubscriptionItem) => {
    const ok = await confirm(
      `تأكيد استلام باقي الاشتراك كاش في النادي (${sub.remainingAmount} ج.م) من ${sub.guardianName}؟`,
    );
    if (!ok) return;
    try {
      await collectAcademyRemainingCash(sub._id, { amount: sub.remainingAmount });
      toast.success("تم تحصيل المبلغ المتبقي وتوثيقه بنجاح ✅");
      loadData();
    } catch (err: unknown) {
      toast.error(err as string);
    }
  };

  const handleSiblingCheck = async (sub: SubscriptionItem, decision: "verified" | "rejected") => {
    const msg =
      decision === "verified"
        ? "تأكيد أن اللاعبين إخوة واعتماد الخصم؟"
        : `رفض عرض الإخوات؟ سيتم إضافة فرق الخصم (${sub.siblingDiscountAmount} ج.م) على المتبقي للدفع كاش.`;
    const ok = await confirm(msg);
    if (!ok) return;
    try {
      await verifyAcademySiblingOffer(sub._id, decision);
      toast.success(
        decision === "verified"
          ? "تم اعتماد عرض الإخوات ✅"
          : "تم رفض العرض وإضافة فرق السعر على المتبقي",
      );
      loadData();
    } catch (err: unknown) {
      toast.error(err as string);
    }
  };

  const handleRenew = async (sub: SubscriptionItem) => {
    const ok = await confirm(`تجديد اشتراك "${sub.guardianName}" لشهر جديد (كاش)؟`);
    if (!ok) return;
    try {
      await renewAcademySubscription(sub._id);
      toast.success("تم تجديد الاشتراك لشهر جديد بنجاح ✅");
      loadData();
    } catch (err: unknown) {
      toast.error(err as string);
    }
  };

  const filteredSubs = useMemo(() => {
    return subscriptions.filter((sub) => {
      if (selectedAcademyId !== "all" && sub.academy?._id !== selectedAcademyId) return false;
      if (statusFilter === "active" && sub.computedStatus !== "active") return false;
      if (statusFilter === "expired" && !["expired", "completed"].includes(sub.computedStatus))
        return false;
      if (
        statusFilter === "expiring" &&
        !(sub.computedStatus === "active" && sub.daysRemaining <= 5)
      )
        return false;
      if (statusFilter === "siblings" && !sub.isSiblingOffer) return false;

      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        sub.guardianName.toLowerCase().includes(q) ||
        sub.guardianPhone.includes(q) ||
        sub.players.some((p) => p.name.toLowerCase().includes(q))
      );
    });
  }, [subscriptions, selectedAcademyId, statusFilter, search]);

  const activeCount = subscriptions.filter((s) => s.computedStatus === "active").length;
  const attendedTodayCount = subscriptions.reduce(
    (sum, s) => sum + (s.attendedTodayPlayerIds?.length || 0),
    0,
  );
  const siblingsCount = subscriptions.filter((s) => s.isSiblingOffer).length;

  // كارت شيك في المنتصف يظهر للمالك الذي لا يملك أكاديمية مسجلة حالياً
  if (!loading && academies.length === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4 animate-in fade-in">
        <div className="card-surface relative overflow-hidden max-w-lg w-full p-7 sm:p-9 text-center space-y-5 border border-primary/25 shadow-md">
          <div className="pointer-events-none absolute -top-12 -right-12 size-36 rounded-full bg-primary/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-12 -left-12 size-36 rounded-full bg-emerald-500/10 blur-2xl" />

          <div className="relative mx-auto size-20 rounded-3xl bg-card border border-primary/20 p-2 shadow-lg flex items-center justify-center">
            <img
              src="/logo.png"
              onError={(e) => {
                e.currentTarget.src = "https://mla3balexandria-api.online/assets/logo.png";
              }}
              alt="Tigi-Hagz"
              className="h-full w-full object-contain rounded-2xl"
            />
          </div>

          <div className="relative space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-extrabold text-primary border border-primary/20">
              <Sparkles className="size-3.5" /> نظام الأكاديميات من Tigi-Hagz
            </span>
            <h3 className="font-display text-xl font-extrabold text-foreground">
              لا توجد أكاديمية مفعّلة في هذا النادي حالياً
            </h3>
            <p className="text-xs sm:text-sm font-semibold text-muted-foreground leading-relaxed">
              عندك أكاديمية تدريب في النادي؟ تقدر تدير كل اشتراكاتك الشهرية ومتابعة اللاعبين من مكان
              واحد وبحسابات منفصلة تماماً عن حجوزات الملاعب.
            </p>
          </div>

          <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-right text-xs font-bold">
            <div className="flex items-center gap-2 rounded-xl bg-muted/50 border border-border/70 px-3 py-2.5">
              <QrCode className="size-4 text-primary shrink-0" />
              <span>كارنيه QR لتسجيل الحضور والغياب</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-muted/50 border border-border/70 px-3 py-2.5">
              <CalendarDays className="size-4 text-primary shrink-0" />
              <span>متابعة بداية ونهاية الشهر والحصص</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-muted/50 border border-border/70 px-3 py-2.5">
              <Users className="size-4 text-primary shrink-0" />
              <span>دعم خصومات وعروض الإخوات</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-muted/50 border border-border/70 px-3 py-2.5">
              <Banknote className="size-4 text-primary shrink-0" />
              <span>تحصيل أونلاين أو عربون بحساب منفصل</span>
            </div>
          </div>

          <div className="relative rounded-2xl bg-primary/5 border border-dashed border-primary/30 px-4 py-3 text-xs font-extrabold text-primary">
            تواصل مع إدارة منصة Tigi-Hagz لإضافة وتفعيل الأكاديمية الخاصة بناديك فوراً.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 animate-in fade-in pb-10">
      <ConfirmDialog />

      {/* الهيدر وأزرار السكان والإضافة */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
            <Medal className="size-6 text-primary" /> متابعة الأكاديميات والحضور
          </h2>
          <p className="text-xs font-bold text-muted-foreground mt-0.5">
            تتحدث القائمة تلقائياً مع كل اشتراك جديد أو عملية مسح حضور (QR)
          </p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setShowScanner(true)}
            className="gradient-primary flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-extrabold text-primary-foreground shadow-sm"
          >
            <QrCode className="size-4" /> مسح حضور (QR Scan)
          </button>
          <button
            type="button"
            onClick={() => setShowManualModal(true)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-primary hover:bg-primary hover:text-white transition"
          >
            <UserPlus className="size-4" /> + تسجيل مشترك كاش
          </button>
        </div>
      </div>

      {/* ملخص سريع */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card-surface p-4 border-b-4 border-b-primary">
          <p className="text-xs font-bold text-muted-foreground">إجمالي المشتركين النشطين</p>
          <p className="font-display text-2xl font-black text-primary mt-1">{activeCount}</p>
        </div>
        <div className="card-surface p-4 border-b-4 border-b-success">
          <p className="text-xs font-bold text-muted-foreground">حضور اليوم</p>
          <p className="font-display text-2xl font-black text-success mt-1">{attendedTodayCount}</p>
        </div>
        <div className="card-surface p-4 border-b-4 border-b-info">
          <p className="text-xs font-bold text-muted-foreground">عدد الأكاديميات بالنادي</p>
          <p className="font-display text-2xl font-black text-info mt-1">{academies.length}</p>
        </div>
        <div className="card-surface p-4 border-b-4 border-b-warning">
          <p className="text-xs font-bold text-muted-foreground">اشتراكات عرض الإخوات</p>
          <p className="font-display text-2xl font-black text-warning mt-1">{siblingsCount}</p>
        </div>
      </div>

      {/* فلاتر البحث والأكاديمية */}
      <div className="card-surface p-4 flex flex-col lg:flex-row gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 w-full lg:w-auto">
          {academies.length > 1 && (
            <select
              value={selectedAcademyId}
              onChange={(e) => setSelectedAcademyId(e.target.value)}
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
            >
              <option value="all">كل أكاديميات النادي</option>
              {academies.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}

          {[
            { id: "all", label: "الكل" },
            { id: "active", label: "ساري" },
            { id: "expiring", label: "قرب ينتهي" },
            { id: "expired", label: "منتهي" },
            { id: "siblings", label: "عرض الإخوات" },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() =>
                setStatusFilter(f.id as "all" | "active" | "expiring" | "expired" | "siblings")
              }
              className={cn(
                "rounded-xl px-3 py-2 text-xs font-extrabold transition",
                statusFilter === f.id
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="size-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="دور باسم اللاعب أو الرقم..."
            className="w-full rounded-xl border border-border bg-background pr-9 pl-3 py-2 text-xs font-bold outline-none focus:border-primary"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : filteredSubs.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm font-bold text-muted-foreground border border-dashed border-border">
          لا يوجد مشتركون في هذا القسم حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredSubs.map((sub) => {
            const isExpiringSoon = sub.computedStatus === "active" && sub.daysRemaining <= 5;
            return (
              <div
                key={sub._id}
                className={cn(
                  "card-surface p-4 flex flex-col justify-between gap-3 border-r-4",
                  sub.computedStatus === "active"
                    ? isExpiringSoon
                      ? "border-r-warning"
                      : "border-r-success"
                    : sub.computedStatus === "pending_payment"
                      ? "border-r-info"
                      : "border-r-destructive",
                )}
              >
                <div className="space-y-3">
                  {/* هيدر البطاقة */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                        {sub.academy?.name || "أكاديمية"}
                      </span>
                      <h3 className="font-extrabold text-sm mt-1">{sub.guardianName}</h3>
                      <p className="text-xs font-bold text-muted-foreground" dir="ltr">
                        {sub.guardianPhone}
                      </p>
                    </div>

                    <span
                      className={cn(
                        "rounded-lg px-2.5 py-1 text-[10px] font-extrabold shrink-0",
                        sub.computedStatus === "active"
                          ? isExpiringSoon
                            ? "bg-warning/20 text-amber-700"
                            : "bg-success/15 text-success"
                          : sub.computedStatus === "pending_payment"
                            ? "bg-info/15 text-info"
                            : "bg-destructive/15 text-destructive",
                      )}
                    >
                      {sub.computedStatus === "active"
                        ? isExpiringSoon
                          ? `ينتهي خلال ${sub.daysRemaining} يوم`
                          : "ساري"
                        : sub.computedStatus === "pending_payment"
                          ? "بانتظار الدفع"
                          : "منتهي"}
                    </span>
                  </div>

                  {/* تنبيه عرض الإخوات */}
                  {sub.isSiblingOffer && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-extrabold text-emerald-700">
                        <span className="flex items-center gap-1">
                          <Users className="size-3.5" /> مسجل بعرض الإخوات
                        </span>
                        <span>خصم {sub.siblingDiscountAmount} ج</span>
                      </div>
                      {sub.siblingProofImage && (
                        <a
                          href={`${BACKEND_URL}${sub.siblingProofImage}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-info underline"
                        >
                          <FileImage className="size-3" /> عرض صورة الإثبات
                        </a>
                      )}
                      {sub.siblingVerificationStatus === "pending_venue_check" && (
                        <div className="flex gap-1.5 pt-1">
                          <button
                            onClick={() => handleSiblingCheck(sub, "verified")}
                            className="flex-1 rounded-lg bg-success text-white py-1 text-[10px] font-extrabold"
                          >
                            اعتماد الإخوة
                          </button>
                          <button
                            onClick={() => handleSiblingCheck(sub, "rejected")}
                            className="flex-1 rounded-lg bg-destructive text-white py-1 text-[10px] font-extrabold"
                          >
                            رفض (+{sub.siblingDiscountAmount} ج)
                          </button>
                        </div>
                      )}
                      {sub.siblingVerificationStatus === "verified" && (
                        <p className="text-[10px] font-bold text-success">
                          ✅ تم التحقق من صلة القرابة
                        </p>
                      )}
                      {sub.siblingVerificationStatus === "rejected" && (
                        <p className="text-[10px] font-bold text-destructive flex items-center gap-1">
                          <AlertTriangle className="size-3" /> تم رفض العرض وإضافة الفرق على المتبقي
                        </p>
                      )}
                    </div>
                  )}

                  {/* تواريخ بداية ونهاية الشهر */}
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/40 p-2.5 text-[11px] border border-border/60">
                    <div>
                      <span className="text-muted-foreground flex items-center gap-1">
                        <CalendarDays className="size-3" /> بداية الشهر:
                      </span>
                      <strong className="text-foreground">{formatDate(sub.startDate)}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Clock className="size-3" /> نهاية الشهر:
                      </span>
                      <strong className="text-foreground">{formatDate(sub.endDate)}</strong>
                    </div>
                  </div>

                  {/* قائمة اللاعبين والسن وعداد الحضور */}
                  <div className="space-y-1.5">
                    {sub.players.map((pl) => {
                      const attendedToday = sub.attendedTodayPlayerIds.includes(pl._id);
                      return (
                        <div
                          key={pl._id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-background px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-extrabold">{pl.name}</span>
                              {pl.age !== undefined && pl.age !== null && (
                                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                                  {pl.age} سنة
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] font-bold text-muted-foreground">
                              الحضور: {pl.attendedCount}
                              {sub.trackingMode === "sessions"
                                ? ` / ${sub.totalSessions} حصة`
                                : " مرة"}
                            </span>
                          </div>
                          {sub.computedStatus === "active" &&
                            (attendedToday ? (
                              <span className="rounded-md bg-success/15 px-2 py-0.5 text-[10px] font-extrabold text-success shrink-0">
                                حضر اليوم ✓
                              </span>
                            ) : (
                              <button
                                onClick={() => handleManualCheckIn(sub._id, pl._id)}
                                className="rounded-md bg-primary/10 px-2.5 py-1 text-[10px] font-extrabold text-primary hover:bg-primary hover:text-white transition shrink-0"
                              >
                                تسجيل حضور
                              </button>
                            ))}
                        </div>
                      );
                    })}
                  </div>

                  {/* ملاحظات العميل */}
                  {sub.notes && sub.notes.trim() !== "" && (
                    <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-2.5 text-[11px]">
                      <span className="font-extrabold text-amber-800 dark:text-warning flex items-center gap-1 mb-0.5">
                        <MessageSquare className="size-3 shrink-0" /> ملاحظات العميل:
                      </span>
                      <p className="font-semibold text-foreground leading-relaxed whitespace-pre-wrap">
                        {sub.notes}
                      </p>
                    </div>
                  )}

                  {/* الماليات والمتبقي */}
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-bold text-muted-foreground">
                      المدفوع: <strong className="text-foreground">{sub.amountPaid}</strong> من{" "}
                      {sub.totalPrice} ج.م
                    </span>
                    {sub.status === "pending_payment" ? (
                      <span className="rounded-md bg-info/15 px-2 py-0.5 text-[11px] font-extrabold text-info">
                        بانتظار تأكيد الأونلاين
                      </span>
                    ) : sub.remainingAmount > 0 ? (
                      <span className="rounded-md bg-destructive/15 px-2 py-0.5 text-[11px] font-black text-destructive">
                        باقي: {sub.remainingAmount} ج.م
                      </span>
                    ) : (
                      <span className="rounded-md bg-success/15 px-2 py-0.5 text-[10px] font-extrabold text-success flex items-center gap-1">
                        <CheckCircle2 className="size-3" /> خالص
                      </span>
                    )}
                  </div>
                </div>

                {/* أزرار الإجراءات */}
                <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                  <button
                    type="button"
                    onClick={() => setHistorySub(sub)}
                    className="flex-1 flex items-center justify-center gap-1 rounded-xl border border-border bg-muted/40 py-2 text-[11px] font-extrabold hover:bg-muted transition"
                  >
                    <ClipboardCheck className="size-3.5 text-primary" /> سجل الحضور
                  </button>

                  {sub.remainingAmount > 0 && sub.status !== "pending_payment" && (
                    <button
                      type="button"
                      onClick={() => handleCollectRemaining(sub)}
                      className="flex-1 flex items-center justify-center gap-1 rounded-xl bg-success/15 text-success border border-success/30 py-2 text-[11px] font-extrabold hover:bg-success hover:text-white transition"
                    >
                      <Banknote className="size-3.5" /> تحصيل {sub.remainingAmount} ج
                    </button>
                  )}

                  {["expired", "completed"].includes(sub.computedStatus) && (
                    <button
                      type="button"
                      onClick={() => handleRenew(sub)}
                      className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-primary text-primary-foreground py-2 text-xs font-extrabold"
                    >
                      <RefreshCw className="size-3.5" /> تجديد الاشتراك لشهر جديد
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AcademyScannerModal
        isOpen={showScanner}
        onClose={() => setShowScanner(false)}
        onSuccess={loadData}
      />

      <ManualSubscribeModal
        academies={academies}
        isOpen={showManualModal}
        onClose={() => setShowManualModal(false)}
        onSuccess={loadData}
      />

      <AttendanceHistoryModal
        sub={historySub}
        onClose={() => setHistorySub(null)}
        onManualCheckIn={handleManualCheckIn}
      />
    </div>
  );
}
