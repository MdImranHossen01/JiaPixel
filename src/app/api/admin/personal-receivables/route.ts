import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import PersonalReceivable from "@/models/PersonalReceivable";
import LedgerAccount from "@/models/LedgerAccount";
import LedgerTransaction from "@/models/LedgerTransaction";
import { ensureDefaultLedgerAccounts, recordLedgerEntry } from "@/lib/ledger-utils";

async function syncLegacySeededReceivables() {
  const arAccount = await LedgerAccount.findOne({ code: "AR" }).lean();
  if (!arAccount) return;

  const seedTxs = await LedgerTransaction.find({
    account: arAccount._id,
    type: "debit",
    reference: { $regex: /^AR-SEED-/i },
  }).lean();

  for (const tx of seedTxs as any[]) {
    if (!tx.reference) continue;
    const exists = await PersonalReceivable.findOne({ reference: tx.reference }).lean();
    if (exists) continue;

    const personName = String(tx.description || "")
      .replace(/^Receivable Seed:\s*/i, "")
      .trim() || tx.reference;

    await PersonalReceivable.create({
      personName,
      amount: Number(tx.amount || 0),
      paidAmount: 0,
      status: "due",
      date: tx.date ? new Date(tx.date) : new Date(),
      note: "Imported from initial AR seed",
      reference: tx.reference,
      payments: [],
    });
  }
}

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    await dbConnect();
    await ensureDefaultLedgerAccounts();
    await syncLegacySeededReceivables();

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "all";
    const search = searchParams.get("search")?.trim() || "";

    const query: any = {};
    if (status === "open") {
      query.status = { $in: ["due", "partial"] };
    } else if (["due", "partial", "paid"].includes(status)) {
      query.status = status;
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { personName: { $regex: escaped, $options: "i" } },
        { phone: { $regex: escaped, $options: "i" } },
        { note: { $regex: escaped, $options: "i" } },
        { reference: { $regex: escaped, $options: "i" } },
      ];
    }

    const [items, allItems, liquidAccounts] = await Promise.all([
      PersonalReceivable.find(query).sort({ date: -1, createdAt: -1 }).lean(),
      PersonalReceivable.find({}).lean(),
      LedgerAccount.find({ code: { $nin: ["AR", "AP"] } })
        .sort({ isSystem: -1, createdAt: 1 })
        .lean(),
    ]);

    let totalReceivable = 0;
    let totalCollected = 0;
    let openCount = 0;

    for (const item of allItems as any[]) {
      const amt = Number(item.amount || 0);
      const paid = Number(item.paidAmount || 0);
      totalReceivable += amt;
      totalCollected += paid;
      if (item.status !== "paid") openCount += 1;
    }

    // Sort open items first, paid last
    const statusOrder: Record<string, number> = { due: 0, partial: 1, paid: 2 };
    const sortedItems = [...items].sort((a: any, b: any) => {
      const diff = (statusOrder[a.status] ?? 3) - (statusOrder[b.status] ?? 3);
      if (diff !== 0) return diff;
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });

    return NextResponse.json({
      items: sortedItems,
      accounts: liquidAccounts,
      summary: {
        totalReceivable,
        totalCollected,
        totalDue: Math.max(0, totalReceivable - totalCollected),
        openCount,
        totalCount: allItems.length,
      },
    });
  } catch (error: any) {
    console.error("Error fetching personal receivables:", error);
    return NextResponse.json(
      { message: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    const body = await req.json();
    const {
      personName,
      phone,
      amount,
      date,
      dueDate,
      sourceAccountId,
      note,
    } = body;

    const cleanName = String(personName || "").trim();
    const numAmount = Number(amount || 0);

    if (!cleanName) {
      return NextResponse.json({ message: "Person name is required" }, { status: 400 });
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return NextResponse.json({ message: "Amount must be greater than 0" }, { status: 400 });
    }

    await dbConnect();
    await ensureDefaultLedgerAccounts();

    const entryDate = date ? new Date(date) : new Date();
    const ref = `PAR-${Date.now().toString().slice(-6)}`;

    let sourceAccount: any = null;
    if (sourceAccountId && sourceAccountId !== "none") {
      sourceAccount = await LedgerAccount.findById(sourceAccountId);
      if (!sourceAccount) {
        return NextResponse.json({ message: "Selected source account not found" }, { status: 404 });
      }
    }

    const item = await PersonalReceivable.create({
      personName: cleanName,
      phone: phone ? String(phone).trim() : undefined,
      amount: numAmount,
      paidAmount: 0,
      status: "due",
      date: entryDate,
      dueDate: dueDate ? new Date(dueDate) : undefined,
      sourceAccountId: sourceAccount ? sourceAccount._id : undefined,
      sourceAccountName: sourceAccount ? sourceAccount.name : undefined,
      note: note ? String(note).trim() : undefined,
      reference: ref,
      payments: [],
    });

    const descSuffix = note && String(note).trim() ? ` — ${String(note).trim()}` : "";

    // 1. Increase Accounts Receivable (Asset -> debit increases)
    await recordLedgerEntry({
      accountCode: "AR",
      type: "debit",
      amount: numAmount,
      description: `Personal Receivable: ${cleanName}${descSuffix}`,
      reference: ref,
      date: entryDate,
    });

    // 2. Optionally deduct from chosen liquid account (Cash / Bank / MFS -> credit decreases)
    if (sourceAccount) {
      await recordLedgerEntry({
        accountId: sourceAccount._id.toString(),
        type: "credit",
        amount: numAmount,
        description: `Personal Receivable given to ${cleanName}${descSuffix}`,
        reference: ref,
        date: entryDate,
      });
    }

    return NextResponse.json({ item }, { status: 201 });
  } catch (error: any) {
    console.error("Error creating personal receivable:", error);
    return NextResponse.json(
      { message: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
