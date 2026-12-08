import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { io } from "socket.io-client";
import {
  X,
  Medal,
  Users,
  Plus,
  Trash2,
  UploadCloud,
  Copy,
  Check,
  Wallet,
  CalendarDays,
  Clock,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
// @ts-expect-error: untyped module
import { BACKEND_URL } from "@/api/axiosConfig";
import {
  subscribeToAcademy,
  submitAcademyPaymentProof,
  fetchAcademyPaymentStatus,
  // @ts-expect-error: untyped module
} from "@/api/academyApi";

export interface PublicAcademy {
  _id: string;
  name: string;
  venue?: {
    _id: string;
    name: string;
    address?: { city?: string; area?: string };
    phone?: string;
    locationUrl?: string;
    image?: string;
  };
  sportType: string;
  description?: string;
  ageGroup?: string;
  minAge?: number | null;
  maxAge?: number | null;
  scheduleText?: string;
  trainingDays?: number[];
  image?: string;
  monthlyPrice: number;
  paymentMode: "full" | "deposit";
  depositType: "percentage" | "fixed";
  depositValue: number;
  trackingMode: "days" | "sessions";
  durationDays: number;
  sessionsPerMonth: number;
  siblingOffer?: {
    enabled: boolean;
    twoSiblingsPrice: number;
    extraSiblingPrice: number;
    requireProofImage: boolean;
  };
}

interface CreatedPaymentInfo {
  id: string;
  method: string;
  baseAmount: number;
  amount: number;
  expiresAt: string;
  instructions: {
    identifier: string;
    accountName: string;
  };
}

interface Props {
  academy: PublicAcademy | null;
  isOpen: boolean;
  onClose: () => void;
}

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

export function AcademySubscribeModal({ academy, isOpen, onClose }: Props) {
  const navigate = useNavigate();

  const [step, setStep] = useState<"form" | "payment" | "confirmed_auto" | "done">("form");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [useSiblingOffer, setUseSiblingOffer] = useState(false);
  const [players, setPlayers] = useState<{ name: string; age: string }[]>([{ name: "", age: "" }]);
  const [siblingProofFile, setSiblingProofFile] = useState<File | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"vodafone_cash" | "instapay">("vodafone_cash");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // خطوة الدفع والتأكيد الآلي
  const [paymentInfo, setPaymentInfo] = useState<CreatedPaymentInfo | null>(null);
  const [copiedField, setCopiedField] = useState<"amount" | "identifier" | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [showManualUpload, setShowManualUpload] = useState(false);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [senderPhone, setSenderPhone] = useState("");
  const [manualTrxId, setManualTrxId] = useState("");
  const [uploadingProof, setUploadingProof] = useState(false);

  const siblingFileRef = useRef<HTMLInputElement | null>(null);
  const proofFileRef = useRef<HTMLInputElement | null>(null);

  const isLoggedIn = Boolean(
    typeof window !== "undefined" &&
    (localStorage.getItem("token") || sessionStorage.getItem("token")),
  );

  const ageRange = useMemo(() => resolveAcademyAgeRange(academy ?? undefined), [academy]);
  const isAgeRequired = ageRange.min !== null || ageRange.max !== null;

  // تهيئة البيانات عند فتح النافذة
  useEffect(() => {
    if (!isOpen || !academy) return;
    setStep("form");
    setUseSiblingOffer(false);
    setPlayers([{ name: "", age: "" }]);
    setSiblingProofFile(null);
    setPaymentMethod("vodafone_cash");
    setNotes("");
    setPaymentInfo(null);
    setShowManualUpload(false);
    setProofFile(null);
    setManualTrxId("");

    const rawUser = localStorage.getItem("userData") || sessionStorage.getItem("userData");
    if (rawUser) {
      try {
        const u = JSON.parse(rawUser);
        setGuardianName(u.name || "");
        setGuardianPhone(u.phone || "");
        setSenderPhone(u.phone || "");
      } catch {
        // ignore parse error
      }
    }
  }, [isOpen, academy]);

  // عدّاد تنازلي لمهلة الدفع الآلي
  useEffect(() => {
    if (step !== "payment" || !paymentInfo?.expiresAt) return;
    const updateTimer = () => {
      const diff = Math.max(
        Math.floor((new Date(paymentInfo.expiresAt).getTime() - Date.now()) / 1000),
        0,
      );
      setSecondsLeft(diff);
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [step, paymentInfo?.expiresAt]);

  // الاستماع اللحظي للتأكيد الآلي عبر SMS (Socket.io + فحص احتياطي كل 5 ثوانٍ)
  useEffect(() => {
    if (step !== "payment" || !paymentInfo?.id) return;

    const handleAutoConfirmed = () => {
      setStep("confirmed_auto");
      toast.success("تم استلام التحويل وتفعيل اشتراكك تلقائياً ✅");
    };

    const rawUser = localStorage.getItem("userData") || sessionStorage.getItem("userData");
    let userId = "";
    if (rawUser) {
      try {
        const parsed = JSON.parse(rawUser);
        userId = parsed._id || parsed.id || "";
      } catch {
        // ignore
      }
    }

    const socket = io(BACKEND_URL, {
      auth: (cb) => cb({ token: localStorage.getItem("token") || sessionStorage.getItem("token") }),
    });

    if (userId) {
      socket.on(`academy-subscription-confirmed-${userId}`, (data: { paymentId?: string }) => {
        if (!data?.paymentId || data.paymentId === paymentInfo.id) {
          handleAutoConfirmed();
        }
      });
    }

    const pollInterval = setInterval(async () => {
      try {
        const statusRes = await fetchAcademyPaymentStatus(paymentInfo.id);
        if (statusRes?.status === "verified" || statusRes?.subscriptionStatus === "active") {
          handleAutoConfirmed();
        }
      } catch {
        // تجاهل أخطاء الشبكة المؤقتة أثناء الفحص
      }
    }, 5000);

    return () => {
      socket.disconnect();
      clearInterval(pollInterval);
    };
  }, [step, paymentInfo?.id]);

  // حساب الأسعار والمبلغ المطلوب أونلاين الآن
  const pricing = useMemo(() => {
    if (!academy) {
      return {
        originalPrice: 0,
        totalPrice: 0,
        discount: 0,
        dueNow: 0,
        remainingInVenue: 0,
      };
    }

    const count = Math.max(players.length, 1);
    const originalPrice = Number((academy.monthlyPrice * count).toFixed(2));
    let totalPrice = originalPrice;

    if (
      useSiblingOffer &&
      count >= 2 &&
      academy.siblingOffer?.enabled &&
      academy.siblingOffer.twoSiblingsPrice > 0
    ) {
      const two = academy.siblingOffer.twoSiblingsPrice;
      const extra =
        academy.siblingOffer.extraSiblingPrice > 0
          ? academy.siblingOffer.extraSiblingPrice
          : Number((two / 2).toFixed(2));
      const discounted = count === 2 ? two : two + (count - 2) * extra;
      if (discounted < originalPrice) {
        totalPrice = Number(discounted.toFixed(2));
      }
    }

    const discount = Number(Math.max(originalPrice - totalPrice, 0).toFixed(2));

    let dueNow = totalPrice;
    if (academy.paymentMode === "deposit") {
      if (academy.depositType === "fixed") {
        dueNow = Math.min(Number(academy.depositValue || 0) * count, totalPrice);
      } else {
        const pct = Math.min(Math.max(Number(academy.depositValue || 50), 1), 100);
        dueNow = Number(((totalPrice * pct) / 100).toFixed(2));
      }
    }

    const remainingInVenue = Number(Math.max(totalPrice - dueNow, 0).toFixed(2));

    return { originalPrice, totalPrice, discount, dueNow, remainingInVenue };
  }, [academy, players.length, useSiblingOffer]);

  if (!isOpen || !academy) return null;

  const formattedTimer = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(
    secondsLeft % 60,
  ).padStart(2, "0")}`;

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
      setSiblingProofFile(null);
    }
  };

  const handleCopy = async (text: string, field: "amount" | "identifier") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      toast.success("تم النسخ بنجاح");
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      toast.error("تعذر النسخ، انسخ الرقم يدوياً");
    }
  };

  const handleCreateSubscription = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isLoggedIn) {
      toast.error("يرجى تسجيل الدخول أولاً للاشتراك في الأكاديمية");
      navigate({ to: "/login" });
      return;
    }

    if (!guardianName.trim() || !/^01[0125][0-9]{8}$/.test(guardianPhone.trim())) {
      toast.error("اكتب اسم ولي الأمر ورقم موبايل مصري صحيح (11 رقم يبدأ بـ 01)");
      return;
    }

    if (players.some((p) => !p.name.trim())) {
      toast.error("اكتب اسم كل لاعب");
      return;
    }

    // التحقق من مطابقة أعمار اللاعبين للفئة العمرية للأكاديمية
    for (const p of players) {
      const pName = p.name.trim();
      const rawAge = p.age.trim();

      if (isAgeRequired) {
        const ageNum = Number(rawAge);
        if (!rawAge || !Number.isFinite(ageNum)) {
          toast.error(`يرجى إدخال سن اللاعب "${pName}" للتحقق من ملاءمته للأكاديمية`);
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
      } else if (rawAge) {
        const ageNum = Number(rawAge);
        if (!Number.isFinite(ageNum) || ageNum < 3 || ageNum > 80) {
          toast.error(`يرجى إدخال سن صحيح للاعب "${pName}"`);
          return;
        }
      }
    }

    if (useSiblingOffer) {
      const hasShortName = players.some(
        (p) => p.name.trim().split(/\s+/).filter(Boolean).length < 3,
      );
      if (hasShortName) {
        toast.error(
          "لعرض الإخوات، يجب كتابة الاسم ثلاثياً على الأقل لكل لاعب (الاسم + الأب + الجد)",
        );
        return;
      }
      if (academy.siblingOffer?.requireProofImage && !siblingProofFile) {
        toast.error("يرجى رفع صورة إثبات القرابة (شهادة ميلاد أو بطاقة ولي الأمر)");
        return;
      }
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("guardianName", guardianName.trim());
      fd.append("guardianPhone", guardianPhone.trim());
      fd.append("paymentMethod", paymentMethod);
      fd.append("useSiblingOffer", String(useSiblingOffer));
      fd.append(
        "players",
        JSON.stringify(
          players.map((p) => ({
            name: p.name.trim(),
            age: p.age.trim() ? Number(p.age) : undefined,
          })),
        ),
      );
      if (notes.trim()) fd.append("notes", notes.trim());
      if (useSiblingOffer && siblingProofFile) {
        fd.append("siblingProofImage", siblingProofFile);
      }

      const res = await subscribeToAcademy(academy._id, fd);
      setPaymentInfo(res.payment);
      setStep("payment");
      toast.success("تم تسجيل طلب الاشتراك! حوّل المبلغ بالكسور للتفعيل التلقائي الفوري");
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentInfo) return;
    if (!proofFile) {
      toast.error("اختر صورة سكرين شوت التحويل أولاً");
      return;
    }
    if (!senderPhone.trim() || senderPhone.trim().length < 11) {
      toast.error("اكتب رقم الموبايل اللي حوّلت منه بشكل صحيح");
      return;
    }

    setUploadingProof(true);
    try {
      await submitAcademyPaymentProof(
        paymentInfo.id,
        proofFile,
        manualTrxId.trim(),
        senderPhone.trim(),
      );
      setStep("done");
      toast.success("تم رفع الإيصال بنجاح! سيتم مراجعته وتفعيل الاشتراك فوراً");
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setUploadingProof(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="w-full max-w-lg rounded-3xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 max-h-[92vh] flex flex-col">
        {/* الهيدر */}
        <div className="bg-primary p-5 text-primary-foreground flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="size-11 rounded-2xl bg-white/15 grid place-items-center shrink-0">
              <Medal className="size-6" />
            </div>
            <div>
              <h3 className="font-display text-lg font-extrabold leading-snug">{academy.name}</h3>
              <p className="text-xs opacity-90 font-bold mt-0.5">
                {academy.venue?.name}
                {academy.venue?.address?.area ? ` • ${academy.venue.address.area}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 hover:bg-white/20 transition"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* المحتوى */}
        <div className="p-5 overflow-y-auto space-y-5">
          {step === "form" && (
            <>
              {/* ملخص الأكاديمية */}
              <div className="rounded-2xl bg-muted/40 border border-border p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1 font-extrabold text-primary">
                    <Wallet className="size-3.5" /> {academy.monthlyPrice} ج.م / شهر
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-info/10 px-2.5 py-1 font-extrabold text-info">
                    <Clock className="size-3.5" />
                    {academy.trackingMode === "sessions"
                      ? `${academy.sessionsPerMonth} حصص شهرياً`
                      : `${academy.durationDays} يوم من تاريخ التفعيل`}
                  </span>
                  {academy.ageGroup && (
                    <span className="rounded-lg bg-background border border-border px-2.5 py-1 font-bold text-foreground">
                      الأعمار: {academy.ageGroup}
                    </span>
                  )}
                </div>
                {academy.scheduleText && (
                  <p className="flex items-center gap-1.5 font-bold text-muted-foreground">
                    <CalendarDays className="size-3.5 text-primary shrink-0" />
                    <span>المواعيد: {academy.scheduleText}</span>
                  </p>
                )}
                {academy.description && (
                  <p className="text-muted-foreground leading-relaxed">{academy.description}</p>
                )}
              </div>

              {!isLoggedIn && (
                <div className="rounded-2xl border border-warning/40 bg-warning/10 p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-warning">
                    <AlertCircle className="size-4 shrink-0" />
                    <span>سجّل دخولك أولاً لتتمكن من الاشتراك ومتابعة تذكرة الـ QR</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate({ to: "/login" })}
                    className="shrink-0 rounded-xl bg-primary px-3.5 py-2 text-xs font-extrabold text-primary-foreground"
                  >
                    تسجيل دخول
                  </button>
                </div>
              )}

              <form onSubmit={handleCreateSubscription} className="space-y-4">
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
                      className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-bold outline-none focus:border-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">
                      رقم الموبايل *
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={guardianPhone}
                      onChange={(e) => setGuardianPhone(e.target.value)}
                      placeholder="01xxxxxxxxx"
                      className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-bold outline-none focus:border-primary"
                    />
                  </div>
                </div>

                {/* عرض الإخوات */}
                {academy.siblingOffer?.enabled && academy.siblingOffer.twoSiblingsPrice > 0 && (
                  <div className="rounded-2xl border-2 border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-3">
                    <label className="flex items-start justify-between gap-3 cursor-pointer">
                      <div className="flex items-start gap-2">
                        <Users className="size-5 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-xs sm:text-sm font-extrabold text-emerald-700 dark:text-emerald-400 block">
                            استفد بعرض الإخوات: {academy.siblingOffer.twoSiblingsPrice} ج.م للاثنين
                            بدلاً من {academy.monthlyPrice * 2} ج.م
                          </span>
                          <span className="text-[11px] font-bold text-muted-foreground block mt-0.5">
                            يشترط كتابة الاسم ثلاثياً (الاسم + الأب + الجد) ويتم التحقق منه في
                            النادي
                          </span>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={useSiblingOffer}
                        onChange={(e) => handleToggleSibling(e.target.checked)}
                        className="size-4 mt-1 accent-emerald-600 shrink-0"
                      />
                    </label>

                    {useSiblingOffer && (
                      <div className="pt-2 border-t border-emerald-500/20 space-y-2">
                        <p className="text-[11px] font-bold text-amber-700 dark:text-warning flex items-center gap-1">
                          <ShieldCheck className="size-3.5 shrink-0" />
                          في حالة عدم ثبوت صلة القرابة في النادي، يتم تحصيل فرق الخصم كاش.
                        </p>

                        <div>
                          <input
                            ref={siblingFileRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => setSiblingProofFile(e.target.files?.[0] || null)}
                          />
                          <button
                            type="button"
                            onClick={() => siblingFileRef.current?.click()}
                            className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-500/40 bg-background py-2.5 px-3 text-xs font-bold text-foreground hover:bg-muted transition"
                          >
                            <UploadCloud className="size-4 text-emerald-600" />
                            {siblingProofFile
                              ? siblingProofFile.name
                              : academy.siblingOffer.requireProofImage
                                ? "ارفع صورة شهادة الميلاد أو بطاقة ولي الأمر (إجباري) *"
                                : "ارفع صورة إثبات القرابة (اختياري)"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* بيانات اللاعبين */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <div>
                      <label className="text-xs font-extrabold text-foreground block">
                        {useSiblingOffer
                          ? "أسماء الإخوات (الاسم ثلاثي لكل لاعب) *"
                          : "بيانات اللاعب *"}
                      </label>
                      {ageHintText && (
                        <span className="text-[11px] font-bold text-primary">{ageHintText}</span>
                      )}
                    </div>
                    {useSiblingOffer && (
                      <button
                        type="button"
                        onClick={() => setPlayers((prev) => [...prev, { name: "", age: "" }])}
                        className="flex items-center gap-1 text-xs font-extrabold text-primary hover:underline"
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
                        placeholder={
                          useSiblingOffer
                            ? `اسم الأخ ${idx + 1} ثلاثياً (مثال: يوسف أحمد محمود)`
                            : "اسم اللاعب بالكامل"
                        }
                        value={pl.name}
                        onChange={(e) =>
                          setPlayers((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item,
                            ),
                          )
                        }
                        className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:border-primary"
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
                            prev.map((item, i) =>
                              i === idx ? { ...item, age: e.target.value } : item,
                            ),
                          )
                        }
                        className="w-24 rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold outline-none focus:border-primary"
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

                {/* طريقة الدفع */}
                <div className="space-y-2">
                  <label className="text-xs font-extrabold text-foreground block">
                    اختر طريقة الدفع الإلكتروني
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("vodafone_cash")}
                      className={cn(
                        "rounded-xl border py-2.5 px-3 text-xs font-extrabold transition",
                        paymentMethod === "vodafone_cash"
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground",
                      )}
                    >
                      محفظة الكترونيه
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("instapay")}
                      className={cn(
                        "rounded-xl border py-2.5 px-3 text-xs font-extrabold transition",
                        paymentMethod === "instapay"
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground",
                      )}
                    >
                      إنستا باي (InstaPay)
                    </button>
                  </div>
                </div>

                {/* ملاحظات */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted-foreground">
                    ملاحظات (اختياري)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="مقاس الطقم أو أي ملاحظة للكابتن..."
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:border-primary"
                  />
                </div>

                {/* ملخص السعر */}
                <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground font-bold">
                      السعر الأصلي ({players.length} لاعب):
                    </span>
                    <span
                      className={cn(
                        "font-bold",
                        pricing.discount > 0 && "line-through text-muted-foreground",
                      )}
                    >
                      {pricing.originalPrice} ج.م
                    </span>
                  </div>

                  {pricing.discount > 0 && (
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-extrabold">
                      <span>خصم عرض الإخوات:</span>
                      <span>- {pricing.discount} ج.م</span>
                    </div>
                  )}

                  <div className="flex justify-between text-sm font-black border-t border-primary/20 pt-2">
                    <span>المطلوب دفعه أونلاين الآن:</span>
                    <span className="text-primary">{pricing.dueNow} ج.م</span>
                  </div>

                  {pricing.remainingInVenue > 0 && (
                    <div className="flex justify-between text-destructive font-extrabold">
                      <span>يُدفع كاش عند الوصول للنادي:</span>
                      <span>{pricing.remainingInVenue} ج.م</span>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || !isLoggedIn}
                  className="gradient-primary w-full flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold text-primary-foreground shadow-md transition hover:opacity-95 disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> جاري تجهيز بيانات التحويل...
                    </>
                  ) : (
                    "متابعة للدفع وتأكيد الاشتراك"
                  )}
                </button>
              </form>
            </>
          )}

          {step === "payment" && paymentInfo && (
            <div className="space-y-4">
              {/* شريط التأكيد الآلي والعدّاد */}
              <div className="flex items-center justify-between gap-2 rounded-xl bg-success/10 border border-success/25 px-3.5 py-2.5 text-xs">
                <span className="flex items-center gap-1.5 font-extrabold text-success">
                  <Zap className="size-4 animate-pulse shrink-0" />
                  في انتظار التحويل (التفعيل تلقائي فوراً)
                </span>
                <span
                  dir="ltr"
                  className={cn(
                    "rounded-lg px-2 py-0.5 font-black",
                    secondsLeft <= 120
                      ? "bg-destructive/15 text-destructive"
                      : "bg-background text-foreground border border-border",
                  )}
                >
                  {formattedTimer}
                </span>
              </div>

              <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-4 space-y-3 text-center">
                <p className="text-xs font-extrabold text-primary">
                  حوّل المبلغ التالي بالضبط (بالقروش المحددة) ليتم التفعيل آلياً:
                </p>

                <div className="flex items-center justify-center gap-2">
                  <span className="font-display text-3xl font-black text-foreground" dir="ltr">
                    {paymentInfo.amount} ج.م
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(String(paymentInfo.amount), "amount")}
                    className="rounded-xl bg-background border border-border p-2 hover:bg-muted"
                    title="نسخ المبلغ"
                  >
                    {copiedField === "amount" ? (
                      <Check className="size-4 text-success" />
                    ) : (
                      <Copy className="size-4 text-primary" />
                    )}
                  </button>
                </div>

                <div className="rounded-xl bg-card border border-border p-3 space-y-1.5 text-xs">
                  <p className="text-muted-foreground font-bold">
                    {paymentInfo.method === "instapay" ? "عنوان إنستا باي (IPA):" : "رقم المحفظة :"}
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <span className="font-black text-base text-primary" dir="ltr">
                      {paymentInfo.instructions.identifier}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(paymentInfo.instructions.identifier, "identifier")}
                      className="rounded-lg bg-primary/10 p-1.5 text-primary"
                    >
                      {copiedField === "identifier" ? (
                        <Check className="size-3.5" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] font-bold text-muted-foreground">
                    باسم: {paymentInfo.instructions.accountName}
                  </p>
                </div>

                <p className="text-[11px] font-bold text-muted-foreground">
                  بمجرد إتمام التحويل بنفس الرقم، ستتحدث هذه الشاشة تلقائياً خلال ثوانٍ ويصدر كارنيه
                  الـ QR.
                </p>
              </div>

              {!showManualUpload ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowManualUpload(true)}
                    className="w-full flex items-center justify-center gap-2 rounded-xl border border-border bg-muted/40 py-2.5 text-xs font-bold text-foreground hover:bg-muted transition"
                  >
                    <UploadCloud className="size-4 text-primary" /> تأخر التأكيد الآلي؟ ارفع صورة
                    الإيصال يدوياً
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate({ to: "/my-bookings" });
                    }}
                    className="w-full rounded-xl py-2 text-xs font-bold text-muted-foreground hover:text-foreground transition"
                  >
                    متابعة الطلب من صفحة حجوزاتي
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleUploadProof}
                  className="space-y-3 border-t border-border pt-3"
                >
                  <h4 className="text-xs font-extrabold text-foreground">
                    رفع صورة سكرين شوت التحويل (للمراجعة اليدوية):
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-muted-foreground block mb-1">
                        الرقم اللي حوّلت منه *
                      </label>
                      <input
                        type="text"
                        required
                        dir="ltr"
                        value={senderPhone}
                        onChange={(e) => setSenderPhone(e.target.value)}
                        placeholder="01xxxxxxxxx"
                        className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-muted-foreground block mb-1">
                        رقم العملية المرجعي (اختياري)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={manualTrxId}
                        onChange={(e) => setManualTrxId(e.target.value)}
                        placeholder="Transaction ID"
                        className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  <input
                    ref={proofFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                  />
                  <button
                    type="button"
                    onClick={() => proofFileRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-muted/30 p-4 text-xs font-bold text-muted-foreground hover:bg-muted transition"
                  >
                    <UploadCloud className="size-5 text-primary" />
                    {proofFile ? proofFile.name : "اختر صورة سكرين شوت التحويل *"}
                  </button>

                  <button
                    type="submit"
                    disabled={uploadingProof}
                    className="gradient-primary w-full rounded-xl py-3 text-sm font-extrabold text-primary-foreground disabled:opacity-50"
                  >
                    {uploadingProof ? "جاري رفع الإيصال..." : "إرسال الإيصال للمراجعة"}
                  </button>
                </form>
              )}
            </div>
          )}

          {step === "confirmed_auto" && (
            <div className="py-6 text-center space-y-4 animate-in zoom-in-95">
              <div className="mx-auto size-16 rounded-full bg-success/15 text-success grid place-items-center">
                <CheckCircle2 className="size-10" />
              </div>
              <div className="space-y-1">
                <h4 className="font-display text-lg font-extrabold text-success">
                  تم تأكيد الدفع وتفعيل اشتراكك بنجاح! 🎉
                </h4>
                <p className="text-xs font-bold text-muted-foreground leading-relaxed">
                  كارنيه الـ QR الشهري الخاص بك أصبح جاهزاً الآن داخل صفحة{" "}
                  <strong>حجوزاتي ← الأكاديميات</strong>، يمكنك فتحه عند الكابتن في كل تمرينة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate({ to: "/my-bookings" });
                }}
                className="gradient-primary w-full rounded-xl py-3 text-sm font-extrabold text-primary-foreground"
              >
                افتح كارنيه الـ QR في حجوزاتي
              </button>
            </div>
          )}

          {step === "done" && (
            <div className="py-6 text-center space-y-4">
              <div className="mx-auto size-16 rounded-full bg-info/15 text-info grid place-items-center">
                <CheckCircle2 className="size-10" />
              </div>
              <div className="space-y-1">
                <h4 className="font-display text-lg font-extrabold text-foreground">
                  وصل الإيصال وجاري المراجعة!
                </h4>
                <p className="text-xs font-bold text-muted-foreground leading-relaxed">
                  بمجرد اعتماد الإيصال هيظهرلك كارنيه الـ QR الشهري فوراً داخل صفحة{" "}
                  <strong>حجوزاتي ← الأكاديميات</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate({ to: "/my-bookings" });
                }}
                className="gradient-primary w-full rounded-xl py-3 text-sm font-extrabold text-primary-foreground"
              >
                الذهاب إلى اشتراكاتي في حجوزاتي
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
