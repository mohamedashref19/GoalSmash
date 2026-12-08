import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { io } from "socket.io-client";
import {
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  MapPin,
  ExternalLink,
  Phone,
  CalendarDays,
  Clock,
  Wallet,
  Users,
  Medal,
  Plus,
  Trash2,
  UploadCloud,
  Copy,
  Check,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Zap,
  QrCode,
  Info,
  X,
  ClipboardCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
// @ts-expect-error: untyped module
import { BACKEND_URL } from "@/api/axiosConfig";
import {
  fetchAcademyById,
  subscribeToAcademy,
  submitAcademyPaymentProof,
  fetchAcademyPaymentStatus,
  // @ts-expect-error: untyped module
} from "@/api/academyApi";

interface AcademyDetails {
  _id: string;
  name: string;
  venue?: {
    _id: string;
    name: string;
    address?: { city?: string; area?: string; details?: string };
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
  images?: string[];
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

const SPORT_LABELS: Record<string, string> = {
  football: "كرة قدم",
  padel: "بادل",
  swimming: "سباحة",
  basketball: "كرة سلة",
  tennis: "تنس",
  fitness: "لياقة بدنية",
  other: "رياضة",
};

const DAY_LABELS: Record<number, string> = {
  6: "السبت",
  0: "الأحد",
  1: "الاثنين",
  2: "الثلاثاء",
  3: "الأربعاء",
  4: "الخميس",
  5: "الجمعة",
};

const getImageUrl = (imagePath?: string) => {
  if (!imagePath) return "";
  if (imagePath.startsWith("http")) return imagePath;
  return `${BACKEND_URL}${imagePath}`;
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

export const Route = createFileRoute("/academy/$id")({
  head: () => ({
    meta: [{ title: "تفاصيل والاشتراك في الأكاديمية | Tigi-Hagz" }],
  }),
  component: AcademyDetailsPage,
});

function AcademyDetailsPage() {
  const { id: academyId } = Route.useParams();
  const navigate = useNavigate();

  const [academy, setAcademy] = useState<AcademyDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // معرض الصور التفاعلي
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchEndX, setTouchEndX] = useState<number | null>(null);

  // بيانات الاشتراك
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [useSiblingOffer, setUseSiblingOffer] = useState(false);
  const [players, setPlayers] = useState<{ name: string; age: string }[]>([{ name: "", age: "" }]);
  const [siblingProofFile, setSiblingProofFile] = useState<File | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"vodafone_cash" | "instapay">("vodafone_cash");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // نافذة الدفع والتأكيد الآلي + نافذة نظام الاشتراك
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [paymentStep, setPaymentStep] = useState<"closed" | "payment" | "confirmed_auto" | "done">(
    "closed",
  );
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

  // جلب بيانات الأكاديمية + تعبئة بيانات المستخدم الحالي
  useEffect(() => {
    const loadAcademy = async () => {
      try {
        setLoading(true);
        const data = await fetchAcademyById(academyId);
        setAcademy(data);
        setActiveImageIndex(0);
      } catch (err) {
        setError(err as string);
      } finally {
        setLoading(false);
      }
    };
    loadAcademy();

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
  }, [academyId]);

  const galleryImages = useMemo(() => {
    if (!academy) return [];
    if (Array.isArray(academy.images) && academy.images.length > 0) {
      return academy.images;
    }
    if (academy.image) {
      return [academy.image];
    }
    if (academy.venue?.image) {
      return [academy.venue.image];
    }
    return [];
  }, [academy]);

  // عدّاد تنازلي لمهلة الدفع الآلي
  useEffect(() => {
    if (paymentStep !== "payment" || !paymentInfo?.expiresAt) return;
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
  }, [paymentStep, paymentInfo?.expiresAt]);

  // الاستماع اللحظي للتأكيد الآلي عبر SMS (Socket.io + فحص احتياطي كل 5 ثوانٍ)
  useEffect(() => {
    if (paymentStep !== "payment" || !paymentInfo?.id) return;

    const handleAutoConfirmed = () => {
      setPaymentStep("confirmed_auto");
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
        // تجاهل أخطاء الشبكة المؤقتة
      }
    }, 5000);

    return () => {
      socket.disconnect();
      clearInterval(pollInterval);
    };
  }, [paymentStep, paymentInfo?.id]);

  const ageRange = useMemo(() => resolveAcademyAgeRange(academy ?? undefined), [academy]);
  const isAgeRequired = ageRange.min !== null || ageRange.max !== null;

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

  const handlePrevImage = () => {
    if (galleryImages.length <= 1) return;
    setActiveImageIndex((prev) => (prev === 0 ? galleryImages.length - 1 : prev - 1));
  };

  const handleNextImage = () => {
    if (galleryImages.length <= 1) return;
    setActiveImageIndex((prev) => (prev === galleryImages.length - 1 ? 0 : prev + 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchEndX(null);
    setTouchStartX(e.targetTouches[0]?.clientX ?? null);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    setTouchEndX(e.targetTouches[0]?.clientX ?? null);
  };

  const handleTouchEnd = () => {
    if (touchStartX === null || touchEndX === null) return;
    const distance = touchStartX - touchEndX;
    const minSwipeDistance = 40;

    if (distance > minSwipeDistance) {
      handlePrevImage();
    } else if (distance < -minSwipeDistance) {
      handleNextImage();
    }
    setTouchStartX(null);
    setTouchEndX(null);
  };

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
    if (!academy) return;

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
      setShowManualUpload(false);
      setProofFile(null);
      setManualTrxId("");
      setPaymentStep("payment");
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
      setPaymentStep("done");
      toast.success("تم رفع الإيصال بنجاح! سيتم مراجعته وتفعيل الاشتراك فوراً");
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setUploadingProof(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <Clock className="size-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !academy) {
    return (
      <div
        dir="rtl"
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-foreground p-4 text-center"
      >
        <AlertCircle className="size-10 text-destructive" />
        <h1 className="text-lg font-bold">الأكاديمية غير موجودة أو حصلت مشكلة</h1>
        <Link
          to="/explore"
          className="gradient-primary rounded-xl px-5 py-2.5 text-sm font-bold text-primary-foreground"
        >
          رجوع للاستكشاف
        </Link>
      </div>
    );
  }

  const displayImage = galleryImages[activeImageIndex] || galleryImages[0];
  const locationText = [
    academy.venue?.address?.city,
    academy.venue?.address?.area,
    academy.venue?.address?.details,
  ]
    .filter(Boolean)
    .join("، ");

  return (
    <div dir="rtl" className="min-h-screen bg-background pb-36 text-foreground lg:pb-12">
      {/* الهيدر العلوي */}
      <header className="sticky top-0 z-20 border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold text-muted-foreground transition hover:bg-muted"
          >
            <ArrowRight className="size-4" /> رجوع
          </button>
          <span className="truncate text-sm font-bold">{academy.name}</span>
        </div>
      </header>

      {/* معرض صور الأكاديمية التفاعلي (سحب باللمس + أسهم + نقاط) */}
      <div className="mx-auto max-w-6xl sm:px-4 sm:pt-4">
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="relative flex h-64 items-center justify-center bg-muted overflow-hidden sm:h-96 sm:rounded-3xl sm:border sm:border-border sm:shadow-md group touch-pan-y select-none"
        >
          {displayImage ? (
            <img
              src={getImageUrl(displayImage)}
              alt={academy.name}
              draggable={false}
              key={displayImage}
              className="absolute inset-0 h-full w-full object-cover animate-in fade-in duration-300 pointer-events-none"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-indigo-700/80 to-primary/80" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/10 pointer-events-none" />

          {!displayImage && <Medal className="relative z-10 size-16 text-white/40" />}

          {/* شارات نوع الرياضة وعرض الإخوات */}
          <div className="absolute right-4 top-4 z-10 flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-background/90 px-3 py-1 text-xs font-extrabold text-primary backdrop-blur shadow-sm">
              {SPORT_LABELS[academy.sportType] || academy.sportType}
            </span>
            {academy.siblingOffer?.enabled && academy.siblingOffer.twoSiblingsPrice > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-extrabold text-white shadow">
                <Users className="size-3.5" /> عرض الإخوات
              </span>
            )}
          </div>

          {/* عداد الصور وأسهم التقليب عند وجود أكثر من صورة */}
          {galleryImages.length > 1 && (
            <>
              <span
                dir="ltr"
                className="absolute left-4 top-4 z-10 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-bold text-white backdrop-blur"
              >
                {activeImageIndex + 1} / {galleryImages.length}
              </span>

              <button
                type="button"
                onClick={handlePrevImage}
                aria-label="الصورة السابقة"
                className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white backdrop-blur transition hover:bg-black/75 active:scale-95"
              >
                <ChevronRight className="size-5" />
              </button>

              <button
                type="button"
                onClick={handleNextImage}
                aria-label="الصورة التالية"
                className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white backdrop-blur transition hover:bg-black/75 active:scale-95"
              >
                <ChevronLeft className="size-5" />
              </button>
            </>
          )}

          {/* عنوان سريع وسعر فوق الصورة */}
          <div className="absolute inset-x-4 bottom-4 z-10 flex flex-wrap items-end justify-between gap-3 text-white pointer-events-none">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-black drop-shadow">
                {academy.name}
              </h1>
              {academy.venue?.name && (
                <p className="mt-1 flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white/90">
                  <MapPin className="size-4 shrink-0" />
                  <span>
                    {academy.venue.name}
                    {academy.venue.address?.area ? ` • ${academy.venue.address.area}` : ""}
                  </span>
                </p>
              )}
            </div>
            <div className="rounded-2xl bg-black/55 backdrop-blur px-4 py-2 border border-white/15">
              <span className="block text-[10px] font-bold text-white/80">الاشتراك الشهري</span>
              <span className="font-display text-xl font-black text-white">
                {academy.monthlyPrice} <span className="text-xs font-bold">ج.م</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* شريط الصور المصغّرة (Thumbnails) يظهر تحت البانر عند وجود أكثر من صورة */}
      {galleryImages.length > 1 && (
        <div className="mx-auto max-w-6xl px-4 pt-3">
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            {galleryImages.map((imgUrl, idx) => (
              <button
                key={`${imgUrl}-${idx}`}
                type="button"
                onClick={() => setActiveImageIndex(idx)}
                className={cn(
                  "relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-all",
                  activeImageIndex === idx
                    ? "border-primary ring-2 ring-primary/30 scale-[1.02]"
                    : "border-transparent opacity-65 hover:opacity-100",
                )}
              >
                <img
                  src={getImageUrl(imgUrl)}
                  alt={`${academy.name} - ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* المحتوى الرئيسي + الشريط الجانبي */}
      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {/* كارت تفاصيل الأكاديمية والمميزات لولي الأمر */}
          <section className="card-surface space-y-4 p-5">
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-1.5 font-extrabold text-primary">
                <Wallet className="size-3.5" /> {academy.monthlyPrice} ج.م / شهر
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-info/10 px-3 py-1.5 font-extrabold text-info">
                <Clock className="size-3.5" />
                {academy.trackingMode === "sessions"
                  ? `${academy.sessionsPerMonth} حصص شهرياً`
                  : `${academy.durationDays} يوم من تاريخ التفعيل`}
              </span>
              {academy.ageGroup && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-muted px-3 py-1.5 font-extrabold text-foreground">
                  <Users className="size-3.5 text-primary" /> الأعمار: {academy.ageGroup}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-muted px-3 py-1.5 font-bold text-muted-foreground">
                {academy.paymentMode === "full"
                  ? "الدفع بالكامل أونلاين"
                  : `متاح دفع عربون (${academy.depositValue}${academy.depositType === "percentage" ? "%" : " ج.م"})`}
              </span>
            </div>

            {academy.description && (
              <p className="text-sm leading-7 text-muted-foreground font-medium">
                {academy.description}
              </p>
            )}

            {/* المواعيد وأيام التمرين */}
            {(academy.scheduleText ||
              (academy.trainingDays && academy.trainingDays.length > 0)) && (
              <div className="rounded-2xl bg-muted/40 border border-border p-4 space-y-2.5">
                <h2 className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                  <CalendarDays className="size-4 text-primary" /> مواعيد وأيام التمرين
                </h2>
                {academy.scheduleText && (
                  <p className="text-sm font-bold text-foreground">{academy.scheduleText}</p>
                )}
                {academy.trainingDays && academy.trainingDays.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {academy.trainingDays.map((dayId) => (
                      <span
                        key={dayId}
                        className="rounded-lg bg-primary/10 text-primary px-2.5 py-1 text-xs font-extrabold"
                      >
                        {DAY_LABELS[dayId] || dayId}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* العنوان والتواصل والخريطة */}
            <div className="space-y-2 border-t border-border pt-3 text-sm">
              {locationText && (
                <p className="flex items-start gap-2 text-muted-foreground font-semibold">
                  <MapPin className="size-4 mt-0.5 shrink-0 text-primary" />
                  <span>{locationText}</span>
                </p>
              )}

              {academy.venue?.phone && (
                <p className="flex items-center gap-2 font-bold text-primary">
                  <Phone className="size-4 shrink-0" />
                  <a href={`tel:${academy.venue.phone}`} dir="ltr" className="hover:underline">
                    {academy.venue.phone}
                  </a>
                </p>
              )}

              {academy.venue?.locationUrl && (
                <p className="flex items-center gap-2 font-bold text-primary">
                  <MapPin className="size-4 shrink-0" />
                  <a
                    href={academy.venue.locationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    <span>لوكيشن الأكاديمية على الخريطة</span>
                    <ExternalLink className="size-3.5" />
                  </a>
                </p>
              )}
            </div>

            {/* مميزات الاشتراك عبر التطبيق لولي الأمر */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 border-t border-border pt-4 text-xs font-bold">
              <div className="flex items-center gap-2 rounded-xl bg-accent/60 p-3">
                <QrCode className="size-4 text-primary shrink-0" />
                <span>كارنيه QR دائم لمتابعة الحضور</span>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-accent/60 p-3">
                <ClipboardCheck className="size-4 text-primary shrink-0" />
                <span>تقارير وملاحظات الكابتن لحظياً</span>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-accent/60 p-3">
                <Zap className="size-4 text-primary shrink-0" />
                <span>تفعيل آلي وفوري بعد التحويل</span>
              </div>
            </div>
          </section>

          {/* تنبيه تسجيل الدخول لو زائر */}
          {!isLoggedIn && (
            <div className="rounded-2xl border border-warning/40 bg-warning/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-800 dark:text-warning">
                <AlertCircle className="size-5 shrink-0" />
                <span>سجّل دخولك أولاً لتتمكن من الاشتراك ومتابعة تذكرة الـ QR والحضور</span>
              </div>
              <button
                type="button"
                onClick={() => navigate({ to: "/login" })}
                className="shrink-0 rounded-xl bg-primary px-4 py-2 text-xs font-extrabold text-primary-foreground"
              >
                تسجيل دخول
              </button>
            </div>
          )}

          {/* فورم بيانات الاشتراك */}
          <form
            id="academy-subscribe-form"
            onSubmit={handleCreateSubscription}
            className="card-surface space-y-5 p-5"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-display text-base sm:text-lg font-extrabold flex items-center gap-2">
                <Medal className="size-5 text-primary" /> بيانات الاشتراك في الأكاديمية
              </h2>
              <button
                type="button"
                onClick={() => setShowInfoModal(true)}
                className="text-primary hover:bg-primary/20 transition flex items-center gap-1 text-[11px] font-bold bg-primary/10 px-2.5 py-1 rounded-lg"
              >
                <Info className="size-3.5" /> نظام الاشتراك
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground">
                  اسم ولي الأمر / المشترك *
                </label>
                <input
                  type="text"
                  required
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  placeholder="الاسم الكامل"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-bold outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground">رقم الموبايل *</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  placeholder="01xxxxxxxxx"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-bold outline-none focus:border-primary"
                />
              </div>
            </div>

            {/* عرض الإخوات */}
            {academy.siblingOffer?.enabled && academy.siblingOffer.twoSiblingsPrice > 0 && (
              <div className="rounded-2xl border-2 border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
                <label className="flex items-start justify-between gap-3 cursor-pointer">
                  <div className="flex items-start gap-2.5">
                    <Users className="size-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="text-xs sm:text-sm font-extrabold text-emerald-700 dark:text-emerald-400 block">
                        استفد بعرض الإخوات: {academy.siblingOffer.twoSiblingsPrice} ج.م للاثنين
                        بدلاً من {academy.monthlyPrice * 2} ج.م
                      </span>
                      <span className="text-[11px] font-bold text-muted-foreground block mt-0.5">
                        يشترط كتابة الاسم ثلاثياً (الاسم + الأب + الجد) ويتم التحقق منه في النادي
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
                  <div className="pt-2 border-t border-emerald-500/20 space-y-2.5">
                    <p className="text-[11px] font-bold text-amber-700 dark:text-warning flex items-center gap-1.5">
                      <ShieldCheck className="size-4 shrink-0" />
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
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="text-xs sm:text-sm font-extrabold text-foreground block">
                    {useSiblingOffer ? "أسماء الإخوات (الاسم ثلاثي لكل لاعب) *" : "بيانات اللاعب *"}
                  </label>
                  {ageHintText && (
                    <span className="text-xs font-bold text-primary">{ageHintText}</span>
                  )}
                </div>
                {useSiblingOffer && (
                  <button
                    type="button"
                    onClick={() => setPlayers((prev) => [...prev, { name: "", age: "" }])}
                    className="flex items-center gap-1 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-extrabold text-primary hover:bg-primary hover:text-white transition"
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
                    className="flex-1 rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-bold outline-none focus:border-primary"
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
                    className="w-24 rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-bold outline-none focus:border-primary"
                  />
                  {players.length > (useSiblingOffer ? 2 : 1) && (
                    <button
                      type="button"
                      onClick={() => setPlayers((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-xl bg-destructive/10 px-3 text-destructive hover:bg-destructive hover:text-white transition"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* ملاحظات للكابتن */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">ملاحظات (اختياري)</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مقاس الطقم، أي ملاحظة صحية، أو أي تفاصيل للكابتن..."
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-primary resize-none"
              />
            </div>
          </form>
        </div>

        {/* الشريط الجانبي للديسكتوب */}
        <aside className="hidden lg:block">
          <div className="card-surface sticky top-20 space-y-4 p-5">
            <h2 className="text-sm font-extrabold">ملخص اشتراكك</h2>

            <div className="space-y-2 text-sm text-muted-foreground">
              <p className="flex justify-between gap-2">
                <span>الأكاديمية</span>
                <span className="font-bold text-foreground text-left">{academy.name}</span>
              </p>
              <p className="flex justify-between gap-2">
                <span>عدد اللاعبين</span>
                <span className="font-bold text-foreground">{players.length} لاعب</span>
              </p>
              <p className="flex justify-between gap-2">
                <span>نظام الشهر</span>
                <span className="font-bold text-foreground">
                  {academy.trackingMode === "sessions"
                    ? `${academy.sessionsPerMonth} حصص`
                    : `${academy.durationDays} يوم`}
                </span>
              </p>

              <div className="border-t border-dashed border-border pt-3 mt-2 space-y-2">
                <p className="flex justify-between">
                  <span>السعر الأصلي</span>
                  <span
                    className={cn(
                      "font-bold text-foreground",
                      pricing.discount > 0 && "line-through text-muted-foreground",
                    )}
                  >
                    {pricing.originalPrice} ج.م
                  </span>
                </p>

                {pricing.discount > 0 && (
                  <p className="flex justify-between text-emerald-700 font-extrabold text-xs">
                    <span>خصم عرض الإخوات</span>
                    <span>- {pricing.discount} ج.م</span>
                  </p>
                )}

                <p className="flex justify-between items-center pt-1">
                  <span className="font-bold text-primary">المطلوب أونلاين الآن</span>
                  <span className="font-black text-primary text-lg">{pricing.dueNow} ج.م</span>
                </p>

                {pricing.remainingInVenue > 0 && (
                  <p className="text-xs font-extrabold text-destructive text-left">
                    وباقي المبلغ ({pricing.remainingInVenue} ج.م) يُدفع كاش في النادي
                  </p>
                )}
              </div>
            </div>

            <div className="border-t border-border pt-3">
              <p className="text-xs font-bold text-muted-foreground flex items-center gap-1 mb-2.5">
                <Wallet className="size-3.5" /> اختار طريقة الدفع الإلكتروني
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("vodafone_cash")}
                  className={cn(
                    "py-2.5 px-2 rounded-xl border text-xs font-extrabold transition",
                    paymentMethod === "vodafone_cash"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground",
                  )}
                >
                  محفظة إلكترونية
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("instapay")}
                  className={cn(
                    "py-2.5 px-2 rounded-xl border text-xs font-extrabold transition",
                    paymentMethod === "instapay"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground",
                  )}
                >
                  إنستا باي
                </button>
              </div>
            </div>

            <button
              type="submit"
              form="academy-subscribe-form"
              disabled={submitting || !isLoggedIn}
              className="gradient-primary w-full flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-extrabold text-primary-foreground shadow-md transition hover:opacity-95 disabled:opacity-40"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> جاري تجهيز الدفع...
                </>
              ) : (
                "متابعة للدفع وتأكيد الاشتراك"
              )}
            </button>
          </div>
        </aside>
      </main>

      {/* الشريط السفلي الثابت للموبايل */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-6xl flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
            <span className="text-[11px] font-bold text-muted-foreground">طريقة الدفع:</span>
            <div className="flex gap-2 flex-1 max-w-[240px]">
              <button
                type="button"
                onClick={() => setPaymentMethod("vodafone_cash")}
                className={cn(
                  "flex-1 py-1.5 px-2 rounded-lg border text-[11px] font-extrabold transition",
                  paymentMethod === "vodafone_cash"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-surface text-muted-foreground",
                )}
              >
                محفظة إلكترونية
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("instapay")}
                className={cn(
                  "flex-1 py-1.5 px-2 rounded-lg border text-[11px] font-extrabold transition",
                  paymentMethod === "instapay"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-surface text-muted-foreground",
                )}
              >
                إنستا باي
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="text-xs">
              {pricing.discount > 0 && (
                <span className="block text-[10px] font-extrabold text-emerald-700">
                  خصم الإخوات: -{pricing.discount} ج.م
                </span>
              )}
              <span className="text-sm font-black text-primary">
                المطلوب الآن: {pricing.dueNow} ج.م
              </span>
              {pricing.remainingInVenue > 0 && (
                <span className="block text-[10px] font-bold text-destructive">
                  باقي بالنادي: {pricing.remainingInVenue} ج.م
                </span>
              )}
            </div>

            <button
              type="submit"
              form="academy-subscribe-form"
              disabled={submitting || !isLoggedIn}
              className="gradient-primary rounded-xl px-5 py-3 text-xs sm:text-sm font-extrabold text-primary-foreground disabled:opacity-40 whitespace-nowrap"
            >
              {submitting ? "ثواني..." : "متابعة للدفع"}
            </button>
          </div>
        </div>
      </div>

      {/* نافذة معلومات نظام الاشتراك */}
      {showInfoModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
          dir="rtl"
        >
          <div
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setShowInfoModal(false)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-3xl bg-card shadow-2xl border border-border animate-in fade-in zoom-in-95 p-5">
            <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
              <h3 className="font-bold flex items-center gap-2 text-foreground">
                <Info className="size-5 text-primary" /> نظام الاشتراك والتفعيل
              </h3>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="rounded-full p-1 hover:bg-muted text-muted-foreground transition"
              >
                <X size={18} />
              </button>
            </div>
            <ul className="text-sm text-muted-foreground space-y-3.5 font-semibold leading-relaxed">
              <li className="flex gap-2 items-start">
                <Zap className="size-4 text-primary shrink-0 mt-0.5" />
                <span>
                  حوّل المبلغ المحدد <strong className="text-foreground">بالقروش بالضبط</strong>{" "}
                  وسيتفعل الاشتراك آلياً خلال ثوانٍ.
                </span>
              </li>
              <li className="flex gap-2 items-start">
                <QrCode className="size-4 text-primary shrink-0 mt-0.5" />
                <span>
                  بعد التفعيل يظهر لك <strong className="text-foreground">كارنيه QR شهري</strong> في
                  صفحة حجوزاتي لمسحه عند الكابتن في كل تمرينة.
                </span>
              </li>
              <li className="flex gap-2 items-start">
                <Clock className="size-4 text-warning shrink-0 mt-0.5" />
                <span>
                  يبدأ احتساب الشهر تلقائياً من{" "}
                  <strong className="text-foreground">تاريخ تأكيد الدفع</strong>.
                </span>
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setShowInfoModal(false)}
              className="w-full mt-5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition"
            >
              تمام، فهمت
            </button>
          </div>
        </div>
      )}

      {/* نافذة الدفع والتأكيد الآلي */}
      {paymentStep !== "closed" && paymentInfo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
          dir="rtl"
        >
          <div className="w-full max-w-md rounded-3xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 max-h-[92vh] flex flex-col">
            <div className="bg-primary p-4 text-primary-foreground flex items-center justify-between shrink-0">
              <h3 className="font-display text-base font-extrabold flex items-center gap-2">
                <Wallet className="size-5" /> إتمام دفع اشتراك {academy.name}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPaymentStep("closed");
                  navigate({ to: "/my-bookings" });
                }}
                className="rounded-full p-1 hover:bg-white/20 transition"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {paymentStep === "payment" && (
                <>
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
                        {paymentInfo.method === "instapay"
                          ? "عنوان إنستا باي (IPA):"
                          : "رقم المحفظة :"}
                      </p>
                      <div className="flex items-center justify-center gap-2">
                        <span className="font-black text-base text-primary" dir="ltr">
                          {paymentInfo.instructions.identifier}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(paymentInfo.instructions.identifier, "identifier")
                          }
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
                      بمجرد إتمام التحويل بنفس الرقم، ستتحدث هذه الشاشة تلقائياً خلال ثوانٍ ويصدر
                      كارنيه الـ QR.
                    </p>
                  </div>

                  {!showManualUpload ? (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowManualUpload(true)}
                        className="w-full flex items-center justify-center gap-2 rounded-xl border border-border bg-muted/40 py-2.5 text-xs font-bold text-foreground hover:bg-muted transition"
                      >
                        <UploadCloud className="size-4 text-primary" /> تأخر التأكيد الآلي؟ ارفع
                        صورة الإيصال يدوياً
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentStep("closed");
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
                </>
              )}

              {paymentStep === "confirmed_auto" && (
                <div className="py-5 text-center space-y-4 animate-in zoom-in-95">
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
                      setPaymentStep("closed");
                      navigate({ to: "/my-bookings" });
                    }}
                    className="gradient-primary w-full rounded-xl py-3 text-sm font-extrabold text-primary-foreground"
                  >
                    افتح كارنيه الـ QR في حجوزاتي
                  </button>
                </div>
              )}

              {paymentStep === "done" && (
                <div className="py-5 text-center space-y-4">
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
                      setPaymentStep("closed");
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
      )}

      <Toaster position="top-center" />
    </div>
  );
}
