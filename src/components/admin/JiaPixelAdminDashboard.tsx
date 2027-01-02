"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  AreaChart,
  Area,
  BarChart,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  CreditCard,
  FileText,
  ShoppingBag,
  Users,
  Briefcase,
  FolderKanban,
  BookOpen,
  Layers,
  MessageSquare,
  RefreshCw,
  ArrowUpRight,
  BarChart3,
  PieChart as PieChartIcon,
  Activity,
  Clock,
  Loader2,
  Receipt,
  Truck,
  Megaphone,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import CategoryTrendLineSection from "./CategoryTrendLineSection";
import AiUsageCard from "./AiUsageCard";

const PIE_COLORS = ["#6366f1", "#10b981", "#0ea5e9", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6"];
const BAR_COLORS = ["#f43f5e", "#f97316", "#eab308", "#8b5cf6", "#06b6d4", "#ec4899", "#6366f1"];
const BILL_COLORS: Record<string, string> = {
  Paid: "#10b981",
  Due: "#f59e0b",
  Fraud: "#ef4444",
};

const fmt = (n: number) => `৳${Math.round(Number(n || 0)).toLocaleString()}`;

function MiniSparkline({ values, color }: { values: number[]; color: string }) {
  if (!values || values.length < 2) {
    return (
      <svg viewBox="0 0 100 24" className="w-24 h-6 overflow-visible">
        <line x1="0" y1="20" x2="100" y2="20" stroke={color} strokeWidth="2" strokeOpacity="0.4" />
      </svg>
    );
  }
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = Math.max(max - min, 1);
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * 100;
      const y = 22 - ((v - min) / span) * 18;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg viewBox="0 0 100 24" className="w-24 h-6 overflow-visible">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}

export default function JiaPixelAdminDashboard() {
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "1y">("30d");
  const [trendPeriod, setTrendPeriod] = useState<"days30" | "months12" | "years12">("months12");
  const [topCategoryTab, setTopCategoryTab] = useState<"expense" | "income">("expense");
  const [activeTrendMetric, setActiveTrendMetric] = useState<
    "income" | "expense" | "closingBalance" | "ar" | "ap" | "assets"
  >("income");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<string>("");

  const fetchStats = useCallback(async (selectedRange = range) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/dashboard/stats?range=${selectedRange}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        setUpdatedAt(new Date().toLocaleTimeString());
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    fetchStats(range);
  }, [range, fetchStats]);

  const kpis = data?.kpis || {};
  const modules = data?.modules || {};
  const charts = data?.charts || {};

  const incomeSpark = (charts.dailyTrend || []).slice(-10).map((d: any) => d.income || 0);
  const expenseSpark = (charts.dailyTrend || []).slice(-10).map((d: any) => d.expense || 0);
  const netSpark = (charts.dailyTrend || []).slice(-10).map((d: any) => d.net || 0);

  const quickLinks = [
    { label: "Manage Bills", href: "/admin/manage-bills", icon: FileText },
    { label: "All Accounts", href: "/admin/accounts", icon: Wallet },
    { label: "Cash Inflow & Outflow", href: "/admin/expenses-incomes", icon: CreditCard },
    { label: "Accounts Ledger", href: "/admin/ledger", icon: BookOpen },
    { label: "Loans & Dues", href: "/admin/loans", icon: CreditCard },
    { label: "Manage Costs", href: "/admin/cost", icon: Receipt },
    { label: "Custom Orders", href: "/admin/manage-custom-orders", icon: ShoppingBag },
    { label: "Clients", href: "/admin/manage-client", icon: Users },
    { label: "Projects", href: "/admin/manage-projects", icon: FolderKanban },
    { label: "Services", href: "/admin/manage-services", icon: Briefcase },
    { label: "Unified Inbox", href: "/admin/inbox", icon: MessageSquare },
  ];

  return (
    <div className="flex-1 space-y-6 p-4 md:p-6 max-w-[1440px] mx-auto w-full">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl md:text-3xl font-extrabold tracking-tight text-foreground whitespace-nowrap truncate">
            Welcome Back, Admin!
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-border bg-card p-1 shadow-xs">
            {(["7d", "30d", "90d", "1y"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 py-1 text-xs font-semibold rounded-md uppercase transition-colors ${
                  range === r
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <Button
            size="icon"
            variant="outline"
            className="h-9 w-9"
            onClick={() => fetchStats(range)}
            disabled={loading}
            title="Refresh Dashboard"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* Single-Row Full-Width Desktop Quick-Navigation Strip (hidden on mobile) */}
      <div className="hidden lg:flex items-center gap-1.5 w-full overflow-x-auto pb-0.5">
        {quickLinks.map((ql) => {
          const Icon = ql.icon;
          return (
            <Link
              key={ql.href}
              href={ql.href}
              className="flex-1 min-w-fit inline-flex items-center justify-center gap-1.5 rounded-full border border-border bg-card hover:bg-accent hover:border-primary/40 px-3 py-1.5 text-xs font-medium text-foreground transition-all whitespace-nowrap shadow-2xs"
            >
              <Icon className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>{ql.label}</span>
            </Link>
          );
        })}
      </div>

      {/* Live OpenRouter AI Usage & Credit Widget */}
      <AiUsageCard />

      {loading && !data ? (
        <div className="flex justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* 6 Colorful Gradient KPI Cards — 3 per row (Swapnobaz / MAGPIE Flagship Style) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* 1. Total Income */}
            <Link href="/admin/expenses-incomes" className="group block">
              <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-br from-indigo-50 via-blue-50/60 to-white dark:from-indigo-950/50 dark:via-slate-900 dark:to-slate-950 p-5 shadow-xs hover:shadow-md transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-sm">
                    <TrendingUp className="h-5 w-5" />
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      Cash Inflow ({range.toUpperCase()})
                    </span>
                    <div className="text-2xl font-extrabold text-foreground mt-0.5">
                      {fmt(kpis.periodIncome)}
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <span
                    className={`text-xs font-semibold flex items-center gap-1 ${
                      (kpis.incomeChangePct || 0) >= 0 ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {(kpis.incomeChangePct || 0) >= 0 ? "↑" : "↓"}{" "}
                    {Math.abs(kpis.incomeChangePct || 0)}% vs prev period
                  </span>
                  <MiniSparkline values={incomeSpark} color="#4f46e5" />
                </div>
              </div>
            </Link>

            {/* 2. Total Expenses */}
            <Link href="/admin/cost" className="group block">
              <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-gradient-to-br from-rose-50 via-pink-50/60 to-white dark:from-rose-950/50 dark:via-slate-900 dark:to-slate-950 p-5 shadow-xs hover:shadow-md transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-rose-600 to-pink-600 text-white flex items-center justify-center shadow-sm">
                    <TrendingDown className="h-5 w-5" />
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                      Cash Outflow ({range.toUpperCase()})
                    </span>
                    <div className="text-2xl font-extrabold text-foreground mt-0.5">
                      {fmt(kpis.periodExpense)}
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs font-semibold text-rose-600">
                    {(kpis.expenseChangePct || 0) >= 0 ? "↑" : "↓"}{" "}
                    {Math.abs(kpis.expenseChangePct || 0)}% vs prev period
                  </span>
                  <MiniSparkline values={expenseSpark} color="#e11d48" />
                </div>
              </div>
            </Link>

            {/* 3. Net Cashflow */}
            <Link href="/admin/ledger" className="group block">
              <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50 via-teal-50/60 to-white dark:from-emerald-950/50 dark:via-slate-900 dark:to-slate-950 p-5 shadow-xs hover:shadow-md transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-sm">
                    <Activity className="h-5 w-5" />
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Net Cashflow
                    </span>
                    <div
                      className={`text-2xl font-extrabold mt-0.5 ${
                        (kpis.netCashflow || 0) >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600"
                      }`}
                    >
                      {(kpis.netCashflow || 0) >= 0 ? "+" : "-"}
                      {fmt(Math.abs(kpis.netCashflow || 0))}
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {kpis.profitMargin || 0}% margin • Billed: {fmt(kpis.periodBilled)}
                  </span>
                  <MiniSparkline values={netSpark} color="#059669" />
                </div>
              </div>
            </Link>

            {/* 4. Liquid Balance */}
            <Link href="/admin/accounts" className="group block">
              <div className="rounded-2xl border border-sky-200/80 dark:border-sky-900/60 bg-gradient-to-br from-sky-50 via-cyan-50/60 to-white dark:from-sky-950/50 dark:via-slate-900 dark:to-slate-950 p-5 shadow-xs hover:shadow-md transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-sky-600 to-cyan-600 text-white flex items-center justify-center shadow-sm">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                      Liquid Balance
                    </span>
                    <div className="text-2xl font-extrabold text-foreground mt-0.5">
                      {fmt(kpis.liquidBalance)}
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Bank: <strong className="text-foreground">{fmt(kpis.bankBalance)}</strong> • Cash:{" "}
                    <strong className="text-foreground">{fmt(kpis.cashBalance)}</strong>
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-sky-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </div>
              </div>
            </Link>

            {/* 5. Total Receivable */}
            <Link href="/admin/ledger/receivable" className="group block">
              <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-br from-amber-50 via-orange-50/60 to-white dark:from-amber-950/50 dark:via-slate-900 dark:to-slate-950 p-5 shadow-xs hover:shadow-md transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-sm">
                    <CreditCard className="h-5 w-5" />
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      Total Receivable
                    </span>
                    <div className="text-2xl font-extrabold text-foreground mt-0.5">
                      {fmt(kpis.totalReceivable)}
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs">
                  <span className="font-semibold text-amber-700 dark:text-amber-400">
                    {kpis.dueBillsCount || 0} Due Bills • {kpis.paidBillsCount || 0} Paid
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-amber-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </div>
              </div>
            </Link>

            {/* 6. Active Orders & Requests */}
            <Link href="/admin/manage-custom-orders" className="group block">
              <div className="rounded-2xl border border-violet-200/80 dark:border-violet-900/60 bg-gradient-to-br from-violet-50 via-purple-50/60 to-white dark:from-violet-950/50 dark:via-slate-900 dark:to-slate-950 p-5 shadow-xs hover:shadow-md transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-violet-600 to-purple-600 text-white flex items-center justify-center shadow-sm">
                    <ShoppingBag className="h-5 w-5" />
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                      Orders &amp; Leads
                    </span>
                    <div className="text-2xl font-extrabold text-foreground mt-0.5">
                      {kpis.totalActiveOrders || 0}
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Offers: <strong className="text-foreground">{kpis.totalCustomOrders || 0}</strong> •
                    Orders: <strong className="text-foreground">{kpis.totalOrders || 0}</strong> •
                    Leads: <strong className="text-foreground">{kpis.totalLandingRequests || 0}</strong>
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-violet-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </div>
              </div>
            </Link>
          </div>

          {/* Row 2: Interactive Performance Trends (30 Days / 12 Months / 12 Years) */}
          {(() => {
            const perfData: any[] =
              charts.performanceTrends?.[trendPeriod] ||
              (trendPeriod === "months12" ? charts.monthlyPerformance12 : []) ||
              [];
            const latestPoint = perfData[perfData.length - 1] || {};
            const totalPeriodIncome = perfData.reduce((s, m) => s + Number(m.income || 0), 0);
            const totalPeriodExpense = perfData.reduce((s, m) => s + Number(m.expense || 0), 0);
            const periodShort =
              trendPeriod === "days30" ? "30D" : trendPeriod === "years12" ? "12Y" : "12M";
            const periodTitle =
              trendPeriod === "days30"
                ? "Last 30 Days"
                : trendPeriod === "years12"
                ? "Last 12 Years"
                : "Last 12 Months";

            const metricValues = perfData.map((m) => Number(m[activeTrendMetric] || 0));
            const avgActive =
              metricValues.length > 0
                ? metricValues.reduce((s, v) => s + v, 0) / metricValues.length
                : 0;
            const maxVal = metricValues.length > 0 ? Math.max(...metricValues) : 0;
            const minVal = metricValues.length > 0 ? Math.min(...metricValues) : 0;
            const topPoint =
              perfData.find((m) => Number(m[activeTrendMetric] || 0) === maxVal) || null;
            const lowPoint =
              perfData.find((m) => Number(m[activeTrendMetric] || 0) === minVal) || null;

            const trendTabs = [
              { key: "income" as const, label: `Income (${periodShort})`, val: fmt(totalPeriodIncome), color: "#10b981", gradId: "fillPerfIncome" },
              { key: "expense" as const, label: `Expense (${periodShort})`, val: fmt(totalPeriodExpense), color: "#ef4444", gradId: "fillPerfExpense" },
              { key: "closingBalance" as const, label: "Closing Balance", val: fmt(latestPoint.closingBalance || 0), color: "#6366f1", gradId: "fillPerfClosing" },
              { key: "ar" as const, label: "AR (Receivable)", val: fmt(latestPoint.ar || 0), color: "#f59e0b", gradId: "fillPerfAr" },
              { key: "ap" as const, label: "AP (Payable)", val: fmt(latestPoint.ap || 0), color: "#ec4899", gradId: "fillPerfAp" },
              { key: "assets" as const, label: "Total Assets", val: fmt(latestPoint.assets || 0), color: "#0ea5e9", gradId: "fillPerfAssets" },
            ];
            const activeTabMeta = trendTabs.find((t) => t.key === activeTrendMetric) || trendTabs[0];

            const periodButtons: Array<{ key: "days30" | "months12" | "years12"; label: string }> = [
              { key: "days30", label: "30 Days" },
              { key: "months12", label: "12 Months" },
              { key: "years12", label: "12 Years" },
            ];

            const renderTrendTooltip = ({ active, payload, label }: any) => {
              if (!active || !payload || !payload.length) return null;
              const val = Number(payload[0]?.value ?? 0);
              const isTop = maxVal > minVal && val === maxVal;
              const isLow = maxVal > minVal && val === minVal;
              const diffFromAvg = val - avgActive;
              const pctFromAvg =
                avgActive !== 0
                  ? Math.round((Math.abs(diffFromAvg) / Math.abs(avgActive)) * 100)
                  : val > 0
                  ? 100
                  : 0;
              const isAboveAvg = diffFromAvg > 0.5;
              const isBelowAvg = diffFromAvg < -0.5;

              return (
                <div className="rounded-xl border border-border bg-popover/95 backdrop-blur-sm p-3 shadow-lg text-xs min-w-[190px] space-y-2">
                  <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-1.5">
                    <span className="font-bold text-foreground">{label}</span>
                    {isTop && (
                      <span className="inline-flex items-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 px-2 py-0.5 text-[10px] font-extrabold">
                        ★ Top
                      </span>
                    )}
                    {isLow && (
                      <span className="inline-flex items-center rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 px-2 py-0.5 text-[10px] font-extrabold">
                        ↓ Low
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground font-medium">{activeTabMeta.label}</span>
                    <span className="font-extrabold text-sm" style={{ color: activeTabMeta.color }}>
                      {fmt(val)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
                    {isAboveAvg ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 text-[10px] font-bold">
                        ↑ Higher than Average (+{pctFromAvg}%)
                      </span>
                    ) : isBelowAvg ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 px-2 py-0.5 text-[10px] font-bold">
                        ↓ Below Average (-{pctFromAvg}%)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-500/10 text-slate-600 dark:text-slate-300 px-2 py-0.5 text-[10px] font-bold">
                        • At Average
                      </span>
                    )}
                  </div>
                </div>
              );
            };

            return (
              <Card className="border-border bg-card shadow-xs rounded-2xl overflow-hidden">
                <CardHeader className="flex flex-col items-stretch border-b border-border p-0 xl:flex-row">
                  <div className="flex flex-1 flex-col justify-center gap-2.5 px-5 py-4">
                    <CardTitle className="text-lg font-bold flex items-center gap-2">
                      <TrendingUp className="h-5 w-5 text-primary" />
                      Performance Trends ({periodTitle})
                    </CardTitle>
                    <div className="inline-flex items-center gap-1 rounded-lg bg-muted/60 p-1 w-fit border border-border/60">
                      {periodButtons.map((btn) => {
                        const active = trendPeriod === btn.key;
                        return (
                          <button
                            key={btn.key}
                            type="button"
                            onClick={() => setTrendPeriod(btn.key)}
                            className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                              active
                                ? "bg-primary text-primary-foreground shadow-xs"
                                : "text-muted-foreground hover:text-foreground hover:bg-background/70"
                            }`}
                          >
                            {btn.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:flex border-t xl:border-t-0 border-border">
                    {trendTabs.map((tab) => {
                      const isActive = activeTrendMetric === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setActiveTrendMetric(tab.key)}
                          className={`flex flex-col justify-center gap-1 border-r border-b xl:border-b-0 border-border px-4 py-3 text-left transition-colors ${
                            isActive ? "bg-muted/70" : "hover:bg-muted/30"
                          }`}
                        >
                          <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5 whitespace-nowrap">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: tab.color }}
                            />
                            {tab.label}
                          </span>
                          <span
                            className="text-sm font-extrabold leading-none whitespace-nowrap"
                            style={{ color: isActive ? tab.color : undefined }}
                          >
                            {tab.val}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </CardHeader>
                <CardContent className="p-4 md:p-6 space-y-4">
                  <div className="h-[290px] md:h-[340px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={perfData} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
                        <defs>
                          {trendTabs.map((t) => (
                            <linearGradient key={t.gradId} id={t.gradId} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={t.color} stopOpacity={0.65} />
                              <stop offset="95%" stopColor={t.color} stopOpacity={0.05} />
                            </linearGradient>
                          ))}
                        </defs>
                        <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.22} />
                        <XAxis
                          dataKey="label"
                          tickLine={false}
                          axisLine={false}
                          tickMargin={10}
                          tick={{ fontSize: 11 }}
                        />
                        <YAxis
                          tickLine={false}
                          axisLine={false}
                          tick={{ fontSize: 11 }}
                          tickFormatter={(v) =>
                            `৳${Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : v}`
                          }
                        />
                        <Tooltip content={renderTrendTooltip} />
                        <ReferenceLine
                          y={avgActive}
                          label={{
                            value: `Avg: ${fmt(avgActive)}`,
                            position: "insideTopRight",
                            fill: "#64748b",
                            fontSize: 11,
                          }}
                          stroke="#64748b"
                          strokeDasharray="4 4"
                          strokeOpacity={0.65}
                        />
                        <Area
                          type="monotone"
                          dataKey={activeTrendMetric}
                          name={activeTabMeta.label}
                          stroke={activeTabMeta.color}
                          strokeWidth={2.5}
                          fill={`url(#${activeTabMeta.gradId})`}
                          dot={{ r: 3.5, fill: activeTabMeta.color }}
                          activeDot={{ r: 6 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Bottom Summary Strip: Top, Average, Low */}
                  <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-border/70">
                    <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/25 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Top
                        </p>
                        <p className="text-sm sm:text-base font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                          {fmt(maxVal)}
                        </p>
                      </div>
                      {topPoint?.label && (
                        <span className="text-[10px] font-semibold text-emerald-700/80 dark:text-emerald-400/80 bg-emerald-500/10 px-2 py-0.5 rounded-full w-fit">
                          {topPoint.label}
                        </span>
                      )}
                    </div>

                    <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/25 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                          Average
                        </p>
                        <p className="text-sm sm:text-base font-extrabold text-indigo-700 dark:text-indigo-300 mt-0.5">
                          {fmt(avgActive)}
                        </p>
                      </div>
                      <span className="text-[10px] font-semibold text-indigo-700/80 dark:text-indigo-400/80 bg-indigo-500/10 px-2 py-0.5 rounded-full w-fit">
                        {periodShort}
                      </span>
                    </div>

                    <div className="rounded-xl border border-rose-200/70 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/25 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                          Low
                        </p>
                        <p className="text-sm sm:text-base font-extrabold text-rose-700 dark:text-rose-300 mt-0.5">
                          {fmt(minVal)}
                        </p>
                      </div>
                      {lowPoint?.label && (
                        <span className="text-[10px] font-semibold text-rose-700/80 dark:text-rose-400/80 bg-rose-500/10 px-2 py-0.5 rounded-full w-fit">
                          {lowPoint.label}
                        </span>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })()}

          {/* Row 2a: Full-Width Category-Wise Income & Expense Line Charts (30D / 12M / 12Y) */}
          <CategoryTrendLineSection
            type="income"
            title="Category-Wise Income Trends"
            series={charts.categoryTrends}
          />
          <CategoryTrendLineSection
            type="expense"
            title="Category-Wise Expense Trends"
            series={charts.categoryTrends}
          />

          {/* Row 2b: 6-Month Compare Chart (Bar + Net Spike Line) + Account Distribution Pie Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-8 border-border bg-card shadow-xs">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-indigo-600" />
                    Income vs Expense (Last 6 Months)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Monthly Bar comparison with Net Profit Spike Line
                  </CardDescription>
                </div>
                <Link
                  href="/admin/expenses-incomes"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Full Report →
                </Link>
              </CardHeader>
              <CardContent className="h-[300px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={charts.monthlyCompare || []}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `৳${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                    <Tooltip formatter={(val: any) => fmt(Number(val))} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="income" name="Income" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="expense" name="Expense" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    <Line
                      type="monotone"
                      dataKey="net"
                      name="Net Profit"
                      stroke="#6366f1"
                      strokeWidth={3}
                      dot={{ r: 4, fill: "#6366f1" }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-4 border-border bg-card shadow-xs">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <PieChartIcon className="h-4 w-4 text-sky-600" />
                    Accounts &amp; Receivable Split
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Live distribution across Bank, Cash, MFS &amp; AR
                  </CardDescription>
                </div>
                <Link
                  href="/admin/accounts"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Manage →
                </Link>
              </CardHeader>
              <CardContent className="h-[300px] pt-2">
                {(charts.accountDistribution || []).length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                    No positive account balances yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={charts.accountDistribution}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="46%"
                        innerRadius={55}
                        outerRadius={88}
                        paddingAngle={3}
                      >
                        {(charts.accountDistribution || []).map((_: any, i: number) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val: any) => fmt(Number(val))} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Row 3: Daily Cashflow Spike Area Line Chart + Top Expense Categories Bar Chart + Bill Status Pie */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Daily Spike Area / Line Chart */}
            <Card className="lg:col-span-5 border-border bg-card shadow-xs">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <Activity className="h-4 w-4 text-emerald-600" />
                    Daily Income &amp; Expense Trend
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Income vs Expense spike curve (last {Math.min(range === "7d" ? 7 : 30, 30)} days)
                  </CardDescription>
                </div>
                <Link
                  href="/admin/ledger"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Ledger →
                </Link>
              </CardHeader>
              <CardContent className="h-[260px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={charts.dailyTrend || []}>
                    <defs>
                      <linearGradient id="jpIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="jpExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `৳${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                    <Tooltip formatter={(val: any) => fmt(Number(val))} />
                    <Area
                      type="monotone"
                      dataKey="income"
                      name="Income"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fill="url(#jpIncomeGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="expense"
                      name="Expense"
                      stroke="#f43f5e"
                      strokeWidth={2.5}
                      fill="url(#jpExpenseGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Top Expense / Income Categories Bar Chart */}
            <Card className="lg:col-span-4 border-border bg-card shadow-xs">
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <Receipt
                      className={`h-4 w-4 ${
                        topCategoryTab === "expense" ? "text-rose-600" : "text-emerald-600"
                      }`}
                    />
                    {topCategoryTab === "expense" ? "Top Expense Categories" : "Top Income Categories"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {topCategoryTab === "expense"
                      ? `Highest spending categories in ${range.toUpperCase()}`
                      : `Top earning sources in ${range.toUpperCase()}`}
                  </CardDescription>
                </div>
                <div className="inline-flex items-center rounded-lg border border-border bg-muted/50 p-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTopCategoryTab("expense")}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                      topCategoryTab === "expense"
                        ? "bg-rose-600 text-white shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Expense
                  </button>
                  <button
                    type="button"
                    onClick={() => setTopCategoryTab("income")}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                      topCategoryTab === "income"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Income
                  </button>
                </div>
              </CardHeader>
              <CardContent className="h-[260px] pt-2">
                {(() => {
                  const activeCats =
                    topCategoryTab === "expense"
                      ? charts.topExpenseCategories || []
                      : charts.topIncomeCategories || [];
                  if (activeCats.length === 0) {
                    return (
                      <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                        {topCategoryTab === "expense"
                          ? "No expenses recorded in this period."
                          : "No income recorded in this period."}
                      </div>
                    );
                  }
                  return (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={activeCats}
                        layout="vertical"
                        margin={{ left: 10, right: 16 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} horizontal={false} />
                        <XAxis
                          type="number"
                          tick={{ fontSize: 10 }}
                          tickFormatter={(v) => `৳${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`}
                        />
                        <YAxis type="category" dataKey="name" width={92} tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val: any) => fmt(Number(val))} />
                        <Bar
                          dataKey="amount"
                          name={topCategoryTab === "expense" ? "Spent" : "Earned"}
                          radius={[0, 6, 6, 0]}
                          maxBarSize={22}
                        >
                          {activeCats.map((_: any, idx: number) => (
                            <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  );
                })()}
              </CardContent>
            </Card>

            {/* Bills Status Donut Chart */}
            <Card className="lg:col-span-3 border-border bg-card shadow-xs">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <FileText className="h-4 w-4 text-amber-600" />
                    Bills Status
                  </CardTitle>
                  <CardDescription className="text-xs">Paid vs Due invoices</CardDescription>
                </div>
                <Link
                  href="/admin/manage-bills"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Bills →
                </Link>
              </CardHeader>
              <CardContent className="h-[260px] pt-2">
                {(charts.billStatusDistribution || []).length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                    No bills created yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={charts.billStatusDistribution}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="45%"
                        innerRadius={45}
                        outerRadius={76}
                        paddingAngle={4}
                      >
                        {(charts.billStatusDistribution || []).map((entry: any, i: number) => (
                          <Cell
                            key={i}
                            fill={BILL_COLORS[entry.name] || PIE_COLORS[i % PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Row 4: Last 7 Days Performance Matrix */}
          <Card className="border-border bg-card shadow-xs">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                <CardTitle className="text-base font-bold">Last 7 Days Breakdown</CardTitle>
              </div>
              <Badge variant="secondary" className="text-[11px]">
                Live Matrix
              </Badge>
            </CardHeader>
            <CardContent className="p-0">
              {/* Mobile Card View */}
              <div className="md:hidden p-2.5 space-y-2.5">
                {(charts.last7Days || []).map((day: any) => (
                  <div
                    key={day.date}
                    className="rounded-xl border border-border/80 bg-muted/20 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
                      <span className="text-xs font-bold text-foreground">
                        {day.label}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                          day.net >= 0
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        Net: {day.net >= 0 ? "+" : "-"}
                        {fmt(Math.abs(day.net))}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-emerald-500/5 border border-emerald-500/15 px-2 py-1.5">
                        <p className="text-[10px] font-semibold text-emerald-600/90 dark:text-emerald-400">
                          Income
                        </p>
                        <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                          {fmt(day.income)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-rose-500/5 border border-rose-500/15 px-2 py-1.5">
                        <p className="text-[10px] font-semibold text-rose-600/90 dark:text-rose-400">
                          Expense
                        </p>
                        <p className="text-xs font-bold text-rose-600 dark:text-rose-400 mt-0.5 truncate">
                          {fmt(day.expense)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-amber-500/5 border border-amber-500/15 px-2 py-1.5">
                        <p className="text-[10px] font-semibold text-amber-600/90 dark:text-amber-400">
                          Bills
                        </p>
                        <p className="text-xs font-bold text-amber-600 dark:text-amber-400 mt-0.5 truncate">
                          {day.bills || 0}
                          {day.billedAmount > 0 ? ` (${fmt(day.billedAmount)})` : ""}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right text-emerald-600">Income</TableHead>
                      <TableHead className="text-right text-rose-600">Expense</TableHead>
                      <TableHead className="text-right text-amber-600">Bills Created</TableHead>
                      <TableHead className="text-right text-indigo-600">Net Daily</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(charts.last7Days || []).map((day: any) => (
                      <TableRow key={day.date}>
                        <TableCell className="text-xs font-medium">{day.label}</TableCell>
                        <TableCell className="text-right text-xs font-bold text-emerald-600">
                          {fmt(day.income)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-bold text-rose-600">
                          {fmt(day.expense)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold text-amber-600">
                          {day.bills || 0} {day.billedAmount > 0 ? `(${fmt(day.billedAmount)})` : ""}
                        </TableCell>
                        <TableCell
                          className={`text-right text-xs font-extrabold ${
                            day.net >= 0 ? "text-emerald-600" : "text-rose-600"
                          }`}
                        >
                          {day.net >= 0 ? "+" : "-"}
                          {fmt(Math.abs(day.net))}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          {/* Row 5: All Modules Quick Access Hub (Every Admin Page Linked!) */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              All Platform Modules
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: "Clients", value: modules.totalClients || 0, href: "/admin/manage-client", icon: Users, color: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40" },
                { label: "Services", value: modules.totalServices || 0, href: "/admin/manage-services", icon: Briefcase, color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40" },
                { label: "Projects", value: modules.totalProjects || 0, href: "/admin/manage-projects", icon: FolderKanban, color: "text-sky-600 bg-sky-50 dark:bg-sky-950/40" },
                { label: "Portfolios", value: modules.totalPortfolios || 0, href: "/admin/manage-portfolios", icon: Layers, color: "text-violet-600 bg-violet-50 dark:bg-violet-950/40" },
                { label: "Blogs", value: modules.totalBlogs || 0, href: "/admin/manage-blogs", icon: BookOpen, color: "text-rose-600 bg-rose-50 dark:bg-rose-950/40" },
                { label: "Users", value: modules.totalUsers || 0, href: "/admin/manage-users", icon: Users, color: "text-amber-600 bg-amber-50 dark:bg-amber-950/40" },
                { label: "Categories", value: modules.totalCategories || 0, href: "/admin/manage-categories", icon: Layers, color: "text-teal-600 bg-teal-50 dark:bg-teal-950/40" },
                { label: "Accounts", value: modules.accountsCount || 0, href: "/admin/accounts", icon: Wallet, color: "text-blue-600 bg-blue-50 dark:bg-blue-950/40" },
                { label: "Loans & Dues", value: "AP/AR", href: "/admin/loans", icon: CreditCard, color: "text-amber-600 bg-amber-50 dark:bg-amber-950/40" },
                { label: "Payable", value: "AP", href: "/admin/ledger/payable", icon: CreditCard, color: "text-red-600 bg-red-50 dark:bg-red-950/40" },
                { label: "Payments", value: "Logs", href: "/admin/manage-payments", icon: Receipt, color: "text-green-600 bg-green-50 dark:bg-green-950/40" },
                { label: "Chalans", value: "Docs", href: "/admin/chalans", icon: Truck, color: "text-orange-600 bg-orange-50 dark:bg-orange-950/40" },
                { label: "Marketing", value: "Pixels", href: "/admin/marketing", icon: Megaphone, color: "text-pink-600 bg-pink-50 dark:bg-pink-950/40" },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <Link
                    key={m.href}
                    href={m.href}
                    className="group rounded-xl border border-border bg-card hover:border-primary/40 hover:shadow-sm p-3.5 flex items-center justify-between gap-2 transition-all"
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-muted-foreground block truncate">
                        {m.label}
                      </span>
                      <span className="text-lg font-extrabold text-foreground">{m.value}</span>
                    </div>
                    <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${m.color}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
