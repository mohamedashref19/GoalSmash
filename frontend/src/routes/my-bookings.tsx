import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  CalendarDays,
  Clock,
  QrCode,
  Wallet,
  AlertCircle,
  UploadCloud,
  X,
  AlertTriangle,
  Info,
  Home,
  User,
  LogOut,
  LayoutDashboard,
  ClipboardList,
  FileText,
  Settings,
  XCircle,
  Hourglass,
  CheckCircle2,
  Star,
  Medal,
  Users,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Header } from "@/components/venue/Header";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
// @ts-expect-error: bookingApi is a JavaScript module without TypeScript declarations
import { fetchMyBookings, cancelBooking } from "@/api/bookingApi";
// @ts-expect-error: paymentApi lacks TypeScript declarations
import { submitPaymentProof } from "@/api/paymentApi";
// @ts-expect-error: academyApi lacks TypeScript declarations
import { fetchMyAcademySubscriptions, submitAcademyPaymentProof } from "@/api/academyApi";
// @ts-expect-error APIs without TS definitions
import { submitReview, fetchVenueReviews } from "@/api/reviewApi";
import { MobileSidebar } from "@/components/venue/Sidebar";
import { requireRole, RoleGuard } from "../components/RoleGuard";
// @ts-expect-error: authApi is a JavaScript module without TypeScript declarations
import { logoutUser } from "@/api/authApi";

export const Route = createFileRoute("/my-bookings")({
  head: () => ({
    meta: [{ title: "حجوزاتي | Tigi-Hagz" }],
  }),
  beforeLoad: () => requireRole(["customer"]),
  component: () => (
    <RoleGuard allowedRoles={["customer"]}>
      <MyBookingsPage />
    </RoleGuard>
  ),
});

type Tab = "upcoming" | "past" | "academies";

interface FetchedReview {
  user: {
    _id: string;
  };
}

interface BookingType {
  _id: string;
  startTime: string;
  endTime: string;
  status: string;
  paymentStatus?: string;
  totalPrice: number;
  deposit?: number;
  venue?: { _id?: string; name: string } | string;
  court?: { name: string };
  paymentId?: string;
  actualPaymentStatus?: string;
}

interface AcademyPaymentInfo {
  _id: string;
  status: string;
  method: string;
  baseAmount: number;
  expectedAmount: number;
  expiresAt?: string;
  paymentAccount?: {
    identifier: string;
    accountName: string;
    type: string;
  };
}

interface AcademyPlayerItem {
  _id: string;
  name: string;
  age?: number;
  attendedCount: number;
  coachNotes?: string;
  assignedCoach?: { _id: string; name: string; specialty?: string } | string | null;
}

interface AcademyAttendanceLog {
  _id: string;
  playerId?: string;
  playerName: string;
  dateString?: string;
  checkedInAt: string;
  method: string;
  notes?: string;
}

interface AcademySubscriptionItem {
  _id: string;
  academy?: {
    _id: string;
    name: string;
    sportType?: string;
    scheduleText?: string;
    ageGroup?: string;
    image?: string;
  };
  venue?: { _id: string; name: string; address?: { city?: string; area?: string }; phone?: string };
  guardianName: string;
  guardianPhone: string;
  players: AcademyPlayerItem[];
  isSiblingOffer: boolean;
  siblingDiscountAmount: number;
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
  qrCodeValue?: string;
  attendanceLogs?: AcademyAttendanceLog[];
  payments?: AcademyPaymentInfo[];
  createdAt: string;
}

const formatArDate = (d?: string) => {
  if (!d) return "يبدأ عند التفعيل";
  return new Date(d).toLocaleDateString("ar-EG", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const formatArDateTime = (d?: string) => {
  if (!d) return "---";
  return new Date(d).toLocaleString("ar-EG", {
    timeZone: "Africa/Cairo",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getCoachName = (coach?: AcademyPlayerItem["assignedCoach"]) => {
  if (!coach || typeof coach !== "object") return "";
  return coach.name || "";
};

function ReviewModal({
  venueId,
  venueName,
  isOpen,
  onClose,
  onSuccess,
}: {
  venueId: string;
  venueName: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      await submitReview(venueId, { review: reviewText, rating });
      toast.success("تسلم! تقييمك اتسجل بنجاح.");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err as string);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="bg-card w-full max-w-sm rounded-3xl border border-border shadow-2xl p-5 animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
          <h3 className="font-bold text-lg text-foreground">قيّم تجربتك في {venueName}</h3>
          <button
            onClick={onClose}
            className="rounded-full p-1 hover:bg-muted text-muted-foreground transition"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-5">
          <div className="flex flex-col items-center gap-2">
            <span className="text-sm font-bold text-muted-foreground">
              إيه رأيك في الملعب والماتش؟
            </span>
            <div className="flex items-center gap-1" dir="ltr">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1 transition-transform hover:scale-110 focus:outline-none"
                >
                  <Star
                    className={cn(
                      "size-8 transition-colors",
                      star <= rating ? "fill-warning text-warning" : "text-muted-foreground/30",
                    )}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-bold text-foreground">اكتب تعليقك (اختياري)</label>
            <textarea
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="قولنا رأيك في النجيل، الإضاءة، والتعامل هناك..."
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm font-medium outline-none focus:border-primary transition min-h-24 resize-none"
            />
          </div>

          <button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition disabled:opacity-50"
          >
            {isSubmitting ? "بيتحفظ..." : "إرسال التقييم"}
          </button>
        </div>
      </div>
    </div>
  );
}

function BookingTicketModal({
  booking,
  isOpen,
  onClose,
}: {
  booking: BookingType | null;
  isOpen: boolean;
  onClose: () => void;
}) {
  if (!isOpen || !booking) return null;

  const startDate = new Date(booking.startTime);
  const endDate = new Date(booking.endTime);
  const dateStr = startDate.toLocaleDateString("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const timeStr = startDate.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });

  const durationMinutes = Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60));
  let durationText = `${durationMinutes} دقيقة`;
  if (durationMinutes === 60) durationText = "ساعة";
  else if (durationMinutes === 90) durationText = "ساعة ونص";
  else if (durationMinutes === 120) durationText = "ساعتين";

  const price = booking.totalPrice || 0;
  const deposit = booking.deposit || price;
  const remaining = Math.max(price - deposit, 0);

  const venueName = typeof booking.venue === "object" ? booking.venue?.name : "مكان غير محدد";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="bg-card w-full max-w-sm rounded-3xl border border-border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
        <div className="bg-primary p-5 text-primary-foreground relative text-center">
          <button
            onClick={onClose}
            className="absolute right-4 top-4 p-1 hover:bg-white/20 rounded-full transition"
          >
            <X size={18} />
          </button>
          <div className="mx-auto bg-white p-3 rounded-xl w-fit mb-3 shadow-md">
            <QRCodeSVG value={booking._id} size={150} level="M" includeMargin={false} />
          </div>
          <h3 className="font-bold text-xl">{venueName}</h3>
          <p className="text-sm opacity-90">{booking.court?.name || "ملعب غير محدد"}</p>
          <p className="text-[11px] mt-1 opacity-80">ورّي الكود ده لمسؤول الملعب لما توصل</p>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex flex-col">
              <span className="text-xs text-muted-foreground">التاريخ</span>
              <span className="font-bold">{dateStr}</span>
            </div>
            <div className="flex flex-col text-left">
              <span className="text-xs text-muted-foreground">الميعاد</span>
              <span className="font-bold" dir="ltr">
                {timeStr}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex flex-col">
              <span className="text-xs text-muted-foreground">المدة</span>
              <span className="font-bold">{durationText}</span>
            </div>
            <div className="flex flex-col text-left">
              <span className="text-xs text-muted-foreground">حالة الحجز</span>
              <span className="font-bold text-success">
                {booking.status === "confirmed" ? "مؤكد" : booking.status}
              </span>
            </div>
          </div>

          <div className="bg-muted p-4 rounded-xl space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">الإجمالي</span>
              <span className="font-bold">{price} ج.م</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">المدفوع (عربون)</span>
              <span className="font-bold text-primary">{deposit} ج.م</span>
            </div>
            <div className="flex justify-between text-sm pt-2 border-t border-border">
              <span className="font-bold text-destructive">باقي في الملعب</span>
              <span className="font-bold text-destructive text-lg">{remaining} ج.م</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AcademyTicketModal({
  sub,
  isOpen,
  onClose,
}: {
  sub: AcademySubscriptionItem | null;
  isOpen: boolean;
  onClose: () => void;
}) {
  if (!isOpen || !sub) return null;

  const qrVal = sub.qrCodeValue || `ACADEMY-SUB:${sub._id}`;
  const sortedLogs = [...(sub.attendanceLogs || [])].sort(
    (a, b) => new Date(b.checkedInAt).getTime() - new Date(a.checkedInAt).getTime(),
  );
  const playersWithNotes = sub.players.filter((p) => p.coachNotes && p.coachNotes.trim() !== "");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="bg-card w-full max-w-sm rounded-3xl border border-border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 max-h-[90vh] flex flex-col">
        <div className="bg-primary p-5 text-primary-foreground relative text-center shrink-0">
          <button
            onClick={onClose}
            className="absolute right-4 top-4 p-1 hover:bg-white/20 rounded-full transition"
          >
            <X size={18} />
          </button>
          <div className="mx-auto bg-white p-3 rounded-xl w-fit mb-3 shadow-md">
            <QRCodeSVG value={qrVal} size={155} level="M" includeMargin={false} />
          </div>
          <h3 className="font-bold text-lg">{sub.academy?.name || "اشتراك أكاديمية"}</h3>
          <p className="text-xs opacity-90">{sub.venue?.name || "---"}</p>
          <p className="text-[11px] mt-1 opacity-85">
            كارنيه الـ QR الشهري — امسحه عند الكابتن في كل تمرينة
          </p>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-3 border-b border-border pb-3 text-xs">
            <div>
              <span className="text-muted-foreground block">بداية الشهر</span>
              <span className="font-extrabold">{formatArDate(sub.startDate)}</span>
            </div>
            <div className="text-left">
              <span className="text-muted-foreground block">نهاية الشهر</span>
              <span className="font-extrabold">{formatArDate(sub.endDate)}</span>
            </div>
          </div>

          {/* المتدربون وعداد الحضور */}
          <div className="space-y-2">
            <span className="text-xs font-extrabold text-muted-foreground block">
              المتدربون وعداد الحضور:
            </span>
            {sub.players.map((pl) => {
              const coachName = getCoachName(pl.assignedCoach);
              return (
                <div
                  key={pl._id}
                  className="rounded-xl bg-muted/50 px-3 py-2 text-xs border border-border/60 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold">{pl.name}</span>
                    <span className="font-black text-primary">
                      حضر: {pl.attendedCount}
                      {sub.trackingMode === "sessions" ? ` / ${sub.totalSessions} حصة` : " مرة"}
                    </span>
                  </div>
                  {coachName && (
                    <p className="text-[10px] font-bold text-muted-foreground">
                      المدرب: ك/ {coachName}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* ملاحظات الكابتن */}
          {playersWithNotes.length > 0 && (
            <div className="rounded-2xl border border-primary/25 bg-primary/5 p-3 space-y-2 text-xs">
              <span className="font-extrabold text-primary flex items-center gap-1.5">
                <MessageSquare className="size-3.5 shrink-0" /> ملاحظات الكابتن:
              </span>
              {playersWithNotes.map((pl) => {
                const coachName = getCoachName(pl.assignedCoach);
                return (
                  <div key={pl._id} className="space-y-0.5">
                    {(sub.players.length > 1 || coachName) && (
                      <p className="text-[10px] font-extrabold text-muted-foreground">
                        {sub.players.length > 1 ? pl.name : ""}
                        {sub.players.length > 1 && coachName ? " • " : ""}
                        {coachName ? `ك/ ${coachName}` : ""}
                      </p>
                    )}
                    <p className="font-semibold text-foreground leading-relaxed whitespace-pre-wrap">
                      {pl.coachNotes}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* سجل وتفاصيل أوقات الحضور */}
          <div className="space-y-2">
            <span className="text-xs font-extrabold text-muted-foreground flex items-center gap-1.5">
              <ClipboardCheck className="size-3.5 text-primary" /> تفاصيل وأيام الحضور (
              {sortedLogs.length}):
            </span>
            {sortedLogs.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border py-4 text-center text-xs font-bold text-muted-foreground">
                لم يتم تسجيل أي حضور بعد.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {sortedLogs.map((log) => (
                  <div
                    key={log._id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 px-3 py-2 text-[11px] border border-border/60"
                  >
                    <div className="min-w-0">
                      {sub.players.length > 1 && (
                        <span className="font-extrabold text-foreground block truncate">
                          {log.playerName}
                        </span>
                      )}
                      <span className="font-bold text-foreground flex items-center gap-1">
                        <Clock className="size-3 text-primary shrink-0" />
                        {formatArDateTime(log.checkedInAt)}
                      </span>
                    </div>
                    <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-extrabold text-primary shrink-0">
                      {log.method === "qr" ? "QR" : "يدوي"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {sub.isSiblingOffer && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-2.5 text-xs font-bold text-emerald-700 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Users className="size-3.5" /> اشتراك عرض الإخوات
              </span>
              <span>خصم {sub.siblingDiscountAmount} ج.م</span>
            </div>
          )}

          <div className="bg-muted p-3.5 rounded-xl space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">إجمالي الاشتراك</span>
              <span className="font-bold">{sub.totalPrice} ج.م</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">المدفوع</span>
              <span className="font-bold text-success">{sub.amountPaid} ج.م</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-border">
              <span className="font-bold text-destructive">باقي في النادي</span>
              <span className="font-black text-destructive text-sm">{sub.remainingAmount} ج.م</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function UploadAcademyProofModal({
  payment,
  isOpen,
  onClose,
  onSuccess,
}: {
  payment: AcademyPaymentInfo | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [transactionId, setTransactionId] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen || !payment) return null;

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (!file) {
      toast.error("يرجى رفع صورة سكرين شوت التحويل أولاً");
      return;
    }
    if (!senderPhone || senderPhone.length < 11) {
      toast.error("اكتب رقم الموبايل اللي حوّلت منه بشكل صحيح");
      return;
    }

    setIsSubmitting(true);
    try {
      await submitAcademyPaymentProof(payment._id, file, transactionId.trim(), senderPhone.trim());
      toast.success("وصل الإيصال بنجاح! سيتم تفعيل اشتراكك فور المراجعة");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err as string);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="bg-card w-full max-w-md rounded-2xl border border-border shadow-lg p-5 animate-in fade-in zoom-in-95 space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-lg">رفع إيصال تحويل الأكاديمية</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-muted text-muted-foreground">
            <X className="size-5" />
          </button>
        </div>

        <div className="rounded-xl bg-primary/5 border border-primary/20 p-3 text-xs space-y-1">
          <p className="flex justify-between">
            <span className="text-muted-foreground">المبلغ المطلوب:</span>
            <strong className="text-primary text-sm">{payment.expectedAmount} ج.م</strong>
          </p>
          {payment.paymentAccount && (
            <>
              <p className="flex justify-between">
                <span className="text-muted-foreground">الحساب:</span>
                <strong dir="ltr">{payment.paymentAccount.identifier}</strong>
              </p>
              <p className="flex justify-between">
                <span className="text-muted-foreground">باسم:</span>
                <strong>{payment.paymentAccount.accountName}</strong>
              </p>
            </>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">
              الرقم اللي حوّلت منه *
            </label>
            <input
              type="text"
              required
              value={senderPhone}
              onChange={(e) => setSenderPhone(e.target.value)}
              placeholder="مثال: 01012345678"
              className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm outline-none focus:border-primary"
              dir="ltr"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">
              رقم العملية (اختياري)
            </label>
            <input
              type="text"
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value)}
              placeholder="الرقم المرجعي للتحويل"
              className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm outline-none focus:border-primary"
              dir="ltr"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">
              صورة التحويل (سكرين شوت) *
            </label>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              ref={fileInputRef}
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-border rounded-xl p-4 text-sm font-bold text-muted-foreground hover:bg-muted transition"
            >
              <UploadCloud className="size-5" />
              {file ? file.name : "اختار صورة السكرين شوت من موبايلك"}
            </button>
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full gradient-primary text-primary-foreground font-bold py-2.5 rounded-xl transition hover:opacity-90 disabled:opacity-50"
          >
            {isSubmitting ? "جاري الرفع..." : "تأكيد وإرسال الإيصال"}
          </button>
        </form>
      </div>
    </div>
  );
}

function AdminMobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <div className={cn("lg:hidden", open ? "" : "pointer-events-none")} dir="rtl">
      <div
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-40 bg-foreground/40 backdrop-blur-sm transition-opacity duration-300",
          open ? "visible opacity-100" : "invisible opacity-0",
        )}
      />
      <div
        className={cn(
          "fixed inset-y-0 right-0 z-50 w-72 max-w-[85vw] bg-card p-5 shadow-2xl transition-transform duration-300 ease-out",
          open ? "visible translate-x-0" : "invisible translate-x-full",
        )}
      >
        <div className="mb-6 flex items-center justify-between">
          <span className="font-display text-lg font-extrabold text-primary">
            Tigi-Hagz (الإدارة)
          </span>
          <button onClick={onClose} className="rounded-xl p-2 text-muted-foreground hover:bg-muted">
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex flex-col gap-2 overflow-y-auto max-h-[75vh] pb-4">
          <Link
            to="/admin-dashboard"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors hover:bg-primary/10 hover:text-primary [&.active]:bg-primary/10 [&.active]:text-primary text-muted-foreground"
          >
            <LayoutDashboard className="h-5 w-5" /> لوحة القيادة
          </Link>
          <Link
            to="/admin-payments"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors hover:bg-primary/10 hover:text-primary [&.active]:bg-primary/10 [&.active]:text-primary text-muted-foreground"
          >
            <Wallet className="h-5 w-5" /> المدفوعات المركزية
          </Link>
          <Link
            to="/admin-daily-closing"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors hover:bg-primary/10 hover:text-primary [&.active]:bg-primary/10 [&.active]:text-primary text-muted-foreground"
          >
            <ClipboardList className="h-5 w-5" /> تقفيل اليومية
          </Link>
          <Link
            to="/admin-academies"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors hover:bg-primary/10 hover:text-primary [&.active]:bg-primary/10 [&.active]:text-primary text-muted-foreground"
          >
            <Medal className="h-5 w-5" /> الأكاديميات
          </Link>
          <Link
            to="/admin-reports"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors hover:bg-primary/10 hover:text-primary [&.active]:bg-primary/10 [&.active]:text-primary text-muted-foreground"
          >
            <FileText className="h-5 w-5" /> تقارير المنصة
          </Link>
          <Link
            to="/admin-cancellations"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors hover:bg-destructive/10 hover:text-destructive [&.active]:bg-destructive/10 [&.active]:text-destructive text-muted-foreground"
          >
            <XCircle className="h-5 w-5" /> سجل الإلغاءات
          </Link>
          <Link
            to="/admin-setup"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors hover:bg-primary/10 hover:text-primary [&.active]:bg-primary/10 [&.active]:text-primary text-muted-foreground"
          >
            <Settings className="h-5 w-5" /> إعدادات النظام
          </Link>
          <Link
            to="/profile"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors hover:bg-primary/10 hover:text-primary [&.active]:bg-primary/10 [&.active]:text-primary text-muted-foreground"
          >
            <User className="h-5 w-5" /> الملف الشخصي
          </Link>
          <button
            onClick={() => {
              onClose();
              logoutUser();
            }}
            className="mt-4 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-destructive transition hover:bg-destructive/10"
          >
            <LogOut className="h-5 w-5" /> تسجيل خروج
          </button>
        </nav>
      </div>
    </div>
  );
}

function CustomerMobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <div className={cn("lg:hidden", open ? "" : "pointer-events-none")} dir="rtl">
      <div
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-40 bg-foreground/40 backdrop-blur-sm transition-opacity duration-300",
          open ? "visible opacity-100" : "invisible opacity-0",
        )}
      />
      <div
        className={cn(
          "fixed inset-y-0 right-0 z-50 w-72 max-w-[85vw] bg-card p-5 shadow-2xl transition-transform duration-300 ease-out",
          open ? "visible translate-x-0" : "invisible translate-x-full",
        )}
      >
        <div className="mb-6 flex items-center justify-between">
          <span className="font-display text-lg font-extrabold text-primary">Tigi-Hagz</span>
          <button onClick={onClose} className="rounded-xl p-2 text-muted-foreground hover:bg-muted">
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex flex-col gap-2">
          <Link
            to="/explore"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-muted-foreground transition hover:bg-primary/10 hover:text-primary [&.active]:bg-primary/10 [&.active]:text-primary"
          >
            <Home className="h-5 w-5" /> الرئيسية
          </Link>
          <Link
            to="/my-bookings"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-muted-foreground transition hover:bg-primary/10 hover:text-primary [&.active]:bg-primary/10 [&.active]:text-primary"
          >
            <CalendarDays className="h-5 w-5" /> حجوزاتي
          </Link>
          <Link
            to="/profile"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-muted-foreground transition hover:bg-primary/10 hover:text-primary [&.active]:bg-primary/10 [&.active]:text-primary"
          >
            <User className="h-5 w-5" /> الملف الشخصي
          </Link>
          <button
            onClick={() => {
              onClose();
              logoutUser();
            }}
            className="mt-4 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-destructive transition hover:bg-destructive/10"
          >
            <LogOut className="h-5 w-5" /> تسجيل خروج
          </button>
        </nav>
      </div>
    </div>
  );
}

function UploadProofModal({
  paymentId,
  isOpen,
  onClose,
  onSuccess,
}: {
  paymentId: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [transactionId, setTransactionId] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();

    if (!file) {
      toast.error("يا ريت ترفع صورة سكرين شوت التحويل الأول");
      return;
    }
    if (!transactionId) {
      toast.error("اكتب رقم العملية (الموجود في رسالة التحويل)");
      return;
    }
    if (!senderPhone || senderPhone.length < 11) {
      toast.error("اكتب رقم الموبايل اللي حوّلت منه بشكل صحيح");
      return;
    }

    setIsSubmitting(true);
    try {
      await submitPaymentProof(paymentId, file, transactionId, senderPhone);
      toast.success("وصلت صورة التحويل! بنراجعها وهيتأكد حجزك فوراً");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err as string);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="bg-card w-full max-w-md rounded-2xl border border-border shadow-lg p-5 animate-in fade-in zoom-in-95">
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-bold text-lg">رفع سكرين شوت التحويل</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-muted text-muted-foreground">
            <X className="size-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">
              الرقم اللي حوّلت منه
            </label>
            <input
              type="text"
              value={senderPhone}
              onChange={(e) => setSenderPhone(e.target.value)}
              placeholder="مثال: 01012345678"
              className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm outline-none focus:border-primary"
              dir="ltr"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">
              رقم العملية (Transaction ID)
            </label>
            <input
              type="text"
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value)}
              placeholder="الرقم المرجعي للتحويل"
              className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm outline-none focus:border-primary"
              dir="ltr"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">
              صورة التحويل (سكرين شوت)
            </label>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              ref={fileInputRef}
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-border rounded-xl p-4 text-sm font-bold text-muted-foreground hover:bg-muted transition"
            >
              <UploadCloud className="size-5" />
              {file ? file.name : "اختار صورة السكرين شوت من موبايلك"}
            </button>
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full gradient-primary text-primary-foreground font-bold py-2.5 rounded-xl transition hover:opacity-90 disabled:opacity-50"
          >
            {isSubmitting ? "جاري الرفع..." : "تأكيد وإرسال الإيصال"}
          </button>
        </form>
      </div>
    </div>
  );
}

function CancelConfirmModal({
  isOpen,
  isCancelling,
  onClose,
  onConfirm,
}: {
  isOpen: boolean;
  isCancelling: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  if (!isOpen) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="bg-card w-full max-w-sm rounded-3xl border border-border shadow-2xl p-6 animate-in fade-in zoom-in-95 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive mb-4">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h3 className="text-lg font-extrabold text-foreground mb-2">خلي بالك قبل الإلغاء!</h3>
        <p className="text-sm font-bold text-muted-foreground mb-4">
          متأكد إنك عايز تلغي الحجز ده؟
        </p>
        <div className="bg-muted/50 rounded-xl p-4 text-xs text-right space-y-3 border border-border mb-6">
          <p className="flex gap-2 items-start font-semibold text-muted-foreground">
            <span className="text-destructive font-black shrink-0 mt-0.5">•</span>
            <span>الحجز بيتلغي تلقائياً لو مكملتش تحويل العربون خلال 10 دقايق من طلب الحجز.</span>
          </p>
          <p className="flex gap-2 items-start font-semibold text-muted-foreground">
            <span className="text-destructive font-black shrink-0 mt-0.5">•</span>
            <span>
              لو لغيت قبل ميعاد الحجز بـ <span className="text-foreground">24 ساعة أو أكتر</span>،
              بيتخصم 50% من العربون المدفوع.
            </span>
          </p>
          <p className="flex gap-2 items-start font-semibold text-muted-foreground">
            <span className="text-destructive font-black shrink-0 mt-0.5">•</span>
            <span>
              <strong className="text-destructive">العربون مبيرجعش</strong> في حالة الإلغاء قبل
              ميعاد الحجز بأقل من 24 ساعة.
            </span>
          </p>
          <hr className="border-border my-2" />
          <p className="text-[10px] text-muted-foreground/80 leading-relaxed font-bold flex items-center gap-1.5 justify-center">
            <Info className="size-3" /> لاسترداد المبلغ (حسب الشروط)، تواصل مع دعم التطبيق.
          </p>
        </div>
        <div className="flex gap-3 w-full">
          <button
            onClick={onClose}
            disabled={isCancelling}
            className="flex-1 rounded-xl bg-muted px-4 py-2.5 text-sm font-bold text-foreground transition hover:bg-muted/80 disabled:opacity-50"
          >
            رجوع
          </button>
          <button
            onClick={onConfirm}
            disabled={isCancelling}
            className="flex-1 rounded-xl bg-destructive px-4 py-2.5 text-sm font-bold text-white transition hover:bg-destructive/90 disabled:opacity-50"
          >
            {isCancelling ? "جاري الإلغاء..." : "أيوة، إلغاء الحجز"}
          </button>
        </div>
      </div>
    </div>
  );
}

function MyBookingsPage() {
  const [tab, setTab] = useState<Tab>("upcoming");
  const [bookings, setBookings] = useState<BookingType[]>([]);
  const [academySubs, setAcademySubs] = useState<AcademySubscriptionItem[]>([]);
  const [expandedLogsSubId, setExpandedLogsSubId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rawRole, setRawRole] = useState("customer");
  const [currentUser, setCurrentUser] = useState<{ _id: string; role: string } | null>(null);

  const [uploadModalPaymentId, setUploadModalPaymentId] = useState<string | null>(null);
  const [uploadAcademyPayment, setUploadAcademyPayment] = useState<AcademyPaymentInfo | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [cancelModalBookingId, setCancelModalBookingId] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  const [ticketBooking, setTicketBooking] = useState<BookingType | null>(null);
  const [ticketAcademySub, setTicketAcademySub] = useState<AcademySubscriptionItem | null>(null);
  const [reviewVenueId, setReviewVenueId] = useState<string | null>(null);
  const [reviewVenueName, setReviewVenueName] = useState<string>("");
  const [reviewedVenues, setReviewedVenues] = useState<string[]>([]);

  const loadBookings = useCallback(async () => {
    try {
      setLoading(true);
      const [bookingsData, subsData] = await Promise.all([
        fetchMyBookings(),
        fetchMyAcademySubscriptions().catch(() => []),
      ]);
      setBookings(bookingsData || []);
      setAcademySubs(subsData || []);
    } catch (err) {
      setError(err as string);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
    const userData = localStorage.getItem("userData") || sessionStorage.getItem("userData");
    if (userData) {
      try {
        const user = JSON.parse(userData);
        setRawRole(user.role || "customer");
        setCurrentUser({ ...user, _id: user._id || user.id });
      } catch (e) {
        console.error(e);
      }
    }
  }, [loadBookings]);

  useEffect(() => {
    const fetchUserReviews = async () => {
      if (!currentUser || bookings.length === 0) return;

      const uniqueVenueIds = Array.from(
        new Set(
          bookings
            .filter((b) => b.status === "confirmed" && b.venue)
            .map((b) => (typeof b.venue === "object" ? b.venue._id : b.venue) as string),
        ),
      );

      const userReviewedVenues: string[] = [];

      for (const vId of uniqueVenueIds) {
        try {
          if (!vId) continue;
          const venueReviews = await fetchVenueReviews(vId);
          const hasReviewed = venueReviews.some(
            (r: FetchedReview) => r.user._id === currentUser._id,
          );
          if (hasReviewed) {
            userReviewedVenues.push(vId);
          }
        } catch (err) {
          console.error(`خطأ في فحص تقييمات الملعب ${vId}`, err);
        }
      }

      setReviewedVenues(userReviewedVenues);
    };

    fetchUserReviews();
  }, [currentUser, bookings]);

  const handleConfirmCancel = async () => {
    if (!cancelModalBookingId) return;
    setIsCancelling(true);
    try {
      await cancelBooking(cancelModalBookingId);
      toast.success("تم إلغاء الحجز خلاص");
      setCancelModalBookingId(null);
      loadBookings();
    } catch (err) {
      toast.error(err as string);
    } finally {
      setIsCancelling(false);
    }
  };

  const handleReviewSuccess = () => {
    if (reviewVenueId) {
      setReviewedVenues((prev) => [...prev, reviewVenueId]);
    }
  };

  const filteredBookings = useMemo(() => {
    if (tab === "academies") return [];
    const now = new Date();
    const filtered = bookings.filter((b) => {
      if (!b || !b.endTime) return false;
      const isCancelledOrExpired =
        b.status === "cancelled" || b.status === "expired" || b.paymentStatus === "expired";
      const isUpcoming = new Date(b.endTime) >= now && !isCancelledOrExpired;
      return tab === "upcoming" ? isUpcoming : !isUpcoming;
    });

    return filtered.sort((a, b) => {
      const dateA = new Date(a.startTime).getTime();
      const dateB = new Date(b.startTime).getTime();

      if (tab === "upcoming") {
        return dateA - dateB;
      }
      return dateB - dateA;
    });
  }, [bookings, tab]);

  const getStatusBadge = (
    status: string,
    paymentStatus?: string,
    endTime?: string,
    actualPaymentStatus?: string,
  ) => {
    if (
      status === "cancelled" ||
      status === "expired" ||
      paymentStatus === "expired" ||
      actualPaymentStatus === "expired"
    ) {
      return (
        <span className="rounded-lg bg-destructive/15 px-2 py-0.5 text-[11px] font-bold text-destructive">
          ملغي
        </span>
      );
    }
    if (endTime && new Date(endTime) < new Date()) {
      return (
        <span className="rounded-lg bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground border border-border">
          خلص
        </span>
      );
    }
    if (actualPaymentStatus === "pending_verification") {
      return (
        <span className="rounded-lg bg-info/15 px-2 py-0.5 text-[11px] font-bold text-info">
          بيتراجع
        </span>
      );
    }
    switch (status) {
      case "confirmed":
        return (
          <span className="rounded-lg bg-success/15 px-2 py-0.5 text-[11px] font-bold text-success">
            مؤكد
          </span>
        );
      case "pending":
      case "pending_payment":
        return (
          <span className="rounded-lg bg-warning/15 px-2 py-0.5 text-[11px] font-bold text-warning">
            مستني الدفع
          </span>
        );
      default:
        return (
          <span className="rounded-lg bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground border border-border">
            {status}
          </span>
        );
    }
  };

  const isAdmin = rawRole === "admin" || rawRole === "super_admin";
  const isOwner = rawRole === "owner" || rawRole === "employee";

  return (
    <div dir="rtl" className="flex min-h-screen flex-col bg-background text-foreground">
      {isAdmin && (
        <AdminMobileMenu open={isMobileMenuOpen} onClose={() => setIsMobileMenuOpen(false)} />
      )}

      {isOwner && (
        <MobileSidebar
          open={isMobileMenuOpen}
          activeView="overview"
          onNavigate={(view) => {
            localStorage.setItem("ownerActiveTab", view);
            window.location.href = "/";
          }}
          onClose={() => setIsMobileMenuOpen(false)}
        />
      )}
      {!isAdmin && !isOwner && (
        <CustomerMobileMenu open={isMobileMenuOpen} onClose={() => setIsMobileMenuOpen(false)} />
      )}

      <Header title="حجوزاتي" onMenu={() => setIsMobileMenuOpen(true)} />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        <div className="mb-6 flex gap-1.5 sm:gap-2 rounded-2xl border border-border bg-card p-1.5">
          <button
            onClick={() => setTab("upcoming")}
            className={cn(
              "flex-1 rounded-xl px-2.5 sm:px-4 py-2.5 text-xs font-bold transition sm:text-sm",
              tab === "upcoming"
                ? "gradient-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            الماتشات الجاية
          </button>
          <button
            onClick={() => setTab("academies")}
            className={cn(
              "flex-1 rounded-xl px-2.5 sm:px-4 py-2.5 text-xs font-bold transition sm:text-sm flex items-center justify-center gap-1.5",
              tab === "academies"
                ? "gradient-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            <Medal className="size-4 shrink-0 hidden sm:inline" />
            <span>الأكاديميات{academySubs.length > 0 ? ` (${academySubs.length})` : ""}</span>
          </button>
          <button
            onClick={() => setTab("past")}
            className={cn(
              "flex-1 rounded-xl px-2.5 sm:px-4 py-2.5 text-xs font-bold transition sm:text-sm",
              tab === "past"
                ? "gradient-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            اللي فاتت
          </button>
        </div>

        {loading ? (
          <div className="grid place-items-center py-20 text-muted-foreground">
            <Clock className="h-8 w-8 animate-spin" />
            <p className="mt-4 font-semibold">بنحمّل حجوزاتك واشتراكاتك...</p>
          </div>
        ) : error ? (
          <div className="grid place-items-center py-20 text-destructive">
            <AlertCircle className="h-8 w-8" />
            <p className="mt-4 font-semibold">{error}</p>
          </div>
        ) : tab === "academies" ? (
          academySubs.length === 0 ? (
            <div className="card-surface flex flex-col items-center gap-2 p-10 text-center">
              <Medal className="size-12 text-muted-foreground opacity-20" />
              <p className="text-sm font-bold">مفيش اشتراكات أكاديميات مسجلة لحد دلوقتي</p>
              <Link to="/explore" className="mt-2 font-bold text-primary hover:underline">
                استكشف الأكاديميات المتاحة واشترك الآن
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {academySubs.map((sub) => {
                const pendingPayment = (sub.payments || []).find((p) => p.status === "pending");
                const underReviewPayment = (sub.payments || []).find(
                  (p) => p.status === "pending_verification",
                );
                const isActive = sub.computedStatus === "active";
                const sortedLogs = [...(sub.attendanceLogs || [])].sort(
                  (a, b) => new Date(b.checkedInAt).getTime() - new Date(a.checkedInAt).getTime(),
                );
                const playersWithNotes = sub.players.filter(
                  (p) => p.coachNotes && p.coachNotes.trim() !== "",
                );
                const isLogsExpanded = expandedLogsSubId === sub._id;

                return (
                  <article
                    key={sub._id}
                    onClick={() => {
                      if (isActive) setTicketAcademySub(sub);
                    }}
                    className={cn(
                      "card-surface flex flex-col gap-3 p-4 transition-all hover:shadow-md",
                      isActive && "cursor-pointer",
                    )}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-3">
                        {isActive ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setTicketAcademySub(sub);
                            }}
                            className="gradient-primary flex flex-col size-14 shrink-0 items-center justify-center rounded-2xl text-primary-foreground shadow-sm transition-transform hover:scale-105"
                          >
                            <QrCode className="size-6" />
                            <span className="text-[9px] font-black mt-1 leading-none">QR Pass</span>
                          </button>
                        ) : (
                          <div className="size-14 shrink-0 rounded-2xl bg-primary/10 text-primary grid place-items-center">
                            <Medal className="size-7" />
                          </div>
                        )}

                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-sm font-extrabold sm:text-base">
                              {sub.academy?.name || "أكاديمية"}
                            </h2>
                            <span
                              className={cn(
                                "rounded-lg px-2 py-0.5 text-[11px] font-bold",
                                sub.computedStatus === "active"
                                  ? "bg-success/15 text-success"
                                  : underReviewPayment
                                    ? "bg-info/15 text-info"
                                    : sub.computedStatus === "pending_payment"
                                      ? "bg-warning/15 text-warning"
                                      : "bg-muted text-muted-foreground",
                              )}
                            >
                              {sub.computedStatus === "active"
                                ? "ساري"
                                : underReviewPayment
                                  ? "الإيصال بيتراجع"
                                  : sub.computedStatus === "pending_payment"
                                    ? "مستني التحويل"
                                    : sub.computedStatus === "completed"
                                      ? "اكتمل الشهر"
                                      : "منتهي"}
                            </span>
                            {sub.isSiblingOffer && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                                <Users className="size-3" /> عرض إخوات
                              </span>
                            )}
                          </div>

                          <p className="text-xs font-bold text-muted-foreground">
                            {sub.venue?.name || "---"}
                            {sub.academy?.scheduleText ? ` • ${sub.academy.scheduleText}` : ""}
                          </p>

                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <CalendarDays className="size-3.5 text-primary" />
                              البداية:{" "}
                              <strong className="text-foreground">
                                {formatArDate(sub.startDate)}
                              </strong>
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="size-3.5 text-primary" />
                              النهاية:{" "}
                              <strong className="text-foreground">
                                {formatArDate(sub.endDate)}
                              </strong>
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {sub.players.map((pl) => (
                              <span
                                key={pl._id}
                                className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-bold text-foreground"
                              >
                                {pl.name} • حضور: {pl.attendedCount}
                                {sub.trackingMode === "sessions" ? `/${sub.totalSessions}` : ""}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                        <div className="flex flex-col items-start sm:items-end gap-1">
                          <span className="text-xs font-bold text-muted-foreground">
                            الإجمالي:{" "}
                            <strong className="text-foreground">{sub.totalPrice} ج.م</strong>
                          </span>

                          {(() => {
                            const onlinePay = underReviewPayment || pendingPayment;
                            const expectedClubRest = onlinePay
                              ? Math.max(
                                  Number((sub.totalPrice - onlinePay.baseAmount).toFixed(2)),
                                  0,
                                )
                              : sub.remainingAmount;

                            if (sub.status === "pending_payment") {
                              return (
                                <>
                                  {underReviewPayment ? (
                                    <span className="rounded bg-info/10 border border-info/20 px-2 py-0.5 text-[10px] font-extrabold text-info">
                                      قيد مراجعة تحويل: {underReviewPayment.baseAmount} ج.م
                                    </span>
                                  ) : pendingPayment ? (
                                    <span className="rounded bg-warning/15 border border-warning/30 px-2 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-warning">
                                      مطلوب تحويل أونلاين: {pendingPayment.expectedAmount} ج.م
                                    </span>
                                  ) : null}

                                  {expectedClubRest > 0 && (
                                    <span className="rounded bg-destructive/10 border border-destructive/20 px-2 py-0.5 text-[10px] font-extrabold text-destructive">
                                      باقي في النادي بعد التفعيل: {expectedClubRest} ج.م
                                    </span>
                                  )}
                                </>
                              );
                            }

                            return sub.remainingAmount > 0 ? (
                              <span className="rounded bg-destructive/10 border border-destructive/20 px-2 py-0.5 text-[10px] font-extrabold text-destructive">
                                باقي في النادي: {sub.remainingAmount} ج.م
                              </span>
                            ) : (
                              <span className="rounded bg-success/10 border border-success/20 px-2 py-0.5 text-[10px] font-extrabold text-success flex items-center gap-1">
                                <CheckCircle2 className="size-3" /> خالص بالكامل
                              </span>
                            );
                          })()}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {isActive && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTicketAcademySub(sub);
                              }}
                              className="flex items-center gap-1.5 rounded-xl bg-primary/10 border border-primary/25 px-3 py-1.5 text-[11px] font-extrabold text-primary transition hover:bg-primary hover:text-primary-foreground"
                            >
                              <QrCode className="size-3.5" /> افتح كارنيه الـ QR
                            </button>
                          )}

                          {sub.status !== "pending_payment" && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedLogsSubId(isLogsExpanded ? null : sub._id);
                              }}
                              className="flex items-center gap-1 rounded-xl border border-border bg-muted/50 px-3 py-1.5 text-[11px] font-extrabold text-foreground transition hover:bg-muted"
                            >
                              <ClipboardCheck className="size-3.5 text-primary" />
                              تفاصيل الحضور ({sortedLogs.length})
                              {isLogsExpanded ? (
                                <ChevronUp className="size-3.5" />
                              ) : (
                                <ChevronDown className="size-3.5" />
                              )}
                            </button>
                          )}

                          {sub.status === "pending_payment" && pendingPayment && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setUploadAcademyPayment(pendingPayment);
                              }}
                              className="flex items-center gap-1 rounded-xl bg-primary/10 px-3 py-1.5 text-[11px] font-bold text-primary transition hover:bg-primary/20"
                            >
                              <UploadCloud className="size-3.5" /> ارفع صورة التحويل
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* ملاحظات الكابتن تظهر مباشرة على الكارت من بره */}
                    {playersWithNotes.length > 0 && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="rounded-2xl border border-primary/25 bg-primary/5 p-3 space-y-1.5 text-xs"
                      >
                        <span className="font-extrabold text-primary flex items-center gap-1.5">
                          <MessageSquare className="size-3.5 shrink-0" /> ملاحظات الكابتن:
                        </span>
                        {playersWithNotes.map((pl) => {
                          const coachName = getCoachName(pl.assignedCoach);
                          return (
                            <div key={pl._id} className="space-y-0.5">
                              {(sub.players.length > 1 || coachName) && (
                                <p className="text-[11px] font-extrabold text-muted-foreground">
                                  {sub.players.length > 1 ? pl.name : ""}
                                  {sub.players.length > 1 && coachName ? " • " : ""}
                                  {coachName ? `ك/ ${coachName}` : ""}
                                </p>
                              )}
                              <p className="font-semibold text-foreground leading-relaxed whitespace-pre-wrap">
                                {pl.coachNotes}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* تفاصيل وأيام الحضور القابلة للفتح مباشرة من الكارت */}
                    {isLogsExpanded && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="rounded-2xl border border-border bg-muted/30 p-3 space-y-2 animate-in fade-in"
                      >
                        <span className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                          <ClipboardCheck className="size-3.5 text-primary" /> سجل أيام الحضور:
                        </span>
                        {sortedLogs.length === 0 ? (
                          <p className="text-center text-xs font-bold text-muted-foreground py-2">
                            لم يتم تسجيل أي حضور لهذا الاشتراك بعد.
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-48 overflow-y-auto">
                            {sortedLogs.map((log) => (
                              <div
                                key={log._id}
                                className="flex items-center justify-between gap-2 rounded-xl bg-card px-3 py-2 text-xs border border-border/60"
                              >
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  {sub.players.length > 1 && (
                                    <span className="font-extrabold text-foreground">
                                      {log.playerName} •
                                    </span>
                                  )}
                                  <span className="font-bold text-foreground flex items-center gap-1">
                                    <Clock className="size-3 text-primary shrink-0" />
                                    {formatArDateTime(log.checkedInAt)}
                                  </span>
                                </div>
                                <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-extrabold text-primary shrink-0">
                                  {log.method === "qr" ? "QR Scan" : "حضور يدوي"}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )
        ) : filteredBookings.length === 0 ? (
          <div className="card-surface flex flex-col items-center gap-2 p-10 text-center">
            <CalendarDays className="size-12 text-muted-foreground opacity-20" />
            <p className="text-sm font-bold">
              {tab === "upcoming"
                ? "مفيش حجوزات جاية دلوقتي.. يلا نحجز ماتش؟"
                : "مفيش حجوزات سابقة في القائمة دي"}
            </p>
            <Link to="/explore" className="mt-2 font-bold text-primary hover:underline">
              اختار ملعبك واحجز دلوقتي
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredBookings.map((b) => {
              if (!b || !b.startTime) return null;
              const startDate = new Date(b.startTime);
              const endDate = new Date(b.endTime);
              const isExpired = endDate < new Date();
              const isCancelledOrExpired =
                b.status === "cancelled" ||
                b.status === "expired" ||
                b.paymentStatus === "expired" ||
                b.actualPaymentStatus === "expired";
              const dateStr = startDate.toLocaleDateString("ar-EG", {
                weekday: "long",
                day: "numeric",
                month: "long",
              });
              const timeStr = startDate.toLocaleTimeString("ar-EG", {
                hour: "2-digit",
                minute: "2-digit",
              });

              const durationMinutes = Math.round(
                (endDate.getTime() - startDate.getTime()) / (1000 * 60),
              );
              let durationText = `${durationMinutes} دقيقة`;
              if (durationMinutes === 60) durationText = "ساعة";
              else if (durationMinutes === 90) durationText = "ساعة ونص";
              else if (durationMinutes === 120) durationText = "ساعتين";

              const price = b.totalPrice || 0;
              const deposit = b.deposit || price;
              const remaining = Math.max(price - deposit, 0);

              const venueName = typeof b.venue === "object" ? b.venue?.name : "المكان غير محدد";
              const venueIdStr = typeof b.venue === "object" ? b.venue?._id : b.venue;

              return (
                <article
                  key={b._id}
                  className="card-surface flex flex-col gap-3 p-4 transition-all hover:shadow-md sm:flex-row sm:items-center sm:justify-between cursor-pointer"
                  onClick={() => {
                    if (b.status === "confirmed") {
                      setTicketBooking(b);
                    }
                  }}
                >
                  <div className="flex items-start gap-3">
                    {b.status === "confirmed" ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setTicketBooking(b);
                        }}
                        title="اضغط لفتح كود الـ QR ومسحه في الملعب"
                        className="gradient-primary flex flex-col size-14 shrink-0 items-center justify-center rounded-2xl text-primary-foreground shadow-sm transition-transform hover:scale-105 active:scale-95"
                      >
                        <QrCode className="size-6" />
                        <span className="text-[9px] font-black mt-1 leading-none"> QR Ticket</span>
                      </button>
                    ) : (
                      <img
                        src="/logo.png"
                        onError={(e) => {
                          e.currentTarget.src =
                            "https://mla3balexandria-api.online/assets/logo.png";
                        }}
                        alt="Tigi-Hagz"
                        className="size-12 shrink-0 rounded-xl object-contain"
                      />
                    )}
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-bold sm:text-base">
                          {venueName} - {b.court?.name || "الملعب غير محدد"}
                        </h2>
                        {getStatusBadge(
                          b.status,
                          b.paymentStatus,
                          b.endTime,
                          b.actualPaymentStatus,
                        )}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground mt-1">
                        <span className="flex items-center gap-1.5">
                          <CalendarDays className="size-3.5" /> {dateStr}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Clock className="size-3.5" /> {timeStr}
                        </span>
                        <span className="flex items-center gap-1.5 text-foreground/80 font-bold">
                          <Hourglass className="size-3.5 text-primary" /> المدة: {durationText}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 sm:border-0 sm:pt-0">
                    <div className="flex flex-col gap-1 items-start sm:items-end">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground line-through opacity-70">
                        إجمالي الحجز: {price} ج.م
                      </span>

                      {b.status !== "expired" &&
                        b.paymentStatus !== "expired" &&
                        b.actualPaymentStatus !== "expired" && (
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold text-muted-foreground bg-muted border border-border px-2 py-0.5 rounded-md">
                              المدفوع {remaining > 0 ? "(عربون)" : "(كامل)"}
                            </span>
                            <span className="text-sm font-black text-primary">{deposit} ج.م</span>
                          </div>
                        )}

                      {(b.status === "expired" ||
                        b.paymentStatus === "expired" ||
                        b.actualPaymentStatus === "expired") && (
                        <span className="text-[10px] font-bold text-destructive bg-destructive/10 border border-destructive/20 px-2 py-0.5 rounded-md mt-1">
                          مدفعتش العربون في الوقت
                        </span>
                      )}

                      {!isCancelledOrExpired && remaining > 0 && (
                        <span className="text-[10px] font-bold text-destructive flex items-center gap-1 bg-destructive/10 px-2 py-0.5 rounded-sm border border-destructive/20 mt-1">
                          باقي في الملعب: {remaining} ج.م
                        </span>
                      )}
                      {!isCancelledOrExpired && remaining === 0 && (
                        <span className="text-[10px] font-bold text-success flex items-center gap-1 bg-success/10 px-2 py-0.5 rounded-sm border border-success/20 mt-1">
                          <CheckCircle2 className="size-3" /> خالص بالكامل
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {b.status === "confirmed" && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTicketBooking(b);
                          }}
                          className="flex items-center gap-1.5 rounded-xl bg-primary/10 border border-primary/25 px-3 py-1.5 text-[11px] font-extrabold text-primary transition hover:bg-primary hover:text-primary-foreground"
                        >
                          <QrCode className="size-3.5" /> افتح الـ QR
                        </button>
                      )}

                      {b.paymentId &&
                        b.status === "pending_payment" &&
                        b.actualPaymentStatus === "pending" && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setUploadModalPaymentId(b.paymentId!);
                            }}
                            className="flex items-center gap-1 rounded-xl bg-primary/10 px-3 py-1.5 text-[11px] font-bold text-primary transition hover:bg-primary/20"
                          >
                            <UploadCloud className="size-3.5" /> ارفع صورة التحويل
                          </button>
                        )}
                      {tab === "upcoming" && !isCancelledOrExpired && !isExpired && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setCancelModalBookingId(b._id);
                          }}
                          className="rounded-xl border border-destructive/30 px-3 py-1.5 text-[11px] font-bold text-destructive transition hover:bg-destructive/10"
                        >
                          إلغاء الحجز
                        </button>
                      )}

                      {tab === "past" &&
                        b.status === "confirmed" &&
                        venueIdStr &&
                        !reviewedVenues.includes(venueIdStr) && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setReviewVenueId(venueIdStr);
                              setReviewVenueName(venueName || "");
                            }}
                            className="flex items-center gap-1 rounded-xl bg-warning/10 px-3 py-1.5 text-[11px] font-bold text-warning border border-warning/20 transition hover:bg-warning hover:text-white"
                          >
                            <Star className="size-3.5" /> قيّم الملعب
                          </button>
                        )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {uploadModalPaymentId && (
        <UploadProofModal
          paymentId={uploadModalPaymentId}
          isOpen={!!uploadModalPaymentId}
          onClose={() => setUploadModalPaymentId(null)}
          onSuccess={loadBookings}
        />
      )}

      <UploadAcademyProofModal
        payment={uploadAcademyPayment}
        isOpen={!!uploadAcademyPayment}
        onClose={() => setUploadAcademyPayment(null)}
        onSuccess={loadBookings}
      />

      <CancelConfirmModal
        isOpen={!!cancelModalBookingId}
        isCancelling={isCancelling}
        onClose={() => setCancelModalBookingId(null)}
        onConfirm={handleConfirmCancel}
      />

      <ReviewModal
        isOpen={!!reviewVenueId}
        venueId={reviewVenueId!}
        venueName={reviewVenueName}
        onClose={() => setReviewVenueId(null)}
        onSuccess={handleReviewSuccess}
      />

      <BookingTicketModal
        isOpen={!!ticketBooking}
        booking={ticketBooking}
        onClose={() => setTicketBooking(null)}
      />

      <AcademyTicketModal
        isOpen={!!ticketAcademySub}
        sub={ticketAcademySub}
        onClose={() => setTicketAcademySub(null)}
      />

      <Toaster position="top-center" />
    </div>
  );
}
