"use client";

import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  LabelList,
} from "recharts";
import { TrendingUp, TrendingDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const LINE_PALETTE = [
  "#10b981",
  "#6366f1",
  "#f43f5e",
  "#f59e0b",
  "#0ea5e9",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
  "#84cc16",
];

const fmt = (n: number) => `৳${Math.round(Number(n || 0)).toLocaleString("en-IN")}`;
const fmtShort = (v: number) => {
  const n = Number(v || 0);
  if (n === 0) return "";
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return String(Math.round(n));
};

interface CategorySeriesSide {
  categories: Array<{ name: string; total: number }>;
  data: Array<Record<string, any>>;
}

interface CategoryTrendLineSectionProps {
  type: "income" | "expense";
  title: string;
  series?: {
    days30?: { income?: CategorySeriesSide; expense?: CategorySeriesSide };
    months12?: { income?: CategorySeriesSide; expense?: CategorySeriesSide };
    years12?: { income?: CategorySeriesSide; expense?: CategorySeriesSide };
  };
}

export default function CategoryTrendLineSection({
  type,
  title,
  series,
}: CategoryTrendLineSectionProps) {
  const [period, setPeriod] = useState<"days30" | "months12" | "years12">("months12");
  const [selectedCategory, setSelectedCategory] = useState<string>("__ALL__");

  const sideData: CategorySeriesSide = useMemo(() => {
    const bucket = series?.[period]?.[type];
    return bucket || { categories: [], data: [] };
  }, [series, period, type]);

  const categories = sideData.categories || [];
  const data = sideData.data || [];

  // Reset to "__ALL__" if selected category doesn't exist in newly switched period
  const effectiveCategory =
    selectedCategory === "__ALL__" || categories.some((c) => c.name === selectedCategory)
      ? selectedCategory
      : "__ALL__";

  const isMultiLine = effectiveCategory === "__ALL__";
  const topMultiCategories = categories.slice(0, 6);

  const periodTitle =
    period === "days30"
      ? "Last 30 Days"
      : period === "years12"
      ? "Last 12 Years"
      : "Last 12 Months";
  const periodShort = period === "days30" ? "30D" : period === "years12" ? "12Y" : "12M";

  const accentColor = type === "income" ? "#10b981" : "#f43f5e";

  // Single-category stats (for Top / Average / Low + smart hover)
  const singleStats = useMemo(() => {
    if (isMultiLine || data.length === 0) {
      return { avg: 0, max: 0, min: 0, total: 0, topLabel: "", lowLabel: "" };
    }
    const vals = data.map((row) => Number(row[effectiveCategory] || 0));
    const total = vals.reduce((s, v) => s + v, 0);
    const avg = vals.length > 0 ? total / vals.length : 0;
    const max = Math.max(...vals);
    const min = Math.min(...vals);
    const topRow = data.find((r) => Number(r[effectiveCategory] || 0) === max);
    const lowRow = data.find((r) => Number(r[effectiveCategory] || 0) === min);
    return {
      avg,
      max,
      min,
      total,
      topLabel: topRow?.label || "",
      lowLabel: lowRow?.label || "",
    };
  }, [isMultiLine, data, effectiveCategory]);

  // Multi-line overall total across top categories
  const grandTotal = useMemo(
    () => categories.reduce((s, c) => s + Number(c.total || 0), 0),
    [categories]
  );

  const periodButtons: Array<{ key: "days30" | "months12" | "years12"; label: string }> = [
    { key: "days30", label: "30 Days" },
    { key: "months12", label: "12 Months" },
    { key: "years12", label: "12 Years" },
  ];

  const renderSingleTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;
    const val = Number(payload[0]?.value ?? 0);
    const { avg, max, min } = singleStats;
    const isTop = max > min && val === max;
    const isLow = max > min && val === min;
    const diff = val - avg;
    const pct = avg !== 0 ? Math.round((Math.abs(diff) / Math.abs(avg)) * 100) : val > 0 ? 100 : 0;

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
          <span className="text-muted-foreground font-medium">{effectiveCategory}</span>
          <span className="font-extrabold text-sm" style={{ color: accentColor }}>
            {fmt(val)}
          </span>
        </div>
        <div className="pt-1 border-t border-border/60">
          {diff > 0.5 ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 text-[10px] font-bold">
              ↑ Higher than Average (+{pct}%)
            </span>
          ) : diff < -0.5 ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 px-2 py-0.5 text-[10px] font-bold">
              ↓ Below Average (-{pct}%)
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
      <CardHeader className="border-b border-border p-4 md:px-5 md:py-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <CardTitle className="text-base sm:text-lg font-bold flex items-center gap-2">
              {type === "income" ? (
                <TrendingUp className="h-5 w-5 text-emerald-600 shrink-0" />
              ) : (
                <TrendingDown className="h-5 w-5 text-rose-600 shrink-0" />
              )}
              <span>
                {title} ({periodTitle})
              </span>
            </CardTitle>

            <div className="inline-flex items-center gap-1 rounded-lg bg-muted/60 p-1 border border-border/60">
              {periodButtons.map((btn) => {
                const active = period === btn.key;
                return (
                  <button
                    key={btn.key}
                    type="button"
                    onClick={() => setPeriod(btn.key)}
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

          {/* Category Selector Dropdown + Total Badge */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={effectiveCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-semibold text-foreground min-w-[200px]"
            >
              <option value="__ALL__">
                All Top Categories (Multi-Line) — {fmt(grandTotal)}
              </option>
              {categories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} — {fmt(c.total)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Clickable Top Category Pills for Instant 1-Click Switching */}
        {categories.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory("__ALL__")}
              className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                isMultiLine
                  ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                  : "bg-background text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              All Top ({Math.min(categories.length, 6)})
            </button>
            {categories.slice(0, 10).map((cat, idx) => {
              const active = effectiveCategory === cat.name;
              const color = LINE_PALETTE[idx % LINE_PALETTE.length];
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => setSelectedCategory(cat.name)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                    active
                      ? "bg-muted text-foreground border-foreground/40 shadow-2xs"
                      : "bg-background text-muted-foreground border-border hover:text-foreground"
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <span>{cat.name}</span>
                  <span className="font-extrabold text-foreground">{fmt(cat.total)}</span>
                </button>
              );
            })}
          </div>
        )}
      </CardHeader>

      <CardContent className="p-4 md:p-6 space-y-4">
        {categories.length === 0 ? (
          <div className="h-[260px] flex items-center justify-center text-xs text-muted-foreground">
            No {type} category records found for {periodTitle.toLowerCase()}.
          </div>
        ) : (
          <>
            <div className="h-[290px] md:h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 22, right: 16, left: 4, bottom: 4 }}>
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

                  {isMultiLine ? (
                    <Tooltip
                      formatter={(val: any, name: any) => [fmt(Number(val)), String(name)]}
                      contentStyle={{ borderRadius: "12px", fontSize: "12px" }}
                    />
                  ) : (
                    <Tooltip content={renderSingleTooltip} />
                  )}

                  {isMultiLine && <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />}

                  {!isMultiLine && (
                    <ReferenceLine
                      y={singleStats.avg}
                      label={{
                        value: `Avg: ${fmt(singleStats.avg)}`,
                        position: "insideTopRight",
                        fill: "#64748b",
                        fontSize: 11,
                      }}
                      stroke="#64748b"
                      strokeDasharray="4 4"
                      strokeOpacity={0.65}
                    />
                  )}

                  {isMultiLine
                    ? topMultiCategories.map((cat, idx) => (
                        <Line
                          key={cat.name}
                          type="monotone"
                          dataKey={cat.name}
                          name={cat.name}
                          stroke={LINE_PALETTE[idx % LINE_PALETTE.length]}
                          strokeWidth={2.5}
                          dot={
                            period !== "days30"
                              ? { r: 3.5, fill: LINE_PALETTE[idx % LINE_PALETTE.length] }
                              : false
                          }
                          activeDot={{ r: 5.5 }}
                          isAnimationActive={false}
                        />
                      ))
                    : (
                        <Line
                          key={effectiveCategory}
                          type="natural"
                          dataKey={effectiveCategory}
                          name={effectiveCategory}
                          stroke={accentColor}
                          strokeWidth={2.5}
                          dot={{ r: 3.5, fill: accentColor }}
                          activeDot={{ r: 6 }}
                          isAnimationActive={false}
                        >
                          {period !== "days30" && (
                            <LabelList
                              dataKey={effectiveCategory}
                              position="top"
                              offset={10}
                              formatter={(v: any) => fmtShort(Number(v))}
                              style={{ fontSize: 10, fontWeight: 700, fill: accentColor }}
                            />
                          )}
                        </Line>
                      )}
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Bottom Summary Strip (Top / Average / Low for Single Category, or Top 3 Categories for Multi-Line) */}
            {!isMultiLine ? (
              <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-border/70">
                <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/25 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Top
                    </p>
                    <p className="text-sm sm:text-base font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                      {fmt(singleStats.max)}
                    </p>
                  </div>
                  {singleStats.topLabel && (
                    <span className="text-[10px] font-semibold text-emerald-700/80 dark:text-emerald-400/80 bg-emerald-500/10 px-2 py-0.5 rounded-full w-fit">
                      {singleStats.topLabel}
                    </span>
                  )}
                </div>

                <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/25 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                      Average
                    </p>
                    <p className="text-sm sm:text-base font-extrabold text-indigo-700 dark:text-indigo-300 mt-0.5">
                      {fmt(singleStats.avg)}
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
                      {fmt(singleStats.min)}
                    </p>
                  </div>
                  {singleStats.lowLabel && (
                    <span className="text-[10px] font-semibold text-rose-700/80 dark:text-rose-400/80 bg-rose-500/10 px-2 py-0.5 rounded-full w-fit">
                      {singleStats.lowLabel}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-border/70">
                {categories.slice(0, 3).map((cat, idx) => (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className="text-left rounded-xl border border-border bg-muted/25 hover:bg-muted/50 px-3 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        #{idx + 1} {type === "income" ? "Income Source" : "Expense Category"}
                      </p>
                      <p className="text-sm font-extrabold text-foreground truncate mt-0.5">
                        {cat.name}
                      </p>
                    </div>
                    <span
                      className="text-sm font-extrabold shrink-0"
                      style={{ color: LINE_PALETTE[idx % LINE_PALETTE.length] }}
                    >
                      {fmt(cat.total)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
