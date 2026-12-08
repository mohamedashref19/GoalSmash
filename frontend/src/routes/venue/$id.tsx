import { useMemo, useState, useEffect, useCallback } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  MapPin,
  ExternalLink,
  Star,
  Trophy,
  Car,
  ShowerHead,
  Wifi,
  Coffee,
  Shirt,
  Dumbbell,
  CalendarDays,
  Clock,
  AlertCircle,
  Sun,
  Moon,
  Wallet,
  Info,
  X,
  Hourglass,
  Phone,
  Trash2,
  Edit,
  MessageSquare,
  Loader2,
  Medal,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";

type MosqueIconProps = {
  className?: string;
};

const MosqueIcon = ({ className }: MosqueIconProps) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M3 21h18" />
    <path d="M5 21v-7h14v7" />
    <path d="M4 14c0-1.1.9-2 2-2h12c1.1 0 2 .9 2 2" />
    <path d="M7 12c.5-3 2.4-5 5-5s4.5 2 5 5" />
    <path d="M12 7V4" />
    <path d="M10.8 4h2.4" />
    <path d="M8 14v7" />
    <path d="M12 14v7" />
    <path d="M16 14v7" />
    <path d="M5 12V7h2v5" />
    <path d="M5 7h2" />
    <path d="M19 12V7h-2v5" />
    <path d="M17 7h2" />
  </svg>
);

// @ts-expect-error APIs without TS definitions
import { fetchVenueById } from "@/api/venueApi";
// @ts-expect-error APIs without TS definitions
import { fetchBookedSlots, createBooking, fetchMyBookings } from "@/api/bookingApi";
// @ts-expect-error APIs without TS definitions
import { fetchPublicAcademies } from "@/api/academyApi";
import { PaymentModal } from "@/components/venue/PaymentModal";
import type { PublicAcademy } from "@/components/venue/AcademySubscribeModal";
// @ts-expect-error APIs without TS definitions
import { fetchVenueReviews, submitReview, updateReview, deleteReview } from "@/api/reviewApi";
// @ts-expect-error API has no TypeScript declaration
import { BACKEND_URL } from "@/api/axiosConfig";

interface CourtType {
  _id: string;
  name: string;
  sportType: string;
  priceMorning?: number;
  priceEvening?: number;
  pricePerHour?: number;
  status?: string;
  image?: string;
  images?: string[];
  locationUrl?: string;
}

interface VenueType {
  _id: string;
  name: string;
  description?: string;
  openTime?: string;
  closeTime?: string;
  eveningStartTime?: string;
  workingDays?: number[];
  phone?: string;
  locationUrl?: string;
  address?: {
    city: string;
    area: string;
    details?: string;
  };
  courts?: CourtType[];
  owner?: string;
  image?: string;
  ratingsAverage?: number;
  ratingsQuantity?: number;
}

interface ReviewType {
  _id: string;
  review: string;
  rating: number;
  createdAt: string;
  user: {
    _id: string;
    name: string;
  };
}

interface BookingResponse {
  startTime: string;
  endTime: string;
  status: string;
}

interface FetchedBooking {
  venue?: { _id: string } | string;
  status: string;
  startTime: string;
}

interface PaymentDataType {
  id: string;
  method: string;
  amount: number;
  expiresAt: string;
  instructions: {
    identifier: string;
    accountName: string;
  } | null;
}

const getImageUrl = (imagePath?: string) => {
  if (!imagePath) return "/default-placeholder.png";
  if (imagePath.startsWith("http")) return imagePath;
  return `${BACKEND_URL}${imagePath}`;
};

const filterActiveVenueCourts = (venueData: VenueType): VenueType => ({
  ...venueData,
  courts: (venueData.courts || []).filter((c) => c.status !== "inactive"),
});

export const Route = createFileRoute("/venue/$id")({
  head: () => ({
    meta: [{ title: "تفاصيل وحجز الملعب | Tigi-Hagz" }],
  }),
  component: VenueDetailsPage,
});

type AmenityIcon = typeof Car | typeof MosqueIcon;

const AMENITY_ICONS: Record<string, AmenityIcon> = {
  "موقف سيارات": Car,
  دش: ShowerHead,
  "واي فاي": Wifi,
  كافيتيريا: Coffee,
  "غرف تغيير": Shirt,
  "كرات وليات": Dumbbell,
  مدربين: Dumbbell,
  مسجد: MosqueIcon,
};

const DAYS_COUNT = 7;
const DEFAULT_OPEN_HOUR = 8;

const parseOpenHour = (openTime?: string) => {
  const h = parseInt(String(openTime || "").split(":")[0] ?? "", 10);
  return Number.isInteger(h) && h >= 0 && h <= 23 ? h : DEFAULT_OPEN_HOUR;
};

function getDays(openHour: number) {
  const now = new Date();
  const logicalToday = new Date(now);
  logicalToday.setHours(logicalToday.getHours() - openHour);

  return Array.from({ length: DAYS_COUNT }, (_, i) => {
    const d = new Date(logicalToday);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + i);
    return {
      index: i,
      dateObj: d,
      weekday: d.toLocaleDateString("ar-EG", { weekday: "long" }),
      label: d.toLocaleDateString("ar-EG", { day: "numeric", month: "long" }),
    };
  });
}

function VenueDetailsPage() {
  const { id: venueId } = Route.useParams();
  const navigate = useNavigate();

  const [venue, setVenue] = useState<VenueType | null>(null);
  const [venueAcademies, setVenueAcademies] = useState<PublicAcademy[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bookingLoading, setBookingLoading] = useState(false);

  const [reviews, setReviews] = useState<ReviewType[]>([]);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewText, setReviewText] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ _id: string; role: string } | null>(null);
  const [canReview, setCanReview] = useState(false);

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentData, setPaymentData] = useState<PaymentDataType | null>(null);

  const [bookingDetails, setBookingDetails] = useState<{
    startTime: string;
    endTime: string;
  } | null>(null);

  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<"vodafone_cash" | "instapay">(
    "vodafone_cash",
  );

  const [showInfoModal, setShowInfoModal] = useState(false);

  const openHour = parseOpenHour(venue?.openTime);
  const days = useMemo(() => getDays(openHour), [openHour]);
  const [selectedCourt, setSelectedCourt] = useState<CourtType | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchEndX, setTouchEndX] = useState<number | null>(null);

  const [selectedDay, setSelectedDay] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);

  const [timeTab, setTimeTab] = useState<"morning" | "evening">("morning");
  const [selectedDuration, setSelectedDuration] = useState<60 | 120>(60);

  const galleryImages = useMemo(() => {
    if (selectedCourt?.images && selectedCourt.images.length > 0) {
      return selectedCourt.images;
    }
    if (selectedCourt?.image) {
      return [selectedCourt.image];
    }
    if (venue?.image) {
      return [venue.image];
    }
    return [];
  }, [selectedCourt, venue]);

  useEffect(() => {
    setActiveImageIndex(0);
  }, [selectedCourt?._id]);

  useEffect(() => {
    const userData = localStorage.getItem("userData") || sessionStorage.getItem("userData");
    if (userData) {
      try {
        const parsedUser = JSON.parse(userData);
        setCurrentUser({
          ...parsedUser,
          _id: parsedUser._id || parsedUser.id,
        });
      } catch {
        // ignore parse error
      }
    }
  }, []);

  useEffect(() => {
    if (currentUser?.role === "customer") {
      fetchMyBookings()
        .then((bookingsArray: FetchedBooking[]) => {
          const hasPlayed = bookingsArray.some((b: FetchedBooking) => {
            const bVenueId =
              typeof b.venue === "object" && b.venue !== null && "_id" in b.venue
                ? b.venue._id
                : b.venue;
            return (
              bVenueId === venueId && b.status === "confirmed" && new Date(b.startTime) < new Date()
            );
          });
          setCanReview(hasPlayed);
        })
        .catch(() => setCanReview(false));
    }
  }, [currentUser, venueId]);

  const loadReviews = useCallback(async () => {
    try {
      const data = await fetchVenueReviews(venueId);
      setReviews(data);
    } catch (err) {
      console.error("خطأ في جلب التقييمات:", err);
    }
  }, [venueId]);

  const getBookingSummary = () => {
    const dayObj = days[selectedDay];
    if (!dayObj) return { dayText: "", mobileText: "", timeText: "" };
    if (!selectedSlot) {
      return {
        dayText: `${dayObj.weekday}، ${dayObj.label}`,
        mobileText: "اختار الساعة عشان تكمّل الحجز",
        timeText: "لسه مختارش",
      };
    }

    const hourNum = parseInt(selectedSlot.split(":")[0] || "0", 10);
    const actualDateObj = new Date(dayObj.dateObj);

    if (hourNum < openHour) actualDateObj.setDate(actualDateObj.getDate() + 1);

    const weekday = actualDateObj.toLocaleDateString("ar-EG", { weekday: "long" });
    const label = actualDateObj.toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
    const durationText = selectedDuration === 60 ? "ساعة" : "ساعتين";

    return {
      dayText: `${weekday}، ${label}`,
      mobileText: `${weekday} · ${selectedSlot} (${durationText})`,
      timeText: `${selectedSlot} (${durationText})`,
    };
  };

  const summary = getBookingSummary();

  useEffect(() => {
    const getVenue = async () => {
      try {
        setLoading(true);
        const [rawVenue, academiesData] = await Promise.all([
          fetchVenueById(venueId),
          fetchPublicAcademies({ venue: venueId }).catch(() => []),
        ]);

        const cleanedVenue = filterActiveVenueCourts(rawVenue);
        setVenue(cleanedVenue);
        setVenueAcademies(academiesData || []);

        const firstCourt = cleanedVenue.courts?.[0] ?? null;
        setSelectedCourt(firstCourt);

        await loadReviews();
      } catch (err) {
        setError(err as string);
      } finally {
        setLoading(false);
      }
    };
    getVenue();
  }, [venueId, loadReviews]);

  useEffect(() => {
    const dayObj = days[selectedDay];
    if (!selectedCourt || !dayObj) return;
    let isMounted = true;
    const fetchBookings = async () => {
      try {
        const selectedDate = dayObj.dateObj;
        const year = selectedDate.getFullYear();
        const month = String(selectedDate.getMonth() + 1).padStart(2, "0");
        const day = String(selectedDate.getDate()).padStart(2, "0");
        const dateString = `${year}-${month}-${day}`;

        const response = await fetchBookedSlots(selectedCourt._id, dateString);
        const bookingsArray = Array.isArray(response)
          ? response
          : response?.data?.bookings || response?.bookings || [];

        if (!isMounted) return;

        const newBookedSlots: string[] = [];

        bookingsArray.forEach((b: BookingResponse) => {
          if (!b || !b.startTime || !b.endTime) return;
          if (b.status === "cancelled" || b.status === "expired") return;

          const start = new Date(b.startTime);
          const end = new Date(b.endTime);

          if (isNaN(start.getTime()) || isNaN(end.getTime())) return;

          const current = new Date(start);
          while (current < end) {
            newBookedSlots.push(`${String(current.getHours()).padStart(2, "0")}:00`);
            current.setHours(current.getHours() + 1);
          }
        });

        setBookedSlots(Array.from(new Set(newBookedSlots)));
      } catch {
        setBookedSlots([]);
      } finally {
        setSelectedSlot(null);
      }
    };

    fetchBookings();
    return () => {
      isMounted = false;
    };
  }, [selectedCourt, selectedDay, days]);

  const slots = useMemo(() => {
    const dayObj = days[selectedDay];
    if (!dayObj || !dayObj.dateObj || !venue) return [];

    const openHr = parseInt((venue.openTime || "08:00").split(":")[0] ?? "08", 10);
    const closeHr = parseInt((venue.closeTime || "02:00").split(":")[0] ?? "02", 10);
    const eveningHr = parseInt((venue.eveningStartTime || "18:00").split(":")[0] ?? "18", 10);

    const generatedSlots = [];
    let currentHr = timeTab === "morning" ? openHr : eveningHr;
    const endLimit = timeTab === "morning" ? eveningHr : closeHr;

    let iters = 0;
    while (currentHr !== endLimit && iters < 24) {
      const timeStr = `${String(currentHr).padStart(2, "0")}:00`;
      generatedSlots.push(timeStr);
      currentHr = (currentHr + 1) % 24;
      iters++;
    }

    const realNow = new Date();
    const selectedDate = new Date(dayObj.dateObj);

    return generatedSlots.map((time) => {
      const hourNum = parseInt(time.split(":")[0] || "0", 10);
      const slotTime = new Date(selectedDate);
      slotTime.setHours(hourNum, 0, 0, 0);
      if (hourNum < openHr) slotTime.setDate(slotTime.getDate() + 1);

      const diffInMinutes = (slotTime.getTime() - realNow.getTime()) / (1000 * 60);
      const isPastOrTooClose = diffInMinutes < 30;

      let hasConflict = false;
      const hoursNeeded = Math.ceil(selectedDuration / 60);

      for (let i = 0; i < hoursNeeded; i++) {
        const checkHour = (hourNum + i) % 24;
        const checkTimeStr = `${String(checkHour).padStart(2, "0")}:00`;
        if (bookedSlots.includes(checkTimeStr)) {
          hasConflict = true;
          break;
        }
      }

      return { time, booked: hasConflict || isPastOrTooClose || bookedSlots.includes(time) };
    });
  }, [bookedSlots, timeTab, selectedDay, days, selectedDuration, venue]);

  const total = useMemo(() => {
    if (!selectedCourt || !selectedSlot) return 0;

    const eveningStartHour = parseInt(
      (venue?.eveningStartTime || "18:00").split(":")[0] ?? "18",
      10,
    );
    const morningStartHour = parseInt((venue?.openTime || "08:00").split(":")[0] ?? "08", 10);

    const eveningPrice =
      selectedCourt.priceEvening !== undefined
        ? selectedCourt.priceEvening
        : selectedCourt.pricePerHour || 0;
    const morningPrice =
      selectedCourt.priceMorning !== undefined
        ? selectedCourt.priceMorning
        : selectedCourt.pricePerHour || 0;

    let totalPrice = 0;
    const durationBlocks = selectedDuration / 30;

    let currentHour = parseInt(selectedSlot.split(":")[0] || "0", 10);
    let currentMinute = parseInt(selectedSlot.split(":")[1] || "0", 10);

    for (let i = 0; i < durationBlocks; i++) {
      const isCurrentBlockEvening =
        currentHour >= eveningStartHour || currentHour < morningStartHour;

      const blockPrice = isCurrentBlockEvening ? eveningPrice / 2 : morningPrice / 2;
      totalPrice += blockPrice;

      currentMinute += 30;
      if (currentMinute >= 60) {
        currentMinute -= 60;
        currentHour = (currentHour + 1) % 24;
      }
    }

    return totalPrice;
  }, [selectedCourt, selectedSlot, venue, selectedDuration]);

  const deposit = useMemo(() => {
    if (total <= 0) return 0;
    return total / 2;
  }, [total]);

  useEffect(() => {
    if (selectedSlot) {
      const slotObj = slots.find((s) => s.time === selectedSlot);
      if (slotObj && slotObj.booked) {
        setSelectedSlot(null);
      }
    }
  }, [selectedDuration, slots, selectedSlot]);

  const confirm = async () => {
    const dayObj = days[selectedDay];
    if (!selectedSlot || !selectedCourt || !venue || !dayObj) return;
    setBookingLoading(true);
    try {
      const [hours] = selectedSlot.split(":");
      const hourNum = parseInt(hours || "0", 10);
      const startDateTime = new Date(dayObj.dateObj);
      startDateTime.setHours(hourNum, 0, 0, 0);
      if (hourNum < parseOpenHour(venue.openTime)) {
        startDateTime.setDate(startDateTime.getDate() + 1);
      }

      const endDateTime = new Date(startDateTime);
      endDateTime.setMinutes(startDateTime.getMinutes() + selectedDuration);

      const response = await createBooking({
        venue: venue._id,
        court: selectedCourt._id,
        startTime: startDateTime.toISOString(),
        endTime: endDateTime.toISOString(),
        bookingType: "app",
        paymentMethod: selectedPaymentMethod,
      });

      if (response.data && response.data.payment) {
        setPaymentData(response.data.payment);
        if (response.data.booking) {
          setBookingDetails({
            startTime: response.data.booking.startTime,
            endTime: response.data.booking.endTime,
          });
        }
        setShowPaymentModal(true);
      } else {
        toast.success(`حجزك اتأكد في ${venue.name}.. جهّز فريقك!`);
        navigate({ to: "/my-bookings" });
      }
    } catch (err) {
      toast.error(err as string);
    } finally {
      setBookingLoading(false);
    }
  };

  const handleOpenReviewModal = (existingReview?: ReviewType) => {
    if (!currentUser) {
      toast.error("سجّل دخولك الأول عشان تقدر تقيّم الملعب.");
      navigate({ to: "/login" });
      return;
    }
    if (existingReview) {
      setReviewText(existingReview.review);
      setReviewRating(existingReview.rating);
      setEditingReviewId(existingReview._id);
    } else {
      setReviewText("");
      setReviewRating(5);
      setEditingReviewId(null);
    }
    setShowReviewModal(true);
  };

  const handleSaveReview = async () => {
    setIsSubmittingReview(true);
    try {
      if (editingReviewId) {
        await updateReview(editingReviewId, { review: reviewText, rating: reviewRating });
        toast.success("تم تعديل تقييمك بنجاح.");
      } else {
        await submitReview(venueId, { review: reviewText, rating: reviewRating });
        toast.success("تسلم! تقييمك اتسجل بنجاح.");
      }
      setShowReviewModal(false);
      await loadReviews();
      const updatedVenue = await fetchVenueById(venueId);
      setVenue(filterActiveVenueCourts(updatedVenue));
    } catch (err) {
      toast.error(err as string);
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!window.confirm("متأكد إنك عايز تمسح تقييمك؟")) return;
    try {
      await deleteReview(reviewId);
      toast.success("تم مسح التقييم خلاص.");
      await loadReviews();
      const updatedVenue = await fetchVenueById(venueId);
      setVenue(filterActiveVenueCourts(updatedVenue));
    } catch (err) {
      toast.error(err as string);
    }
  };

  const StarRating = ({ rating }: { rating: number }) => {
    return (
      <div className="flex items-center gap-0.5" dir="ltr">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={cn(
              "size-4",
              star <= Math.round(rating) ? "fill-warning text-warning" : "text-muted-foreground/30",
            )}
          />
        ))}
      </div>
    );
  };

  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <Clock className="size-8 animate-spin text-muted-foreground" />
      </div>
    );

  if (error || !venue)
    return (
      <div
        dir="rtl"
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-foreground"
      >
        <AlertCircle className="size-10 text-destructive" />
        <h1 className="text-lg font-bold">الملعب ده مش موجود أو حصلت مشكلة</h1>
        <Link
          to="/explore"
          className="gradient-primary rounded-xl px-5 py-2.5 text-sm font-bold text-primary-foreground"
        >
          رجوع للملاعب
        </Link>
      </div>
    );

  const hasCourts = Boolean(venue.courts && venue.courts.length > 0);
  const dummyAmenities = ["مسجد", "موقف سيارات", "غرف تغيير"];

  const locationText = [venue.address?.city, venue.address?.area, venue.address?.details]
    .filter(Boolean)
    .join("، ");

  const activeLocationUrl = selectedCourt?.locationUrl || venue.locationUrl;
  const displayImage = galleryImages[activeImageIndex] || galleryImages[0];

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

  return (
    <div
      dir="rtl"
      className={cn(
        "min-h-screen bg-background text-foreground",
        hasCourts ? "pb-32 lg:pb-0" : "pb-10",
      )}
    >
      <header className="sticky top-0 z-20 border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <button
            onClick={() => window.history.back()}
            className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold text-muted-foreground transition hover:bg-muted"
          >
            <ArrowRight className="size-4" /> رجوع
          </button>
          <span className="truncate text-sm font-bold">{venue.name}</span>
        </div>
      </header>

      {/* معرض صور الملعب التفاعلي */}
      <div className="mx-auto max-w-6xl sm:px-4 sm:pt-4">
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="relative flex h-60 items-center justify-center bg-muted overflow-hidden sm:h-96 sm:rounded-3xl sm:border sm:border-border sm:shadow-md group touch-pan-y select-none"
        >
          {displayImage ? (
            <img
              src={getImageUrl(displayImage)}
              alt={selectedCourt?.name || venue.name}
              draggable={false}
              className="absolute inset-0 h-full w-full object-cover animate-in fade-in duration-300 pointer-events-none"
              key={displayImage}
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-primary/30 to-emerald-900/40" />
          )}
          <div className="absolute inset-0 bg-black/25 pointer-events-none" />
          {!displayImage && <Trophy className="relative z-10 size-16 text-primary-foreground/40" />}

          {selectedCourt && (
            <span className="absolute right-4 top-4 z-10 rounded-lg bg-background/85 px-3 py-1 text-xs font-bold backdrop-blur shadow-sm">
              {selectedCourt.sportType === "padel"
                ? "بادل"
                : selectedCourt.sportType === "football_7"
                  ? "سباعي"
                  : "خماسي"}
            </span>
          )}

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

              <div className="absolute bottom-3 inset-x-0 z-10 flex justify-center gap-1.5">
                {galleryImages.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    className={cn(
                      "h-2 rounded-full transition-all",
                      activeImageIndex === idx
                        ? "w-6 bg-primary"
                        : "w-2 bg-white/70 hover:bg-white",
                    )}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {galleryImages.length > 1 && (
        <div className="mx-auto max-w-6xl px-4 pt-3">
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            {galleryImages.map((imgUrl, idx) => (
              <button
                key={idx}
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
                  alt={`${selectedCourt?.name || venue.name} - ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      <main
        className={cn(
          "mx-auto grid grid-cols-1 gap-6 px-4 py-6",
          hasCourts ? "max-w-6xl lg:grid-cols-[1fr_320px]" : "max-w-4xl",
        )}
      >
        <div className="space-y-6">
          <section className="card-surface space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-lg font-bold sm:text-xl">{venue.name}</h1>
              <div className="flex items-center gap-1.5 rounded-full bg-warning/10 px-2.5 py-1 text-xs font-bold text-warning border border-warning/20">
                <Star className="size-3.5 fill-current" />
                <span>{(venue.ratingsAverage || 4.5).toFixed(1)}</span>
                {venue.ratingsQuantity !== undefined && venue.ratingsQuantity > 0 && (
                  <span className="text-muted-foreground text-[10px]">
                    ({venue.ratingsQuantity})
                  </span>
                )}
              </div>
            </div>

            <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <MapPin className="size-4 mt-0.5 shrink-0" /> <span>{locationText}</span>
            </p>

            {venue.phone && (
              <p className="flex items-center gap-1.5 text-sm font-bold text-primary">
                <Phone className="size-4 shrink-0" />
                <a href={`tel:${venue.phone}`} dir="ltr" className="hover:underline">
                  {venue.phone}
                </a>
              </p>
            )}

            {activeLocationUrl && (
              <p className="flex items-center gap-1.5 text-sm font-bold text-primary">
                <MapPin className="size-4 shrink-0" />
                <a
                  href={activeLocationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  <span>لوكيشن المكان على الخريطة</span>
                  <ExternalLink className="size-3.5" />
                </a>
              </p>
            )}

            {venue.description && (
              <p className="text-sm leading-7 text-muted-foreground">{venue.description}</p>
            )}
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              {dummyAmenities.map((a) => {
                const Icon = AMENITY_ICONS[a] ?? Dumbbell;
                return (
                  <span
                    key={a}
                    className="flex items-center gap-1.5 rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-accent-foreground"
                  >
                    <Icon className="size-3.5" /> {a}
                  </span>
                );
              })}
            </div>
          </section>

          {/* قسم أكاديميات النادي (يظهر عند وجود أكاديميات مسجلة لهذا النادي) */}
          {venueAcademies.length > 0 && (
            <section className="card-surface space-y-4 p-5">
              <h2 className="flex items-center gap-2 text-sm font-extrabold sm:text-base text-primary">
                <Medal className="size-5" /> أكاديميات التدريب في {venue.name}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {venueAcademies.map((ac) => (
                  <div
                    key={ac._id}
                    className="rounded-2xl border border-border bg-surface p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <h3 className="font-extrabold text-sm">{ac.name}</h3>
                      {ac.scheduleText && (
                        <p className="text-xs text-muted-foreground font-semibold">
                          {ac.scheduleText}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                        <span className="rounded bg-primary/10 text-primary px-2 py-0.5">
                          {ac.monthlyPrice} ج.م / شهر
                        </span>
                        <span className="rounded bg-info/10 text-info px-2 py-0.5">
                          {ac.trackingMode === "sessions"
                            ? `${ac.sessionsPerMonth} حصص`
                            : `${ac.durationDays} يوم`}
                        </span>
                        {ac.siblingOffer?.enabled && ac.siblingOffer.twoSiblingsPrice > 0 && (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 text-emerald-700 px-2 py-0.5">
                            <Users className="size-3" /> عرض الإخوات:{" "}
                            {ac.siblingOffer.twoSiblingsPrice} ج.م
                          </span>
                        )}
                      </div>
                    </div>
                    <Link
                      to="/academy/$id"
                      params={{ id: ac._id }}
                      className="gradient-primary block w-full rounded-xl py-2 text-center text-xs font-extrabold text-primary-foreground transition hover:opacity-95"
                    >
                      تفاصيل والاشتراك في الأكاديمية
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* أقسام حجز الملاعب (تظهر فقط لو النادي يملك ملاعب نشطة) */}
          {hasCourts && (
            <>
              {venue.courts && venue.courts.length > 1 && (
                <section className="card-surface space-y-3 p-5">
                  <h2 className="flex items-center gap-2 text-sm font-bold sm:text-base">
                    <Trophy className="size-4 text-primary" /> اختار الملعب
                  </h2>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {venue.courts.map((c) => (
                      <button
                        key={c._id}
                        onClick={() => {
                          setSelectedCourt(c);
                          setSelectedSlot(null);
                        }}
                        className={cn(
                          "flex shrink-0 flex-col items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-bold transition",
                          selectedCourt?._id === c._id
                            ? "gradient-primary border-transparent text-primary-foreground"
                            : "border-border bg-background text-muted-foreground hover:border-primary/40",
                        )}
                      >
                        <span>{c.name}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="card-surface space-y-3 p-5">
                <h2 className="flex items-center gap-2 text-sm font-bold sm:text-base">
                  <CalendarDays className="size-4 text-primary" /> اختار اليوم
                </h2>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {days.map((d) => {
                    const isWorkingDay = venue.workingDays
                      ? venue.workingDays.includes(d.dateObj.getDay())
                      : true;
                    return (
                      <button
                        key={d.index}
                        disabled={!isWorkingDay}
                        onClick={() => {
                          setSelectedDay(d.index);
                          setSelectedSlot(null);
                        }}
                        className={cn(
                          "flex w-20 shrink-0 flex-col items-center gap-0.5 rounded-xl border px-3 py-2.5 text-xs transition",
                          !isWorkingDay
                            ? "opacity-40 cursor-not-allowed bg-muted"
                            : selectedDay === d.index
                              ? "gradient-primary border-transparent text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:border-primary/40",
                        )}
                      >
                        <span className="font-bold">{d.weekday}</span>
                        <span className="text-[11px] opacity-80">{d.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="card-surface space-y-3 p-5">
                <h2 className="flex items-center gap-2 text-sm font-bold sm:text-base">
                  <Hourglass className="size-4 text-primary" /> اختار المدة
                </h2>
                <div className="flex gap-2">
                  {[
                    { value: 60, label: "ساعة" },
                    { value: 120, label: "ساعتين" },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setSelectedDuration(opt.value as 60 | 120)}
                      className={cn(
                        "flex-1 py-2 rounded-xl border text-sm font-bold transition",
                        selectedDuration === opt.value
                          ? "gradient-primary border-transparent text-primary-foreground"
                          : "border-border bg-background text-muted-foreground hover:border-primary/40",
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="card-surface space-y-3 p-5">
                <h2 className="flex items-center gap-2 text-sm font-bold sm:text-base">
                  <Clock className="size-4 text-primary" /> اختار الساعة
                </h2>
                <div className="mb-4 flex gap-2 rounded-xl border border-border bg-muted/50 p-1">
                  <button
                    onClick={() => {
                      setTimeTab("morning");
                      setSelectedSlot(null);
                    }}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-bold transition",
                      timeTab === "morning"
                        ? "bg-background text-primary shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Sun className="h-4 w-4" />
                    الصباح
                  </button>
                  <button
                    onClick={() => {
                      setTimeTab("evening");
                      setSelectedSlot(null);
                    }}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-bold transition",
                      timeTab === "evening"
                        ? "bg-background text-primary shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Moon className="h-4 w-4" />
                    المساء
                  </button>
                </div>
                {slots.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {slots.map((s) => (
                      <button
                        key={s.time}
                        disabled={s.booked}
                        onClick={() => setSelectedSlot(s.time)}
                        className={cn(
                          "rounded-xl border px-3 py-2.5 text-sm font-bold transition",
                          s.booked
                            ? "cursor-not-allowed border-border bg-muted text-muted-foreground/60 line-through"
                            : selectedSlot === s.time
                              ? "gradient-primary border-transparent text-primary-foreground"
                              : "border-border bg-background hover:border-primary/40",
                        )}
                      >
                        {s.time}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-center text-sm font-bold text-muted-foreground border border-dashed rounded-xl py-6">
                    مفيش ساعات فاضية في الفترة دي
                  </p>
                )}
              </section>
            </>
          )}

          <section className="card-surface space-y-4 p-5" id="reviews-section">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="flex items-center gap-2 text-sm font-bold sm:text-base">
                <MessageSquare className="size-5 text-primary" /> آراء اللاعيبة
              </h2>
              {currentUser?.role === "customer" &&
                canReview &&
                !reviews.some((r) => r.user._id === currentUser._id) && (
                  <button
                    onClick={() => handleOpenReviewModal()}
                    className="rounded-xl bg-primary/10 px-4 py-2 text-xs font-bold text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
                  >
                    قيّم الملعب
                  </button>
                )}
            </div>

            {reviews.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-muted-foreground">
                <Star className="size-10 mb-2 opacity-20" />
                <p className="text-sm font-bold">لسه مفيش تقييمات للملعب ده.</p>
                <p className="text-xs">احجز والعب وكون أول واحد يقيّمه!</p>
              </div>
            ) : (
              <div className="space-y-4">
                {reviews.map((review) => {
                  const isOwner = currentUser?._id === review.user._id;
                  const canDelete =
                    isOwner || currentUser?.role === "admin" || currentUser?._id === venue.owner;

                  return (
                    <div
                      key={review._id}
                      className="rounded-2xl border border-border bg-surface p-4"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex items-center gap-3">
                          <div className="grid size-10 place-items-center rounded-full bg-accent text-accent-foreground font-bold text-sm">
                            {review.user.name.substring(0, 2)}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-foreground">
                              {review.user.name}
                              {isOwner && (
                                <span className="text-[10px] text-primary mr-2 bg-primary/10 px-2 py-0.5 rounded-md">
                                  أنت
                                </span>
                              )}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              {new Date(review.createdAt).toLocaleDateString("ar-EG")}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          <StarRating rating={review.rating} />
                          <div className="flex items-center gap-2">
                            {isOwner && (
                              <button
                                onClick={() => handleOpenReviewModal(review)}
                                className="text-muted-foreground hover:text-primary transition"
                                title="تعديل التقييم"
                              >
                                <Edit className="size-3.5" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                onClick={() => handleDeleteReview(review._id)}
                                className="text-muted-foreground hover:text-destructive transition"
                                title="حذف التقييم"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                      {review.review && (
                        <p className="text-sm text-muted-foreground leading-relaxed">
                          {review.review}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {hasCourts && (
          <aside className="hidden lg:block">
            <div className="card-surface sticky top-20 space-y-4 p-5">
              <h2 className="text-sm font-bold">تفاصيل حجزك</h2>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p className="flex justify-between">
                  <span>النادي</span>
                  <span className="font-bold text-foreground">{venue.name}</span>
                </p>
                <p className="flex justify-between">
                  <span>الملعب</span>
                  <span className="font-bold text-foreground">
                    {selectedCourt?.name || "لسه مختارش"}
                  </span>
                </p>
                <p className="flex justify-between items-center">
                  <span>اليوم</span>
                  <span className="font-bold text-foreground text-left">{summary.dayText}</span>
                </p>
                <p className="flex justify-between items-center">
                  <span>الميعاد</span>
                  <span className="font-bold text-foreground text-left" dir="ltr">
                    {summary.timeText}
                  </span>
                </p>

                <div className="border-t border-dashed border-border pt-3 mt-2">
                  <p className="flex justify-between">
                    <span>إجمالي الساعة/المدة</span>
                    <span className="font-bold text-foreground">
                      {total > 0 ? `${total} ج.م` : "--"}
                    </span>
                  </p>
                  {total > 0 && (
                    <p className="flex justify-between mt-2">
                      <span className="font-bold text-primary">العربون المطلوب دلوقتي</span>
                      <span className="font-black text-primary text-lg">{deposit} ج.م</span>
                    </p>
                  )}
                  {total > 0 && deposit < total && (
                    <p className="text-[10px] text-muted-foreground mt-1 text-left">
                      وباقي المبلغ ({total - deposit} ج.م) بتدفعه في الملعب
                    </p>
                  )}
                </div>
              </div>
              <div className="border-t border-border pt-3">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-bold text-muted-foreground flex items-center gap-1">
                    <Wallet className="size-3" /> اختار طريقة الدفع
                  </p>
                  <button
                    onClick={() => setShowInfoModal(true)}
                    className="text-primary hover:bg-primary/20 transition flex items-center gap-1 text-[11px] font-bold bg-primary/10 px-2 py-1 rounded-md"
                  >
                    <Info className="size-3" /> نظام الحجز
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => setSelectedPaymentMethod("vodafone_cash")}
                    className={cn(
                      "flex-1 py-2 px-2 rounded-lg border text-[11px] font-bold transition",
                      selectedPaymentMethod === "vodafone_cash"
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    محفظة
                  </button>
                  <button
                    onClick={() => setSelectedPaymentMethod("instapay")}
                    className={cn(
                      "flex-1 py-2 px-2 rounded-lg border text-[11px] font-bold transition",
                      selectedPaymentMethod === "instapay"
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    إنستا باي
                  </button>
                </div>
              </div>
              <button
                onClick={confirm}
                disabled={!selectedSlot || bookingLoading}
                className="gradient-primary w-full rounded-xl py-3 text-sm font-bold text-primary-foreground transition disabled:opacity-40"
              >
                {bookingLoading ? "ثواني..." : "كمّل وادفع العربون"}
              </button>
            </div>
          </aside>
        )}
      </main>

      {hasCourts && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-6xl flex-col gap-3">
            <div className="flex flex-col gap-2 w-full border-b border-border pb-2">
              <div className="flex justify-between items-center px-1">
                <span className="text-[11px] font-bold text-muted-foreground">
                  اختار طريقة الدفع
                </span>
                <button
                  onClick={() => setShowInfoModal(true)}
                  className="text-primary hover:bg-primary/20 transition flex items-center gap-1 text-[11px] font-bold bg-primary/10 px-2 py-1 rounded-md"
                >
                  <Info className="size-3" /> نظام الحجز والإلغاء
                </button>
              </div>
              <div className="flex gap-2 w-full">
                <button
                  onClick={() => setSelectedPaymentMethod("vodafone_cash")}
                  className={cn(
                    "flex-1 py-2 px-2 rounded-lg border text-xs font-bold transition",
                    selectedPaymentMethod === "vodafone_cash"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-surface text-muted-foreground",
                  )}
                >
                  محفظة
                </button>
                <button
                  onClick={() => setSelectedPaymentMethod("instapay")}
                  className={cn(
                    "flex-1 py-2 px-2 rounded-lg border text-xs font-bold transition",
                    selectedPaymentMethod === "instapay"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-surface text-muted-foreground",
                  )}
                >
                  إنستا باي
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs text-muted-foreground">
                <p>{summary.mobileText}</p>
                {total > 0 ? (
                  <div className="flex flex-col mt-1">
                    <span className="text-[10px] text-muted-foreground opacity-90">
                      الإجمالي: {total} ج.م
                    </span>
                    <span className="text-sm font-black text-primary">العربون: {deposit} ج.م</span>
                  </div>
                ) : (
                  <p className="text-sm font-bold text-primary">--</p>
                )}
              </div>
              <button
                onClick={confirm}
                disabled={!selectedSlot || bookingLoading}
                className="gradient-primary rounded-xl px-5 py-3 text-sm font-bold text-primary-foreground disabled:opacity-40 whitespace-nowrap"
              >
                {bookingLoading ? "ثواني..." : "ادفع العربون"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showReviewModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
          dir="rtl"
        >
          <div
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setShowReviewModal(false)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-3xl bg-card shadow-2xl border border-border animate-in fade-in zoom-in-95 p-5">
            <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
              <h3 className="font-bold text-lg text-foreground">
                {editingReviewId ? "تعديل تقييمك" : "قيّم تجربتك في الملعب"}
              </h3>
              <button
                onClick={() => setShowReviewModal(false)}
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
                      onClick={() => setReviewRating(star)}
                      className="p-1 transition-transform hover:scale-110 focus:outline-none"
                    >
                      <Star
                        className={cn(
                          "size-8 transition-colors",
                          star <= reviewRating
                            ? "fill-warning text-warning"
                            : "text-muted-foreground/30",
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
                onClick={handleSaveReview}
                disabled={isSubmittingReview}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition disabled:opacity-50"
              >
                {isSubmittingReview ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Star className="size-4" />
                )}
                {isSubmittingReview ? "بيتحفظ..." : "إرسال التقييم"}
              </button>
            </div>
          </div>
        </div>
      )}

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
                <Info className="size-5 text-primary" /> نظام الحجز والدفع
              </h3>
              <button
                onClick={() => setShowInfoModal(false)}
                className="rounded-full p-1 hover:bg-muted text-muted-foreground transition"
              >
                <X size={18} />
              </button>
            </div>
            <ul className="text-sm text-muted-foreground space-y-4 font-semibold leading-relaxed">
              <li className="flex gap-2 items-start">
                <Wallet className="size-4 text-primary shrink-0 mt-0.5" />
                <span>
                  بتدفع <strong className="text-foreground">عربون بس</strong> عشان تأكد حجزك، وباقي
                  المبلغ بتدفعه كاش في الملعب.
                </span>
              </li>
              <li className="flex gap-2 items-start">
                <AlertCircle className="size-4 text-warning shrink-0 mt-0.5" />
                <span>
                  لازم تحوّل مبلغ العربون{" "}
                  <strong className="text-foreground">بالقروش المحددة</strong> عشان السيستم يأكد
                  حجزك تلقائياً وبسرعة.
                </span>
              </li>
              <li className="flex gap-2 items-start">
                <Clock className="size-4 text-destructive shrink-0 mt-0.5" />
                <span>
                  طلب الحجز <strong className="text-foreground">بيتلغي تلقائياً</strong> لو مكملتش
                  التحويل خلال 10 دقايق.
                </span>
              </li>
              <li className="flex gap-2 items-start">
                <AlertCircle className="size-4 text-primary shrink-0 mt-0.5" />
                <span>
                  <strong className="text-foreground">العربون مبيرجعش</strong> لو لغيت الحجز قبل
                  الميعاد بأقل من 24 ساعة.
                </span>
              </li>
            </ul>
            <button
              onClick={() => setShowInfoModal(false)}
              className="w-full mt-6 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition"
            >
              تمام، فهمت
            </button>
          </div>
        </div>
      )}

      <PaymentModal
        open={showPaymentModal}
        paymentData={paymentData}
        bookingDetails={bookingDetails}
        openHour={openHour}
        onClose={() => {
          setShowPaymentModal(false);
          navigate({ to: "/my-bookings" });
        }}
        onSuccess={() => {
          setShowPaymentModal(false);
          navigate({ to: "/my-bookings" });
        }}
      />

      <Toaster position="top-center" />
    </div>
  );
}
