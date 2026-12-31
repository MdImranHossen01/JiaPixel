import mongoose, { Document, Model, Schema } from "mongoose";
import "./LedgerAccount";

export interface IExpense extends Document {
  title: string;
  amount: number;
  category: string;
  type: "expense" | "income";
  paymentAccountId?: mongoose.Types.ObjectId;
  date: Date;
  description?: string;
  reference?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ExpenseSchema: Schema<IExpense> = new Schema(
  {
    title: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: [0, "Amount cannot be negative"] },
    category: {
      type: String,
      required: true,
      default: "Others Expense",
      trim: true,
    },
    type: {
      type: String,
      enum: ["expense", "income"],
      default: "expense",
      required: true,
      index: true,
    },
    paymentAccountId: {
      type: Schema.Types.ObjectId,
      ref: "LedgerAccount",
    },
    date: { type: Date, required: true, default: Date.now, index: true },
    description: { type: String, trim: true },
    reference: { type: String, index: true, trim: true },
  },
  { timestamps: true }
);

ExpenseSchema.index({ type: 1, date: -1 });

const Expense: Model<IExpense> =
  mongoose.models.Expense || mongoose.model<IExpense>("Expense", ExpenseSchema);

export default Expense;
