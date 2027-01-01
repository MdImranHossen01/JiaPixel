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
    openRouterApiKey?: string;
  };
  messagingConfig?: {
    enabled?: boolean;
    websiteLiveChat?: boolean;
    messenger?: boolean;
    instagram?: boolean;
    whatsapp?: boolean;
    aiAutoReply?: boolean;
    fbCommentAutoReply?: boolean;
    mobileSmsCall?: boolean;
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
        mobileSmsCall: true,
        welcomeMessage: 'Hello! Welcome to Jia Pixel. How can we help you today?',
        fbCommentKeywords: 'price,dam,দাম,কত,koto,order,অর্ডার,inbox,ইনবক্স,website,ওয়েবসাইট,nite chai,নিতে চাই,agrohi,আগ্রহী,demo,ডেমো,demo din,ডেমো দিন,feature,feature jante chai,details,বিস্তারিত,kivabe,কীভাবে,eta kivabe somvob,interested,pp,pm,info,package,প্যাকেজ',
        fbCommentPublicReply: 'ধন্যবাদ! আপনার ইনবক্সে বিস্তারিত পাঠানো হয়েছে।',
        fbCommentPrivateReply: 'বিস্তারিত জানতে আমাদের ওয়েবসাইট ভিজিট করুন: https://www.jiapixel.com/ecommerce-website-for-small-business-in-bangladesh — আমাদের অফার সম্পর্কে কোনো প্রশ্ন থাকলে জানাতে পারেন।',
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

