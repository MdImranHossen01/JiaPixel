import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import LedgerAccount from "@/models/LedgerAccount";
import LedgerTransaction from "@/models/LedgerTransaction";
import { ensureDefaultLedgerAccounts, recordLedgerEntry } from "@/lib/ledger-utils";

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    await dbConnect();
    await ensureDefaultLedgerAccounts();

    const { searchParams } = new URL(req.url);
    const accountCode = searchParams.get("accountCode");
    const accountId = searchParams.get("accountId");
    const txType = searchParams.get("type");
    const category = searchParams.get("category")?.trim() || "";
    const search = searchParams.get("search")?.trim() || "";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));

    const accounts = await LedgerAccount.find().sort({ isSystem: -1, createdAt: 1 }).lean();

    let targetAccount: any = null;
    const query: any = {};

    if (accountId && accountId !== "all") {
      targetAccount = accounts.find((a: any) => a._id.toString() === accountId) || null;
      if (targetAccount) {
        query.account = targetAccount._id;
      } else if (mongoose.Types.ObjectId.isValid(accountId)) {
        query.account = new mongoose.Types.ObjectId(accountId);
      }
    } else if (accountCode && accountCode !== "all") {
      targetAccount = accounts.find((a: any) => a.code === accountCode.toUpperCase()) || null;
      if (targetAccount) {
        query.account = targetAccount._id;
      }
    }

    if (txType && txType !== "all") {
      query.type = txType;
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.date.$lte = end;
      }
    }

    const andConditions: any[] = [];
    if (category && category !== "all") {
      const escapedCat = category.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      andConditions.push({ description: { $regex: escapedCat, $options: "i" } });
    }
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      andConditions.push({
        $or: [
          { description: { $regex: escapedSearch, $options: "i" } },
          { reference: { $regex: escapedSearch, $options: "i" } },
        ],
      });
    }
    if (andConditions.length === 1) {
      Object.assign(query, andConditions[0]);
    } else if (andConditions.length > 1) {
      query.$and = andConditions;
    }

    const [total, rawTransactions] = await Promise.all([
      LedgerTransaction.countDocuments(query),
      LedgerTransaction.aggregate([
        { $match: query },
        {
          $addFields: {
            sortDay: {
              $dateToString: { format: "%Y-%m-%d", date: "$date" },
            },
          },
        },
        { $sort: { sortDay: -1, createdAt: -1, _id: -1 } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        { $project: { sortDay: 0 } },
      ]),
    ]);

    const accountById = new Map(
      (accounts as any[]).map((a) => [
        String(a._id),
        { _id: a._id, name: a.name, code: a.code, category: a.category, type: a.type },
      ])
    );

    const transactions = (rawTransactions as any[]).map((tx) => ({
      ...tx,
      account: accountById.get(String(tx.account)) || tx.account,
    }));

    return NextResponse.json({
      accounts,
      account: targetAccount,
      transactions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error: any) {
    console.error("Error fetching ledger transactions:", error);
    return NextResponse.json({ message: error.message || "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    const { accountId, accountCode, type, amount, description, reference, date } = await req.json();

    if (!type || !["debit", "credit"].includes(type)) {
      return NextResponse.json({ message: "Valid type (debit/credit) is required" }, { status: 400 });
    }
    if (!amount || Number(amount) <= 0) {
      return NextResponse.json({ message: "Amount must be greater than 0" }, { status: 400 });
    }
    if (!description || !String(description).trim()) {
      return NextResponse.json({ message: "Description is required" }, { status: 400 });
    }

    await dbConnect();

    const result = await recordLedgerEntry({
      accountId,
      accountCode,
      type,
      amount: Number(amount),
      description: String(description).trim(),
      reference,
      date,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error: any) {
    console.error("Error recording ledger entry:", error);
    return NextResponse.json({ message: error.message || "Internal Server Error" }, { status: 500 });
  }
}

