import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import Bill from "@/models/Bill";
import Expense from "@/models/Expense";
import Cashflow from "@/models/Cashflow";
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

    const thirtyDaysStart = new Date(now);
    thirtyDaysStart.setDate(thirtyDaysStart.getDate() - 29);
    thirtyDaysStart.setHours(0, 0, 0, 0);
    const twelveMonthsStart = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    const twelveYearsStart = new Date(now.getFullYear() - 11, 0, 1);
    const sevenDaysStart = new Date(now);
    sevenDaysStart.setDate(sevenDaysStart.getDate() - 6);
    sevenDaysStart.setHours(0, 0, 0, 0);

    // Zero-double-count filters:
    // - Cashflow is the single source of truth for historical + live Cash In / Cash Out (Cost & Income are mirrors of Cashflow).
    // - Standalone Expense records (e.g. Bill payments BILL-PAY-*, direct entries) do NOT have CF-/COST-/INC- prefixes.
    const nonSyncedExpenseMatch = {
      $or: [
        { reference: { $exists: false } },
        { reference: null },
        { reference: { $not: /^(CF-|COST-|INC-)/ } },
      ],
    };

    const aggregatePeriodCashflow = async (from: Date, to: Date) => {
      const [cf, exp] = await Promise.all([
        Cashflow.aggregate([
          { $match: { date: { $gte: from, $lte: to } } },
          { $group: { _id: "$type", total: { $sum: "$amount" } } },
        ]).catch(() => []),
        Expense.aggregate([
          { $match: { ...nonSyncedExpenseMatch, date: { $gte: from, $lte: to } } },
          { $group: { _id: "$type", total: { $sum: "$amount" } } },
        ]).catch(() => []),
      ]);

      const income =
        Number((cf as any[]).find((x) => x._id === "IN")?.total || 0) +
        Number((exp as any[]).find((x) => x._id === "income")?.total || 0);
      const expense =
        Number((cf as any[]).find((x) => x._id === "OUT")?.total || 0) +
        Number((exp as any[]).find((x) => x._id === "expense")?.total || 0);

      return { income, expense };
    };

    const [
      periodTotals,
      prevPeriodTotals,
      periodBillsAgg,
      allBillsSummary,
      accounts,
      twelveMonthCfAgg,
      twelveMonthExpAgg,
      twelveMonthBillsAgg,
      dailyCfAgg,
      dailyExpAgg,
      sevenDayBillsAgg,
      topCatCfAgg,
      topCatExpAgg,
      topIncCfAgg,
      topIncExpAgg,
      allAssets,
      counts,
    ] = await Promise.all([
      // 1. Current period income & expense (Cashflow + non-synced Expense)
      aggregatePeriodCashflow(startDate, endDate),

      // 2. Previous period income & expense for comparison %
      aggregatePeriodCashflow(prevStartDate, prevEndDate),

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

      // 6a. 12-month Cashflow (historical + live)
      Cashflow.aggregate([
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

      // 6b. 12-month non-synced Expense (Bill payments & direct entries)
      Expense.aggregate([
        { $match: { ...nonSyncedExpenseMatch, date: { $gte: twelveMonthsStart, $lte: endDate } } },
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

      // 6c. 12-month Bills monthly due for historical AR fallback
      Bill.aggregate([
        {
          $match: {
            documentType: { $ne: "chalan" },
            date: { $gte: twelveMonthsStart, $lte: endDate },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$date" } },
            totalDue: { $sum: { $max: [0, "$currentBillDue"] } },
          },
        },
      ]).catch(() => []),

      // 7a-b. Daily Cashflow / non-synced Expense in selected range
      Cashflow.aggregate([
        { $match: { date: { $gte: startDate, $lte: endDate } } },
        {
          $group: {
            _id: {
              date: { $dateToString: { format: "%Y-%m-%d", date: "$date" } },
              type: "$type",
            },
            total: { $sum: "$amount" },
          },
        },
      ]).catch(() => []),

      Expense.aggregate([
        { $match: { ...nonSyncedExpenseMatch, date: { $gte: startDate, $lte: endDate } } },
        {
          $group: {
            _id: {
              date: { $dateToString: { format: "%Y-%m-%d", date: "$date" } },
              type: "$type",
            },
            total: { $sum: "$amount" },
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

      // 9a-b. Top Expense Categories in selected range (Cashflow OUT + non-synced Expense)
      Cashflow.aggregate([
        { $match: { type: "OUT", date: { $gte: startDate, $lte: endDate } } },
        {
          $group: {
            _id: { $ifNull: ["$category", "Others"] },
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]).catch(() => []),

      Expense.aggregate([
        { $match: { ...nonSyncedExpenseMatch, type: "expense", date: { $gte: startDate, $lte: endDate } } },
        {
          $group: {
            _id: { $ifNull: ["$category", "Others"] },
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]).catch(() => []),

      // 9c. Top Income Categories in selected range (Cashflow IN + non-synced Expense income)
      Cashflow.aggregate([
        { $match: { type: "IN", date: { $gte: startDate, $lte: endDate } } },
        {
          $group: {
            _id: { $ifNull: ["$category", "Others"] },
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]).catch(() => []),

      Expense.aggregate([
        { $match: { ...nonSyncedExpenseMatch, type: "income", date: { $gte: startDate, $lte: endDate } } },
        {
          $group: {
            _id: { $ifNull: ["$category", "Others"] },
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]).catch(() => []),

      // 9d. Assets for 12-month asset curve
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
    const periodIncome = periodTotals.income;
    const periodExpense = periodTotals.expense;
    const prevIncome = prevPeriodTotals.income;
    const prevExpense = prevPeriodTotals.expense;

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
    const liquidAccountIds = accounts
      .filter((a: any) => ["Bank", "Cash", "MFS"].includes(a.category))
      .map((a: any) => a._id);
    const loanCashRefRegex = /^(AP-LOAN-|AR-LOAN-|AP-SEED-|AR-SEED-)/;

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

    // Bills summary & unified Total Receivable (includes both Client Due Bills and Personal AR entries)
    const dueBillsRow = (allBillsSummary as any[]).find((b) => b._id === "Due");
    const paidBillsRow = (allBillsSummary as any[]).find((b) => b._id === "Paid");
    const billsReceivable = Number(dueBillsRow?.totalDue || 0);
    const ledgerArBalance = Number(arAccount?.currentBalance || 0);
    const totalReceivable = ledgerArBalance > 0 ? ledgerArBalance : billsReceivable;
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
    (twelveMonthCfAgg as any[]).forEach((row) => {
      const entry = month12Map.get(row._id?.month);
      if (entry) {
        if (row._id?.type === "IN") entry.income += Number(row.total || 0);
        else if (row._id?.type === "OUT") entry.expense += Number(row.total || 0);
        entry.net = entry.income - entry.expense;
      }
    });
    (twelveMonthExpAgg as any[]).forEach((row) => {
      const entry = month12Map.get(row._id?.month);
      if (entry) {
        if (row._id?.type === "income") entry.income += Number(row.total || 0);
        else if (row._id?.type === "expense") entry.expense += Number(row.total || 0);
        entry.net = entry.income - entry.expense;
      }
    });

    // Compute forward cumulative Closing Balance (Cashflow + non-synced Expense + Loan liquid account movements)
    const [pre12CfAgg, pre12ExpAgg, pre12LoanCashAgg, month12LoanCashAgg] = await Promise.all([
      Cashflow.aggregate([
        { $match: { date: { $lt: twelveMonthsStart } } },
        { $group: { _id: "$type", total: { $sum: "$amount" } } },
      ]).catch(() => []),
      Expense.aggregate([
        { $match: { ...nonSyncedExpenseMatch, date: { $lt: twelveMonthsStart } } },
        { $group: { _id: "$type", total: { $sum: "$amount" } } },
      ]).catch(() => []),
      liquidAccountIds.length > 0
        ? LedgerTransaction.aggregate([
            {
              $match: {
                account: { $in: liquidAccountIds },
                reference: { $regex: loanCashRefRegex },
                date: { $lt: twelveMonthsStart },
              },
            },
            {
              $group: {
                _id: null,
                debit: { $sum: { $cond: [{ $eq: ["$type", "debit"] }, "$amount", 0] } },
                credit: { $sum: { $cond: [{ $eq: ["$type", "credit"] }, "$amount", 0] } },
              },
            },
          ]).catch(() => [])
        : Promise.resolve([]),
      liquidAccountIds.length > 0
        ? LedgerTransaction.aggregate([
            {
              $match: {
                account: { $in: liquidAccountIds },
                reference: { $regex: loanCashRefRegex },
                date: { $gte: twelveMonthsStart, $lte: endDate },
              },
            },
            {
              $group: {
                _id: { $dateToString: { format: "%Y-%m", date: "$date" } },
                debit: { $sum: { $cond: [{ $eq: ["$type", "debit"] }, "$amount", 0] } },
                credit: { $sum: { $cond: [{ $eq: ["$type", "credit"] }, "$amount", 0] } },
              },
            },
          ]).catch(() => [])
        : Promise.resolve([]),
    ]);

    const loanCashByMonth12 = new Map<string, number>();
    (month12LoanCashAgg as any[]).forEach((row) => {
      if (row._id) loanCashByMonth12.set(row._id, Number(row.debit || 0) - Number(row.credit || 0));
    });

    let runningClosing =
      (Number((pre12CfAgg as any[]).find((x) => x._id === "IN")?.total || 0) -
        Number((pre12CfAgg as any[]).find((x) => x._id === "OUT")?.total || 0)) +
      (Number((pre12ExpAgg as any[]).find((x) => x._id === "income")?.total || 0) -
        Number((pre12ExpAgg as any[]).find((x) => x._id === "expense")?.total || 0)) +
      (Number((pre12LoanCashAgg as any[])[0]?.debit || 0) -
        Number((pre12LoanCashAgg as any[])[0]?.credit || 0));

    for (let i = 0; i < months12.length; i++) {
      runningClosing += months12[i].net + (loanCashByMonth12.get(months12[i].month) || 0);
      months12[i].closingBalance = Math.round(runningClosing);
    }

    // Anchor AR & AP backwards from live balances (LedgerTransaction deltas + historical Bill dues fallback)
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

    const billDueByMonth = new Map<string, number>();
    (twelveMonthBillsAgg as any[]).forEach((row) => {
      if (row._id) billDueByMonth.set(row._id, Number(row.totalDue || 0));
    });

    let runningAr = totalReceivable > 0 ? totalReceivable : Number(arAccount?.currentBalance || 0);
    let runningAp = Number(apAccount?.currentBalance || 0);
    for (let i = months12.length - 1; i >= 0; i--) {
      const mKey = months12[i].month;
      months12[i].ar = Math.max(0, Math.round(runningAr));
      months12[i].ap = Math.max(0, Math.round(runningAp));
      const arDelta = arDeltaByMonth.has(mKey)
        ? arDeltaByMonth.get(mKey)!
        : billDueByMonth.get(mKey) || 0;
      runningAr -= arDelta;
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

    // Reusable helper to compute a full Performance Trends series (30 Days / 12 Months / 12 Years)
    const buildPerformanceSeries = async (
      from: Date,
      dateFormat: "%Y-%m-%d" | "%Y-%m" | "%Y",
      buckets: Array<{ key: string; label: string; periodEnd: Date }>
    ) => {
      const [preCfAgg, preExpAgg, preLoanCashAgg, loanCashAgg, cfAgg, expAgg, billsAgg, arApAgg] = await Promise.all([
        Cashflow.aggregate([
          { $match: { date: { $lt: from } } },
          { $group: { _id: "$type", total: { $sum: "$amount" } } },
        ]).catch(() => []),
        Expense.aggregate([
          { $match: { ...nonSyncedExpenseMatch, date: { $lt: from } } },
          { $group: { _id: "$type", total: { $sum: "$amount" } } },
        ]).catch(() => []),
        liquidAccountIds.length > 0
          ? LedgerTransaction.aggregate([
              {
                $match: {
                  account: { $in: liquidAccountIds },
                  reference: { $regex: loanCashRefRegex },
                  date: { $lt: from },
                },
              },
              {
                $group: {
                  _id: null,
                  debit: { $sum: { $cond: [{ $eq: ["$type", "debit"] }, "$amount", 0] } },
                  credit: { $sum: { $cond: [{ $eq: ["$type", "credit"] }, "$amount", 0] } },
                },
              },
            ]).catch(() => [])
          : Promise.resolve([]),
        liquidAccountIds.length > 0
          ? LedgerTransaction.aggregate([
              {
                $match: {
                  account: { $in: liquidAccountIds },
                  reference: { $regex: loanCashRefRegex },
                  date: { $gte: from, $lte: endDate },
                },
              },
              {
                $group: {
                  _id: { $dateToString: { format: dateFormat, date: "$date" } },
                  debit: { $sum: { $cond: [{ $eq: ["$type", "debit"] }, "$amount", 0] } },
                  credit: { $sum: { $cond: [{ $eq: ["$type", "credit"] }, "$amount", 0] } },
                },
              },
            ]).catch(() => [])
          : Promise.resolve([]),
        Cashflow.aggregate([
          { $match: { date: { $gte: from, $lte: endDate } } },
          {
            $group: {
              _id: { k: { $dateToString: { format: dateFormat, date: "$date" } }, type: "$type" },
              total: { $sum: "$amount" },
            },
          },
        ]).catch(() => []),
        Expense.aggregate([
          { $match: { ...nonSyncedExpenseMatch, date: { $gte: from, $lte: endDate } } },
          {
            $group: {
              _id: { k: { $dateToString: { format: dateFormat, date: "$date" } }, type: "$type" },
              total: { $sum: "$amount" },
            },
          },
        ]).catch(() => []),
        Bill.aggregate([
          {
            $match: {
              documentType: { $ne: "chalan" },
              date: { $gte: from, $lte: endDate },
            },
          },
          {
            $group: {
              _id: { $dateToString: { format: dateFormat, date: "$date" } },
              totalDue: { $sum: { $max: [0, "$currentBillDue"] } },
            },
          },
        ]).catch(() => []),
        arApAccountIds.length > 0
          ? LedgerTransaction.aggregate([
              {
                $match: {
                  account: { $in: arApAccountIds },
                  date: { $gte: from, $lte: endDate },
                },
              },
              {
                $group: {
                  _id: {
                    account: "$account",
                    k: { $dateToString: { format: dateFormat, date: "$date" } },
                  },
                  debit: { $sum: { $cond: [{ $eq: ["$type", "debit"] }, "$amount", 0] } },
                  credit: { $sum: { $cond: [{ $eq: ["$type", "credit"] }, "$amount", 0] } },
                },
              },
            ]).catch(() => [])
          : Promise.resolve([]),
      ]);

      const rows = buckets.map((b) => ({
        key: b.key,
        label: b.label,
        periodEnd: b.periodEnd,
        income: 0,
        expense: 0,
        net: 0,
        closingBalance: 0,
        ar: 0,
        ap: 0,
        assets: 0,
      }));
      const rowMap = new Map(rows.map((r) => [r.key, r]));

      (cfAgg as any[]).forEach((row) => {
        const entry = rowMap.get(row._id?.k);
        if (entry) {
          if (row._id?.type === "IN") entry.income += Number(row.total || 0);
          else if (row._id?.type === "OUT") entry.expense += Number(row.total || 0);
          entry.net = entry.income - entry.expense;
        }
      });
      (expAgg as any[]).forEach((row) => {
        const entry = rowMap.get(row._id?.k);
        if (entry) {
          if (row._id?.type === "income") entry.income += Number(row.total || 0);
          else if (row._id?.type === "expense") entry.expense += Number(row.total || 0);
          entry.net = entry.income - entry.expense;
        }
      });

      const loanCashByKey = new Map<string, number>();
      (loanCashAgg as any[]).forEach((row) => {
        if (row._id) loanCashByKey.set(row._id, Number(row.debit || 0) - Number(row.credit || 0));
      });

      let rClosing =
        (Number((preCfAgg as any[]).find((x) => x._id === "IN")?.total || 0) -
          Number((preCfAgg as any[]).find((x) => x._id === "OUT")?.total || 0)) +
        (Number((preExpAgg as any[]).find((x) => x._id === "income")?.total || 0) -
          Number((preExpAgg as any[]).find((x) => x._id === "expense")?.total || 0)) +
        (Number((preLoanCashAgg as any[])[0]?.debit || 0) -
          Number((preLoanCashAgg as any[])[0]?.credit || 0));

      for (let i = 0; i < rows.length; i++) {
        rClosing += rows[i].net + (loanCashByKey.get(rows[i].key) || 0);
        rows[i].closingBalance = Math.round(rClosing);
      }

      const arDeltaMap = new Map<string, number>();
      const apDeltaMap = new Map<string, number>();
      (arApAgg as any[]).forEach((row) => {
        const accIdStr = String(row._id?.account || "");
        const k = row._id?.k;
        if (arAccount && accIdStr === String(arAccount._id)) {
          arDeltaMap.set(k, Number(row.debit || 0) - Number(row.credit || 0));
        } else if (apAccount && accIdStr === String(apAccount._id)) {
          apDeltaMap.set(k, Number(row.credit || 0) - Number(row.debit || 0));
        }
      });
      const billDueMap = new Map<string, number>();
      (billsAgg as any[]).forEach((row) => {
        if (row._id) billDueMap.set(row._id, Number(row.totalDue || 0));
      });

      let rAr = totalReceivable > 0 ? totalReceivable : Number(arAccount?.currentBalance || 0);
      let rAp = Number(apAccount?.currentBalance || 0);
      for (let i = rows.length - 1; i >= 0; i--) {
        const k = rows[i].key;
        rows[i].ar = Math.max(0, Math.round(rAr));
        rows[i].ap = Math.max(0, Math.round(rAp));
        const arDelta = arDeltaMap.has(k) ? arDeltaMap.get(k)! : billDueMap.get(k) || 0;
        rAr -= arDelta;
        rAp -= apDeltaMap.get(k) || 0;
      }

      for (const r of rows) {
        const fixedAssetsVal = (allAssets as any[]).reduce((s, a) => {
          const bDate = a.buyingDate ? new Date(a.buyingDate) : new Date(0);
          return bDate <= r.periodEnd ? s + Number(a.buyingPrice || 0) : s;
        }, 0);
        r.assets = Math.round(fixedAssetsVal + Math.max(0, r.closingBalance) + r.ar);
      }

      return rows.map(({ periodEnd: _pe, ...rest }) => rest);
    };

    const days30Buckets = Array.from({ length: 30 }, (_, idx) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (29 - idx));
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const label = `${String(d.getDate()).padStart(2, "0")} ${d.toLocaleString("en-US", { month: "short" })}`;
      const periodEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
      return { key, label, periodEnd };
    });

    const years12Buckets = Array.from({ length: 12 }, (_, idx) => {
      const yr = now.getFullYear() - (11 - idx);
      const key = String(yr);
      const periodEnd = new Date(yr, 11, 31, 23, 59, 59, 999);
      return { key, label: key, periodEnd };
    });

    const months12Buckets = months12.map((m) => ({
      key: m.month,
      label: m.label,
      periodEnd: m.monthEnd,
    }));

    const buildCategorySeries = async (
      from: Date,
      dateFormat: "%Y-%m-%d" | "%Y-%m" | "%Y",
      buckets: Array<{ key: string; label: string }>
    ) => {
      const [cfCatAgg, expCatAgg] = await Promise.all([
        Cashflow.aggregate([
          { $match: { date: { $gte: from, $lte: endDate } } },
          {
            $group: {
              _id: {
                k: { $dateToString: { format: dateFormat, date: "$date" } },
                type: "$type",
                category: { $ifNull: ["$category", "Others"] },
              },
              total: { $sum: "$amount" },
            },
          },
        ]).catch(() => []),
        Expense.aggregate([
          { $match: { ...nonSyncedExpenseMatch, date: { $gte: from, $lte: endDate } } },
          {
            $group: {
              _id: {
                k: { $dateToString: { format: dateFormat, date: "$date" } },
                type: "$type",
                category: { $ifNull: ["$category", "Others"] },
              },
              total: { $sum: "$amount" },
            },
          },
        ]).catch(() => []),
      ]);

      const buildSide = (side: "income" | "expense") => {
        const catTotals = new Map<string, number>();
        const rows: Array<Record<string, any>> = buckets.map((b) => ({
          key: b.key,
          label: b.label,
        }));
        const rowMap = new Map(rows.map((r) => [r.key, r]));

        const addRow = (k: string, rawCat: string, amount: number) => {
          const entry = rowMap.get(k);
          if (!entry || amount <= 0) return;
          const cat = String(rawCat || "Others").trim() || "Others";
          entry[cat] = Math.round(Number(entry[cat] || 0) + amount);
          catTotals.set(cat, Math.round((catTotals.get(cat) || 0) + amount));
        };

        (cfCatAgg as any[]).forEach((row) => {
          const isMatch =
            (side === "income" && row._id?.type === "IN") ||
            (side === "expense" && row._id?.type === "OUT");
          if (isMatch) addRow(row._id?.k, row._id?.category, Number(row.total || 0));
        });

        (expCatAgg as any[]).forEach((row) => {
          const isMatch =
            (side === "income" && row._id?.type === "income") ||
            (side === "expense" && row._id?.type === "expense");
          if (isMatch) addRow(row._id?.k, row._id?.category, Number(row.total || 0));
        });

        const categories = Array.from(catTotals.entries())
          .map(([name, total]) => ({ name, total }))
          .sort((a, b) => b.total - a.total);

        // Ensure every bucket has numeric 0 for all present categories so Recharts draws continuous lines
        for (const row of rows) {
          for (const c of categories) {
            if (row[c.name] === undefined) row[c.name] = 0;
          }
        }

        return { categories, data: rows };
      };

      return {
        income: buildSide("income"),
        expense: buildSide("expense"),
      };
    };

    const [
      dailyPerformance30,
      yearlyPerformance12,
      catDays30,
      catMonths12,
      catYears12,
    ] = await Promise.all([
      buildPerformanceSeries(thirtyDaysStart, "%Y-%m-%d", days30Buckets),
      buildPerformanceSeries(twelveYearsStart, "%Y", years12Buckets),
      buildCategorySeries(thirtyDaysStart, "%Y-%m-%d", days30Buckets),
      buildCategorySeries(twelveMonthsStart, "%Y-%m", months12Buckets),
      buildCategorySeries(twelveYearsStart, "%Y", years12Buckets),
    ]);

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
    (dailyCfAgg as any[]).forEach((row) => {
      const entry = dailyMap.get(row._id?.date);
      if (entry) {
        if (row._id?.type === "IN") entry.income += Number(row.total || 0);
        else if (row._id?.type === "OUT") entry.expense += Number(row.total || 0);
        entry.net = entry.income - entry.expense;
      }
    });
    (dailyExpAgg as any[]).forEach((row) => {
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

    // Top expense categories (merged across Cashflow OUT + non-synced Expense)
    const catTotalsMap = new Map<string, { amount: number; count: number }>();
    const addCatRows = (rows: any[]) => {
      for (const r of rows) {
        const name = String(r._id || "Others").trim() || "Others";
        const cur = catTotalsMap.get(name) || { amount: 0, count: 0 };
        cur.amount += Number(r.total || 0);
        cur.count += Number(r.count || 0);
        catTotalsMap.set(name, cur);
      }
    };
    addCatRows(topCatCfAgg as any[]);
    addCatRows(topCatExpAgg as any[]);

    const topExpenseCategories = Array.from(catTotalsMap.entries())
      .map(([name, v]) => ({ name, amount: v.amount, count: v.count }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 7);

    // Top income categories (merged across Cashflow IN + non-synced Expense income)
    const incCatTotalsMap = new Map<string, { amount: number; count: number }>();
    const addIncCatRows = (rows: any[]) => {
      for (const r of rows) {
        const name = String(r._id || "Others").trim() || "Others";
        const cur = incCatTotalsMap.get(name) || { amount: 0, count: 0 };
        cur.amount += Number(r.total || 0);
        cur.count += Number(r.count || 0);
        incCatTotalsMap.set(name, cur);
      }
    };
    addIncCatRows(topIncCfAgg as any[]);
    addIncCatRows(topIncExpAgg as any[]);

    const topIncomeCategories = Array.from(incCatTotalsMap.entries())
      .map(([name, v]) => ({ name, amount: v.amount, count: v.count }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 7);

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
        performanceTrends: {
          days30: dailyPerformance30,
          months12: monthlyPerformance12,
          years12: yearlyPerformance12,
        },
        categoryTrends: {
          days30: catDays30,
          months12: catMonths12,
          years12: catYears12,
        },
        monthlyCompare,
        dailyTrend,
        last7Days,
        accountDistribution,
        topExpenseCategories,
        topIncomeCategories,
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
