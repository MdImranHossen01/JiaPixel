import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import Bill from "@/models/Bill";
import Expense from "@/models/Expense";
import LedgerAccount from "@/models/LedgerAccount";
import LedgerTransaction from "@/models/LedgerTransaction";
import Asset from "@/models/Asset";
import CustomOrder from "@/models/CustomOrder";
import Order from "@/models/Order";
import LandingRequest from "@/models/LandingRequest";
import Client from "@/models/Client";
import Service from "@/models/Service";
import Project from "@/models/Project";
import Portfolio from "@/models/Portfolios";
import Blog from "@/models/Blog";
import Category from "@/models/Category";
import User from "@/models/User";
import { ensureDefaultLedgerAccounts } from "@/lib/ledger-utils";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    await dbConnect();
    await ensureDefaultLedgerAccounts();

    const { searchParams } = new URL(req.url);
    const range = searchParams.get("range") || "30d";

    const now = new Date();
    const endDate = new Date(now);
    endDate.setHours(23, 59, 59, 999);

    let days = 30;
    if (range === "7d") days = 7;
    else if (range === "90d") days = 90;
    else if (range === "1y") days = 365;

    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - (days - 1));
    startDate.setHours(0, 0, 0, 0);

    const prevEndDate = new Date(startDate.getTime() - 1);
    const prevStartDate = new Date(prevEndDate);
    prevStartDate.setDate(prevStartDate.getDate() - (days - 1));
    prevStartDate.setHours(0, 0, 0, 0);

    const sixMonthsStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const twelveMonthsStart = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    const sevenDaysStart = new Date(now);
    sevenDaysStart.setDate(sevenDaysStart.getDate() - 6);
    sevenDaysStart.setHours(0, 0, 0, 0);

    const [
      periodExpensesAgg,
      prevPeriodExpensesAgg,
      periodBillsAgg,
      allBillsSummary,
      accounts,
      twelveMonthCashflowAgg,
      preTwelveMonthCashflowAgg,
      dailyRangeAgg,
      sevenDayBillsAgg,
      topExpenseCategoriesAgg,
      allAssets,
      counts,
    ] = await Promise.all([
      // 1. Current period income & expense from Expense collection
      Expense.aggregate([
        { $match: { date: { $gte: startDate, $lte: endDate } } },
        {
          $group: {
            _id: "$type",
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]).catch(() => []),

      // 2. Previous period income & expense for comparison %
      Expense.aggregate([
        { $match: { date: { $gte: prevStartDate, $lte: prevEndDate } } },
        {
          $group: {
            _id: "$type",
            total: { $sum: "$amount" },
          },
        },
      ]).catch(() => []),

      // 3. Period bills total
      Bill.aggregate([
        {
          $match: {
            documentType: { $ne: "chalan" },
            date: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $group: {
            _id: null,
            totalBilled: { $sum: "$total" },
            totalCollected: { $sum: "$cashIn" },
            count: { $sum: 1 },
          },
        },
      ]).catch(() => []),

      // 4. Overall bills status & receivable
      Bill.aggregate([
        { $match: { documentType: { $ne: "chalan" } } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            totalAmount: { $sum: "$total" },
            totalDue: { $sum: "$currentBillDue" },
          },
        },
      ]).catch(() => []),

      // 5. All Ledger Accounts
      LedgerAccount.find().sort({ isSystem: -1, createdAt: 1 }).lean(),

      // 6. 12-month Income vs Expense compare & performance trends
      Expense.aggregate([
        { $match: { date: { $gte: twelveMonthsStart, $lte: endDate } } },
        {
          $group: {
            _id: {
              month: { $dateToString: { format: "%Y-%m", date: "$date" } },
              type: "$type",
            },
            total: { $sum: "$amount" },
          },
        },
      ]).catch(() => []),

      // 6b. Pre-12-month net cashflow for opening balance anchor
      Expense.aggregate([
        { $match: { date: { $lt: twelveMonthsStart } } },
        {
          $group: {
            _id: "$type",
            total: { $sum: "$amount" },
          },
        },
      ]).catch(() => []),

      // 7. Daily Income & Expense trend in selected range
      Expense.aggregate([
        { $match: { date: { $gte: startDate, $lte: endDate } } },
        {
          $group: {
            _id: {
              date: { $dateToString: { format: "%Y-%m-%d", date: "$date" } },
              type: "$type",
            },
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]).catch(() => []),

      // 8. Last 7 days bills count & billed amount
      Bill.aggregate([
        {
          $match: {
            documentType: { $ne: "chalan" },
            date: { $gte: sevenDaysStart, $lte: endDate },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$date" } },
            billed: { $sum: "$total" },
            count: { $sum: 1 },
          },
        },
      ]).catch(() => []),

      // 9. Top Expense Categories in selected range
      Expense.aggregate([
        { $match: { type: "expense", date: { $gte: startDate, $lte: endDate } } },
        {
          $group: {
            _id: "$category",
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
        { $sort: { total: -1 } },
        { $limit: 7 },
      ]).catch(() => []),

      // 9b. Assets for 12-month asset curve
      Asset.find({}).select("buyingPrice buyingDate").lean().catch(() => []),

      // 10. Platform counts across all modules
      Promise.all([
        Category.countDocuments({}).catch(() => 0),
        Service.countDocuments({}).catch(() => 0),
        Project.countDocuments({}).catch(() => 0),
        Portfolio.countDocuments({}).catch(() => 0),
        Blog.countDocuments({}).catch(() => 0),
        Client.countDocuments({}).catch(() => 0),
        User.countDocuments({}).catch(() => 0),
        CustomOrder.countDocuments({}).catch(() => 0),
        Order.countDocuments({}).catch(() => 0),
        LandingRequest.countDocuments({}).catch(() => 0),
      ]),
    ]);

    // KPI math
    const periodIncome =
      (periodExpensesAgg as any[]).find((x) => x._id === "income")?.total || 0;
    const periodExpense =
      (periodExpensesAgg as any[]).find((x) => x._id === "expense")?.total || 0;
    const prevIncome =
      (prevPeriodExpensesAgg as any[]).find((x) => x._id === "income")?.total || 0;
    const prevExpense =
      (prevPeriodExpensesAgg as any[]).find((x) => x._id === "expense")?.total || 0;

    const calcPct = (curr: number, prev: number) => {
      if (prev <= 0) return curr > 0 ? 100 : 0;
      return Math.round(((curr - prev) / prev) * 100);
    };

    const netCashflow = periodIncome - periodExpense;
    const profitMargin =
      periodIncome > 0 ? Math.round((netCashflow / periodIncome) * 100) : 0;

    // Account balances
    const bankBalance = accounts
      .filter((a: any) => a.category === "Bank")
      .reduce((s: number, a: any) => s + Number(a.currentBalance || 0), 0);
    const cashBalance = accounts
      .filter((a: any) => a.category === "Cash")
      .reduce((s: number, a: any) => s + Number(a.currentBalance || 0), 0);
    const mfsBalance = accounts
      .filter((a: any) => a.category === "MFS")
      .reduce((s: number, a: any) => s + Number(a.currentBalance || 0), 0);
    const liquidBalance = bankBalance + cashBalance + mfsBalance;

    const arAccount = accounts.find((a: any) => a.code === "AR");
    const apAccount = accounts.find((a: any) => a.code === "AP");

    // Fetch monthly AR & AP ledger deltas for last 12 months
    const arApAccountIds = [arAccount?._id, apAccount?._id].filter(Boolean);
    const arApMonthlyAgg =
      arApAccountIds.length > 0
        ? await LedgerTransaction.aggregate([
            {
              $match: {
                account: { $in: arApAccountIds },
                date: { $gte: twelveMonthsStart, $lte: endDate },
              },
            },
            {
              $group: {
                _id: {
                  account: "$account",
                  month: { $dateToString: { format: "%Y-%m", date: "$date" } },
                },
                debit: { $sum: { $cond: [{ $eq: ["$type", "debit"] }, "$amount", 0] } },
                credit: { $sum: { $cond: [{ $eq: ["$type", "credit"] }, "$amount", 0] } },
              },
            },
          ]).catch(() => [])
        : [];

    // Bills summary
    const dueBillsRow = (allBillsSummary as any[]).find((b) => b._id === "Due");
    const paidBillsRow = (allBillsSummary as any[]).find((b) => b._id === "Paid");
    const totalReceivable = Number(dueBillsRow?.totalDue || 0);
    const dueBillsCount = Number(dueBillsRow?.count || 0);
    const paidBillsCount = Number(paidBillsRow?.count || 0);

    // Build Last 12 Months Performance Trends (Income, Expense, Closing Balance, AR, AP, Assets)
    const months12: Array<{
      month: string;
      label: string;
      monthEnd: Date;
      income: number;
      expense: number;
      net: number;
      closingBalance: number;
      ar: number;
      ap: number;
      assets: number;
    }> = [];

    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = `${d.toLocaleString("en-US", { month: "short" })} ${String(d.getFullYear()).slice(-2)}`;
      const monthEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
      months12.push({
        month: key,
        label,
        monthEnd,
        income: 0,
        expense: 0,
        net: 0,
        closingBalance: 0,
        ar: 0,
        ap: 0,
        assets: 0,
      });
    }

    const month12Map = new Map(months12.map((m) => [m.month, m]));
    (twelveMonthCashflowAgg as any[]).forEach((row) => {
      const entry = month12Map.get(row._id?.month);
      if (entry) {
        if (row._id?.type === "income") entry.income += Number(row.total || 0);
        else if (row._id?.type === "expense") entry.expense += Number(row.total || 0);
        entry.net = entry.income - entry.expense;
      }
    });

    // Anchor Closing Balance backwards from live liquidBalance so the latest month matches All Accounts exactly
    let runningLiquid = liquidBalance;
    for (let i = months12.length - 1; i >= 0; i--) {
      months12[i].closingBalance = Math.round(runningLiquid);
      runningLiquid -= months12[i].net;
    }

    // Anchor AR & AP backwards from live balances
    const arDeltaByMonth = new Map<string, number>();
    const apDeltaByMonth = new Map<string, number>();
    (arApMonthlyAgg as any[]).forEach((row) => {
      const accIdStr = String(row._id?.account || "");
      const mKey = row._id?.month;
      if (arAccount && accIdStr === String(arAccount._id)) {
        // AR is asset: debit increases, credit decreases
        arDeltaByMonth.set(mKey, Number(row.debit || 0) - Number(row.credit || 0));
      } else if (apAccount && accIdStr === String(apAccount._id)) {
        // AP is liability: credit increases, debit decreases
        apDeltaByMonth.set(mKey, Number(row.credit || 0) - Number(row.debit || 0));
      }
    });

    let runningAr = totalReceivable > 0 ? totalReceivable : Number(arAccount?.currentBalance || 0);
    let runningAp = Number(apAccount?.currentBalance || 0);
    for (let i = months12.length - 1; i >= 0; i--) {
      const mKey = months12[i].month;
      months12[i].ar = Math.max(0, Math.round(runningAr));
      months12[i].ap = Math.max(0, Math.round(runningAp));
      runningAr -= arDeltaByMonth.get(mKey) || 0;
      runningAp -= apDeltaByMonth.get(mKey) || 0;
    }

    // Total Assets at each month-end = Fixed/Registered Assets acquired up to monthEnd + max(0, closingBalance) + AR
    for (const m of months12) {
      const fixedAssetsVal = (allAssets as any[]).reduce((s, a) => {
        const bDate = a.buyingDate ? new Date(a.buyingDate) : new Date(0);
        return bDate <= m.monthEnd ? s + Number(a.buyingPrice || 0) : s;
      }, 0);
      m.assets = Math.round(fixedAssetsVal + Math.max(0, m.closingBalance) + m.ar);
    }

    const monthlyPerformance12 = months12.map(({ monthEnd: _me, ...rest }) => rest);
    const monthlyCompare = monthlyPerformance12.slice(-6).map((m) => ({
      month: m.month,
      label: m.label.split(" ")[0],
      income: m.income,
      expense: m.expense,
      net: m.net,
    }));

    // Daily Trend Chart Data
    const dailyMap = new Map<string, { date: string; label: string; income: number; expense: number; net: number; bills: number; billedAmount: number }>();
    const plotDays = Math.min(days, 30);
    for (let i = plotDays - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = `${String(d.getDate()).padStart(2, "0")} ${d.toLocaleString("en-US", { month: "short" })}`;
      dailyMap.set(key, { date: key, label, income: 0, expense: 0, net: 0, bills: 0, billedAmount: 0 });
    }
    (dailyRangeAgg as any[]).forEach((row) => {
      const entry = dailyMap.get(row._id?.date);
      if (entry) {
        if (row._id?.type === "income") entry.income += Number(row.total || 0);
        else if (row._id?.type === "expense") entry.expense += Number(row.total || 0);
        entry.net = entry.income - entry.expense;
      }
    });
    (sevenDayBillsAgg as any[]).forEach((row) => {
      const entry = dailyMap.get(row._id);
      if (entry) {
        entry.bills = Number(row.count || 0);
        entry.billedAmount = Number(row.billed || 0);
      }
    });
    const dailyTrend = Array.from(dailyMap.values());
    const last7Days = dailyTrend.slice(-7);

    // Account distribution pie data
    const accountDistribution = [
      { name: "Bank Accounts", value: Math.max(0, bankBalance) },
      { name: "Cash in Hand", value: Math.max(0, cashBalance) },
      { name: "MFS Wallets", value: Math.max(0, mfsBalance) },
      { name: "Receivable", value: Math.max(0, totalReceivable) },
    ].filter((d) => d.value > 0);

    // Top expense categories
    const topExpenseCategories = (topExpenseCategoriesAgg as any[]).map((c) => ({
      name: c._id || "Others",
      amount: Number(c.total || 0),
      count: Number(c.count || 0),
    }));

    // Bills status pie data
    const billStatusDistribution = (allBillsSummary as any[])
      .filter((b) => b._id)
      .map((b) => ({
        name: String(b._id),
        value: Number(b.count || 0),
        amount: Number(b.totalAmount || 0),
      }));

    const [
      totalCategories,
      totalServices,
      totalProjects,
      totalPortfolios,
      totalBlogs,
      totalClients,
      totalUsers,
      totalCustomOrders,
      totalOrders,
      totalLandingRequests,
    ] = counts;

    return NextResponse.json({
      success: true,
      range,
      kpis: {
        periodIncome,
        periodExpense,
        netCashflow,
        profitMargin,
        incomeChangePct: calcPct(periodIncome, prevIncome),
        expenseChangePct: calcPct(periodExpense, prevExpense),
        periodBilled: Number((periodBillsAgg as any[])[0]?.totalBilled || 0),
        periodBillsCount: Number((periodBillsAgg as any[])[0]?.count || 0),
        liquidBalance,
        bankBalance,
        cashBalance,
        mfsBalance,
        totalReceivable,
        dueBillsCount,
        paidBillsCount,
        totalActiveOrders: totalCustomOrders + totalOrders + totalLandingRequests,
        totalCustomOrders,
        totalOrders,
        totalLandingRequests,
      },
      modules: {
        totalCategories,
        totalServices,
        totalProjects,
        totalPortfolios,
        totalBlogs,
        totalClients,
        totalUsers,
        accountsCount: accounts.length,
      },
      charts: {
        monthlyPerformance12,
        monthlyCompare,
        dailyTrend,
        last7Days,
        accountDistribution,
        topExpenseCategories,
        billStatusDistribution,
      },
    });
  } catch (error: any) {
    console.error("[JiaPixel Dashboard Stats Error]:", error);
    return NextResponse.json(
      { success: false, message: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
