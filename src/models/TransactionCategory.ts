import mongoose, { Document, Model, Schema } from "mongoose";

export interface ITransactionCategory extends Document {
  name: string;
  type: "expense" | "income";
  description?: string;
  isSystem?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const TransactionCategorySchema: Schema<ITransactionCategory> = new Schema(
  {
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["expense", "income"],
      required: true,
      index: true,
    },
    description: { type: String, trim: true },
    isSystem: { type: Boolean, default: false },
  },
  { timestamps: true }
);

TransactionCategorySchema.index({ name: 1, type: 1 }, { unique: true });

const TransactionCategory: Model<ITransactionCategory> =
  mongoose.models.TransactionCategory ||
  mongoose.model<ITransactionCategory>("TransactionCategory", TransactionCategorySchema);

export default TransactionCategory;
