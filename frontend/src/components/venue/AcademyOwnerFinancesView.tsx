import { useEffect, useState, useCallback } from "react";
import { io } from "socket.io-client";
import {
  Wallet,
  TrendingUp,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
// @ts-expect-error: untyped module
import { BACKEND_URL } from "@/api/axiosConfig";
// @ts-expect-error: untyped module
import { fetchVenueAcademyFinances } from "@/api/academyApi";

interface FinanceResponse {
  summary: {
    totalOverall: number;
    totalOnline: number;
    totalCash: number;
    totalManualCash: number;
    totalRestCash: number;
    verifiedPaymentsCount: number;
    totalConfirmedPlayers: number;
  };
  academies: { _id: string; name: string }[];
  academiesBreakdown: {
    academyId: string;
    academyName: string;
    totalOnline: number;
    totalCash: number;
    totalRevenue: number;
    verifiedPaymentsCount: number;
  }[];
  payments: {
    _id: string;
    paymentReference: string;
    paymentCategory: string;
    method: string;
    baseAmount: number;
    verifiedAt?: string;
    createdAt: string;
    isSettledWithVenue: boolean;
    academy?: { name: string };
    subscription?: {
      guardianName: string;
      guardianPhone: string;
      isSiblingOffer: boolean;
      players?: { name: string }[];
    };
  }[];
}

const formatDateTime = (d?: string) => {
  if (!d) return "---";
  return new Date(d).toLocaleString("ar-EG", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getPaymentLabel = (method: string, category: string) => {
  if (method === "cash") {
    return category === "cash_remaining" ? "كاش (باقي الاشتراك)" : "كاش (تسجيل يدوي)";
  }
  return method === "instapay" ? "إنستا باي (أونلاين)" : "محفظة إلكترونية (أونلاين)";
};

export function AcademyOwnerFinancesView({ venueId }: { venueId: string }) {
  const [data, setData] = useState<FinanceResponse | null>(null);
  const [selectedAcademy, setSelectedAcademy] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!venueId) return;
    setLoading(true);
    try {
      const res = await fetchVenueAcademyFinances(venueId, {
        ...(selectedAcademy !== "all" ? { academy: selectedAcademy } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      });
      setData(res);
    } catch (err: unknown) {
      toast.error(err as string);
    } finally {
      setLoading(false);
    }
  }, [venueId, selectedAcademy, startDate, endDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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

  const summary = data?.summary;

  return (
    <div className="flex flex-col gap-6 animate-in fade-in pb-10">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
            <Banknote className="size-6 text-primary" /> ماليات الأكاديمية
          </h2>
          {/* <p className="text-xs font-bold text-muted-foreground mt-0.5">
            تُعرض هنا الدفعات المؤكدة فقط (منفصلة تماماً عن حجوزات الملاعب)
          </p> */}
        </div>
        {(startDate || endDate || selectedAcademy !== "all") && (
          <button
            type="button"
            onClick={() => {
              setSelectedAcademy("all");
              setStartDate("");
              setEndDate("");
            }}
            className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-muted-foreground hover:text-foreground transition"
          >
            <RotateCcw className="size-3.5" /> إعادة ضبط الفلاتر
          </button>
        )}
      </div>

      {/* شريط الفلترة */}
      <div className="card-surface p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div className="space-y-1">
          <label className="text-xs font-bold text-muted-foreground">الأكاديمية</label>
          <select
            value={selectedAcademy}
            onChange={(e) => setSelectedAcademy(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs sm:text-sm font-bold"
          >
            <option value="all">-- كل الأكاديميات --</option>
            {(data?.academies || []).map((a) => (
              <option key={a._id} value={a._id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
            <CalendarDays className="size-3.5" /> من تاريخ
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs sm:text-sm font-bold"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-muted-foreground flex items-center gap-1">
            <CalendarDays className="size-3.5" /> إلى تاريخ
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs sm:text-sm font-bold"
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
            {/* الكروت المالية */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="card-surface p-4 border-b-4 border-b-primary">
                <p className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                  <Wallet className="size-4 text-primary" /> إجمالي إيراد الأكاديمية
                </p>
                <p className="font-display text-2xl font-black text-primary mt-1">
                  {summary.totalOverall} <span className="text-xs">ج.م</span>
                </p>
                <p className="text-[11px] font-bold text-muted-foreground mt-1">
                  عمليات مؤكدة: {summary.verifiedPaymentsCount} • لاعبين:{" "}
                  {summary.totalConfirmedPlayers}
                </p>
              </div>

              <div className="card-surface p-4 border-b-4 border-b-success flex flex-col justify-center">
                <p className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                  <TrendingUp className="size-4 text-success" /> محصّل أونلاين (مع المنصة)
                </p>
                <p className="font-display text-2xl font-black text-success mt-1">
                  {summary.totalOnline} <span className="text-xs">ج.م</span>
                </p>
              </div>

              <div className="card-surface p-4 border-b-4 border-b-info flex flex-col justify-center">
                <p className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                  <Banknote className="size-4 text-info" /> محصّل كاش في النادي
                </p>
                <p className="font-display text-2xl font-black text-info mt-1">
                  {summary.totalCash} <span className="text-xs">ج.م</span>
                </p>
              </div>
            </div>

            {/* توزيع الإيراد حسب الأكاديمية */}
            {(data?.academiesBreakdown || []).length > 0 && (
              <div className="card-surface overflow-x-auto">
                <div className="border-b border-border px-4 py-3">
                  <h3 className="font-display text-base font-extrabold">ملخص كل أكاديمية</h3>
                </div>
                <table className="w-full text-right text-xs sm:text-sm min-w-[500px]">
                  <thead className="bg-muted/50 text-muted-foreground text-xs">
                    <tr>
                      <th className="px-4 py-3 font-bold">الأكاديمية</th>
                      <th className="px-4 py-3 font-bold text-success">أونلاين</th>
                      <th className="px-4 py-3 font-bold text-info">كاش</th>
                      <th className="px-4 py-3 font-bold text-primary">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.academiesBreakdown.map((ac) => (
                      <tr key={ac.academyId} className="border-t border-border/60">
                        <td className="px-4 py-3 font-extrabold">{ac.academyName}</td>
                        <td className="px-4 py-3 font-bold text-success">{ac.totalOnline} ج.م</td>
                        <td className="px-4 py-3 font-bold text-info">{ac.totalCash} ج.م</td>
                        <td className="px-4 py-3 font-black text-primary">{ac.totalRevenue} ج.م</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* سجل الدفعات المؤكدة */}
            <div className="card-surface overflow-x-auto">
              <div className="border-b border-border px-4 py-3 flex items-center justify-between">
                <h3 className="font-display text-base font-extrabold">
                  سجل المدفوعات المؤكدة ({data?.payments.length || 0})
                </h3>
              </div>
              {(data?.payments || []).length === 0 ? (
                <p className="py-10 text-center text-sm font-bold text-muted-foreground">
                  لا توجد مدفوعات مؤكدة في هذه الفترة.
                </p>
              ) : (
                <table className="w-full text-right text-xs sm:text-sm min-w-[680px]">
                  <thead className="bg-muted/50 text-muted-foreground text-xs">
                    <tr>
                      <th className="px-4 py-3 font-bold">التاريخ</th>
                      <th className="px-4 py-3 font-bold">المشترك والأكاديمية</th>
                      <th className="px-4 py-3 font-bold">طريقة الدفع</th>
                      <th className="px-4 py-3 font-bold">المبلغ</th>
                      <th className="px-4 py-3 font-bold">حالة التصفية</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.payments.map((p) => (
                      <tr key={p._id} className="border-t border-border/60">
                        <td className="px-4 py-3 text-xs font-bold text-muted-foreground">
                          {formatDateTime(p.verifiedAt || p.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-extrabold">{p.subscription?.guardianName || "---"}</p>
                          <p className="text-[11px] font-bold text-muted-foreground">
                            {p.academy?.name || "---"}
                            {p.subscription?.isSiblingOffer ? " • عرض إخوات" : ""}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs font-bold">
                          {getPaymentLabel(p.method, p.paymentCategory)}
                        </td>
                        <td className="px-4 py-3 font-black text-primary">{p.baseAmount} ج.م</td>
                        <td className="px-4 py-3">
                          {p.isSettledWithVenue ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-success/15 text-success px-2.5 py-1 text-[11px] font-extrabold">
                              <CheckCircle2 className="size-3.5" /> تمت التصفية
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-muted text-muted-foreground px-2.5 py-1 text-[11px] font-bold">
                              <Clock className="size-3.5" /> لم تُصفّ بعد
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )
      )}
    </div>
  );
}
