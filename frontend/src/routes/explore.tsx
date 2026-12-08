import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Search,
  MapPin,
  Star,
  Clock,
  AlertCircle,
  X,
  Home,
  CalendarDays,
  Trophy,
  Users,
  Target,
  ChevronRight,
  ChevronLeft,
  ShoppingBag,
  Dumbbell,
  Building2,
  Plus,
  Medal,
} from "lucide-react";
import { requireRole, RoleGuard } from "../components/RoleGuard";

import { Header } from "@/components/venue/Header";
import { SuggestVenueModal } from "@/components/venue/SuggestVenueModal";
import type { PublicAcademy } from "@/components/venue/AcademySubscribeModal";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
// @ts-expect-error - venueApi module type definitions not available
import { fetchAllVenues } from "@/api/venueApi";
// @ts-expect-error - academyApi module type definitions not available
import { fetchPublicAcademies } from "@/api/academyApi";
// @ts-expect-error API has no TypeScript declaration
import { BACKEND_URL } from "@/api/axiosConfig";

interface CourtType {
  _id: string;
  sportType: string;
  status?: string;
  priceMorning?: number;
  priceEvening?: number;
  pricePerHour?: number;
}

interface VenueType {
  _id: string;
  name: string;
  address?: {
    city: string;
    area: string;
  };
  courts?: CourtType[];
  image?: string;
  ratingsAverage?: number;
  ratingsQuantity?: number;
}

const getImageUrl = (imagePath?: string) => {
  if (!imagePath) return "/default-placeholder.png";
  if (imagePath.startsWith("http")) return imagePath;
  return `${BACKEND_URL}${imagePath}`;
};

const ACADEMY_SPORT_LABELS: Record<string, string> = {
  football: "كرة قدم",
  padel: "بادل",
  swimming: "سباحة",
  basketball: "كرة سلة",
  tennis: "تنس",
  fitness: "لياقة بدنية",
  other: "رياضة",
};

export const Route = createFileRoute("/explore")({
  head: () => ({
    meta: [{ title: "اختار ملعبك | Tigi-Hagz" }],
  }),
  beforeLoad: () => requireRole([]),
  component: () => (
    <RoleGuard allowedRoles={[]}>
      <ExplorePage />
    </RoleGuard>
  ),
});

function CustomerMobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <div className={cn("lg:hidden", open ? "" : "pointer-events-none")}>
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
            className="flex items-center gap-3 rounded-xl bg-primary/10 px-4 py-3 text-sm font-bold text-primary"
          >
            <Home className="h-5 w-5" /> الرئيسية
          </Link>
          <Link
            to="/my-bookings"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-muted-foreground hover:bg-muted"
          >
            <CalendarDays className="h-5 w-5" /> حجوزاتي
          </Link>
        </nav>
      </div>
    </div>
  );
}

function PromoSlider({ onOpenAcademies }: { onOpenAcademies: () => void }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState(0);
  const [touchEndX, setTouchEndX] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  const slides = [
    {
      id: 1,
      title: "دوريات وبطولات",
      subtitle: "Tigi-Hagz",
      badge: "قريباً 🚀",
      bg: "bg-slate-900",
      accent: "text-warning",
      Icon: Trophy,
      clickable: false,
    },
    {
      id: 2,
      title: "كمّل فريقك",
      subtitle: "ميزة الشلة",
      badge: "قريباً 🚀",
      bg: "bg-emerald-950",
      accent: "text-emerald-400",
      Icon: Users,
      clickable: false,
    },
    {
      id: 3,
      title: "أكاديميات وتدريب",
      subtitle: "أحسن المدربين",
      badge: "قريباً 🚀",
      bg: "bg-indigo-950",
      accent: "text-indigo-400",
      Icon: Target,
      clickable: true,
    },
    {
      id: 4,
      title: "متجر رياضي",
      subtitle: "Tigi-Hagz بأسعار خاصة",
      badge: "قريباً 🚀",
      bg: "bg-rose-950",
      accent: "text-rose-400",
      Icon: ShoppingBag,
      clickable: false,
    },
    {
      id: 5,
      title: "جيم ومكملات",
      subtitle: "كل اللي محتاجه للياقة",
      badge: "قريباً 🚀",
      bg: "bg-amber-950",
      accent: "text-amber-400",
      Icon: Dumbbell,
      clickable: false,
    },
  ];

  useEffect(() => {
    if (isHovered) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev === slides.length - 1 ? 0 : prev + 1));
    }, 5000);
    return () => clearInterval(timer);
  }, [slides.length, isHovered]);

  const nextSlide = () => setCurrentIndex((prev) => (prev === slides.length - 1 ? 0 : prev + 1));
  const prevSlide = () => setCurrentIndex((prev) => (prev === 0 ? slides.length - 1 : prev - 1));

  const handleTouchStart = (e: React.TouchEvent) =>
    setTouchStartX(e.targetTouches[0]?.clientX || 0);
  const handleTouchMove = (e: React.TouchEvent) => setTouchEndX(e.targetTouches[0]?.clientX || 0);
  const handleTouchEnd = () => {
    if (!touchStartX || !touchEndX) return;
    const distance = touchStartX - touchEndX;
    if (distance > 50) prevSlide();
    if (distance < -50) nextSlide();
    setTouchStartX(0);
    setTouchEndX(0);
  };

  return (
    <div
      className="relative w-full overflow-hidden rounded-2xl group mb-8 shadow-sm"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div
        className="flex transition-transform duration-500 ease-out w-full"
        style={{ transform: `translateX(${currentIndex * 100}%)` }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {slides.map((slide) => (
          <div
            key={slide.id}
            onClick={() => {
              if (slide.clickable) onOpenAcademies();
            }}
            className={cn(
              "w-full flex-shrink-0 relative h-48 sm:h-56 flex items-center p-5 sm:p-8 overflow-hidden",
              slide.bg,
              slide.clickable && "cursor-pointer",
            )}
          >
            <div className="absolute inset-0 opacity-20 pointer-events-none bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-white/10 to-transparent" />
            <div
              className={cn(
                "absolute bottom-0 right-0 px-4 py-1.5 sm:px-6 sm:py-2 rounded-tl-2xl font-bold text-xs sm:text-sm z-20 shadow-md",
                slide.clickable ? "bg-success text-white" : "bg-warning text-black",
              )}
            >
              {slide.badge}
            </div>
            <div className="relative z-10 flex flex-1 items-center justify-between">
              <div className="flex flex-col items-start gap-1 sm:gap-2">
                <h2 className="text-4xl sm:text-5xl font-black text-white">{slide.title}</h2>
                <div className="flex items-center gap-2">
                  <span className="text-xl sm:text-2xl text-white font-bold">من</span>
                  <span className={cn("text-2xl sm:text-3xl font-black", slide.accent)}>
                    {slide.subtitle}
                  </span>
                </div>
              </div>
              <div className="ml-2 sm:ml-8 w-24 h-24 sm:w-32 sm:h-32 bg-black/40 rounded-full border-4 border-slate-800 flex items-center justify-center shadow-xl">
                <slide.Icon className={cn("w-12 h-12 sm:w-16 sm:h-16", slide.accent)} />
              </div>
            </div>
          </div>
        ))}
      </div>
      <button
        onClick={nextSlide}
        className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/30 text-white p-2 sm:p-3 rounded-full backdrop-blur opacity-0 group-hover:opacity-100 transition duration-300 z-30"
      >
        <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
      </button>
      <button
        onClick={prevSlide}
        className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/30 text-white p-2 sm:p-3 rounded-full backdrop-blur opacity-0 group-hover:opacity-100 transition duration-300 z-30"
      >
        <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
      </button>
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 z-30">
        {slides.map((_, idx) => (
          <button
            key={idx}
            onClick={() => setCurrentIndex(idx)}
            className={cn(
              "h-1.5 sm:h-2 rounded-full transition-all duration-300 shadow-sm",
              currentIndex === idx ? "w-6 sm:w-8 bg-warning" : "w-1.5 sm:w-2 bg-white/50",
            )}
          />
        ))}
      </div>
    </div>
  );
}

function AcademyCard({ academy }: { academy: PublicAcademy }) {
  return (
    <div className="card-surface group flex flex-col overflow-hidden transition-all hover:shadow-md">
      <Link
        to="/academy/$id"
        params={{ id: academy._id }}
        className="relative block h-48 w-full bg-muted overflow-hidden"
      >
        {academy.image || academy.venue?.image ? (
          <img
            src={getImageUrl(academy.image || academy.venue?.image)}
            alt={academy.name}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-700/80 to-primary/80 flex items-center justify-center">
            <Medal className="size-16 text-white/40" />
          </div>
        )}

        <div className="absolute right-3 top-3 rounded-lg bg-background/90 px-2.5 py-1 text-[11px] font-extrabold text-primary backdrop-blur">
          {ACADEMY_SPORT_LABELS[academy.sportType] || academy.sportType}
        </div>

        {academy.siblingOffer?.enabled && academy.siblingOffer.twoSiblingsPrice > 0 && (
          <div className="absolute left-3 top-3 flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white shadow">
            <Users className="size-3.5" /> عرض الإخوات
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <Link
          to="/academy/$id"
          params={{ id: academy._id }}
          className="transition-colors hover:text-primary"
        >
          <h3 className="font-display text-lg font-extrabold">{academy.name}</h3>
        </Link>

        <div className="mt-1 flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate">
            {academy.venue?.name}
            {academy.venue?.address?.area ? ` • ${academy.venue.address.area}` : ""}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
          <span className="rounded-md bg-info/10 px-2 py-0.5 text-info">
            {academy.trackingMode === "sessions"
              ? `${academy.sessionsPerMonth} حصص`
              : `${academy.durationDays} يوم`}
          </span>
          {academy.ageGroup && (
            <span className="rounded-md bg-muted px-2 py-0.5 text-muted-foreground">
              {academy.ageGroup}
            </span>
          )}
          <span className="rounded-md bg-muted px-2 py-0.5 text-muted-foreground">
            {academy.paymentMode === "full" ? "دفع كامل أونلاين" : "متاح دفع عربون"}
          </span>
        </div>

        {academy.scheduleText && (
          <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <CalendarDays className="size-3.5 shrink-0 text-primary" />
            <span className="truncate">{academy.scheduleText}</span>
          </p>
        )}

        {academy.siblingOffer?.enabled && academy.siblingOffer.twoSiblingsPrice > 0 && (
          <p className="mt-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400">
            خصم الإخوات: {academy.siblingOffer.twoSiblingsPrice} ج.م للاثنين بدلاً من{" "}
            {academy.monthlyPrice * 2} ج.م
          </p>
        )}

        <div className="mt-4 mt-auto flex items-end justify-between border-t pt-4">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">الاشتراك الشهري</p>
            <p className="font-display text-lg font-bold text-primary">
              {academy.monthlyPrice} ج
              <span className="text-sm font-normal text-muted-foreground"> / شهر</span>
            </p>
          </div>
          <Link
            to="/academy/$id"
            params={{ id: academy._id }}
            className="gradient-primary rounded-xl px-4 py-2 text-sm font-extrabold text-primary-foreground shadow-sm transition hover:opacity-95"
          >
            اشترك الآن
          </Link>
        </div>
      </div>
    </div>
  );
}

function ExplorePage() {
  const [venues, setVenues] = useState<VenueType[]>([]);
  const [academies, setAcademies] = useState<PublicAcademy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showSuggestModal, setShowSuggestModal] = useState(false);

  useEffect(() => {
    const loadExploreData = async () => {
      try {
        setLoading(true);
        const [venuesData, academiesData] = await Promise.all([
          fetchAllVenues(),
          fetchPublicAcademies().catch(() => []),
        ]);
        setVenues(venuesData || []);
        setAcademies(academiesData || []);
      } catch (err) {
        setError(err as string);
      } finally {
        setLoading(false);
      }
    };
    loadExploreData();
  }, []);

  const venuesWithCourts = venues.filter(
    (venue) =>
      Array.isArray(venue.courts) && venue.courts.some((court) => court.status !== "inactive"),
  );

  const uniqueAreas = Array.from(
    new Set([
      ...venuesWithCourts.map((venue) => venue.address?.area).filter(Boolean),
      ...academies.map((ac) => ac.venue?.address?.area).filter(Boolean),
    ]),
  ) as string[];

  const sportTypeLabels: Record<string, string> = {
    padel: "بادل",
    football: "خماسي",
    football_7: "سباعي",
  };

  const uniqueSports = Array.from(
    new Set(
      venuesWithCourts.flatMap((venue) =>
        (venue.courts || [])
          .filter((court) => court.status !== "inactive")
          .map((court) => court.sportType)
          .filter(Boolean),
      ),
    ),
  ) as string[];

  const dynamicFilters = [
    { id: "all", label: "كل الملاعب" },
    { id: "academies", label: `أكاديميات${academies.length > 0 ? ` (${academies.length})` : ""}` },
    ...uniqueSports.map((sport) => ({
      id: sport,
      label: sportTypeLabels[sport] || sport,
    })),
  ];

  const filteredVenues = venuesWithCourts.filter((venue) => {
    const matchesSearch = searchQuery === "" || venue.address?.area === searchQuery;
    let matchesFilter = true;
    if (activeFilter !== "all" && activeFilter !== "academies") {
      matchesFilter = (venue.courts || []).some(
        (court: CourtType) => court.status !== "inactive" && court.sportType === activeFilter,
      );
    }
    return matchesSearch && matchesFilter;
  });

  const filteredAcademies = academies.filter(
    (ac) => searchQuery === "" || ac.venue?.address?.area === searchQuery,
  );

  return (
    <div className="flex min-h-screen w-full flex-col bg-background text-foreground overflow-x-hidden">
      <CustomerMobileMenu open={isMobileMenuOpen} onClose={() => setIsMobileMenuOpen(false)} />
      <Header title="اختار ملعبك" onMenu={() => setIsMobileMenuOpen(true)} />

      <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6 lg:p-8">
        <PromoSlider onOpenAcademies={() => setActiveFilter("academies")} />

        <div className="sticky top-[68px] z-20 -mx-4 mb-6 bg-background/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:py-0 sm:backdrop-blur-none">
          <div className="relative mb-4">
            <MapPin className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <select
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-12 w-full appearance-none rounded-2xl border border-input bg-card pr-11 pl-10 shadow-sm outline-none transition-shadow focus:border-primary focus:ring-2 focus:ring-ring/40 sm:text-base text-sm"
            >
              <option value="">كل مناطق إسكندرية</option>
              {uniqueAreas.map((area, index) => (
                <option key={index} value={area}>
                  {area}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
            {dynamicFilters.map((filter) => (
              <button
                key={filter.id}
                onClick={() => setActiveFilter(filter.id)}
                className={cn(
                  "whitespace-nowrap rounded-full px-5 py-2 text-sm font-bold transition-colors",
                  activeFilter === filter.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:bg-muted",
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {loading && (
          <div className="grid place-items-center py-20 text-muted-foreground">
            <Clock className="h-8 w-8 animate-spin" />
            <p className="mt-4 font-semibold">بنجهّزلك الملاعب والأكاديميات المتاحة...</p>
          </div>
        )}

        {error && !loading && (
          <div className="grid place-items-center py-20 text-destructive">
            <AlertCircle className="h-8 w-8" />
            <p className="mt-4 font-semibold">{error}</p>
          </div>
        )}

        {!loading && !error && activeFilter === "academies" && (
          <>
            {filteredAcademies.length === 0 ? (
              <div className="grid place-items-center rounded-2xl border border-dashed p-12 text-center text-muted-foreground">
                <Medal className="h-12 w-12 opacity-20" />
                <p className="mt-4 font-semibold">لا توجد أكاديميات متاحة بهذه المواصفات حالياً</p>
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="mt-4 rounded-xl border border-border bg-card px-4 py-2 text-xs font-bold text-foreground hover:bg-muted"
                  >
                    عرض كل الأكاديميات
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredAcademies.map((academy) => (
                  <AcademyCard key={academy._id} academy={academy} />
                ))}
              </div>
            )}
          </>
        )}

        {!loading && !error && activeFilter !== "academies" && (
          <>
            {filteredVenues.length === 0 ? (
              <div className="grid place-items-center rounded-2xl border border-dashed p-12 text-center text-muted-foreground">
                <Search className="h-10 w-10 opacity-20" />
                <p className="mt-4 font-semibold">مفيش ملاعب بنفس المواصفات دي حالياً</p>
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setActiveFilter("all");
                    }}
                    className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-bold text-foreground hover:bg-muted"
                  >
                    عرض كل الملاعب
                  </button>
                  <button
                    onClick={() => setShowSuggestModal(true)}
                    className="gradient-primary flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-primary-foreground"
                  >
                    <Plus className="size-4" /> رشّح ملعب في منطقتك
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredVenues.map((venue) => {
                  let minPrice = Infinity;
                  const activeCourts = (venue.courts || []).filter((c) => c.status !== "inactive");
                  activeCourts.forEach((court) => {
                    const morning = court.priceMorning || court.pricePerHour || Infinity;
                    const evening = court.priceEvening || court.pricePerHour || Infinity;
                    const courtMin = Math.min(morning, evening);
                    if (courtMin < minPrice) minPrice = courtMin;
                  });

                  return (
                    <div
                      key={venue._id}
                      className="card-surface group flex flex-col overflow-hidden transition-all hover:shadow-md"
                    >
                      <div className="relative h-48 w-full bg-muted overflow-hidden">
                        {venue.image ? (
                          <img
                            src={getImageUrl(venue.image)}
                            alt={venue.name}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                          />
                        ) : (
                          <div className="absolute inset-0 bg-gradient-to-br from-primary/40 to-emerald-900/60 mix-blend-multiply" />
                        )}

                        <div className="absolute left-3 top-3 flex items-center gap-1 rounded-lg bg-background/90 px-2 py-1 text-xs font-bold backdrop-blur">
                          <Star className="h-3.5 w-3.5 fill-warning text-warning" />
                          <span className="text-foreground">
                            {(venue.ratingsAverage || 4.5).toFixed(1)}
                          </span>
                          {venue.ratingsQuantity ? (
                            <span className="text-muted-foreground text-[10px] ml-0.5">
                              ({venue.ratingsQuantity})
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col p-4">
                        <h3 className="font-display text-lg font-extrabold">{venue.name}</h3>

                        <div className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                          <MapPin className="h-4 w-4 shrink-0" />
                          <span className="truncate">
                            {venue.address?.city}، {venue.address?.area}
                          </span>
                        </div>

                        <div className="mt-4 mt-auto flex items-end justify-between border-t pt-4">
                          <div>
                            <p className="text-xs font-semibold text-muted-foreground">
                              الساعة تبدأ من
                            </p>
                            <p className="font-display text-lg font-bold text-primary">
                              {minPrice !== Infinity ? `${minPrice} ج` : "--- ج"}
                              <span className="text-sm font-normal text-muted-foreground">
                                {" "}
                                / ساعة
                              </span>
                            </p>
                          </div>
                          <Link
                            to="/venue/$id"
                            params={{ id: venue._id }}
                            className="rounded-xl bg-primary/10 px-4 py-2 text-sm font-bold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                          >
                            احجز ملعبك
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* قسم الأكاديميات في الصفحة الرئيسية عند اختيار "كل الملاعب" */}
            {activeFilter === "all" && filteredAcademies.length > 0 && (
              <section className="mt-10 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
                    <Medal className="size-6 text-primary" /> أكاديميات التدريب المتاحة
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveFilter("academies")}
                    className="text-xs font-extrabold text-primary hover:underline"
                  >
                    عرض الكل ({filteredAcademies.length})
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredAcademies.slice(0, 3).map((academy) => (
                    <AcademyCard key={academy._id} academy={academy} />
                  ))}
                </div>
              </section>
            )}

            {/* كارت أسفل صفحة الملاعب لدعوة اللاعبين وأصحاب الملاعب لإضافة ملاعبهم */}
            <div className="mt-8 rounded-3xl border border-dashed border-primary/40 bg-primary/5 p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-right">
              <div className="flex flex-col sm:flex-row items-center gap-3.5">
                <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
                  <Building2 className="size-6" />
                </div>
                <div>
                  <h3 className="font-display text-base font-extrabold text-foreground">
                    ملقتش الملعب اللي بتلعب فيه؟ أو عندك ملعب عايز تضيفه؟ 🏟️
                  </h3>
                  <p className="mt-1 text-xs font-bold text-muted-foreground">
                    ابعتلنا اسم الملعب ومنطقته ورقم التليفون وهنضيفه فوراً على Tigi-Hagz
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSuggestModal(true)}
                className="gradient-primary shrink-0 rounded-2xl px-5 py-3 text-xs sm:text-sm font-extrabold text-primary-foreground shadow-sm transition hover:opacity-95"
              >
                + اقترح أو ضيف ملعب
              </button>
            </div>
          </>
        )}
      </main>

      <SuggestVenueModal isOpen={showSuggestModal} onClose={() => setShowSuggestModal(false)} />
      <Toaster position="top-center" />
    </div>
  );
}
