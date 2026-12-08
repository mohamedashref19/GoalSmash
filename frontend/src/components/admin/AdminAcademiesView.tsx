import { useEffect, useState, useCallback } from "react";
import {
  Medal,
  Wallet,
  TrendingUp,
  Banknote,
  PieChart,
  CheckCircle2,
  Users,
  FileImage,
  Building2,
  CalendarDays,
  Search,
  Loader2,
  Check,
  Scale,
} from "lucide-react";
import { toast } from "sonner";
import { io } from "socket.io-client";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/venue/useConfirm";
// @ts-expect-error: untyped module
import { BACKEND_URL } from "@/api/axiosConfig";
// @ts-expect-error: untyped module
import { fetchAllVenues } from "@/api/adminApi";
import {
  fetchAdminAcademyFinances,
  verifyAcademyPaymentByAdmin,
  toggleAcademyPaymentSettlement,
  verifyAcademySiblingOffer,
  // @ts-expect-error: untyped module
} from "@/api/academyApi";

interface AcademyFinanceResponse {
  summary: {
    totalOverall: number;
    totalOnline: number;
    totalCash: number;
    totalCommission: number;
    netSettlement: number;
    unsettledNetAmount: number;
    pendingOnlineCount: number;
    activeSubscriptionsCount: number;
    siblingOfferSubscriptionsCount: number;
  };
  venuesBreakdown: {
    venueId: string;
    venueName: string;
    totalOnline: number;
    totalCash: number;
    totalRevenue: number;
    totalCommission: number;
    netSettlement: number;
    verifiedPaymentsCount: number;
  }[];
  payments: {
    _id: string;
    paymentReference: string;
    paymentCategory: string;
    method: string;
    baseAmount: number;
    expectedAmount: number;
    amountReceived: number;
    platformCommission: number;
    status: string;
    proofImage?: string;
    manualTransactionId?: string;
    senderPhone?: string;
    createdAt: string;
    verifiedAt?: string;
    isSettledWithVenue: boolean;
    academy?: { name: string };
    venue?: { name: string };
    subscription?: {
      _id: string;
      guardianName: string;
      guardianPhone: string;
      players: { _id: string; name: string; age?: number; attendedCount: number }[];
      isSiblingOffer: boolean;
      siblingDiscountAmount: number;
      siblingVerificationStatus: string;
      siblingProofImage?: string;
      startDate?: string;
      endDate?: string;
      totalPrice: number;
      amountPaid: number;
      remainingAmount: number;
    };
  }[];
  subscriptions: {
    _id: string;
    guardianName: string;
    guardianPhone: string;
    players: { _id: string; name: string; age?: number; attendedCount: number }[];
    isSiblingOffer: boolean;
    siblingDiscountAmount: number;
    siblingVerificationStatus: string;
    siblingProofImage?: string;
    trackingMode: "days" | "sessions";
    totalSessions: number;
    startDate?: string;
    endDate?: string;
    totalPrice: number;
    amountPaid: number;
    remainingAmount: number;
    platformCommission: number;
    status: string;
    academy?: { name: string };
    venue?: { name: string };
    createdAt: string;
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

export function AdminAcademiesView() {
  const [data, setData] = useState<AcademyFinanceResponse | null>(null);
  const [venues, setVenues] = useState<{ _id: string; name: string }[]>([]);
  const [selectedVenue, setSelectedVenue] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [activeTab, setActiveTab] = useState<"payments" | "subscriptions" | "venues">("payments");
  const [onlySiblings, setOnlySiblings] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const { confirm, ConfirmDialog } = useConfirm();

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminAcademyFinances({
        venue: selectedVenue,
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      });
      setData(res);
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setLoading(false);
    }
  }, [selectedVenue, startDate, endDate]);

  useEffect(() => {
    fetchAllVenues()
      .then(setVenues)
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // تحديث لحظي بمجرد وصول أي اشتراك أو دفعة جديدة
  useEffect(() => {
    const socket = io(BACKEND_URL, {
      auth: (cb) => cb({ token: localStorage.getItem("token") || sessionStorage.getItem("token") }),
    });
    socket.on("admin-academy-update", () => {
      loadData();
    });
    return () => {
      socket.disconnect();
    };
  }, [loadData]);

  const handleVerifyPayment = async (paymentId: string) => {
    const ok = await confirm("هل أنت متأكد من تأكيد استلام التحويل وتفعيل اشتراك الأكاديمية؟");
    if (!ok) return;
    try {
      await verifyAcademyPaymentByAdmin(paymentId);
      toast.success("تم تأكيد الدفع وتفعيل الاشتراك بنجاح ✅");
      loadData();
    } catch (err: unknown) {
      toast.error(err as string);
    }
  };

  const handleToggleSettle = async (paymentId: string, current: boolean) => {
    const ok = await confirm(
      current ? "إلغاء تأكيد التصفية لهذه الدفعة؟" : "تأكيد تصفية هذه الدفعة مع النادي؟",
    );
    if (!ok) return;
    try {
      await toggleAcademyPaymentSettlement(paymentId, !current);
      toast.success(!current ? "تمت التصفية بنجاح" : "تم إلغاء التصفية");
      loadData();
    } catch (err: unknown) {
      toast.error(err as string);
    }
  };

  const handleSiblingDecision = async (subId: string, decision: "verified" | "rejected") => {
    const msg =
      decision === "verified"
        ? "تأكيد صلة القرابة واعتماد عرض الإخوات؟"
        : "رفض عرض الإخوات؟ سيتم إضافة فرق الخصم على المبلغ المتبقي للدفع كاش في النادي.";
    const ok = await confirm(msg);
    if (!ok) return;
    try {
      await verifyAcademySiblingOffer(subId, decision);
      toast.success(
        decision === "verified"
          ? "تم اعتماد عرض الإخوات"
          : "تم رفض العرض وإضافة فرق السعر على المتبقي",
      );
      loadData();
    } catch (err: unknown) {
      toast.error(err as string);
    }
  };

  const summary = data?.summary;

  const filteredSubscriptions = (data?.subscriptions || []).filter((s) => {
    if (onlySiblings && !s.isSiblingOffer) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.guardianName.toLowerCase().includes(q) ||
      s.guardianPhone.includes(q) ||
      s.academy?.name?.toLowerCase().includes(q) ||
      s.players.some((p) => p.name.toLowerCase().includes(q))
    );
  });

  const filteredPayments = (data?.payments || []).filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.paymentReference.toLowerCase().includes(q) ||
      p.subscription?.guardianName?.toLowerCase().includes(q) ||
      p.subscription?.guardianPhone?.includes(q) ||
      p.academy?.name?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col gap-6 animate-in fade-in pb-10 mt-8 mx-4 sm:mx-8">
      <ConfirmDialog />

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
          <Medal className="size-6 text-primary" /> ماليات واشتراكات الأكاديميات (حساب منفصل)
        </h2>
        <span className="text-xs font-extrabold text-primary bg-primary/10 px-3 py-1.5 rounded-xl border border-primary/20">
          أموال الأكاديميات منفصلة 100% عن حجوزات الملاعب
        </span>
      </div>

      {/* شريط الفلترة */}
      <div className="card-surface p-4 border-b-4 border-b-primary grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <div className="space-y-1">
          <label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
            <Building2 className="size-3.5" /> النادي
          </label>
          <select
            value={selectedVenue}
            onChange={(e) => setSelectedVenue(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold"
          >
            <option value="all">-- كل الأندية --</option>
            {venues.map((v) => (
              <option key={v._id} value={v._id}>
                {v.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
            <CalendarDays className="size-3.5" /> من تاريخ (اختياري)
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
            <CalendarDays className="size-3.5" /> إلى تاريخ (اختياري)
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold"
          />
        </div>

        <div className="relative">
          <Search className="size-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث بالاسم، الرقم، الأكاديمية..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-border bg-background pr-9 pl-3 py-2 text-sm font-bold"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : (
        summary && (
          <>
            {/* الكروت المالية المنفصلة */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="card-surface p-4 border-b-4 border-b-primary">
                <p className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                  <Wallet className="size-4 text-primary" /> إجمالي إيراد الأكاديميات
                </p>
                <p className="font-display text-2xl font-black text-primary mt-1">
                  {summary.totalOverall} <span className="text-xs">ج.م</span>
                </p>
                <p className="text-[11px] font-bold text-muted-foreground mt-1">
                  اشتراكات نشطة: {summary.activeSubscriptionsCount} | عرض إخوات:{" "}
                  {summary.siblingOfferSubscriptionsCount}
                </p>
              </div>

              <div className="card-surface p-4 border-b-4 border-b-success">
                <p className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                  <TrendingUp className="size-4 text-success" /> محصل أونلاين (مع المنصة)
                </p>
                <p className="font-display text-2xl font-black text-success mt-1">
                  {summary.totalOnline} <span className="text-xs">ج.م</span>
                </p>
                <p className="text-[11px] font-bold text-amber-600 mt-1">
                  تحويلات بانتظار المراجعة: {summary.pendingOnlineCount}
                </p>
              </div>

              <div className="card-surface p-4 border-b-4 border-b-info">
                <p className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                  <Banknote className="size-4 text-info" /> محصل كاش (في النادي)
                </p>
                <p className="font-display text-2xl font-black text-info mt-1">
                  {summary.totalCash} <span className="text-xs">ج.م</span>
                </p>
                <p className="text-[11px] font-bold text-muted-foreground mt-1">
                  اشتراكات يدوية وتكملة باقي العربون
                </p>
              </div>

              <div className="card-surface p-4 border-b-4 border-b-warning">
                <p className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                  <PieChart className="size-4 text-warning" /> عمولة المنصة (أرباح الأكاديميات)
                </p>
                <p className="font-display text-2xl font-black text-warning mt-1">
                  {summary.totalCommission} <span className="text-xs">ج.م</span>
                </p>
                <p className="text-[11px] font-extrabold mt-1 text-emerald-600">
                  {summary.netSettlement >= 0
                    ? `يحوّل للأندية: ${summary.netSettlement} ج.م`
                    : `مطلوب من الأندية: ${Math.abs(summary.netSettlement)} ج.م`}
                </p>
              </div>
            </div>

            {/* التبويبات */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "payments", label: `المدفوعات والتحويلات (${filteredPayments.length})` },
                  {
                    id: "subscriptions",
                    label: `سجل المشتركين وعروض الإخوات (${filteredSubscriptions.length})`,
                  },
                  { id: "venues", label: `تصفية الأندية (${data?.venuesBreakdown.length || 0})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id as "payments" | "subscriptions" | "venues")}
                    className={cn(
                      "rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition",
                      activeTab === t.id
                        ? "bg-primary text-primary-foreground shadow"
                        : "bg-card border border-border text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {activeTab === "subscriptions" && (
                <label className="flex items-center gap-2 cursor-pointer rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 text-xs font-extrabold text-emerald-700">
                  <input
                    type="checkbox"
                    checked={onlySiblings}
                    onChange={(e) => setOnlySiblings(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  عرض اشتراكات (عرض الإخوات) فقط
                </label>
              )}
            </div>

            {/* تبويب 1: مدفوعات الأكاديميات */}
            {activeTab === "payments" && (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredPayments.map((p) => (
                  <div
                    key={p._id}
                    className={cn(
                      "card-surface p-4 flex flex-col justify-between gap-3 border-r-4",
                      p.status === "verified"
                        ? "border-r-success"
                        : p.status === "pending_verification"
                          ? "border-r-warning"
                          : "border-r-muted-foreground",
                    )}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-foreground">
                            {p.academy?.name || "---"}
                          </p>
                          <p className="text-[11px] text-muted-foreground font-bold">
                            {p.venue?.name || "---"}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "rounded-lg px-2 py-0.5 text-[10px] font-extrabold",
                            p.status === "verified"
                              ? "bg-success/15 text-success"
                              : "bg-warning/15 text-amber-700",
                          )}
                        >
                          {p.status === "verified"
                            ? "مؤكد"
                            : p.status === "pending_verification"
                              ? "بانتظار مراجعة الإيصال"
                              : "بانتظار الدفع"}
                        </span>
                      </div>

                      <div className="rounded-xl bg-muted/40 p-3 space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">المشترك:</span>
                          <span className="font-bold">{p.subscription?.guardianName || "---"}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">الموبايل:</span>
                          <span className="font-bold" dir="ltr">
                            {p.subscription?.guardianPhone || p.senderPhone || "---"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">المبلغ المطلوب / الأساسي:</span>
                          <span className="font-black text-primary">
                            {p.expectedAmount} ج.م (أصل: {p.baseAmount} ج)
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">عمولة المنصة:</span>
                          <span className="font-black text-warning">
                            {p.platformCommission} ج.م
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">الطريقة:</span>
                          <span className="font-bold">
                            {p.method === "cash"
                              ? "كاش بالنادي"
                              : p.method === "instapay"
                                ? "إنستا باي"
                                : "فودافون كاش"}
                          </span>
                        </div>
                        {p.subscription?.isSiblingOffer && (
                          <div className="pt-1 mt-1 border-t border-border/60 flex items-center justify-between text-emerald-700 font-extrabold">
                            <span className="flex items-center gap-1">
                              <Users className="size-3.5" /> مسجل بعرض الإخوات
                            </span>
                            <span>خصم {p.subscription.siblingDiscountAmount} ج.م</span>
                          </div>
                        )}
                      </div>

                      {p.proofImage && (
                        <a
                          href={`${BACKEND_URL}${p.proofImage}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-info/10 text-info py-2 text-xs font-bold hover:bg-info hover:text-white transition"
                        >
                          <FileImage className="size-4" /> عرض صورة إيصال التحويل
                        </a>
                      )}
                    </div>

                    <div className="flex gap-2 pt-2 border-t border-border">
                      {p.status !== "verified" ? (
                        <button
                          onClick={() => handleVerifyPayment(p._id)}
                          className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-success text-white py-2 text-xs font-extrabold hover:bg-success/90 transition"
                        >
                          <Check className="size-4" /> تأكيد التحويل وتفعيل الشهر
                        </button>
                      ) : (
                        <button
                          onClick={() => handleToggleSettle(p._id, p.isSettledWithVenue)}
                          className={cn(
                            "w-full flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold border transition",
                            p.isSettledWithVenue
                              ? "bg-success/15 text-success border-success/30"
                              : "bg-background text-muted-foreground border-border hover:border-primary hover:text-primary",
                          )}
                        >
                          <CheckCircle2 className="size-4" />
                          {p.isSettledWithVenue
                            ? "تمت التصفية مع النادي"
                            : "تأكيد التصفية مع النادي"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {filteredPayments.length === 0 && (
                  <p className="col-span-full py-10 text-center text-sm font-bold text-muted-foreground">
                    لا توجد مدفوعات أكاديميات مطابقة.
                  </p>
                )}
              </div>
            )}

            {/* تبويب 2: المشتركون وعروض الإخوات */}
            {activeTab === "subscriptions" && (
              <div className="rounded-2xl border border-border bg-card overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-right min-w-[900px]">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-bold">الأكاديمية والنادي</th>
                      <th className="px-4 py-3 font-bold">ولي الأمر واللاعبون</th>
                      <th className="px-4 py-3 font-bold">عرض الإخوات والتحقق</th>
                      <th className="px-4 py-3 font-bold">بداية ونهاية الشهر</th>
                      <th className="px-4 py-3 font-bold">الماليات والعمولة</th>
                      <th className="px-4 py-3 font-bold">الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSubscriptions.map((sub) => (
                      <tr key={sub._id} className="border-t border-border/60 align-top">
                        <td className="px-4 py-3">
                          <p className="font-extrabold">{sub.academy?.name || "---"}</p>
                          <p className="text-xs text-muted-foreground">
                            {sub.venue?.name || "---"}
                          </p>
                        </td>
                        <td className="px-4 py-3 space-y-1">
                          <p className="font-extrabold">{sub.guardianName}</p>
                          <p className="text-xs text-muted-foreground" dir="ltr">
                            {sub.guardianPhone}
                          </p>
                          <div className="flex flex-wrap gap-1 pt-1">
                            {sub.players.map((pl) => (
                              <span
                                key={pl._id}
                                className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-bold"
                              >
                                {pl.name} ({pl.attendedCount} حضور)
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 space-y-1.5">
                          {sub.isSiblingOffer ? (
                            <>
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 text-emerald-700 px-2 py-0.5 text-[11px] font-extrabold">
                                <Users className="size-3.5" /> عرض إخوات (خصم{" "}
                                {sub.siblingDiscountAmount} ج)
                              </span>
                              <div className="text-[11px] font-bold">
                                {sub.siblingVerificationStatus === "verified" && (
                                  <span className="text-success">✅ تم التحقق</span>
                                )}
                                {sub.siblingVerificationStatus === "rejected" && (
                                  <span className="text-destructive">
                                    ❌ مرفوض (أُضيف الفرق على المتبقي)
                                  </span>
                                )}
                                {sub.siblingVerificationStatus === "pending_venue_check" && (
                                  <div className="flex flex-wrap gap-1.5 mt-1">
                                    <button
                                      onClick={() => handleSiblingDecision(sub._id, "verified")}
                                      className="rounded-lg bg-success/15 text-success px-2 py-1 text-[10px] font-extrabold hover:bg-success hover:text-white transition"
                                    >
                                      اعتماد القرابة
                                    </button>
                                    <button
                                      onClick={() => handleSiblingDecision(sub._id, "rejected")}
                                      className="rounded-lg bg-destructive/15 text-destructive px-2 py-1 text-[10px] font-extrabold hover:bg-destructive hover:text-white transition"
                                    >
                                      رفض وإضافة الفرق
                                    </button>
                                  </div>
                                )}
                              </div>
                              {sub.siblingProofImage && (
                                <a
                                  href={`${BACKEND_URL}${sub.siblingProofImage}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-info underline"
                                >
                                  <FileImage className="size-3" /> صورة إثبات القرابة
                                </a>
                              )}
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground">اشتراك فردي</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs space-y-1">
                          <p>
                            البداية: <strong>{formatDate(sub.startDate)}</strong>
                          </p>
                          <p>
                            النهاية: <strong>{formatDate(sub.endDate)}</strong>
                          </p>
                          <p className="text-[11px] text-info font-bold">
                            {sub.trackingMode === "sessions"
                              ? `نظام ${sub.totalSessions} حصص`
                              : "نظام شهري بالأيام"}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs space-y-1">
                          <p>
                            الإجمالي: <strong>{sub.totalPrice} ج.م</strong>
                          </p>
                          <p className="text-success font-bold">المدفوع: {sub.amountPaid} ج.م</p>
                          {sub.status === "pending_payment" ? (
                            <p className="text-info font-extrabold">
                              بانتظار تأكيد التحويل الأونلاين
                            </p>
                          ) : sub.remainingAmount > 0 ? (
                            <p className="text-destructive font-extrabold">
                              متبقي بالنادي: {sub.remainingAmount} ج.م
                            </p>
                          ) : (
                            <p className="text-success font-extrabold">خالص بالكامل</p>
                          )}
                          <p className="text-warning font-bold">
                            العمولة: {sub.platformCommission} ج.م
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "rounded-lg px-2.5 py-1 text-xs font-extrabold",
                              sub.status === "active"
                                ? "bg-success/15 text-success"
                                : sub.status === "pending_payment"
                                  ? "bg-warning/15 text-amber-700"
                                  : "bg-muted text-muted-foreground",
                            )}
                          >
                            {sub.status === "active"
                              ? "ساري"
                              : sub.status === "pending_payment"
                                ? "بانتظار الدفع"
                                : sub.status === "completed"
                                  ? "مكتمل"
                                  : "منتهي"}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {filteredSubscriptions.length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-10 text-center text-muted-foreground font-bold"
                        >
                          لا توجد اشتراكات مسجلة حتى الآن.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* تبويب 3: تصفية حسابات الأندية للأكاديميات */}
            {activeTab === "venues" && (
              <div className="rounded-2xl border border-border bg-card overflow-x-auto">
                <table className="w-full text-sm text-right min-w-[700px]">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-bold">النادي</th>
                      <th className="px-4 py-3 font-bold text-success">أونلاين (مع المنصة)</th>
                      <th className="px-4 py-3 font-bold text-info">كاش (في النادي)</th>
                      <th className="px-4 py-3 font-bold text-warning">عمولة المنصة</th>
                      <th className="px-4 py-3 font-bold text-primary">صافي تسوية الأكاديميات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.venuesBreakdown.map((v) => (
                      <tr key={v.venueId} className="border-t border-border/60">
                        <td className="px-4 py-3 font-extrabold">{v.venueName}</td>
                        <td className="px-4 py-3 font-bold text-success">{v.totalOnline} ج.م</td>
                        <td className="px-4 py-3 font-bold text-info">{v.totalCash} ج.م</td>
                        <td className="px-4 py-3 font-black text-warning">
                          {v.totalCommission} ج.م
                        </td>
                        <td className="px-4 py-3 font-black">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs",
                              v.netSettlement >= 0
                                ? "bg-emerald-500/15 text-emerald-700"
                                : "bg-destructive/15 text-destructive",
                            )}
                          >
                            <Scale className="size-3.5" />
                            {v.netSettlement >= 0
                              ? `المنصة تحوّل للنادي: ${v.netSettlement} ج.م`
                              : `النادي يحوّل للمنصة: ${Math.abs(v.netSettlement)} ج.م`}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {(data?.venuesBreakdown.length || 0) === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-10 text-center text-muted-foreground font-bold"
                        >
                          لا توجد تسويات أكاديميات حتى الآن.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
