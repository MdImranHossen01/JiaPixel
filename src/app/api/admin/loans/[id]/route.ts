import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import Loan from "@/models/Loan";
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
    await dbConnect();

    const loan = await Loan.findById(id);
    if (!loan) {
      return NextResponse.json({ message: "Record not found" }, { status: 404 });
    }

    // Find all linked ledger transactions (initial + repayments/collections)
    const escapedLoanId = loan.loanId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const linkedTxs = await LedgerTransaction.find({
      reference: { $regex: `^${escapedLoanId}($|-PAY-)` },
    }).lean();

    const affectedAccountIds = Array.from(
      new Set(linkedTxs.map((t: any) => String(t.account)))
    );

    // Reverse account balance deltas and delete transactions
    for (const accId of affectedAccountIds) {
      const acc = await LedgerAccount.findById(accId);
      if (!acc) continue;
      const accTxs = linkedTxs.filter((t: any) => String(t.account) === accId);
      let reverseDelta = 0;
      for (const tx of accTxs as any[]) {
        const origDelta =
          acc.type === "asset"
            ? tx.type === "debit"
              ? Number(tx.amount || 0)
              : -Number(tx.amount || 0)
            : tx.type === "credit"
            ? Number(tx.amount || 0)
            : -Number(tx.amount || 0);
        reverseDelta -= origDelta;
      }
      if (reverseDelta !== 0) {
        await LedgerAccount.findByIdAndUpdate(acc._id, {
          $inc: { currentBalance: reverseDelta },
        });
      }
    }

    if (linkedTxs.length > 0) {
      await LedgerTransaction.deleteMany({
        _id: { $in: linkedTxs.map((t: any) => t._id) },
      });
    }

    await Loan.findByIdAndDelete(id);

    return NextResponse.json({
      message: "Record deleted and linked ledger entries reversed successfully",
    });
  } catch (error: any) {
    console.error("Delete Loan Error:", error);
    return NextResponse.json(
      { message: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
