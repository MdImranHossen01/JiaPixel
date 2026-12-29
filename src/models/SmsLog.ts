/* eslint-disable @typescript-eslint/no-explicit-any */
import mongoose, { Schema, Document } from 'mongoose';

export type SmsStatus = 'queued' | 'sent' | 'failed';

export interface ISmsLog extends Document {
  adminId: mongoose.Types.ObjectId;
  adminName: string;
  adminEmail: string;
  adminPhone?: string;
  customerPhone: string;
  customerName?: string;
  message: string;
  conversationId?: mongoose.Types.ObjectId;
  chatMessageId?: mongoose.Types.ObjectId;
  leadId?: mongoose.Types.ObjectId;
  status: SmsStatus;
  error?: string;
  dispatchedToDevice?: boolean;
  sentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SmsLogSchema = new Schema<ISmsLog>(
  {
    adminId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    adminName: { type: String, required: true, trim: true },
    adminEmail: { type: String, required: true, trim: true },
    adminPhone: { type: String, trim: true },
    customerPhone: { type: String, required: true, trim: true, index: true },
    customerName: { type: String, trim: true },
    message: { type: String, required: true, trim: true },
    conversationId: { type: Schema.Types.ObjectId, ref: 'ChatConversation', index: true },
    chatMessageId: { type: Schema.Types.ObjectId, ref: 'ChatMessage' },
    leadId: { type: Schema.Types.ObjectId, ref: 'LandingRequest', index: true },
    status: { type: String, enum: ['queued', 'sent', 'failed'], default: 'queued', index: true },
    error: { type: String, trim: true },
    dispatchedToDevice: { type: Boolean, default: false },
    sentAt: { type: Date },
  },
  { timestamps: true }
);

SmsLogSchema.index({ customerPhone: 1, createdAt: -1 });

export default mongoose.models.SmsLog || mongoose.model<ISmsLog>('SmsLog', SmsLogSchema);
