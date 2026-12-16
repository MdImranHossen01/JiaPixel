import mongoose, { Document, Model, Schema } from 'mongoose';

export interface IGlobalSettings extends Document {
  googleTagManagerId?: string;
  googleAnalyticsId?: string;
  googleSearchConsoleMeta?: string;
  facebookDomainVerification?: string;
  metaPixelId?: string;
  facebookAccessToken?: string;
  facebookTestEventCode?: string;
  tiktokPixelId?: string;
  tiktokAccessToken?: string;
  tiktokDomainVerification?: string;
  tiktokTestEventCode?: string;
  aiConfig?: {
    geminiApiKey?: string;
  };
  messagingConfig?: {
    enabled?: boolean;
    websiteLiveChat?: boolean;
    messenger?: boolean;
    instagram?: boolean;
    whatsapp?: boolean;
    aiAutoReply?: boolean;
    fbCommentAutoReply?: boolean;
    welcomeMessage?: string;
    aiSystemPrompt?: string;
    fbCommentKeywords?: string;
    fbCommentPublicReply?: string;
    fbCommentPrivateReply?: string;
    pusherAppId?: string;
    pusherKey?: string;
    pusherSecret?: string;
    pusherCluster?: string;
    metaPageId?: string;
    metaPageAccessToken?: string;
    metaWebhookVerifyToken?: string;
    whatsappPhoneNumberId?: string;
    whatsappAccessToken?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const GlobalSettingsSchema: Schema<IGlobalSettings> = new Schema(
  {
    googleTagManagerId: { type: String, default: '' },
    googleAnalyticsId: { type: String, default: '' },
    googleSearchConsoleMeta: { type: String, default: '' },
    facebookDomainVerification: { type: String, default: '' },
    metaPixelId: { type: String, default: '' },
    facebookAccessToken: { type: String, default: '' },
    facebookTestEventCode: { type: String, default: '' },
    tiktokPixelId: { type: String, default: '' },
    tiktokAccessToken: { type: String, default: '' },
    tiktokDomainVerification: { type: String, default: '' },
    tiktokTestEventCode: { type: String, default: '' },
    aiConfig: { type: Object, default: {} },
    messagingConfig: {
      type: Object,
      default: {
        enabled: false,
        websiteLiveChat: false,
        messenger: false,
        instagram: false,
        whatsapp: false,
        aiAutoReply: false,
        fbCommentAutoReply: false,
        welcomeMessage: 'আসসালামু আলাইকুম! Jia Pixel-এ স্বাগতম। কীভাবে সাহায্য করতে পারি?',
        fbCommentKeywords: 'price,dam,দাম,কত,order,অর্ডার,inbox,website',
        fbCommentPublicReply: 'ধন্যবাদ! আপনার ইনবক্সে বিস্তারিত পাঠানো হয়েছে।',
        fbCommentPrivateReply: 'আসসালামু আলাইকুম! আমাদের পোস্টে কমেন্ট করার জন্য ধন্যবাদ। আপনার ওয়েবসাইট/প্রজেক্ট সম্পর্কে বিস্তারিত জানাবেন?',
        pusherCluster: 'ap2',
      },
    },
  },
  {
    timestamps: true,
  }
);

const GlobalSettings: Model<IGlobalSettings> =
  mongoose.models.GlobalSettings ||
  mongoose.model<IGlobalSettings>('GlobalSettings', GlobalSettingsSchema);

export default GlobalSettings;

