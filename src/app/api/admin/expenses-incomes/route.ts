import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import Expense from "@/models/Expense";
import LedgerAccount from "@/models/LedgerAccount";
import LedgerTransaction from "@/models/LedgerTransaction";
import { ensureDefaultLedgerAccounts } from "@/lib/ledger-utils";

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    await dbConnect();
    await ensureDefaultLedgerAccounts();

    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");
    const type = searchParams.get("type");
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const search = searchParams.get("search")?.trim();

    const query: any = {};
    if (category && category !== "all") query.category = category;
    if (type && type !== "all") query.type = type;

    if (from || to) {
      const dateQuery: any = {};
      if (from) {
        const ts = Date.parse(from);
        if (!isNaN(ts)) dateQuery.$gte = new Date(ts);
      }
      if (to) {
        const ts = Date.parse(to);
        if (!isNaN(ts)) {
          const d = new Date(ts);
          d.setHours(23, 59, 59, 999);
          dateQuery.$lte = d;
        }
      }
      if (Object.keys(dateQuery).length > 0) query.date = dateQuery;
    }

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: "i" } },
        { category: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
        { reference: { $regex: search, $options: "i" } },
      ];
    }

    const [rawExpenses, accounts] = await Promise.all([
      Expense.aggregate([
        { $match: query },
        {
          $addFields: {
            sortDay: { $dateToString: { format: "%Y-%m-%d", date: "$date" } },
          },
        },
        { $sort: { sortDay: -1, createdAt: -1, _id: -1 } },
        { $project: { sortDay: 0 } },
      ]),
      LedgerAccount.find()
        .select("name code category currentBalance currency")
        .lean(),
    ]);

    const accById = new Map((accounts as any[]).map((a) => [String(a._id), a]));
    const expenses = (rawExpenses as any[]).map((exp) => ({
      ...exp,
      paymentAccountId: exp.paymentAccountId
        ? accById.get(String(exp.paymentAccountId)) || exp.paymentAccountId
        : undefined,
    }));

    return NextResponse.json(expenses);
  } catch (error: any) {
    console.error("Error fetching expenses/incomes:", error);
    return NextResponse.json({ message: error.message || "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    const body = await req.json();
    const { title, amount, category, date, description, type, paymentAccountId, reference } = body;

    const numAmount = Number(amount);
    if (!title?.trim() || !numAmount || numAmount <= 0 || !category?.trim() || !["expense", "income"].includes(type)) {
      return NextResponse.json({ message: "Missing or invalid required fields" }, { status: 400 });
    }

    await dbConnect();
    await ensureDefaultLedgerAccounts();

    let account = null;
    if (paymentAccountId) {
      if (!mongoose.Types.ObjectId.isValid(paymentAccountId)) {
        return NextResponse.json({ message: "Invalid payment account ID" }, { status: 400 });
      }
      account = await LedgerAccount.findById(paymentAccountId);
      if (!account) {
        return NextResponse.json({ message: "Selected payment account not found" }, { status: 404 });
      }
    } else {
      account = await LedgerAccount.findOne({ code: "CASH" });
    }

    if (type === "expense") {
      if (!account) {
        return NextResponse.json({ message: "A payment account is required for recording expenses" }, { status: 400 });
      }
      if ((account.currentBalance || 0) < numAmount) {
        return NextResponse.json(
          {
            message: `Insufficient balance in ${account.name}. Available: ৳${Math.round(account.currentBalance || 0).toLocaleString()}`,
          },
          { status: 400 }
        );
      }
    }

    let txDate = new Date();
    if (date) {
      const parsed = new Date(date);
      if (!isNaN(parsed.getTime())) {
        const now = new Date();
        txDate = parsed.toDateString() === now.toDateString() ? now : parsed;
      }
    }

    const expense = await Expense.create({
      title: title.trim(),
      amount: numAmount,
      category: category.trim(),
      type,
      paymentAccountId: account?._id || undefined,
      date: txDate,
      description: description?.trim() || undefined,
      reference: reference?.trim() || undefined,
    });

    // Atomically update LedgerAccount balance & record LedgerTransaction
    if (account) {
      const incAmount = type === "expense" ? -numAmount : numAmount;
      const filter: any = { _id: account._id };
      if (type === "expense") {
        filter.currentBalance = { $gte: numAmount };
      }

      const updatedAccount = await LedgerAccount.findOneAndUpdate(
        filter,
        { $inc: { currentBalance: incAmount } },
        { new: true }
      );

      if (!updatedAccount && type === "expense") {
        await Expense.findByIdAndDelete(expense._id);
        return NextResponse.json(
          { message: `Insufficient balance in ${account.name}. Transaction could not be completed.` },
          { status: 400 }
        );
      }

      await LedgerTransaction.create({
        account: account._id,
        date: txDate,
        description: `${type === "expense" ? "Expense" : "Income"}: ${title.trim()} (${category.trim()})`,
        // Asset account convention in jiapixel: debit = inflow (+), credit = outflow (-)
        type: type === "income" ? "debit" : "credit",
        amount: numAmount,
        reference: reference?.trim() || `EXP-${String(expense._id)}`,
        balanceAfter: updatedAccount ? updatedAccount.currentBalance : (account.currentBalance || 0) + incAmount,
      });
    }

    const populated = await Expense.findById(expense._id)
      .populate("paymentAccountId", "name code category currentBalance currency")
      .lean();

    return NextResponse.json(populated, { status: 201 });
  } catch (error: any) {
    console.error("Error creating expense/income:", error);
    return NextResponse.json({ message: error.message || "Internal Server Error" }, { status: 500 });
  }
}
