import mongoose, { Document, Model, Schema } from "mongoose";

export interface IPersonalReceivablePayment {
  _id?: mongoose.Types.ObjectId;
  amount: number;
  date: Date;
  accountId?: mongoose.Types.ObjectId;
  accountName?: string;
  note?: string;
  reference?: string;
}

export interface IPersonalReceivable extends Document {
  personName: string;
  phone?: string;
  amount: number;
  paidAmount: number;
  status: "due" | "partial" | "paid";
  date: Date;
  dueDate?: Date;
  sourceAccountId?: mongoose.Types.ObjectId;
  sourceAccountName?: string;
  note?: string;
  reference?: string;
  payments: IPersonalReceivablePayment[];
  createdAt: Date;
  updatedAt: Date;
}

const PaymentSchema = new Schema<IPersonalReceivablePayment>(
  {
    amount: { type: Number, required: true, min: [0.01, "Amount must be positive"] },
    date: { type: Date, default: Date.now, required: true },
    accountId: { type: Schema.Types.ObjectId, ref: "LedgerAccount" },
    accountName: { type: String, trim: true },
    note: { type: String, trim: true },
    reference: { type: String, trim: true },
  },
  { _id: true }
);

const PersonalReceivableSchema = new Schema<IPersonalReceivable>(
  {
    personName: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    amount: { type: Number, required: true, min: [0.01, "Amount must be positive"] },
    paidAmount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["due", "partial", "paid"],
      default: "due",
      index: true,
    },
    date: { type: Date, default: Date.now, required: true },
    dueDate: { type: Date },
    sourceAccountId: { type: Schema.Types.ObjectId, ref: "LedgerAccount" },
    sourceAccountName: { type: String, trim: true },
    note: { type: String, trim: true },
    reference: { type: String, trim: true, index: true },
    payments: { type: [PaymentSchema], default: [] },
  },
  { timestamps: true }
);

PersonalReceivableSchema.index({ status: 1, date: -1 });

const PersonalReceivable: Model<IPersonalReceivable> =
  mongoose.models.PersonalReceivable ||
  mongoose.model<IPersonalReceivable>("PersonalReceivable", PersonalReceivableSchema);

export default PersonalReceivable;
