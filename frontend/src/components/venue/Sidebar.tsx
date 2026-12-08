import {
  LayoutDashboard,
  CalendarDays,
  Settings,
  X,
  Wallet,
  FileText,
  Star,
  ScanLine,
  Medal,
  Users,
  UserCheck,
  Banknote,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type ViewKey =
  | "overview"
  | "schedule"
  | "academies"
  | "academy_players"
  | "academy_coaches"
  | "academy_finances"
  | "payments"
  | "reports"
  | "reviews"
  | "scanner"
  | "settings";

const navItems = [
  { key: "overview" as ViewKey, label: "نظرة عامة", icon: LayoutDashboard },
  { key: "schedule" as ViewKey, label: "جدول الحجوزات", icon: CalendarDays },
  { key: "academies" as ViewKey, label: "الأكاديميات", icon: Medal },
  { key: "academy_players" as ViewKey, label: "جدول اللاعيبة", icon: Users },
  { key: "academy_coaches" as ViewKey, label: "المدربين", icon: UserCheck },
  { key: "academy_finances" as ViewKey, label: "ماليات الأكاديمية", icon: Banknote },
  { key: "scanner" as ViewKey, label: "مسح تذكرة (QR)", icon: ScanLine },
  { key: "payments" as ViewKey, label: "المدفوعات", icon: Wallet },
  { key: "reports" as ViewKey, label: "التقارير", icon: FileText },
  { key: "reviews" as ViewKey, label: "آراء اللاعيبة", icon: Star },
  { key: "settings" as ViewKey, label: "إعدادات الملعب", icon: Settings },
];

type Props = {
  activeView: ViewKey;
  venueId?: string;
  allowedViews?: ViewKey[];
  isAcademyOnly?: boolean;
  onNavigate: (view: ViewKey) => void;
  onClose?: () => void;
};

export function SidebarContent({
  activeView,
  allowedViews,
  isAcademyOnly,
  onNavigate,
  onClose,
}: Props) {
  const visibleItems = allowedViews
    ? navItems.filter((item) => allowedViews.includes(item.key))
    : navItems;

  return (
    <div className="flex h-full flex-col gap-6 bg-card p-5">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="/logo.png"
            onError={(e) => {
              e.currentTarget.src = "https://mla3balexandria-api.online/assets/logo.png";
            }}
            alt="Tigi-Hagz"
            className="h-11 w-11 shrink-0 rounded-2xl object-contain shadow-sm"
          />
          <div className="min-w-0">
            <p className="truncate font-display text-base font-extrabold">Tigi-Hagz</p>
            <p className="truncate text-xs text-muted-foreground">
              {isAcademyOnly ? "لوحة إدارة الأكاديمية" : "لوحة إدارة الملعب"}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            aria-label="إغلاق القائمة"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto scrollbar-hide">
        {visibleItems.map(({ key, label, icon: Icon }) => {
          const active = key === activeView;
          const displayLabel = key === "academies" && isAcademyOnly ? "الأكاديمية والحضور" : label;
          return (
            <button
              key={key}
              onClick={() => onNavigate(key)}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition-all duration-200",
                active
                  ? "gradient-primary text-primary-foreground shadow-[var(--shadow-soft)]"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate">{displayLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export function Sidebar(props: Props) {
  return (
    <aside className="hidden w-64 shrink-0 border-l border-border bg-card lg:block shadow-sm sticky top-0 h-screen overflow-hidden">
      <div className="h-full">
        <SidebarContent {...props} />
      </div>
    </aside>
  );
}

export function MobileSidebar({ open, ...props }: Props & { open: boolean; onClose: () => void }) {
  return (
    <div className={cn("lg:hidden", open ? "" : "pointer-events-none")}>
      <div
        onClick={props.onClose}
        className={cn(
          "fixed inset-0 z-40 bg-foreground/40 backdrop-blur-sm transition-opacity duration-300",
          open ? "visible opacity-100" : "invisible opacity-0",
        )}
      />
      <div
        className={cn(
          "fixed inset-y-0 right-0 z-50 w-72 max-w-[85vw] shadow-2xl transition-transform duration-300 ease-out",
          open ? "visible translate-x-0" : "invisible translate-x-full",
        )}
      >
        <SidebarContent {...props} />
      </div>
    </div>
  );
}
