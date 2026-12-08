import { useState, useEffect, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { Sidebar, MobileSidebar, type ViewKey } from "@/components/venue/Sidebar";
import { Header } from "@/components/venue/Header";
import { OverviewView } from "@/components/venue/OverviewView";
import { ScheduleView } from "@/components/venue/ScheduleView";
import { VenueAcademiesView } from "@/components/venue/VenueAcademiesView";
import { AcademyPlayersView } from "@/components/venue/AcademyPlayersView";
import { AcademyCoachesView } from "@/components/venue/AcademyCoachesView";
import { AcademyOwnerFinancesView } from "@/components/venue/AcademyOwnerFinancesView";
import { PaymentsView } from "@/components/venue/PaymentsView";
import { FinancialReportsView } from "@/components/venue/FinancialReportsView";
import { SettingsView } from "@/components/venue/SettingsView";
import { QuickBookingModal, type BookingFormData } from "@/components/venue/QuickBookingModal";
import { ReviewsView } from "@/components/venue/ReviewsView";
import { ScannerView } from "@/components/venue/ScannerView";
import { requireRole, RoleGuard } from "../components/RoleGuard";

import {
  MapPin,
  LayoutDashboard,
  CalendarDays,
  Settings,
  Wallet,
  FileText,
  Loader2,
  Star,
  ScanLine,
  Medal,
  Users,
  UserCheck,
  Banknote,
} from "lucide-react";

// @ts-expect-error: API lacks TypeScript definitions
import { fetchAllVenues } from "@/api/venueApi";
// @ts-expect-error: API lacks TypeScript definitions
import { fetchVenueAcademySubscriptions } from "@/api/academyApi";

// true = إخفاء تبويب الأكاديميات تماماً عن المالك الذي لا يملك أكاديمية
// false = إظهار التبويب مع كارت إشعار نظيف في المنتصف فقط (للتسويق للميزة)
const HIDE_ACADEMY_TAB_IF_EMPTY = false;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [{ title: "لوحة الإدارة | Tigi-Hagz" }],
  }),
  beforeLoad: () => requireRole(["admin", "owner", "employee"]),
  component: () => (
    <RoleGuard allowedRoles={["admin", "owner", "employee"]}>
      <Dashboard />
    </RoleGuard>
  ),
});

const titles: Record<ViewKey, string> = {
  overview: "نظرة عامة",
  schedule: "الجدول",
  academies: "الأكاديميات",
  academy_players: "جدول اللاعيبة",
  academy_coaches: "المدربين",
  academy_finances: "ماليات الأكاديمية",
  scanner: "مسح تذكرة (QR)",
  payments: "المدفوعات",
  reports: "التقارير",
  reviews: "تقييمات العملاء",
  settings: "الإعدادات",
};

interface VenueData {
  _id: string;
  name: string;
  owner?: string | { _id: string };
  courts?: { _id: string; status?: string }[];
}

const localNavItems = [
  { key: "overview" as ViewKey, label: "نظرة عامة", icon: LayoutDashboard },
  { key: "schedule" as ViewKey, label: "الجدول", icon: CalendarDays },
  { key: "academies" as ViewKey, label: "الأكاديميات", icon: Medal },
  { key: "academy_players" as ViewKey, label: "اللاعيبة", icon: Users },
  { key: "academy_coaches" as ViewKey, label: "المدربين", icon: UserCheck },
  { key: "academy_finances" as ViewKey, label: "ماليات الأكاديمية", icon: Banknote },
  { key: "scanner" as ViewKey, label: "مسح تذكرة", icon: ScanLine },
  { key: "payments" as ViewKey, label: "المدفوعات", icon: Wallet },
  { key: "reports" as ViewKey, label: "التقارير", icon: FileText },
  { key: "reviews" as ViewKey, label: "التقييمات", icon: Star },
  { key: "settings" as ViewKey, label: "الإعدادات", icon: Settings },
];

function Dashboard() {
  const [activeView, setActiveView] = useState<ViewKey>("overview");
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [slot] = useState<{ court: string; hour: number; price: number } | null>(null);

  const [venues, setVenues] = useState<VenueData[]>([]);
  const [selectedVenueId, setSelectedVenueId] = useState<string>("");
  const [hasAcademies, setHasAcademies] = useState(false);
  const [checkingCapabilities, setCheckingCapabilities] = useState(true);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedTab = localStorage.getItem("ownerActiveTab") as ViewKey;
      if (savedTab) {
        setActiveView(savedTab);
      }
    }
  }, []);

  useEffect(() => {
    const userData = localStorage.getItem("userData") || sessionStorage.getItem("userData");

    if (!userData) {
      window.location.replace("/login");
      return;
    }

    try {
      const user = JSON.parse(userData);
      const currentUserId = user._id || user.id;

      if (user.role === "admin") {
        window.location.replace("/admin-dashboard");
        return;
      } else if (user.role === "customer") {
        window.location.replace("/explore");
        return;
      } else {
        fetchAllVenues()
          .then((data: VenueData[]) => {
            if (data) {
              const userVenueId =
                typeof user.venue === "object" && user.venue !== null ? user.venue._id : user.venue;

              const myVenues = data.filter((v) => {
                const ownerId =
                  typeof v.owner === "object" && v.owner !== null ? v.owner._id : v.owner;
                return (
                  ownerId === currentUserId || (user.role === "employee" && v._id === userVenueId)
                );
              });

              setVenues(myVenues);

              if (myVenues.length > 0 && myVenues[0]?._id) {
                setSelectedVenueId(myVenues[0]._id);
              } else {
                setCheckingCapabilities(false);
              }
            }
            setIsAuthChecking(false);
          })
          .catch(() => {
            setIsAuthChecking(false);
            setCheckingCapabilities(false);
          });
      }
    } catch {
      window.location.replace("/login");
    }
  }, []);

  // فحص هل النادي المختار يملك أكاديميات أم لا
  useEffect(() => {
    if (!selectedVenueId) return;
    let active = true;
    setCheckingCapabilities(true);

    fetchVenueAcademySubscriptions(selectedVenueId)
      .then((res: { academies?: unknown[] }) => {
        if (!active) return;
        setHasAcademies(Array.isArray(res?.academies) && res.academies.length > 0);
      })
      .catch(() => {
        if (!active) return;
        setHasAcademies(false);
      })
      .finally(() => {
        if (active) setCheckingCapabilities(false);
      });

    return () => {
      active = false;
    };
  }, [selectedVenueId]);

  const selectedVenue = useMemo(
    () => venues.find((v) => v._id === selectedVenueId),
    [venues, selectedVenueId],
  );

  const hasCourts = useMemo(() => {
    const courts = selectedVenue?.courts || [];
    return courts.some((c) => c.status !== "inactive");
  }, [selectedVenue]);

  // مالك أكاديمية فقط (لا يملك ملاعب، ويملك أكاديمية)
  const isAcademyOnly = !hasCourts && hasAcademies;

  const allowedViews = useMemo<ViewKey[]>(() => {
    if (isAcademyOnly) {
      return ["academies", "academy_players", "academy_coaches", "academy_finances"];
    }

    const courtViews: ViewKey[] = [
      "overview",
      "schedule",
      "scanner",
      "payments",
      "reports",
      "reviews",
      "settings",
    ];

    if (hasCourts) {
      if (hasAcademies) {
        return [
          "overview",
          "schedule",
          "academies",
          "academy_players",
          "academy_coaches",
          "academy_finances",
          "scanner",
          "payments",
          "reports",
          "reviews",
          "settings",
        ];
      }
      if (!HIDE_ACADEMY_TAB_IF_EMPTY) {
        return [
          "overview",
          "schedule",
          "academies",
          "scanner",
          "payments",
          "reports",
          "reviews",
          "settings",
        ];
      }
      return courtViews;
    }

    // حالة نادرة: نادي جديد لم يُضف له ملاعب ولا أكاديميات بعد
    return ["academies"];
  }, [hasCourts, hasAcademies, isAcademyOnly]);

  // توجيه تلقائي لو التبويب المحفوظ غير مسموح لهذا النادي
  useEffect(() => {
    if (checkingCapabilities) return;
    if (!allowedViews.includes(activeView)) {
      const fallback = allowedViews[0] ?? "overview";
      setActiveView(fallback);
      localStorage.setItem("ownerActiveTab", fallback);
    }
  }, [allowedViews, activeView, checkingCapabilities]);

  const visibleMobileNav = useMemo(
    () => localNavItems.filter((item) => allowedViews.includes(item.key)),
    [allowedViews],
  );

  const navigate = (view: ViewKey) => {
    if (!allowedViews.includes(view)) return;
    setActiveView(view);
    localStorage.setItem("ownerActiveTab", view);
    setIsMobileMenuOpen(false);
  };

  const confirmBooking = (_data: BookingFormData) => {
    setIsBookingModalOpen(false);
  };

  if (isAuthChecking || (selectedVenueId && checkingCapabilities)) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4 text-primary">
          <Loader2 className="h-10 w-10 animate-spin" />
          <p className="text-sm font-bold animate-pulse">جاري التحميل...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      <MobileSidebar
        open={isMobileMenuOpen}
        activeView={activeView}
        venueId={selectedVenueId}
        allowedViews={allowedViews}
        isAcademyOnly={isAcademyOnly}
        onNavigate={navigate}
        onClose={() => setIsMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <Header
          title={
            activeView === "academies" && isAcademyOnly ? "الأكاديمية والحضور" : titles[activeView]
          }
          onMenu={() => setIsMobileMenuOpen(true)}
        />

        {venues.length > 0 ? (
          <div className="px-4 pt-4 sm:px-6">
            <div className="flex w-full items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 shadow-sm sm:w-72">
              <MapPin className="h-4 w-4 shrink-0 text-primary" />
              <select
                value={selectedVenueId}
                onChange={(e) => setSelectedVenueId(e.target.value)}
                className="w-full cursor-pointer bg-transparent text-sm font-bold text-foreground outline-none"
              >
                {venues.map((v) => (
                  <option key={v._id} value={v._id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="px-4 pt-4 sm:px-6">
            <div className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm font-bold text-warning">
              لا توجد ملاعب أو أكاديميات مسجلة باسمك حتى الآن.
            </div>
          </div>
        )}

        <main className="min-w-0 flex-1 p-4 sm:p-6">
          {visibleMobileNav.length > 1 && (
            <nav className="mb-4 flex gap-2 overflow-x-auto lg:hidden scrollbar-hide">
              {visibleMobileNav.map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => navigate(key)}
                  className={
                    key === activeView
                      ? "gradient-primary shrink-0 rounded-xl px-3 py-2 text-xs font-bold text-primary-foreground"
                      : "shrink-0 rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-muted-foreground"
                  }
                >
                  {key === "academies" && isAcademyOnly ? "الحضور" : label}
                </button>
              ))}
            </nav>
          )}

          {activeView === "overview" && selectedVenueId && hasCourts && (
            <OverviewView
              venueId={selectedVenueId}
              onSendCode={(name) => toast.success(`تم إرسال كود خصم إلى ${name}`)}
            />
          )}
          {activeView === "schedule" && selectedVenueId && hasCourts && (
            <ScheduleView venueId={selectedVenueId} />
          )}
          {activeView === "academies" && selectedVenueId && (
            <VenueAcademiesView venueId={selectedVenueId} />
          )}
          {activeView === "academy_players" && selectedVenueId && hasAcademies && (
            <AcademyPlayersView venueId={selectedVenueId} />
          )}
          {activeView === "academy_coaches" && selectedVenueId && hasAcademies && (
            <AcademyCoachesView venueId={selectedVenueId} />
          )}
          {activeView === "academy_finances" && selectedVenueId && hasAcademies && (
            <AcademyOwnerFinancesView venueId={selectedVenueId} />
          )}
          {activeView === "scanner" && selectedVenueId && hasCourts && <ScannerView />}
          {activeView === "payments" && selectedVenueId && hasCourts && (
            <PaymentsView venueId={selectedVenueId} />
          )}
          {activeView === "reports" && selectedVenueId && hasCourts && (
            <FinancialReportsView venueId={selectedVenueId} />
          )}
          {activeView === "reviews" && selectedVenueId && hasCourts && (
            <ReviewsView venueId={selectedVenueId} />
          )}
          {activeView === "settings" && selectedVenueId && hasCourts && (
            <SettingsView venueId={selectedVenueId} />
          )}
        </main>
      </div>

      <Sidebar
        activeView={activeView}
        venueId={selectedVenueId}
        allowedViews={allowedViews}
        isAcademyOnly={isAcademyOnly}
        onNavigate={navigate}
      />

      <QuickBookingModal
        open={isBookingModalOpen}
        slotLabel={slot ? `${slot.court} · ${String(slot.hour).padStart(2, "0")}:00` : undefined}
        slotPrice={slot?.price ?? 300}
        onClose={() => setIsBookingModalOpen(false)}
        onConfirm={confirmBooking}
      />
      <Toaster position="top-center" />
    </div>
  );
}
