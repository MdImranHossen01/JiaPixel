import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import PersonalReceivable from "@/models/PersonalReceivable";
import LedgerAccount from "@/models/LedgerAccount";
import { ensureDefaultLedgerAccounts, recordLedgerEntry } from "@/lib/ledger-utils";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json();
    const { amount, depositAccountId, date, note } = body;

    const collectAmount = Number(amount || 0);
    if (!Number.isFinite(collectAmount) || collectAmount <= 0) {
      return NextResponse.json({ message: "Collection amount must be greater than 0" }, { status: 400 });
    }

    await dbConnect();
    await ensureDefaultLedgerAccounts();

    const item = await PersonalReceivable.findById(id);
    if (!item) {
      return NextResponse.json({ message: "Personal receivable not found" }, { status: 404 });
    }

    const remaining = Math.max(0, Number(item.amount || 0) - Number(item.paidAmount || 0));
    if (remaining <= 0) {
      return NextResponse.json({ message: "This receivable is already fully paid" }, { status: 400 });
    }
    if (collectAmount > remaining) {
      return NextResponse.json(
        { message: `Collection amount cannot exceed remaining due (৳${remaining.toLocaleString()})` },
        { status: 400 }
      );
    }

    let depositAccount: any = null;
    if (depositAccountId && depositAccountId !== "none") {
      depositAccount = await LedgerAccount.findById(depositAccountId);
      if (!depositAccount) {
        return NextResponse.json({ message: "Selected deposit account not found" }, { status: 404 });
      }
    }

    const payDate = date ? new Date(date) : new Date();
    const payRef = `PAR-PAY-${Date.now().toString().slice(-6)}`;
    const cleanNote = note ? String(note).trim() : "";
    const noteSuffix = cleanNote ? ` — ${cleanNote}` : "";

    item.payments.push({
      amount: collectAmount,
      date: payDate,
      accountId: depositAccount ? depositAccount._id : undefined,
      accountName: depositAccount ? depositAccount.name : undefined,
      note: cleanNote || undefined,
      reference: payRef,
    });

    item.paidAmount = Number(item.paidAmount || 0) + collectAmount;
    item.status = item.paidAmount >= item.amount ? "paid" : "partial";
    await item.save();

    // 1. Reduce Accounts Receivable (Asset -> credit decreases)
    await recordLedgerEntry({
      accountCode: "AR",
      type: "credit",
      amount: collectAmount,
      description: `Personal Receivable Collected from ${item.personName}${noteSuffix}`,
      reference: payRef,
      date: payDate,
    });

    // 2. Increase chosen liquid account (Cash / Bank / MFS -> debit increases)
    if (depositAccount) {
      await recordLedgerEntry({
        accountId: depositAccount._id.toString(),
        type: "debit",
        amount: collectAmount,
        description: `Personal Receivable Received from ${item.personName}${noteSuffix}`,
        reference: payRef,
        date: payDate,
      });
    }

    return NextResponse.json({ item });
  } catch (error: any) {
    console.error("Error collecting personal receivable:", error);
    return NextResponse.json(
      { message: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json();

    await dbConnect();

    const item = await PersonalReceivable.findById(id);
    if (!item) {
      return NextResponse.json({ message: "Personal receivable not found" }, { status: 404 });
    }

    if (body.personName !== undefined && String(body.personName).trim()) {
      item.personName = String(body.personName).trim();
    }
    if (body.phone !== undefined) {
      item.phone = String(body.phone).trim() || undefined;
    }
    if (body.dueDate !== undefined) {
      item.dueDate = body.dueDate ? new Date(body.dueDate) : undefined;
    }
    if (body.note !== undefined) {
      item.note = String(body.note).trim() || undefined;
    }

    await item.save();
    return NextResponse.json({ item });
  } catch (error: any) {
    console.error("Error updating personal receivable:", error);
    return NextResponse.json(
      { message: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    const { id } = await params;
    await dbConnect();
    await ensureDefaultLedgerAccounts();

    const item = await PersonalReceivable.findById(id);
    if (!item) {
      return NextResponse.json({ message: "Personal receivable not found" }, { status: 404 });
    }

    const remainingDue = Math.max(0, Number(item.amount || 0) - Number(item.paidAmount || 0));
    if (remainingDue > 0) {
      await recordLedgerEntry({
        accountCode: "AR",
        type: "credit",
        amount: remainingDue,
        description: `Reversed Deleted Personal Receivable: ${item.personName}`,
        reference: item.reference || `PAR-DEL-${Date.now().toString().slice(-6)}`,
      });
    }

    await PersonalReceivable.findByIdAndDelete(id);
    return NextResponse.json({ message: "Personal receivable deleted" });
  } catch (error: any) {
    console.error("Error deleting personal receivable:", error);
    return NextResponse.json(
      { message: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
