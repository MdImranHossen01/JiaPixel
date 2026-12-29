/* eslint-disable @typescript-eslint/no-explicit-any */
import mongoose, { Schema, Document } from 'mongoose';

export type CallStatus = 'initiated' | 'ringing' | 'answered' | 'missed' | 'rejected' | 'no_answer' | 'failed';

export interface ICallLog extends Document {
  adminId: mongoose.Types.ObjectId;
  adminName: string;
  adminEmail: string;
  adminPhone?: string;
  customerPhone: string;
  customerName?: string;
  conversationId?: mongoose.Types.ObjectId;
  leadId?: mongoose.Types.ObjectId;
  direction: 'outbound' | 'inbound';
  status: CallStatus;
  durationSeconds: number;
  note?: string;
  dispatchedToDevice?: boolean;
  startedAt?: Date;
  endedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const CallLogSchema = new Schema<ICallLog>(
  {
    adminId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    adminName: { type: String, required: true, trim: true },
    adminEmail: { type: String, required: true, trim: true },
    adminPhone: { type: String, trim: true },
    customerPhone: { type: String, required: true, trim: true, index: true },
    customerName: { type: String, trim: true },
    conversationId: { type: Schema.Types.ObjectId, ref: 'ChatConversation', index: true },
    leadId: { type: Schema.Types.ObjectId, ref: 'LandingRequest', index: true },
    direction: { type: String, enum: ['outbound', 'inbound'], default: 'outbound' },
    status: {
      type: String,
      enum: ['initiated', 'ringing', 'answered', 'missed', 'rejected', 'no_answer', 'failed'],
      default: 'initiated',
      index: true,
    },
    durationSeconds: { type: Number, default: 0, min: 0 },
    note: { type: String, trim: true },
    dispatchedToDevice: { type: Boolean, default: false },
    startedAt: { type: Date },
    endedAt: { type: Date },
  },
  { timestamps: true }
);

CallLogSchema.index({ customerPhone: 1, createdAt: -1 });
CallLogSchema.index({ adminId: 1, createdAt: -1 });

export default mongoose.models.CallLog || mongoose.model<ICallLog>('CallLog', CallLogSchema);
