import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import Loan from "@/models/Loan";
import LedgerAccount from "@/models/LedgerAccount";
import { ensureDefaultLedgerAccounts, recordLedgerEntry } from "@/lib/ledger-utils";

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
    const direction = searchParams.get("direction");
    const status = searchParams.get("status");

    const query: any = {};
    if (direction && ["payable", "receivable"].includes(direction)) {
      query.direction = direction;
    }
    if (status && ["Active", "Paid"].includes(status)) {
      query.status = status;
    }

    const loans = await Loan.find(query)
      .populate("accountId", "name code category")
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const allLoans = await Loan.find({}).lean();
    const totalPayableDue = allLoans
      .filter((l: any) => l.direction === "payable")
      .reduce((s: number, l: any) => s + Number(l.dueAmount || 0), 0);
    const totalReceivableDue = allLoans
      .filter((l: any) => l.direction === "receivable")
      .reduce((s: number, l: any) => s + Number(l.dueAmount || 0), 0);
    const totalSettled = allLoans.reduce((s: number, l: any) => s + Number(l.paidAmount || 0), 0);
    const activeCount = allLoans.filter((l: any) => l.status === "Active").length;

    return NextResponse.json({
      loans,
      summary: {
        totalPayableDue,
        totalReceivableDue,
        totalSettled,
        activeCount,
      },
    });
  } catch (error: any) {
    console.error("Fetch Loans Error:", error);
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
      direction,
      partyName,
      phone,
      amount,
      accountId,
      affectAccount = true,
      date,
      expectedDate,
      note,
    } = body;

    const principal = Number(amount);
    if (!["payable", "receivable"].includes(direction)) {
      return NextResponse.json({ message: "Valid type (payable or receivable) is required" }, { status: 400 });
    }
    if (!partyName?.trim()) {
      return NextResponse.json({ message: "Party / Person name is required" }, { status: 400 });
    }
    if (!principal || principal <= 0) {
      return NextResponse.json({ message: "Amount must be greater than 0" }, { status: 400 });
    }

    await dbConnect();
    await ensureDefaultLedgerAccounts();

    let liquidAcc: any = null;
    if (affectAccount) {
      if (!accountId || !mongoose.Types.ObjectId.isValid(accountId)) {
        return NextResponse.json({ message: "Please select a valid Cash/Bank/MFS account" }, { status: 400 });
      }
      liquidAcc = await LedgerAccount.findById(accountId);
      if (!liquidAcc || ["AP", "AR"].includes(liquidAcc.code)) {
        return NextResponse.json(
          { message: "Please select a liquid account (Cash, Bank, or MFS)" },
          { status: 400 }
        );
      }
      // Enforce zero/negative balance guard when lending money out (receivable)
      if (direction === "receivable") {
        const available = Number(liquidAcc.currentBalance || 0);
        if (available <= 0 || principal > available) {
          return NextResponse.json(
            {
              message: `Insufficient balance in ${liquidAcc.name}. Available: ৳${Math.round(available).toLocaleString()}`,
            },
            { status: 400 }
          );
        }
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

    const prefix = direction === "payable" ? "AP-LOAN" : "AR-LOAN";
    const uniqueSuffix = `${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .substring(2, 5)
      .toUpperCase()}`;
    const loanId = `${prefix}-${uniqueSuffix}`;

    const loan = await Loan.create({
      loanId,
      direction,
      partyName: partyName.trim(),
      phone: phone?.trim() || undefined,
      amount: principal,
      paidAmount: 0,
      dueAmount: principal,
      accountId: liquidAcc ? liquidAcc._id : undefined,
      affectAccount: Boolean(affectAccount && liquidAcc),
      date: txDate,
      expectedDate: expectedDate ? new Date(expectedDate) : undefined,
      note: note?.trim() || undefined,
      status: "Active",
      payments: [],
    });

    // Post to AP (credit) or AR (debit)
    if (direction === "payable") {
      await recordLedgerEntry({
        accountCode: "AP",
        type: "credit",
        amount: principal,
        description: `Payable / Loan Taken: ${partyName.trim()}${note ? ` — ${note.trim()}` : ""}`,
        reference: loanId,
        date: txDate,
      });
      if (affectAccount && liquidAcc) {
        await recordLedgerEntry({
          accountId: String(liquidAcc._id),
          type: "debit",
          amount: principal,
          description: `Loan Received from ${partyName.trim()} (${loanId})`,
          reference: loanId,
          date: txDate,
        });
      }
    } else {
      await recordLedgerEntry({
        accountCode: "AR",
        type: "debit",
        amount: principal,
        description: `Personal Receivable: ${partyName.trim()}${note ? ` — ${note.trim()}` : ""}`,
        reference: loanId,
        date: txDate,
      });
      if (affectAccount && liquidAcc) {
        await recordLedgerEntry({
          accountId: String(liquidAcc._id),
          type: "credit",
          amount: principal,
          description: `Loan Given to ${partyName.trim()} (${loanId})`,
          reference: loanId,
          date: txDate,
        });
      }
    }

    return NextResponse.json(
      {
        message:
          direction === "payable"
            ? "Payable / Loan recorded successfully"
            : "Personal Receivable recorded successfully",
        loan,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Create Loan Error:", error);
    return NextResponse.json(
      { message: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
