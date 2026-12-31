import mongoose, { Schema, Document, Model } from "mongoose";

export interface ILoanPayment {
  amount: number;
  accountId: mongoose.Types.ObjectId;
  accountName: string;
  date: Date;
  note?: string;
  reference: string;
}

export interface ILoan extends Document {
  loanId: string;
  direction: "payable" | "receivable";
  partyName: string;
  phone?: string;
  amount: number;
  paidAmount: number;
  dueAmount: number;
  accountId?: mongoose.Types.ObjectId;
  affectAccount: boolean;
  date: Date;
  expectedDate?: Date;
  note?: string;
  status: "Active" | "Paid";
  payments: ILoanPayment[];
  createdAt: Date;
  updatedAt: Date;
}

const LoanPaymentSchema = new Schema<ILoanPayment>(
  {
    amount: { type: Number, required: true, min: 0 },
    accountId: { type: Schema.Types.ObjectId, ref: "LedgerAccount", required: true },
    accountName: { type: String, required: true, trim: true },
    date: { type: Date, default: Date.now },
    note: { type: String, trim: true },
    reference: { type: String, required: true, trim: true },
  },
  { _id: true }
);

const LoanSchema = new Schema<ILoan>(
  {
    loanId: { type: String, required: true, unique: true, trim: true },
    direction: {
      type: String,
      enum: ["payable", "receivable"],
      required: true,
      index: true,
    },
    partyName: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    amount: { type: Number, required: true, min: 1 },
    paidAmount: { type: Number, default: 0, min: 0 },
    dueAmount: { type: Number, required: true, min: 0 },
    accountId: { type: Schema.Types.ObjectId, ref: "LedgerAccount" },
    affectAccount: { type: Boolean, default: true },
    date: { type: Date, default: Date.now },
    expectedDate: { type: Date },
    note: { type: String, trim: true },
    status: {
      type: String,
      enum: ["Active", "Paid"],
      default: "Active",
      index: true,
    },
    payments: { type: [LoanPaymentSchema], default: [] },
  },
  { timestamps: true }
);

const Loan: Model<ILoan> =
  mongoose.models.Loan || mongoose.model<ILoan>("Loan", LoanSchema);

export default Loan;
