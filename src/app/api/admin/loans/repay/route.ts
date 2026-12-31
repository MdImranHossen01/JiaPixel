import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import Loan from "@/models/Loan";
import LedgerAccount from "@/models/LedgerAccount";
import { ensureDefaultLedgerAccounts, recordLedgerEntry } from "@/lib/ledger-utils";

export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    const body = await req.json();
    const { loanId, amount, paymentAccountId, date, note } = body;

    const numAmount = Number(amount);
    if (!loanId || !numAmount || numAmount <= 0) {
      return NextResponse.json(
        { message: "Loan ID and a valid amount (> 0) are required" },
        { status: 400 }
      );
    }

    if (!paymentAccountId || !mongoose.Types.ObjectId.isValid(paymentAccountId)) {
      return NextResponse.json(
        { message: "Please select a valid Cash/Bank/MFS account" },
        { status: 400 }
      );
    }

    await dbConnect();
    await ensureDefaultLedgerAccounts();

    const loan = await Loan.findOne({
      $or: [
        ...(mongoose.Types.ObjectId.isValid(loanId) ? [{ _id: loanId }] : []),
        { loanId },
      ],
    });

    if (!loan) {
      return NextResponse.json({ message: "Record not found" }, { status: 404 });
    }
    if (loan.status === "Paid" || Number(loan.dueAmount || 0) <= 0) {
      return NextResponse.json({ message: "Already fully settled" }, { status: 400 });
    }
    if (numAmount > Number(loan.dueAmount || 0)) {
      return NextResponse.json(
        {
          message: `Amount (৳${numAmount.toLocaleString()}) cannot exceed outstanding due (৳${Number(loan.dueAmount).toLocaleString()})`,
        },
        { status: 400 }
      );
    }

    const liquidAcc = await LedgerAccount.findById(paymentAccountId);
    if (!liquidAcc || ["AP", "AR"].includes(liquidAcc.code)) {
      return NextResponse.json(
        { message: "Only liquid accounts (Cash, Bank, MFS) can be used" },
        { status: 400 }
      );
    }

    // For Payable repayment, ensure sufficient balance in liquid account
    if (loan.direction === "payable") {
      const available = Number(liquidAcc.currentBalance || 0);
      if (available <= 0 || numAmount > available) {
        return NextResponse.json(
          {
            message: `Insufficient balance in ${liquidAcc.name}. Available: ৳${Math.round(available).toLocaleString()}`,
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

    const payRef = `${loan.loanId}-PAY-${Date.now().toString(36).toUpperCase()}`;

    if (loan.direction === "payable") {
      // Repaying Payable: Cash/Bank decreases (credit), AP liability decreases (debit)
      await recordLedgerEntry({
        accountId: String(liquidAcc._id),
        type: "credit",
        amount: numAmount,
        description: `Loan Repayment to ${loan.partyName}${note ? ` — ${note}` : ""}`,
        reference: payRef,
        date: txDate,
      });
      await recordLedgerEntry({
        accountCode: "AP",
        type: "debit",
        amount: numAmount,
        description: `Payable Settled: ${loan.partyName} via ${liquidAcc.name}`,
        reference: payRef,
        date: txDate,
      });
    } else {
      // Collecting Receivable: Cash/Bank increases (debit), AR asset decreases (credit)
      await recordLedgerEntry({
        accountId: String(liquidAcc._id),
        type: "debit",
        amount: numAmount,
        description: `Receivable Collected from ${loan.partyName}${note ? ` — ${note}` : ""}`,
        reference: payRef,
        date: txDate,
      });
      await recordLedgerEntry({
        accountCode: "AR",
        type: "credit",
        amount: numAmount,
        description: `Receivable Settled: ${loan.partyName} via ${liquidAcc.name}`,
        reference: payRef,
        date: txDate,
      });
    }

    loan.paidAmount = Number(loan.paidAmount || 0) + numAmount;
    loan.dueAmount = Math.max(0, Number(loan.amount || 0) - loan.paidAmount);
    loan.status = loan.dueAmount <= 0 ? "Paid" : "Active";
    loan.payments.push({
      amount: numAmount,
      accountId: liquidAcc._id as mongoose.Types.ObjectId,
      accountName: liquidAcc.name,
      date: txDate,
      note: note?.trim() || undefined,
      reference: payRef,
    });
    await loan.save();

    return NextResponse.json({
      message:
        loan.direction === "payable"
          ? "Repayment recorded successfully"
          : "Collection recorded successfully",
      loan,
    });
  } catch (error: any) {
    console.error("Loan Repay/Collect Error:", error);
    return NextResponse.json(
      { message: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
