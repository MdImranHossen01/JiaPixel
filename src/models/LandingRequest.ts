import mongoose, { Document, Schema } from "mongoose";

export interface ILandingRequest extends Document {
  name: string;
  email: string;
  phone: string;
  status: "requested" | "lead" | "real" | "need contact" | "contacted" | "confirm" | "need to contact again" | "ordered" | "processing" | "ready to deliver" | "delivered" | "due" | "paid" | "client" | "canceled" | "fake" | "interested" | "hot" | "need followup" | "a" | "b" | "c" | "d";
  source: string;
  price: number;
  details?: string;
  projectTitle?: string;
  proposalUrl?: string;
  freeOffered: boolean;
  contactedToday: boolean;
  quickNote?: string;
  credential?: string;
  lastContacted?: Date;
  paymentNumber?: string;
  payment?: number;
  renewFee?: number;
  renewDate?: Date;
  fbp?: string;
  fbc?: string;
  clientIp?: string;
  clientUserAgent?: string;
  eventSourceUrl?: string;
  purchaseEventSent?: boolean;
  purchaseEventSentAt?: Date;
  aiAutomation?: {
    enabled?: boolean;
    outreachSentAt?: Date | null;
    customerRepliedAt?: Date | null;
    humanPausedAt?: Date | null;
    lastAiReplyAt?: Date | null;
    lastProcessedMessageHash?: string;
    collectedDetails?: {
      shopName?: string;
      niche?: string;
      email?: string;
      phone?: string;
      address?: string;
      facebookUrl?: string;
      logoUrl?: string;
      isComplete?: boolean;
    };
    provisioningStatus?: "none" | "awaiting_details" | "ready_for_approval" | "queued" | "building" | "deployed" | "delivered" | "failed";
    provisionedSlug?: string;
    provisionedUrl?: string;
    deliverySentAt?: Date | null;
    followupCount?: number;
    lastFollowupSentAt?: Date | null;
    followupRepliedAt?: Date | null;
    recentMessages?: Array<{
      sender: "me" | "customer";
      text: string;
      timestamp?: Date;
    }>;
    lastError?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const LandingRequestSchema = new Schema<ILandingRequest>(
  {
    name: {
      type: String,
      trim: true,
      default: "New Lead",
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
    },
    phone: {
      type: String,
      required: [true, "Phone number is required"],
      trim: true,
    },
    status: {
      type: String,
      enum: ["requested", "lead", "real", "need contact", "contacted", "confirm", "need to contact again", "ordered", "processing", "ready to deliver", "delivered", "due", "paid", "client", "canceled", "fake", "interested", "hot", "need followup", "a", "b", "c", "d"],
      default: "requested",
    },
    source: {
      type: String,
      default: "ecommerce-landing-page",
    },
    price: {
      type: Number,
      default: 3500,
    },
    details: {
      type: String,
    },
    projectTitle: {
      type: String,
      trim: true,
    },
    proposalUrl: {
      type: String,
      trim: true,
    },
    freeOffered: {
      type: Boolean,
      default: false,
    },
    contactedToday: {
      type: Boolean,
      default: false,
    },
    quickNote: {
      type: String,
      trim: true,
    },
    credential: {
      type: String,
      trim: true,
    },
    lastContacted: {
      type: Date,
    },
    paymentNumber: {
      type: String,
      trim: true,
    },
    payment: {
      type: Number,
    },
    renewFee: {
      type: Number,
    },
    renewDate: {
      type: Date,
    },
    fbp: {
      type: String,
      trim: true,
    },
    fbc: {
      type: String,
      trim: true,
    },
    clientIp: {
      type: String,
      trim: true,
    },
    clientUserAgent: {
      type: String,
    },
    eventSourceUrl: {
      type: String,
      trim: true,
    },
    purchaseEventSent: {
      type: Boolean,
      default: false,
    },
    purchaseEventSentAt: {
      type: Date,
    },
    aiAutomation: {
      enabled: { type: Boolean, default: true },
      outreachSentAt: { type: Date, default: null },
      customerRepliedAt: { type: Date, default: null },
      humanPausedAt: { type: Date, default: null },
      lastAiReplyAt: { type: Date, default: null },
      lastProcessedMessageHash: { type: String, default: "" },
      collectedDetails: {
        shopName: { type: String, trim: true },
        niche: { type: String, trim: true },
        email: { type: String, trim: true, lowercase: true },
        phone: { type: String, trim: true },
        address: { type: String, trim: true },
        facebookUrl: { type: String, trim: true },
        logoUrl: { type: String, trim: true },
        isComplete: { type: Boolean, default: false },
      },
      provisioningStatus: {
        type: String,
        enum: ["none", "awaiting_details", "ready_for_approval", "queued", "building", "deployed", "delivered", "failed"],
        default: "none",
      },
      provisionedSlug: { type: String, trim: true },
      provisionedUrl: { type: String, trim: true },
      deliverySentAt: { type: Date, default: null },
      followupCount: { type: Number, default: 0 },
      lastFollowupSentAt: { type: Date, default: null },
      followupRepliedAt: { type: Date, default: null },
      recentMessages: [
        {
          sender: { type: String, enum: ["me", "customer"], required: true },
          text: { type: String, required: true },
          timestamp: { type: Date, default: Date.now },
          _id: false,
        },
      ],
      lastError: { type: String, trim: true },
    },
  },
  {
    timestamps: true,
  }
);

// Index for better performance
LandingRequestSchema.index({ email: 1 });
LandingRequestSchema.index({ phone: 1 });
LandingRequestSchema.index({ status: 1 });
LandingRequestSchema.index({ createdAt: -1 });

// Prevent model recompilation error in development
export default mongoose.models.LandingRequest || mongoose.model<ILandingRequest>("LandingRequest", LandingRequestSchema);
