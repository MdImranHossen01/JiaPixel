import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import Expense from "@/models/Expense";
import LedgerAccount from "@/models/LedgerAccount";
import LedgerTransaction from "@/models/LedgerTransaction";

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
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ message: "Invalid ID" }, { status: 400 });
    }

    await dbConnect();

    const expense = await Expense.findById(id);
    if (!expense) {
      return NextResponse.json({ message: "Record not found" }, { status: 404 });
    }

    // Reverse the LedgerAccount balance if linked to an account
    if (expense.paymentAccountId) {
      const reverseDelta = expense.type === "expense" ? expense.amount : -expense.amount;
      await LedgerAccount.findByIdAndUpdate(expense.paymentAccountId, {
        $inc: { currentBalance: reverseDelta },
      });
    }

    // Remove linked ledger transaction(s)
    const expIdStr = String(expense._id);
    const expRef = expense.reference || `EXP-${expIdStr}`;
    await LedgerTransaction.deleteMany({
      $or: [{ reference: `EXP-${expIdStr}` }, ...(expense.reference ? [] : [{ reference: expRef }])],
    });

    await Expense.findByIdAndDelete(id);

    return NextResponse.json({ message: "Transaction deleted and account balance reversed" });
  } catch (error: any) {
    console.error("Error deleting expense/income:", error);
    return NextResponse.json({ message: error.message || "Internal Server Error" }, { status: 500 });
  }
}
