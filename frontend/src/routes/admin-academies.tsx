import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  LayoutDashboard,
  Wallet,
  Settings,
  ArrowRight,
  X,
  FileText,
  ClipboardList,
  CalendarDays,
  XCircle,
  Medal,
} from "lucide-react";
import { Header } from "@/components/venue/Header";
import { AdminAcademiesView } from "@/components/admin/AdminAcademiesView";
import { requireRole, RoleGuard } from "../components/RoleGuard";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin-academies")({
  beforeLoad: () => requireRole(["admin"]),
  head: () => ({ meta: [{ title: "الأكاديميات | الإدارة" }] }),
  component: () => (
    <RoleGuard allowedRoles={["admin"]}>
      <AdminAcademiesPage />
    </RoleGuard>
  ),
});

function AdminMobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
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
          <span className="font-display text-lg font-extrabold text-primary">
            Tigi-Hagz (الإدارة)
          </span>
          <button onClick={onClose} className="rounded-xl p-2 text-muted-foreground hover:bg-muted">
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex flex-col gap-2">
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
            to="/admin-schedule"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors hover:bg-primary/10 hover:text-primary [&.active]:bg-primary/10 [&.active]:text-primary text-muted-foreground"
          >
            <CalendarDays className="h-5 w-5" /> جدول الأندية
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
        </nav>
      </div>
    </div>
  );
}

function AdminAcademiesPage() {
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground pb-20">
      <AdminMobileMenu open={isMobileMenuOpen} onClose={() => setIsMobileMenuOpen(false)} />
      <Header title="الأكاديميات (Super Admin)" onMenu={() => setIsMobileMenuOpen(true)} />

      <div className="hidden lg:flex bg-card border-b border-border px-6 py-3 gap-6 justify-center sticky top-[61px] z-20 shadow-sm print:hidden">
        <Link
          to="/admin-dashboard"
          className="text-sm font-bold flex items-center gap-2 hover:text-primary transition-colors text-muted-foreground [&.active]:text-primary"
        >
          <LayoutDashboard className="size-4" /> الرئيسية
        </Link>
        <Link
          to="/admin-payments"
          className="text-sm font-bold flex items-center gap-2 hover:text-primary transition-colors text-muted-foreground [&.active]:text-primary"
        >
          <Wallet className="size-4" /> المدفوعات المركزية
        </Link>
        <Link
          to="/admin-daily-closing"
          className="text-sm font-bold flex items-center gap-2 hover:text-primary transition-colors text-muted-foreground [&.active]:text-primary"
        >
          <ClipboardList className="size-4" /> تقفيل اليومية
        </Link>
        <Link
          to="/admin-academies"
          className="text-sm font-bold flex items-center gap-2 hover:text-primary transition-colors text-muted-foreground [&.active]:text-primary"
        >
          <Medal className="size-4" /> الأكاديميات
        </Link>
        <Link
          to="/admin-schedule"
          className="text-sm font-bold flex items-center gap-2 hover:text-primary transition-colors text-muted-foreground [&.active]:text-primary"
        >
          <CalendarDays className="size-4" /> جدول الأندية
        </Link>
        <Link
          to="/admin-reports"
          className="text-sm font-bold flex items-center gap-2 hover:text-primary transition-colors text-muted-foreground [&.active]:text-primary"
        >
          <FileText className="size-4" /> تقارير المنصة
        </Link>
        <Link
          to="/admin-cancellations"
          className="text-sm font-bold flex items-center gap-2 hover:text-destructive transition-colors text-muted-foreground [&.active]:text-destructive"
        >
          <XCircle className="size-4" /> سجل الإلغاءات
        </Link>
        <Link
          to="/admin-setup"
          className="text-sm font-bold flex items-center gap-2 hover:text-primary transition-colors text-muted-foreground [&.active]:text-primary"
        >
          <Settings className="size-4" /> إعدادات النظام
        </Link>
      </div>

      <main className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 lg:py-6">
        <button
          onClick={() => navigate({ to: "/admin-dashboard" })}
          className="lg:hidden flex items-center gap-2 text-sm font-bold text-muted-foreground hover:text-foreground mb-4"
        >
          <ArrowRight className="size-4" /> رجوع للرئيسية
        </button>

        <AdminAcademiesView />
      </main>
      <Toaster position="top-center" />
    </div>
  );
}
