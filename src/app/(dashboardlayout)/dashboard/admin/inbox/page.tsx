/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  MessageSquare,
  Send,
  RefreshCw,
  Search,
  Bot,
  PauseCircle,
  PlayCircle,
  Globe,
  Phone,
  FileText,
  CheckCircle2,
  Loader2,
  Tag,
  Save,
  Wifi,
  WifiOff,
  Image as ImageIcon,
  Settings,
  X,
  Trash2,
  Volume2,
  VolumeX,
  Plus,
  Sparkles,
  Receipt,
  CreditCard,
  Copy,
  MoreVertical,
  Archive,
  ArchiveRestore,
  User,
  Mail,
  Building2,
  MapPin,
  Mic,
  Square,
  ThumbsUp,
  EyeOff,
  Eye,
  Paperclip,
  Pencil,
  History,
  Printer,
  AlertTriangle,
  Check,
  CheckCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import Swal from 'sweetalert2';
import { UnifiedMessagingConfigCard } from '@/components/admin/UnifiedMessagingConfigCard';

type ChannelFilter = 'all' | 'unread' | 'website' | 'messenger' | 'fb_comment' | 'instagram' | 'whatsapp' | 'archived';

interface ConversationItem {
  _id: string;
  channel: 'website' | 'messenger' | 'instagram' | 'whatsapp' | 'fb_comment';
  externalId: string;
  postId?: string;
  postMessage?: string;
  postImage?: string;
  postUrl?: string;
  commentId?: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  businessName?: string;
  customerAddress?: string;
  customerAvatar?: string;
  customerProfileUrl?: string;
  status: 'open' | 'pending' | 'resolved';
  tags: string[];
  notes?: string;
  aiPaused: boolean;
  isArchived?: boolean;
  unreadCount: number;
  lastMessageText: string;
  lastMessageSender: 'customer' | 'admin' | 'ai';
  lastMessageAt: string;
  totalDue?: number;
}

interface MessageItem {
  _id: string;
  conversationId: string;
  sender: 'customer' | 'admin' | 'ai';
  senderName?: string;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'file' | 'audio' | 'video';
  externalMessageId?: string;
  deliveryStatus?: 'sent' | 'delivered' | 'read' | 'failed';
  createdAt: string;
}

const DEFAULT_QUICK_REPLIES = [
  {
    shortcut: 'Greeting',
    text: 'আসসালামু আলাইকুম! আপনার বিজনেসের জন্য কি ই-কমার্স ওয়েবসাইট নিতে চাচ্ছেন? জানালে আমি আমাদের লাইভ ডেমো ও বিস্তারিত পাঠিয়ে দিচ্ছি।',
  },
  {
    shortcut: 'Demo Link',
    text: 'আসসালামু আলাইকুম! আমাদের ই-কমার্স ওয়েবসাইটের লাইভ ডেমোগুলো দেখুন:\n\n🌐 https://janopriyo.com/\n🌐 https://www.hutbuzzmart.com/\n🌐 https://gentsity.shop/\n🌐 https://swapnobaz.com/\n🌐 https://elyjen.shop/\n🌐 https://dhakafairprice.com/\n🌐 https://www.trishnaelectronics.com/\n\nযেকোনো প্রশ্ন থাকলে জানাবেন।',
  },
  {
    shortcut: 'Features List',
    text: '📦 *প্যাকেজে যা যা সম্পূর্ণ ফ্রি অন্তর্ভুক্ত থাকছে:*\n\n✅ *১. হাই-স্পিড Cloud Hosting ও SSL (প্রথম ৬ মাস ফ্রি)*\nপিক সিজনেও সুপার-ফাস্ট স্পিড বজায় রাখতে প্রথম ৬ মাস প্রিমিয়াম ক্লাউড হোস্টিং ও SSL সার্টিফিকেট সম্পূর্ণ ফ্রি।\n\n✅ *২. ফ্রি DNS সেটআপ*\nআপনি চাইলে নিজের পছন্দমতো ডোমেইন (.com, .shop, .com.bd ইত্যাদি) নিজে কিনতে পারবেন। অথবা আমাদের কাছ থেকেও সম্পূর্ণ মার্কেট প্রাইসে ডোমেইন কিনতে পারবেন। ডোমেইন কানেকশন ও DNS সেটআপ আমরা সম্পূর্ণ ফ্রিতে করে দেব।\n\n✅ *৩. AI Chatbot Integration*\n২৪/৭ গ্রাহকসেবার জন্য স্মার্ট AI Virtual Sales Assistant।\n\n✅ *৪. Unlimited Product Upload*\nযত খুশি প্রোডাক্ট, ক্যাটাগরি ও ভ্যারিয়েন্ট আপলোড করার সুবিধা।\n\n✅ *৫. Unlimited Order Management*\nকোনো মাসিক অর্ডার লিমিট বা অতিরিক্ত ট্রানজ্যাকশন ফি ছাড়াই আনলিমিটেড অর্ডার প্রসেসিং।\n\n✅ *৬. Push Notification + PWA App*\nমোবাইল ও ডেস্কটপে নতুন অর্ডারের ইনস্ট্যান্ট রিয়েল-টাইম পুশ নোটিফিকেশন।\n\n✅ *৭. POS Counter Billing & Printing*\nPOS কাউন্টার বিলিং, ৮০মিমি থার্মাল রিসিট ও বারকোড স্টিকার প্রিন্টিং সুবিধা।\n\n✅ *৮. Advanced Server-Side Tracking*\nFacebook CAPI, TikTok CAPI এবং Meta Pixel ইন্টিগ্রেশন ও ট্র্যাকিং কনফিগারেশন।\n\n✅ *৯. Courier & Payment Gateway Integration*\nPathao, RedX, Steadfast এবং bKash, Nagad ও SSLCommerz ইন্টিগ্রেশন।\n\n✅ *১০. Double-Entry Accounting & Business Reports*\nলাভ-ক্ষতি, সেলস, পারচেজ ও এক্সপেন্সসহ মোট ৮ ধরনের বিজনেস রিপোর্ট।\n\n✅ *১১. Step-by-Step Video Tutorial*\nসম্পূর্ণ প্ল্যাটফর্ম পরিচালনার জন্য বিস্তারিত ভিডিও টিউটোরিয়াল সিরিজ।\n\n✅ *১২. Lifetime Technical Support*\nJiaPixel Cloud Infrastructure-এ লাইফটাইম ফ্রি মেইনটেন্যান্স ও বাগ-ফিক্সিং সাপোর্ট।\n\n🎯 *একটি সম্পূর্ণ ই-কমার্স বিজনেস পরিচালনার জন্য প্রয়োজনীয় সবকিছু এক প্যাকেজেই!*',
  },
  {
    shortcut: 'Price',
    text: 'আমাদের ফুল রেডি ই-কমার্স ওয়েবসাইট প্যাকেজ মাত্র ৳৩,৫০০ টাকা (অ্যাডমিন প্যানেল, কুরিয়ার ইন্টিগ্রেশন, ফেসবুক পিক্সেল/CAPI, ল্যান্ডিং পেজ সবসহ)।',
  },
  {
    shortcut: 'Payment',
    text: 'অর্ডার কনফার্ম / পেমেন্ট করতে নিচের মাধ্যমে টাকা পাঠিয়ে স্ক্রিনশট বা লাস্ট ৪ ডিজিট জানাবেন:\n\nbKash (Personal): 01919011101\n\nBank: Islami Bank Bangladesh PLC\nTitle: MD IMRAN HOSSEN\nAccount: 20503050203083010\nBranch: Matlab, Chandpur\nRouting No: 125131188',
  },
  {
    shortcut: 'Info Needed',
    text: 'ওয়েবসাইট রেডি করার জন্য নিচের তথ্যগুলো দিন:\n১. শপের নাম ও লোগো\n২. শপের ঠিকানা (Address)\n৩. জিমেইল ও মোবাইল নম্বর\n৪. ফেসবুক পেজ লিংক (যদি থাকে)',
  },
  {
    shortcut: 'Site Ready',
    text: 'আপনার ওয়েবসাইট রেডি হয়ে গেছে। আপনার ইমেইল দিয়ে লগইন করে চেক করুন — এখন লগইন করতে পাসওয়ার্ড লাগবে না। লগইন করার পর সেটিংস থেকে আপনার নিজের পাসওয়ার্ড সেট করে নেবেন।',
  },
  {
    shortcut: 'Browser Extension',
    text: 'আপনার ওয়েবসাইটের ব্রাউজার এক্সটেনশন নিচের লিংক থেকে ডাউনলোড করে ভিডিও দেখে ব্যবহার করুন:\n\n🔗 https://drive.google.com/file/d/19NCeANpTL5vI-yCjmAOIhSpwtt_hKqYE/view',
  },
  {
    shortcut: 'Multi-Tenant Extension',
    text: 'আপনার মাল্টি-টেন্যান্ট ওয়েবসাইটের ব্রাউজার এক্সটেনশন নিচের লিংক থেকে ডাউনলোড করে ভিডিও দেখে ব্যবহার করুন:\n\n🔗 https://drive.google.com/file/d/1XRN6a9QtOjtqi0NqghCcUqRiRLzC4e5c/view?usp=drive_link',
  },
  {
    shortcut: 'Google Meet',
    text: 'এই গুগল মিট লিংকে জয়েন করুন:\n\n🔗 https://meet.google.com/juu-sgxp-ajy',
  },
  {
    shortcut: 'Video Guidelines',
    text: 'ওয়েবসাইট পরিচালনার গাইডলাইন বুঝতে নিচের ভিডিওগুলো দেখুন:\n\n🎥 https://www.youtube.com/playlist?list=PLY4tuu-5ESSw\n\nআরও কয়েকটি ভিডিও তৈরি করে খুব শীঘ্রই এই প্লেলিস্টে যুক্ত করে দেব।',
  },
  {
    shortcut: 'Multi-Tenant Tutorials',
    text: 'মাল্টি-টেন্যান্ট ওয়েবসাইট পরিচালনার গাইডলাইন বুঝতে নিচের ভিডিও টিউটোরিয়ালগুলো দেখুন:\n\n🎥 ১. https://youtu.be/rYllyKc-Hao\n🎥 ২. https://youtu.be/gycHq72Cl80\n🎥 ৩. https://youtu.be/iaUWaFUd3Dk',
  },
  {
    shortcut: 'Domain & DNS',
    text: 'আপনার ডোমেইন কেনা থাকলে অথবা নিজে কিনে নিলে আপনার ডোমেইনের Custom DNS / Nameserver-এ নিচের ২টি অ্যাড করে দিন:\n\n🔹 alina.ns.cloudflare.com\n🔹 brodie.ns.cloudflare.com\n\nঅথবা নিজে কিনতে না পারলে আমাদের সহযোগিতা নিতে পারেন। সেক্ষেত্রে ডোমেইন চার্জ মার্কেট প্রাইসে:\n• .shop ডোমেইন — ২০০ টাকা (১ বছর)\n• .com ডোমেইন — ১,৫০০ টাকা (১ বছর)\n\nআমরা মার্কেট প্রাইসে ডোমেইন কিনে ওয়েবসাইট লাইভ করে আপনার অ্যাকাউন্টে ট্রান্সফার করে দেব।',
  },
];

const CUSTOMER_LABELS = [
  'Requested',
  'Lead',
  'Real',
  'Need Contact',
  'Contacted',
  'Confirm',
  'Need to Contact Again',
  'Ordered',
  'Processing',
  'Ready to Deliver',
  'Delivered',
  'Due',
  'Paid',
  'Client',
  'Canceled',
  'Fake',
  'Interested',
  'Need Followup',
];

const SUGGESTED_TAGS = ['Interested', 'Lead', 'Ordered', 'Delivered', 'Due', 'Paid', 'Client', 'Need Followup', 'Fake'];

function isGenericCustomerName(name?: string | null): boolean {
  const n = String(name || '').trim();
  if (!n) return true;
  return /^(Visitor(\s+#[A-Z0-9]+)?|(WEBSITE|MESSENGER|INSTAGRAM|WHATSAPP)\s+User)$/i.test(n);
}

/**
 * Display Priority:
 * 1. Real Name (manual / FB / IG / WA profile name)
 * 2. Phone Number (wins over Email if both exist)
 * 3. Email Address
 * 4. Fallback Visitor / Channel code
 */
function getConversationDisplayName(conv: Pick<ConversationItem, 'customerName' | 'customerPhone' | 'customerEmail' | 'externalId'>): string {
  const realName = !isGenericCustomerName(conv.customerName) ? conv.customerName.trim() : '';
  if (realName) return realName;
  if (conv.customerPhone?.trim()) return conv.customerPhone.trim();
  if (conv.customerEmail?.trim()) return conv.customerEmail.trim();
  return conv.customerName?.trim() || `Visitor #${String(conv.externalId || '').slice(-4).toUpperCase()}`;
}

function playInboxChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {}
}

function UserAvatar({
  name,
  avatarUrl,
  size = 'md',
}: {
  name: string;
  avatarUrl?: string;
  size?: 'sm' | 'md';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const cleanName = String(name || '').replace(/^@/, '').trim();
  const words = cleanName.split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2 && !/^\d+$/.test(cleanName)
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : cleanName && !/^\d+$/.test(cleanName)
      ? cleanName.slice(0, 2).toUpperCase()
      : '#';

  const dimClass = size === 'sm' ? 'h-8 w-8 text-[11px]' : 'h-9 w-9 text-xs';

  if (avatarUrl && !imgFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={name || 'User'}
        onError={() => setImgFailed(true)}
        className={`${dimClass} rounded-full object-cover border border-border shrink-0 bg-muted`}
      />
    );
  }

  return (
    <span
      className={`${dimClass} rounded-full inline-flex items-center justify-center shrink-0 bg-primary/15 text-primary border border-primary/25 font-bold select-none`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

function ChannelBadge({ channel }: { channel: string }) {
  const label =
    channel === 'whatsapp'
      ? 'WhatsApp'
      : channel === 'messenger'
      ? 'Messenger'
      : channel === 'fb_comment'
      ? 'FB Comment'
      : channel === 'instagram'
      ? 'Instagram'
      : 'Website';
  return (
    <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 capitalize font-semibold">
      {label}
    </Badge>
  );
}

export default function JiaPixelUnifiedInboxPage() {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [counts, setCounts] = useState({
    all: 0,
    unread: 0,
    website: 0,
    messenger: 0,
    instagram: 0,
    whatsapp: 0,
    fb_comment: 0,
    archived: 0,
  });
  const [commentReplyMode, setCommentReplyMode] = useState<'public' | 'private'>('public');
  const [expandPost, setExpandPost] = useState(false);
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [showMobileDetails, setShowMobileDetails] = useState(false);
  const [showNewWaChat, setShowNewWaChat] = useState(false);
  const [newWaPhone, setNewWaPhone] = useState('');
  const [newWaName, setNewWaName] = useState('');
  const [newWaTplName, setNewWaTplName] = useState('hello_world');
  const [newWaTplLang, setNewWaTplLang] = useState('en_US');
  const [startingWaChat, setStartingWaChat] = useState(false);
  const deepLinkHandledRef = useRef(false);
  const [config, setConfig] = useState<any>(null);
  const [settingsState, setSettingsState] = useState<any>({ messagingConfig: {} });
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [labelFilter, setLabelFilter] = useState<string>('all');
  const [customLabelInput, setCustomLabelInput] = useState('');
  const [search, setSearch] = useState('');
  const [showSearchSuggestions, setShowSearchSuggestions] = useState(false);
  const [activeConv, setActiveConv] = useState<ConversationItem | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [sending, setSending] = useState(false);
  const [pusherConnected, setPusherConnected] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [editingNote, setEditingNote] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [businessNameDraft, setBusinessNameDraft] = useState('');
  const [phoneDraft, setPhoneDraft] = useState('');
  const [emailDraft, setEmailDraft] = useState('');
  const [addressDraft, setAddressDraft] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notifPerm, setNotifPerm] = useState<string>('default');
  const bgUnreadRef = useRef<number>(0);
  const origAdminTitleRef = useRef<string>('');
  const knownConvIdsRef = useRef<Set<string>>(new Set());
  const channelFilterRef = useRef<ChannelFilter>('all');
  const [clientRequests, setClientRequests] = useState<any[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [syncLead, setSyncLead] = useState<any>(null);
  const [billSummary, setBillSummary] = useState<any>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [editingBill, setEditingBill] = useState<any | null>(null);
  const [historyBillId, setHistoryBillId] = useState<string | null>(null);
  const [invClientName, setInvClientName] = useState('');
  const [invBusinessName, setInvBusinessName] = useState('');
  const [invClientPhone, setInvClientPhone] = useState('');
  const [invClientEmail, setInvClientEmail] = useState('');
  const [invClientAddress, setInvClientAddress] = useState('Bangladesh');
  const [invCurrency, setInvCurrency] = useState<'BDT' | 'USD'>('BDT');
  const [invItems, setInvItems] = useState<{ name: string; quantity: number; price: number }[]>([
    { name: 'E-Commerce Website Package', quantity: 1, price: 3500 },
  ]);
  const [invMaintenance, setInvMaintenance] = useState('0');
  const [invDiscountType, setInvDiscountType] = useState<'fixed' | 'percentage'>('fixed');
  const [invDiscountValue, setInvDiscountValue] = useState('0');
  const [invPrevDue, setInvPrevDue] = useState('0');
  const [invPaid, setInvPaid] = useState('0');
  const [invMethod, setInvMethod] = useState('bKash');
  const [invRenewDate, setInvRenewDate] = useState('');
  const [invRenewFee, setInvRenewFee] = useState('0');
  const [invAdminNote, setInvAdminNote] = useState('');
  const [invPasteToChat, setInvPasteToChat] = useState(true);
  const [creatingInv, setCreatingInv] = useState(false);
  const [payBillId, setPayBillId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('bKash');
  const [payNote, setPayNote] = useState('');
  const [recordingPay, setRecordingPay] = useState(false);
  const [addingLead, setAddingLead] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [templates, setTemplates] = useState<{ shortcut: string; text: string }[]>(DEFAULT_QUICK_REPLIES);
  const [showAddTemplate, setShowAddTemplate] = useState(false);
  const [newTplShortcut, setNewTplShortcut] = useState('');
  const [newTplText, setNewTplText] = useState('');
  const [savingTpl, setSavingTpl] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const activeConvIdRef = useRef<string | null>(null);
  const soundEnabledRef = useRef<boolean>(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastTypingSentRef = useRef<number>(0);

  // Auto-grow reply textarea height as text increases (typing, paste, template, AI draft)
  useEffect(() => {
    setEditingNote(false);
  }, [activeConv?._id]);

  useEffect(() => {
    const el = replyTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [replyText, activeConv?._id]);

  const buildWaHref = (raw?: string) => {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length < 7) return '';
    if (digits.startsWith('01') && digits.length === 11) return `https://wa.me/88${digits}`;
    if (digits.startsWith('8801') && digits.length === 13) return `https://wa.me/${digits}`;
    return `https://wa.me/${digits}`;
  };

  const getCustomerProfileHref = (conv: ConversationItem | null) => {
    if (!conv) return '';
    if (conv.channel === 'instagram') {
      if (conv.customerProfileUrl) return conv.customerProfileUrl;
      const handle = (conv.customerName || '').trim();
      if (handle.startsWith('@') && handle.length > 1) {
        return `https://www.instagram.com/${encodeURIComponent(handle.slice(1))}/`;
      }
      return '';
    }
    if (conv.channel === 'fb_comment') {
      if (conv.postUrl) return conv.postUrl;
      const name = (conv.customerName || '').trim();
      if (name && !isGenericCustomerName(name)) {
        return `https://www.facebook.com/search/people/?q=${encodeURIComponent(name)}`;
      }
      return '';
    }
    if (conv.channel === 'messenger') {
      const name = (conv.customerName || '').trim();
      if (name && !isGenericCustomerName(name)) {
        return `https://www.facebook.com/search/people/?q=${encodeURIComponent(name)}`;
      }
      return '';
    }
    if (conv.channel === 'whatsapp') {
      return buildWaHref(conv.customerPhone || conv.externalId);
    }
    if (conv.customerProfileUrl) return conv.customerProfileUrl;
    return '';
  };

  const handleSaveInlineNote = async () => {
    setEditingNote(false);
    if (!activeConv) return;
    const trimmed = notesDraft.trim();
    if (trimmed === (activeConv.notes || '').trim()) return;
    await patchConversation({ notes: trimmed });
    const phone = (phoneDraft || activeConv.customerPhone || '').trim();
    if (phone && syncLead) {
      fetch('/api/whatsapp-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          quickNote: trimmed,
        }),
      })
        .then(() => fetchSyncData(phone))
        .catch(() => {});
    }
  };
  const [commentStates, setCommentStates] = useState<
    Record<string, { liked?: boolean; hidden?: boolean; deleted?: boolean; busy?: boolean }>
  >({});

  const handleCommentAction = async (
    commentId: string,
    action: 'like' | 'unlike' | 'hide' | 'unhide' | 'delete',
    messageId?: string
  ) => {
    if (!commentId) return;
    if (action === 'delete') {
      const confirm = await Swal.fire({
        title: 'Delete Facebook Comment?',
        text: 'This will permanently delete the comment from your Facebook Post.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Delete',
      });
      if (!confirm.isConfirmed) return;
    }
    setCommentStates((prev) => ({
      ...prev,
      [commentId]: { ...prev[commentId], busy: true },
    }));
    try {
      const res = await fetch('/api/inbox/comment-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commentId, action, messageId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Comment action failed');

      setCommentStates((prev) => {
        const cur = prev[commentId] || {};
        return {
          ...prev,
          [commentId]: {
            ...cur,
            busy: false,
            liked: action === 'like' ? true : action === 'unlike' ? false : cur.liked,
            hidden: action === 'hide' ? true : action === 'unhide' ? false : cur.hidden,
            deleted: action === 'delete' ? true : cur.deleted,
          },
        };
      });

      if (action === 'delete' && messageId) {
        setMessages((prev) =>
          prev.map((msg) =>
            msg._id === messageId ? { ...msg, text: `${msg.text}\n[Deleted from Facebook]` } : msg
          )
        );
      }
      const labels: Record<string, string> = {
        like: 'Comment liked',
        unlike: 'Like removed',
        hide: 'Comment hidden from post',
        unhide: 'Comment unhidden',
        delete: 'Comment deleted from Facebook',
      };
      toast.success(labels[action] || 'Done');
    } catch (err: any) {
      setCommentStates((prev) => ({
        ...prev,
        [commentId]: { ...prev[commentId], busy: false },
      }));
      toast.error(err?.message || 'Comment action failed');
    }
  };

  const notifyAdminTyping = (conv: ConversationItem | null) => {
    if (!conv || conv.channel !== 'website') return;
    const now = Date.now();
    if (now - lastTypingSentRef.current < 3000) return;
    lastTypingSentRef.current = now;
    fetch('/api/inbox/typing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: conv._id }),
    }).catch(() => {});
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('inbox_sound_enabled');
      if (saved === 'false') {
        setSoundEnabled(false);
        soundEnabledRef.current = false;
      }
      if ('Notification' in window) {
        setNotifPerm(Notification.permission);
      }
      origAdminTitleRef.current = document.title;
      const resetTitle = () => {
        if (!document.hidden) {
          bgUnreadRef.current = 0;
          if (origAdminTitleRef.current) document.title = origAdminTitleRef.current;
        }
      };
      document.addEventListener('visibilitychange', resetTitle);
      window.addEventListener('focus', resetTitle);
      return () => {
        document.removeEventListener('visibilitychange', resetTitle);
        window.removeEventListener('focus', resetTitle);
      };
    }
  }, []);

  const requestDesktopNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast.error('Browser notifications not supported');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    if (perm === 'granted') {
      toast.success('Desktop notifications enabled!');
    } else {
      toast.info('Please allow notifications in browser settings');
    }
  };

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    if (typeof window !== 'undefined') {
      localStorage.setItem('inbox_sound_enabled', String(soundEnabled));
    }
  }, [soundEnabled]);

  useEffect(() => {
    activeConvIdRef.current = activeConv?._id || null;
  }, [activeConv]);

  const fetchConversations = useCallback(async () => {
    setLoadingList(true);
    try {
      const params = new URLSearchParams();
      if (channelFilter !== 'all') params.set('channel', channelFilter);
      if (labelFilter !== 'all') params.set('label', labelFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await fetch(`/api/inbox/conversations?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || 'Failed to load inbox');
        return;
      }
      setConversations(data.conversations || []);
      if (data.counts) setCounts(data.counts);
      if (data.config) {
        setConfig(data.config);
        if (Array.isArray(data.config.quickReplies) && data.config.quickReplies.length > 0) {
          setTemplates(data.config.quickReplies);
        }
      }
    } catch {
      toast.error('Failed to load conversations');
    } finally {
      setLoadingList(false);
    }
  }, [channelFilter, labelFilter, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchConversations();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchConversations]);

  const loadFullConfig = async () => {
    try {
      const res = await fetch('/api/inbox/config');
      const data = await res.json();
      if (res.ok) {
        setSettingsState({ messagingConfig: data.messagingConfig || {} });
      }
    } catch {}
  };

  const [togglingOnline, setTogglingOnline] = useState(false);

  const handleStartWhatsAppChat = useCallback(
    async (opts: {
      phone: string;
      customerName?: string;
      businessName?: string;
      customerEmail?: string;
      customerAddress?: string;
      sendTemplate?: boolean;
      templateName?: string;
      templateLang?: string;
    }) => {
      const cleanPhone = opts.phone.trim();
      if (!cleanPhone) {
        toast.error('Enter a WhatsApp phone number');
        return;
      }
      setStartingWaChat(true);
      try {
        const res = await fetch('/api/inbox/conversations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(opts),
        });
        const data = await res.json();
        if (data.conversation) {
          setConversations((prev) => {
            const exists = prev.some((c) => c._id === data.conversation._id);
            return exists
              ? prev.map((c) => (c._id === data.conversation._id ? data.conversation : c))
              : [data.conversation, ...prev];
          });
          openConversation(data.conversation);
          if (data.message) {
            setMessages((prev) =>
              prev.some((m) => m._id === data.message._id) ? prev : [...prev, data.message]
            );
          }
        }
        if (!res.ok) {
          toast.error(data.message || 'Could not send WhatsApp template');
          return;
        }
        setShowNewWaChat(false);
        setNewWaPhone('');
        setNewWaName('');
        toast.success(
          opts.sendTemplate
            ? `WhatsApp template "${opts.templateName || 'hello_world'}" sent!`
            : 'WhatsApp chat opened!'
        );
      } catch {
        toast.error('Failed to open WhatsApp chat');
      } finally {
        setStartingWaChat(false);
      }
    },
    []
  );

  // Auto-open customer WhatsApp chat when navigated from Manage Requests (?startPhone=...)
  useEffect(() => {
    if (deepLinkHandledRef.current || typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const startPhone = sp.get('startPhone')?.trim();
    if (!startPhone) return;
    deepLinkHandledRef.current = true;
    handleStartWhatsAppChat({
      phone: startPhone,
      customerName: sp.get('startName') || undefined,
      businessName: sp.get('startBiz') || undefined,
      customerEmail: sp.get('startEmail') || undefined,
      customerAddress: sp.get('startAddress') || undefined,
      sendTemplate: false,
    });
    window.history.replaceState({}, '', window.location.pathname);
  }, [handleStartWhatsAppChat]);

  const handleToggleSupportOnline = async () => {
    const nextOnline = !(config?.supportOnline !== false);
    setTogglingOnline(true);
    try {
      const res = await fetch('/api/inbox/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supportOnline: nextOnline }),
      });
      if (!res.ok) throw new Error('Failed to update status');
      setConfig((prev: any) => ({ ...(prev || {}), supportOnline: nextOnline }));
      toast.success(nextOnline ? 'Customer Support is now Online' : 'Customer Support is now Offline');
    } catch {
      toast.error('Failed to update online status');
    } finally {
      setTogglingOnline(false);
    }
  };

  const handleToggleSettings = () => {
    const next = !showSettings;
    setShowSettings(next);
    if (next) loadFullConfig();
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await fetch('/api/inbox/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messagingConfig: settingsState.messagingConfig,
          ...(geminiKeyInput.trim() ? { geminiApiKey: geminiKeyInput.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Save failed');
      toast.success('Messaging settings saved!');
      setGeminiKeyInput('');
      fetchConversations();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const openConversation = async (conv: ConversationItem) => {
    setActiveConv(conv);
    setNotesDraft(conv.notes || '');
    setNameDraft(isGenericCustomerName(conv.customerName) ? '' : conv.customerName || '');
    setBusinessNameDraft(conv.businessName || '');
    setPhoneDraft(conv.customerPhone || '');
    setEmailDraft(conv.customerEmail || '');
    setAddressDraft(conv.customerAddress || '');
    setShowSearchSuggestions(false);
    setLoadingMsgs(true);
    try {
      const res = await fetch(`/api/inbox/messages?conversationId=${encodeURIComponent(conv._id)}`);
      const data = await res.json();
      if (res.ok) {
        setMessages(data.messages || []);
        const freshConv = data.conversation || { ...conv, unreadCount: 0 };
        setActiveConv((prev) => (prev && prev._id === conv._id ? { ...prev, ...freshConv, unreadCount: 0 } : prev));
        setConversations((prev) =>
          prev.map((c) => (c._id === conv._id ? { ...c, ...freshConv, unreadCount: 0 } : c))
        );
      }
    } catch {
      toast.error('Failed to load messages');
    } finally {
      setLoadingMsgs(false);
    }
  };

  useEffect(() => {
    const key = config?.pusherKey;
    const cluster = config?.pusherCluster || 'ap2';
    if (!key) return;

    let ws: WebSocket | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;

    try {
      ws = new WebSocket(
        `wss://ws-${cluster}.pusher.com/app/${encodeURIComponent(key)}?protocol=7&client=js&version=8.4.0&flash=false`
      );
      ws.onopen = () => setPusherConnected(true);
      ws.onclose = () => setPusherConnected(false);
      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          if (parsed.event === 'pusher:connection_established' && ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ event: 'pusher:subscribe', data: { channel: 'unified-inbox' } }));
          } else if (parsed.event === 'message-status' && parsed.data) {
            const payload = typeof parsed.data === 'string' ? JSON.parse(parsed.data) : parsed.data;
            const convId = payload?.conversationId;
            const nextStatus = payload?.deliveryStatus as MessageItem['deliveryStatus'] | undefined;
            if (convId && nextStatus && activeConvIdRef.current === convId) {
              const upToTime = payload?.upToCreatedAt ? new Date(payload.upToCreatedAt).getTime() : 0;
              setMessages((prev) =>
                prev.map((m) => {
                  if (m.sender === 'customer') return m;
                  const exactMatch =
                    (payload.messageId && m._id === payload.messageId) ||
                    (payload.externalMessageId && m.externalMessageId === payload.externalMessageId);
                  if (exactMatch) {
                    return { ...m, deliveryStatus: nextStatus };
                  }
                  if (nextStatus === 'read' && upToTime && new Date(m.createdAt).getTime() <= upToTime) {
                    return { ...m, deliveryStatus: 'read' };
                  }
                  return m;
                })
              );
            }
          } else if (parsed.event === 'new-message' && parsed.data) {
            const payload = typeof parsed.data === 'string' ? JSON.parse(parsed.data) : parsed.data;
            const incomingMsg: MessageItem | undefined = payload?.message;
            const incomingConv: ConversationItem | undefined = payload?.conversation;
            const convId = payload?.conversationId;
            if (incomingMsg && convId && activeConvIdRef.current === convId) {
              setMessages((prev) =>
                prev.some((m) => m._id === incomingMsg._id) ? prev : [...prev, incomingMsg]
              );
              if (incomingConv?.customerPhone) {
                setActiveConv((prev) =>
                  prev && prev._id === convId && prev.customerPhone !== incomingConv.customerPhone
                    ? { ...prev, customerPhone: incomingConv.customerPhone }
                    : prev
                );
                setPhoneDraft((prev) => (prev ? prev : incomingConv.customerPhone || ''));
              }
            }
            if (incomingMsg?.sender === 'customer') {
              if (soundEnabledRef.current) {
                playInboxChime();
              }
              if (typeof document !== 'undefined' && document.hidden) {
                bgUnreadRef.current += 1;
                const baseTitle = origAdminTitleRef.current || 'Unified Inbox';
                document.title = `(${bgUnreadRef.current}) New Message • ${baseTitle}`;
                if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
                  try {
                    const senderTitle = incomingConv ? getConversationDisplayName(incomingConv) : (incomingMsg.senderName || 'Customer');
                    const n = new Notification(`New message from ${senderTitle}`, {
                      body: incomingMsg.text || 'Sent an attachment',
                      tag: convId || 'unified-inbox',
                    });
                    n.onclick = () => {
                      window.focus();
                      n.close();
                    };
                  } catch {
                    // ignore notification error
                  }
                }
              }
            }
            if (convId) {
              const createdMs = (incomingConv as any)?.createdAt ? new Date((incomingConv as any).createdAt).getTime() : 0;
              const updatedMs = (incomingConv as any)?.updatedAt ? new Date((incomingConv as any).updatedAt).getTime() : 0;
              const isJustCreated = createdMs > 0 && Math.abs(updatedMs - createdMs) < 3000;
              const isBrandNewConv = Boolean(
                incomingConv &&
                  !knownConvIdsRef.current.has(convId) &&
                  (isJustCreated || channelFilterRef.current === 'all')
              );
              if (isBrandNewConv && incomingConv) {
                knownConvIdsRef.current.add(convId);
                const ch = incomingConv.channel as keyof typeof counts;
                setCounts((c) => ({
                  ...c,
                  all: c.all + 1,
                  unread: incomingMsg?.sender === 'customer' ? c.unread + 1 : c.unread,
                  ...(ch && ch in c ? { [ch]: (c[ch] || 0) + 1 } : {}),
                }));
              }
              setConversations((prev) => {
                const idx = prev.findIndex((c) => c._id === convId);
                if (idx !== -1) {
                  const target = prev[idx];
                  const isOpen = activeConvIdRef.current === convId;
                  const updated: ConversationItem = {
                    ...target,
                    ...(incomingConv || {}),
                    lastMessageText: incomingMsg?.text || incomingConv?.lastMessageText || target.lastMessageText,
                    lastMessageSender: incomingMsg?.sender || target.lastMessageSender,
                    lastMessageAt: incomingMsg?.createdAt || new Date().toISOString(),
                    unreadCount: isOpen ? 0 : (incomingConv?.unreadCount ?? target.unreadCount),
                  };
                  const rest = prev.filter((c) => c._id !== convId);
                  return [updated, ...rest];
                }
                if (
                  incomingConv &&
                  (channelFilterRef.current === 'all' ||
                    channelFilterRef.current === 'unread' ||
                    channelFilterRef.current === incomingConv.channel)
                ) {
                  return [incomingConv, ...prev];
                }
                return prev;
              });
            }
          }
        } catch {}
      };
      pingTimer = setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ event: 'pusher:ping', data: {} }));
        }
      }, 60000);
    } catch {
      setPusherConnected(false);
    }

    return () => {
      if (pingTimer) clearInterval(pingTimer);
      if (ws) ws.close();
    };
  }, [config?.pusherKey, config?.pusherCluster, fetchConversations]);

  useEffect(() => {
    knownConvIdsRef.current = new Set(conversations.map((c) => c._id));
  }, [conversations]);

  useEffect(() => {
    channelFilterRef.current = channelFilter;
  }, [channelFilter]);

  useEffect(() => {
    setPendingFile(null);
    setMediaUrl('');
    setShowMobileDetails(false);
    setExpandPost(false);
  }, [activeConv?._id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchSyncData = useCallback(async (phone?: string) => {
    const cleanPhone = phone?.trim();
    if (!cleanPhone || cleanPhone.replace(/\D/g, '').length < 7) {
      setClientRequests([]);
      setSyncLead(null);
      setBillSummary(null);
      return;
    }
    setLoadingRequests(true);
    try {
      const [reqRes, syncRes] = await Promise.all([
        fetch(`/api/inbox/customer-orders?phone=${encodeURIComponent(cleanPhone)}`),
        fetch(`/api/whatsapp-sync?phone=${encodeURIComponent(cleanPhone)}`),
      ]);
      if (reqRes.ok) {
        const d = await reqRes.json();
        setClientRequests(d.requests || []);
      }
      if (syncRes.ok) {
        const sd = await syncRes.json();
        setSyncLead(sd.lead || null);
        setBillSummary(sd.billSummary || null);
      }
    } catch {
      // ignore
    } finally {
      setLoadingRequests(false);
    }
  }, []);

  useEffect(() => {
    fetchSyncData(activeConv?.customerPhone);
  }, [activeConv?.customerPhone, activeConv?._id, fetchSyncData]);

  const handleGenerateAiDraft = async () => {
    if (!activeConv || generatingAi) return;
    setGeneratingAi(true);
    try {
      const res = await fetch('/api/inbox/ai-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: activeConv._id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'AI draft failed');
      setReplyText(data.draft || '');
      toast.success('AI draft ready!');
    } catch (err: any) {
      toast.error(err?.message || 'AI draft failed');
    } finally {
      setGeneratingAi(false);
    }
  };

  const PAYMENT_METHODS_TEXT = [
    '💳 *পেমেন্ট মাধ্যম:*',
    '• *bKash (Personal):* 01919011101',
    '',
    '🏦 *ব্যাংক ট্রান্সফার:*',
    '• Bank: Islami Bank Bangladesh PLC',
    '• Title: MD IMRAN HOSSEN',
    '• Account: 20503050203083010',
    '• Branch: Matlab, Chandpur',
    '• Routing No: 125131188',
  ].join('\n');

  const buildBillInvoiceMessage = (bill: any) => {
    const cur = bill.currency === 'USD' ? '$' : '৳';
    const total = Number(bill.gTotal || bill.total || 0);
    const paid = Number(bill.cashIn || 0);
    const due = Math.max(0, Number(bill.currentBillDue ?? bill.due ?? total - paid));
    const shareUrl =
      bill.shareUrl ||
      bill.publicUrl ||
      (bill.invoiceNo && typeof window !== 'undefined' ? `${window.location.origin}/bills/${bill.invoiceNo}` : '');
    const namePart = bill.clientName ? ` ${bill.clientName}` : '';
    const lines = [`আসসালামু আলাইকুম${namePart}!`, '', `🧾 *ইনভয়েস #${bill.invoiceNo}*`];
    if (Array.isArray(bill.items) && bill.items.length > 0) {
      bill.items.forEach((it: any) => {
        const itemName = it.name || it.description || 'Service';
        const qty = Number(it.quantity || 1);
        const lineTotal = qty * Number(it.price || 0);
        lines.push(`• ${itemName}${qty > 1 ? ` (${qty}×)` : ''} — ${cur}${lineTotal.toLocaleString()}`);
      });
    }
    lines.push('', '📊 *বিল সামারি:*');
    lines.push(`• মোট বিল: *${cur}${total.toLocaleString()}*`);
    lines.push(`• পরিশোধিত: *${cur}${paid.toLocaleString()}*`);
    if (due > 0) {
      lines.push(`• অবশিষ্ট বকেয়া (Due): *${cur}${due.toLocaleString()}*`);
    } else {
      lines.push(`• স্ট্যাটাস: *সম্পূর্ণ পরিশোধিত (Paid) ✅*`);
    }
    if (shareUrl) {
      lines.push('', '🔗 *ইনভয়েস লিংক:*', shareUrl);
    }
    if (due > 0) {
      lines.push('', PAYMENT_METHODS_TEXT, '', 'পেমেন্ট করে অনুগ্রহ করে স্ক্রিনশট/লাস্ট ৪ ডিজিট জানাবেন। ধন্যবাদ — *JIA Pixel*');
    } else {
      lines.push('', 'ধন্যবাদ — *JIA Pixel*');
    }
    return lines.join('\n');
  };

  const buildInstallmentReceiptMessage = (bill: any, instNum: number) => {
    const payments = Array.isArray(bill.payments) ? bill.payments : [];
    let paidSoFar = 0;
    let targetPay: any = null;
    for (let i = 0; i < payments.length; i++) {
      paidSoFar += Number(payments[i].amount || 0);
      if (i + 1 === instNum) {
        targetPay = payments[i];
        break;
      }
    }
    if (!targetPay) return '';
    const cur = bill.currency === 'USD' ? '$' : '৳';
    const total = Number(bill.gTotal || bill.total || 0);
    const remainingDue = Math.max(0, total - paidSoFar);
    const shareUrl =
      bill.shareUrl ||
      bill.publicUrl ||
      (bill.invoiceNo && typeof window !== 'undefined' ? `${window.location.origin}/bills/${bill.invoiceNo}` : '');
    return [
      `আসসালামু আলাইকুম ${bill.clientName || ''}!`,
      `আপনার ইনভয়েস #${bill.invoiceNo}-এর পেমেন্ট রিসিট (কিস্তি #${instNum}):`,
      `• প্রাপ্ত টাকা: *${cur}${Number(targetPay.amount || 0).toLocaleString()}* (${targetPay.method || 'Cash'})`,
      `• মোট বিল: ${cur}${total.toLocaleString()}`,
      `• মোট পরিশোধিত: ${cur}${paidSoFar.toLocaleString()}`,
      `• অবশিষ্ট বকেয়া: *${cur}${remainingDue.toLocaleString()}*`,
      ...(shareUrl ? [`ইনভয়েস লিংক: ${shareUrl}`] : []),
      `ধন্যবাদ — JIA Pixel`,
    ].join('\n');
  };

  const getActiveClientTotalDue = () => {
    const billDue = Number(billSummary?.totalDue || 0);
    if (billDue > 0) return Math.round(billDue);
    if (syncLead?.status === 'due') {
      return Math.max(0, Math.round(Number(syncLead.price || 3500) - Number(syncLead.payment || 0)));
    }
    return Math.max(0, Math.round(Number(activeConv?.totalDue || 0)));
  };

  const getDueOrRenewalAlert = () => {
    const billDue = Number(billSummary?.totalDue || 0);
    if (syncLead?.status === 'due' || billDue > 0) {
      const leadRemaining = syncLead ? Math.max(0, Number(syncLead.price || 3500) - Number(syncLead.payment || 0)) : 0;
      const remaining = billDue > 0 ? billDue : leadRemaining;
      const clientLabel = syncLead?.name || activeConv?.customerName || 'ভাই';
      return {
        badge: remaining > 0 ? `Due ৳${Math.round(remaining).toLocaleString()}` : 'Due',
        reminderText: `আসসালামু আলাইকুম ${clientLabel}! আপনার ওয়েবসাইটের বকেয়া পেমেন্ট${remaining > 0 ? ` (৳${Math.round(remaining).toLocaleString()})` : ''} পরিশোধ করার জন্য বিনীত অনুরোধ রইল। পেমেন্ট করে অনুগ্রহ করে স্ক্রিনশট/লাস্ট ৪ ডিজিট জানাবেন।\n\n${PAYMENT_METHODS_TEXT}\n\nধন্যবাদ!`,
      };
    }
    if (syncLead?.renewDate) {
      const daysLeft = Math.ceil((new Date(syncLead.renewDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      if (daysLeft <= 30) {
        const dateStr = new Date(syncLead.renewDate).toLocaleDateString('en-GB');
        return {
          badge: daysLeft < 0 ? 'Expired' : `Renew (${daysLeft}d)`,
          reminderText: `আসসালামু আলাইকুম ${syncLead.name || 'ভাই'}! আপনার ওয়েবসাইটের ডোমেইন/হোস্টিং রিনিউয়ালের তারিখ (${dateStr}) কাছে চলে এসেছে${syncLead.renewFee ? ` (রিনিউ ফি: ৳${syncLead.renewFee})` : ''}। সাইট নিরবচ্ছিন্ন চালু রাখতে অনুগ্রহ করে রিনিউ সম্পন্ন করে নেবেন।\n\n${PAYMENT_METHODS_TEXT}\n\nধন্যবাদ!`,
        };
      }
    }
    return null;
  };

  const handleQuickAddLead = async () => {
    const phone = (phoneDraft || activeConv?.customerPhone || '').trim();
    if (!phone) {
      toast.error('Save a phone number first');
      return;
    }
    const currentLabel = (activeConv?.tags || []).find((t) => CUSTOMER_LABELS.includes(t)) || '';
    const targetLabel = currentLabel || 'Lead';
    const targetStatus = targetLabel.toLowerCase();
    setAddingLead(true);
    try {
      const res = await fetch('/api/whatsapp-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          name: nameDraft.trim() || activeConv?.customerName || phone,
          email: emailDraft.trim() || activeConv?.customerEmail || '',
          status: targetStatus,
          quickNote: notesDraft.trim() || undefined,
          price: 3500,
          source: activeConv?.channel || 'whatsapp',
          createIfMissing: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.message || 'Failed to add lead');
      if (!currentLabel && activeConv) {
        const others = (activeConv.tags || []).filter((t) => !CUSTOMER_LABELS.includes(t));
        await patchConversation({ tags: ['Lead', ...others] });
      }
      toast.success(`Lead saved as "${targetLabel}"!`);
      fetchSyncData(phone);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to add lead');
    } finally {
      setAddingLead(false);
    }
  };

  const openCreateInvoiceModal = (existingBill?: any) => {
    if (!activeConv) return;
    const isEdit = !!(existingBill && existingBill._id);
    setEditingBill(isEdit ? existingBill : null);
    const preName = isEdit
      ? existingBill.clientName || ''
      : nameDraft.trim() || (!isGenericCustomerName(activeConv.customerName) ? activeConv.customerName : '');
    const prePhone = isEdit ? existingBill.clientPhone || '' : (phoneDraft || activeConv.customerPhone || '').trim();
    const preEmail = isEdit ? existingBill.clientEmail || '' : (emailDraft || activeConv.customerEmail || '').trim();
    const preBiz = isEdit ? existingBill.businessName || '' : (businessNameDraft || activeConv.businessName || '').trim();
    const preAddr = isEdit ? existingBill.clientAddress || 'Bangladesh' : (addressDraft || activeConv.customerAddress || '').trim() || 'Bangladesh';
    const preNote = isEdit ? existingBill.adminNote || '' : (notesDraft || activeConv.notes || '').trim();
    setInvClientName(preName || prePhone || '');
    setInvBusinessName(preBiz);
    setInvClientPhone(prePhone);
    setInvClientEmail(preEmail);
    setInvClientAddress(preAddr);
    setInvCurrency(isEdit && existingBill.currency === 'USD' ? 'USD' : 'BDT');
    setInvItems(
      isEdit && Array.isArray(existingBill.items) && existingBill.items.length > 0
        ? existingBill.items.map((it: any) => ({
            name: it.name || it.description || '',
            quantity: Number(it.quantity || 1),
            price: Number(it.price || 0),
          }))
        : [{ name: 'E-Commerce Website Package', quantity: 1, price: Number(syncLead?.price || 3500) }]
    );
    setInvMaintenance(isEdit ? String(existingBill.serviceCharge || 0) : '0');
    setInvDiscountType(isEdit && existingBill.discountType === 'percentage' ? 'percentage' : 'fixed');
    setInvDiscountValue(isEdit ? String(existingBill.discountValue || 0) : '0');
    setInvPrevDue(isEdit ? String(existingBill.prevDue || 0) : String(Math.max(0, Math.round(Number(billSummary?.totalDue || 0)))));
    setInvPaid(isEdit ? String(existingBill.cashIn || 0) : '0');
    setInvMethod('bKash');
    setInvRenewDate(
      isEdit && existingBill.renewDate ? new Date(existingBill.renewDate).toISOString().split('T')[0] : ''
    );
    setInvRenewFee(isEdit ? String(existingBill.renewFee || 0) : '0');
    setInvAdminNote(preNote);
    setInvPasteToChat(!isEdit);
    setShowInvoiceModal(true);
  };

  const invSubtotal = invItems.reduce((sum, it) => sum + Math.max(1, Number(it.quantity || 1)) * Math.max(0, Number(it.price || 0)), 0);
  const invServiceCharge = Math.max(0, Number(invMaintenance) || 0);
  const invDiscVal = Math.max(0, Number(invDiscountValue) || 0);
  const invDiscount =
    invDiscountType === 'percentage'
      ? Math.round(((invSubtotal + invServiceCharge) * invDiscVal) / 100)
      : Math.min(invSubtotal + invServiceCharge, invDiscVal);
  const invTotal = Math.max(0, invSubtotal + invServiceCharge - invDiscount);
  const invGrandTotal = invTotal + Math.max(0, Number(invPrevDue) || 0);
  const invPaidNum = Math.max(0, Number(invPaid) || 0);
  const invDueNum = Math.max(0, invGrandTotal - invPaidNum);
  const invCurrSymbol = invCurrency === 'USD' ? '$' : '৳';

  const handleCreateInvoice = async () => {
    if (!activeConv) return;
    const clientName = invClientName.trim();
    const phone = invClientPhone.trim();
    const validItems = invItems
      .map((it) => ({
        name: it.name.trim(),
        quantity: Math.max(1, Number(it.quantity || 1)),
        price: Math.max(0, Number(it.price || 0)),
      }))
      .filter((it) => it.name.length > 0);

    if (!clientName || !phone) {
      toast.error('Client Name and WhatsApp/Phone number are required');
      return;
    }
    if (validItems.length === 0) {
      toast.error('Add at least one invoice item');
      return;
    }
    const isEdit = !!(editingBill && editingBill._id);
    setCreatingInv(true);
    try {
      const res = await fetch('/api/whatsapp-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: isEdit ? 'update_bill' : 'create_bill',
          ...(isEdit ? { billId: editingBill._id, activePhone: activeConv.customerPhone || phone } : {}),
          clientName,
          businessName: invBusinessName.trim() || undefined,
          clientPhone: phone,
          clientEmail: invClientEmail.trim() || undefined,
          clientAddress: invClientAddress.trim() || 'Bangladesh',
          currency: invCurrency,
          items: validItems,
          serviceCharge: invServiceCharge,
          discountType: invDiscountType,
          discountValue: invDiscVal,
          prevDue: Math.max(0, Number(invPrevDue) || 0),
          cashIn: invPaidNum,
          paymentMethod: invMethod,
          renewDate: invRenewDate || undefined,
          renewFee: Math.max(0, Number(invRenewFee) || 0),
          adminNote: invAdminNote.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.message || (isEdit ? 'Failed to update invoice' : 'Failed to create invoice'));
      if (data.billSummary) {
        setBillSummary(data.billSummary);
      }
      if (invPasteToChat && data.bill) {
        setReplyText(
          buildBillInvoiceMessage({
            ...data.bill,
            clientName,
            items: validItems,
          })
        );
      }
      setShowInvoiceModal(false);
      setEditingBill(null);
      toast.success(isEdit ? `Invoice #${data.bill?.invoiceNo || ''} updated!` : `Invoice #${data.bill?.invoiceNo || ''} created!`);
      fetchSyncData(activeConv.customerPhone || phone);
    } catch (err: any) {
      toast.error(err?.message || (isEdit ? 'Invoice update failed' : 'Invoice creation failed'));
    } finally {
      setCreatingInv(false);
    }
  };

  const handleRecordPayment = async (billId: string) => {
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      toast.error('Enter a valid amount');
      return;
    }
    setRecordingPay(true);
    try {
      const res = await fetch('/api/whatsapp-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'record_bill_payment',
          billId,
          amount: amt,
          method: payMethod,
          note: payNote.trim() || undefined,
          phone: activeConv?.customerPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.message || 'Payment failed');
      if (data.billSummary) {
        setBillSummary(data.billSummary);
      }
      toast.success(`Payment ৳${amt} recorded!`);
      setPayBillId(null);
      setPayAmount('');
      setPayNote('');
      fetchSyncData(activeConv?.customerPhone);
    } catch (err: any) {
      toast.error(err?.message || 'Payment failed');
    } finally {
      setRecordingPay(false);
    }
  };

  const handleAddTemplate = async () => {
    const shortcut = newTplShortcut.trim().replace(/^\/+/, '');
    const text = newTplText.trim();
    if (!shortcut || !text) {
      toast.error('Shortcut and message text are required');
      return;
    }
    const nextList = [...templates.filter((t) => t.shortcut.toLowerCase() !== shortcut.toLowerCase()), { shortcut, text }];
    setSavingTpl(true);
    try {
      const res = await fetch('/api/inbox/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quickReplies: nextList }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Save failed');
      setTemplates(data.quickReplies || nextList);
      setNewTplShortcut('');
      setNewTplText('');
      setShowAddTemplate(false);
      toast.success(`Template "/${shortcut}" saved!`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save template');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleDeleteTemplate = async (shortcut: string) => {
    const nextList = templates.filter((t) => t.shortcut !== shortcut);
    try {
      const res = await fetch('/api/inbox/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quickReplies: nextList }),
      });
      if (res.ok) {
        setTemplates(nextList.length > 0 ? nextList : DEFAULT_QUICK_REPLIES);
        toast.success(`Removed "/${shortcut}"`);
      }
    } catch {}
  };

  const handleSendReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeConv || (!replyText.trim() && !mediaUrl.trim() && !pendingFile) || sending) return;

    setSending(true);
    try {
      let res: Response;
      if (pendingFile) {
        const fd = new FormData();
        fd.append('conversationId', activeConv._id);
        fd.append('text', replyText.trim());
        if (activeConv.channel === 'fb_comment') {
          fd.append('replyMode', commentReplyMode);
        }
        fd.append('file', pendingFile);
        res = await fetch('/api/inbox/messages', {
          method: 'POST',
          body: fd,
        });
      } else {
        res = await fetch('/api/inbox/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            conversationId: activeConv._id,
            text: replyText.trim(),
            mediaUrl: mediaUrl.trim() || undefined,
            replyMode: activeConv.channel === 'fb_comment' ? commentReplyMode : undefined,
          }),
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.message || `Failed to send reply (HTTP ${res.status})`);
        return;
      }
      if (data.message) {
        setMessages((prev) =>
          prev.some((m) => m._id === data.message._id) ? prev : [...prev, data.message]
        );
      }
      if (data.conversation) {
        setActiveConv(data.conversation);
        setConversations((prev) =>
          prev.map((c) => (c._id === data.conversation._id ? data.conversation : c))
        );
      }
      setReplyText('');
      setMediaUrl('');
      setPendingFile(null);
    } catch {
      toast.error('Failed to send reply');
    } finally {
      setSending(false);
    }
  };

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const MAX_BYTES = 4 * 1024 * 1024; // 4 MB strict limit
    if (file.size > MAX_BYTES) {
      toast.error('File must be 4 MB or smaller!');
      return;
    }

    // Messenger / Instagram / WhatsApp: send directly to Meta without touching R2
    if (activeConv && ['messenger', 'instagram', 'whatsapp'].includes(activeConv.channel)) {
      setMediaUrl('');
      setPendingFile(file);
      toast.success(`Attached "${file.name}" (direct to Meta — no R2)`);
      return;
    }

    if (!file.type.startsWith('image/')) {
      toast.error('Only JPG, PNG, WebP, or GIF images are allowed on this channel');
      return;
    }

    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/inbox/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Image upload failed');
      setPendingFile(null);
      setMediaUrl(data.url);
      toast.success('Image uploaded to R2 (chat-media/)');
    } catch (err: any) {
      toast.error(err?.message || 'Image upload failed');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleToggleVoiceRecord = async () => {
    if (isRecording) {
      try {
        mediaRecorderRef.current?.stop();
      } catch {}
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      setIsRecording(false);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast.error('Voice recording is not supported in this browser');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime =
        MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')
          ? 'audio/ogg;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recordChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const rawMime = recorder.mimeType || preferredMime || 'audio/ogg';
        const baseMime = rawMime.split(';')[0].trim();
        const ext = baseMime.includes('mp4') ? 'm4a' : baseMime.includes('webm') ? 'webm' : 'ogg';
        const blob = new Blob(recordChunksRef.current, { type: baseMime });
        if (blob.size === 0) return;
        if (blob.size > 4 * 1024 * 1024) {
          toast.error('Voice note must be 4 MB or smaller!');
          return;
        }
        const voiceFile = new File([blob], `voice-${Date.now()}.${ext}`, { type: baseMime });
        setMediaUrl('');
        setPendingFile(voiceFile);
        toast.success('Voice message ready — click Send (direct to Meta, no R2)');
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      setIsRecording(true);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      toast.error('Microphone permission denied');
    }
  };

  const patchConversation = async (updates: Record<string, any>) => {
    if (!activeConv) return;
    setSavingMeta(true);
    try {
      const res = await fetch('/api/inbox/conversations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: activeConv._id, ...updates }),
      });
      const data = await res.json();
      if (res.ok && data.conversation) {
        setActiveConv(data.conversation);
        setConversations((prev) =>
          prev.map((c) => (c._id === data.conversation._id ? data.conversation : c))
        );
        toast.success('Updated');
      }
    } catch {
      toast.error('Update failed');
    } finally {
      setSavingMeta(false);
    }
  };

  const toggleTag = (tag: string) => {
    if (!activeConv) return;
    const current = activeConv.tags || [];
    const next = current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag];
    patchConversation({ tags: next });
  };

  const setPrimaryLabel = (label: string) => {
    if (!activeConv) return;
    if (!label) {
      patchConversation({ tags: [] });
      return;
    }
    const others = (activeConv.tags || []).filter((t) => !CUSTOMER_LABELS.includes(t));
    patchConversation({ tags: [label, ...others] });
    // Also sync status to LandingRequest (creating lead with chosen label if missing)
    const targetPhone = (phoneDraft || activeConv.customerPhone || '').trim();
    if (targetPhone) {
      fetch('/api/whatsapp-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: targetPhone,
          name: nameDraft.trim() || activeConv.customerName || targetPhone,
          email: emailDraft.trim() || activeConv.customerEmail || '',
          status: label.toLowerCase(),
          quickNote: notesDraft.trim() || undefined,
          price: 3500,
          source: activeConv.channel || 'whatsapp',
          createIfMissing: true,
        }),
      })
        .then(() => fetchSyncData(targetPhone))
        .catch(() => {});
    }
  };

  const handleAddCustomLabel = () => {
    const val = customLabelInput.trim();
    if (!val || !activeConv) return;
    const current = activeConv.tags || [];
    if (!current.includes(val)) {
      patchConversation({ tags: [...current, val] });
    }
    setCustomLabelInput('');
  };

  const handleToggleArchive = async () => {
    if (!activeConv) return;
    const nextArchived = !activeConv.isArchived;
    setShowChatMenu(false);
    try {
      const res = await fetch('/api/inbox/conversations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: activeConv._id, isArchived: nextArchived }),
      });
      if (!res.ok) throw new Error('Failed to update archive status');
      const movedId = activeConv._id;
      setConversations((prev) => prev.filter((c) => c._id !== movedId));
      setActiveConv(null);
      setMessages([]);
      toast.success(nextArchived ? 'Chat moved to Archived folder' : 'Chat restored from Archive');
      fetchConversations();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update archive status');
    }
  };

  const handleDeleteConversation = async () => {
    if (!activeConv) return;
    const result = await Swal.fire({
      title: 'Delete Chat History?',
      text: `This will permanently delete "${activeConv.customerName}" chat messages and uploaded chat images.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Yes, delete',
    });
    if (!result.isConfirmed) return;

    try {
      const res = await fetch(
        `/api/inbox/conversations?conversationId=${encodeURIComponent(activeConv._id)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Delete failed');
      const deletedId = activeConv._id;
      setConversations((prev) => prev.filter((c) => c._id !== deletedId));
      setActiveConv(null);
      setMessages([]);
      toast.success('Chat history deleted!');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete chat');
    }
  };

  return (
    <div className="flex flex-col gap-1.5 -mx-4 -mt-2 lg:mx-0 lg:mt-0">
      {/* Top Bar (hidden on mobile when a chat is open for full-screen native chat feel) */}
      <div className={`${activeConv ? 'hidden lg:flex' : 'flex'} flex-wrap items-center justify-between gap-1.5 px-2.5 lg:px-0`}>
        <h1 className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-1.5 min-w-0">
          <MessageSquare className="h-4 w-4 text-primary shrink-0" />
          Unified Inbox
        </h1>
        <div className="flex flex-wrap items-center gap-1">
          <Badge variant="outline" className="gap-1 text-[11px] h-7 px-2 font-medium">
            {pusherConnected ? (
              <>
                <Wifi className="h-3 w-3 text-primary" /> Live
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3 text-muted-foreground" /> Manual
              </>
            )}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={handleToggleSupportOnline}
            disabled={togglingOnline}
            className="h-7 px-2 gap-1 text-[11px]"
            title="Toggle Customer Support Online/Offline indicator on website"
          >
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{ backgroundColor: config?.supportOnline !== false ? '#22c55e' : '#ef4444' }}
            />
            {config?.supportOnline !== false ? 'Online' : 'Offline'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setSoundEnabled((v) => !v)} className="h-7 px-2 gap-1 text-[11px]" title={soundEnabled ? 'Mute sound alerts' : 'Enable sound alerts'}>
            {soundEnabled ? <Volume2 className="h-3 w-3 text-primary" /> : <VolumeX className="h-3 w-3 text-muted-foreground" />}
            <span className="hidden sm:inline">{soundEnabled ? 'Sound' : 'Muted'}</span>
          </Button>
          {notifPerm === 'default' && (
            <Button variant="outline" size="sm" onClick={requestDesktopNotifications} className="h-7 px-2 gap-1 text-[11px] border-primary/40 text-primary">
              Alerts
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleToggleSettings} className="h-7 px-2 gap-1 text-[11px]">
            <Settings className="h-3 w-3" />
            <span>{showSettings ? 'Hide' : 'Controls'}</span>
          </Button>
          <Button variant="outline" size="sm" onClick={fetchConversations} disabled={loadingList} className="h-7 px-2 gap-1 text-[11px]" title="Refresh">
            <RefreshCw className={`h-3 w-3 ${loadingList ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>

      {/* Super Admin / Admin Messaging Channel Controls */}
      {showSettings && (
        <div className="space-y-3">
          <UnifiedMessagingConfigCard settings={settingsState} setSettings={setSettingsState} />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
            <div className="flex-1 min-w-[220px]">
              <Input
                type="password"
                value={geminiKeyInput}
                onChange={(e) => setGeminiKeyInput(e.target.value)}
                placeholder="Optional: Gemini API Key (leave blank to keep existing)"
                className="h-8 text-xs"
              />
            </div>
            <Button size="sm" onClick={handleSaveSettings} disabled={savingSettings} className="h-8 text-xs gap-1.5 font-bold">
              {savingSettings ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Channel Settings
            </Button>
          </div>
        </div>
      )}

      {/* Main 3-Column Inbox Shell */}
      <div
        className={`${
          activeConv
            ? 'fixed inset-x-0 top-16 bottom-0 z-30 rounded-none border-0 md:static md:inset-auto md:h-[calc(100dvh-2rem)] md:rounded-none md:border-x-0 md:border-y lg:h-[calc(100vh-5.75rem)] lg:min-h-[460px] lg:rounded-xl lg:border'
            : 'h-[calc(100dvh-7.5rem)] lg:h-[calc(100vh-5.75rem)] min-h-[460px] rounded-none border-x-0 border-y lg:rounded-xl lg:border'
        } flex flex-col border-border bg-card overflow-hidden`}
      >
        {/* Meta Business Suite Style Top Channel Tabs */}
        <div className={`${activeConv ? 'hidden lg:flex' : 'flex'} items-center gap-1 px-2 py-1 border-b border-border bg-muted/20 overflow-x-auto shrink-0`}>
          {(
            [
              { id: 'all', label: 'All messages', count: counts.all },
              { id: 'unread', label: 'Unread', count: counts.unread },
              { id: 'website', label: 'Website', count: counts.website },
              { id: 'messenger', label: 'Messenger', count: counts.messenger },
              { id: 'fb_comment', label: 'Facebook comments', count: counts.fb_comment || 0 },
              { id: 'instagram', label: 'Instagram', count: counts.instagram },
              { id: 'whatsapp', label: 'WhatsApp', count: counts.whatsapp },
              { id: 'archived', label: 'Archived', count: counts.archived || 0 },
            ] as { id: ChannelFilter; label: string; count: number }[]
          ).map((tab) => {
            const isActive = channelFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChannelFilter(tab.id)}
                className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full text-[10px] font-bold ${
                    isActive
                      ? 'bg-primary-foreground/20 text-primary-foreground'
                      : tab.count > 0
                      ? 'bg-primary/15 text-primary'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Left: Conversation List */}
        <div className={`lg:col-span-3 border-r border-border flex flex-col min-h-0 ${activeConv ? 'hidden lg:flex' : 'flex'}`}>
          <div className="p-3 border-b border-border space-y-2">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={search}
                  onFocus={() => setShowSearchSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSearchSuggestions(false), 180)}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setShowSearchSuggestions(true);
                  }}
                  placeholder="Search name, phone, email, message..."
                  className="pl-8 pr-7 h-8 text-xs"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setShowSearchSuggestions(false);
                    }}
                    className="absolute right-2 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                {showSearchSuggestions && search.trim().length > 0 && (
                  <div className="absolute left-0 right-0 top-9 z-40 max-h-60 overflow-y-auto rounded-lg border border-border bg-popover text-popover-foreground shadow-xl divide-y divide-border/60">
                    {conversations.length === 0 ? (
                      <div className="p-2.5 text-[11px] text-muted-foreground text-center">
                        {loadingList ? 'Searching...' : 'No matching conversations'}
                      </div>
                    ) : (
                      conversations.slice(0, 8).map((c) => (
                        <button
                          key={`sug-${c._id}`}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            openConversation(c);
                          }}
                          className="w-full text-left px-2.5 py-2 hover:bg-muted/70 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-bold truncate">{getConversationDisplayName(c)}</span>
                            <ChannelBadge channel={c.channel} />
                          </div>
                          {(c.customerPhone || c.customerEmail) && (
                            <p className="text-[10px] text-muted-foreground truncate">
                              {[c.customerPhone, c.customerEmail].filter(Boolean).join(' • ')}
                            </p>
                          )}
                          <p className="text-[10px] text-muted-foreground truncate mt-0.5">{c.lastMessageText || '—'}</p>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
              <Button
                type="button"
                variant={showNewWaChat ? 'default' : 'outline'}
                size="sm"
                onClick={() => setShowNewWaChat((v) => !v)}
                className="h-8 px-2 text-[11px] font-bold gap-1 shrink-0"
                title="Start New WhatsApp Chat"
              >
                <Plus className="h-3.5 w-3.5" /> WA
              </Button>
            </div>
            {showNewWaChat && (
              <div className="rounded-lg border border-primary/40 bg-primary/5 p-2 space-y-1.5">
                <p className="text-[11px] font-bold text-foreground">Start WhatsApp Chat</p>
                <Input
                  value={newWaPhone}
                  onChange={(e) => setNewWaPhone(e.target.value)}
                  placeholder="Phone (e.g. 01919011101)"
                  className="h-7 text-xs bg-background"
                />
                <Input
                  value={newWaName}
                  onChange={(e) => setNewWaName(e.target.value)}
                  placeholder="Customer Name (optional)"
                  className="h-7 text-xs bg-background"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <Input
                    value={newWaTplName}
                    onChange={(e) => setNewWaTplName(e.target.value)}
                    placeholder="Template (hello_world)"
                    className="h-7 text-[11px] bg-background"
                    title="Meta Approved WhatsApp Template Name"
                  />
                  <Input
                    value={newWaTplLang}
                    onChange={(e) => setNewWaTplLang(e.target.value)}
                    placeholder="Lang (en_US)"
                    className="h-7 text-[11px] bg-background"
                    title="Template Language Code (e.g. en_US, bn)"
                  />
                </div>
                <div className="flex items-center gap-1.5 pt-0.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={startingWaChat || !newWaPhone.trim()}
                    onClick={() =>
                      handleStartWhatsAppChat({
                        phone: newWaPhone,
                        customerName: newWaName || undefined,
                        sendTemplate: false,
                      })
                    }
                    className="h-7 text-[11px] flex-1"
                  >
                    Open Chat
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={startingWaChat || !newWaPhone.trim()}
                    onClick={() =>
                      handleStartWhatsAppChat({
                        phone: newWaPhone,
                        customerName: newWaName || undefined,
                        sendTemplate: true,
                        templateName: newWaTplName,
                        templateLang: newWaTplLang,
                      })
                    }
                    className="h-7 text-[11px] flex-1"
                  >
                    {startingWaChat ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Send Template'}
                  </Button>
                </div>
              </div>
            )}
            <select
              value={labelFilter}
              onChange={(e) => setLabelFilter(e.target.value)}
              className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus:border-primary"
            >
              <option value="all">All Labels</option>
              {CUSTOMER_LABELS.map((lbl) => (
                <option key={lbl} value={lbl}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-border/60">
            {loadingList ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin mx-auto mb-1 text-primary" />
                Loading chats...
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">No conversations yet.</div>
            ) : (
              conversations.map((conv) => {
                const isSelected = activeConv?._id === conv._id;
                return (
                  <button
                    key={conv._id}
                    type="button"
                    onClick={() => openConversation(conv)}
                    className={`w-full text-left p-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-primary/10' : 'hover:bg-muted/50'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <UserAvatar name={getConversationDisplayName(conv)} avatarUrl={conv.customerAvatar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-xs text-foreground truncate">{getConversationDisplayName(conv)}</span>
                          {conv.unreadCount > 0 && (
                            <Badge className="bg-primary text-primary-foreground text-[10px] h-4 px-1.5">
                              {conv.unreadCount}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <ChannelBadge channel={conv.channel} />
                          <span className="text-[10px] text-muted-foreground ml-auto">
                            {new Date(conv.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate mt-1">
                          {conv.lastMessageSender === 'ai' ? 'AI: ' : conv.lastMessageSender === 'admin' ? 'You: ' : ''}
                          {conv.lastMessageText || '—'}
                        </p>
                        {Array.isArray(conv.tags) && conv.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {conv.tags.slice(0, 2).map((t) => (
                              <span
                                key={t}
                                className="inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider bg-primary/15 text-primary"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Center: Active Chat Thread */}
        <div className={`lg:col-span-6 flex flex-col min-h-0 overflow-hidden ${activeConv && !showMobileDetails ? 'flex' : 'hidden lg:flex'}`}>
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
              <MessageSquare className="h-10 w-10 mb-2 opacity-30" />
              <p className="text-sm font-semibold text-foreground">Select a conversation</p>
              <p className="text-xs mt-1 max-w-xs">
                Click &quot;Channel Controls&quot; above to turn ON Website Chat, Messenger, Instagram, WhatsApp &amp; AI Auto-Reply.
              </p>
            </div>
          ) : (
            <>
              <div className="sticky top-0 z-20 shrink-0 px-2 py-1.5 sm:p-3 border-b border-border flex items-center justify-between gap-1.5 sm:gap-2 bg-card/95 backdrop-blur-sm">
                <div className="flex items-center gap-1 sm:gap-2 min-w-0 flex-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowMobileDetails(false);
                      setActiveConv(null);
                    }}
                    className="lg:hidden h-7 px-1.5 text-xs shrink-0"
                  >
                    ←
                  </Button>
                  <UserAvatar name={getConversationDisplayName(activeConv)} avatarUrl={activeConv.customerAvatar} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(() => {
                        const profileHref = getCustomerProfileHref(activeConv);
                        const displayName = getConversationDisplayName(activeConv);
                        return profileHref ? (
                          <a
                            href={profileHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-bold text-xs sm:text-sm truncate hover:text-primary hover:underline cursor-pointer"
                            title="Visit customer profile"
                          >
                            {displayName}
                          </a>
                        ) : (
                          <span className="font-bold text-xs sm:text-sm truncate">{displayName}</span>
                        );
                      })()}
                      <span className="hidden lg:inline-flex">
                        <ChannelBadge channel={activeConv.channel} />
                      </span>
                      {(() => {
                        const headerDue = getActiveClientTotalDue();
                        if (headerDue <= 0) return null;
                        const alert = getDueOrRenewalAlert();
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              if (alert?.reminderText) {
                                setReplyText(alert.reminderText);
                                toast.success('Due reminder pasted into reply box');
                              }
                            }}
                            className="inline-flex lg:hidden items-center gap-1 rounded-full bg-destructive text-white px-2 py-0.5 text-[10px] font-bold hover:opacity-90 cursor-pointer shrink-0 shadow-xs"
                            title="Click to paste Due reminder into chat"
                          >
                            <AlertTriangle className="h-2.5 w-2.5" /> Due ৳{headerDue.toLocaleString()}
                          </button>
                        );
                      })()}
                    </div>
                    <p className="hidden lg:flex items-center gap-1 text-[10px] sm:text-[11px] text-muted-foreground truncate">
                      {(() => {
                        const rawPhone = activeConv.customerPhone || (activeConv.channel === 'whatsapp' ? activeConv.externalId : '');
                        const waHref = buildWaHref(rawPhone);
                        if (rawPhone && waHref) {
                          return (
                            <>
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:underline font-medium shrink-0"
                                title="Open in WhatsApp"
                              >
                                {rawPhone}
                              </a>
                              {activeConv.customerEmail && <span className="truncate">• {activeConv.customerEmail}</span>}
                            </>
                          );
                        }
                        return <span className="truncate">{activeConv.customerEmail || activeConv.externalId}</span>;
                      })()}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <select
                    value={(activeConv.tags || []).find((t) => CUSTOMER_LABELS.includes(t)) || ''}
                    onChange={(e) => setPrimaryLabel(e.target.value)}
                    className="h-7 max-w-[96px] sm:max-w-none rounded-md border border-input bg-background px-1.5 sm:px-2 text-[11px] font-semibold text-foreground outline-none focus:border-primary cursor-pointer"
                    title="Set Customer Label"
                  >
                    <option value="">No Label</option>
                    {CUSTOMER_LABELS.map((lbl) => (
                      <option key={lbl} value={lbl}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                  {config?.aiAutoReply && (
                    <Button
                      variant={activeConv.aiPaused ? 'outline' : 'default'}
                      size="sm"
                      onClick={() => patchConversation({ aiPaused: !activeConv.aiPaused })}
                      className="hidden lg:inline-flex h-7 text-[11px] gap-1"
                    >
                      {activeConv.aiPaused ? (
                        <>
                          <PlayCircle className="h-3.5 w-3.5" /> Resume AI
                        </>
                      ) : (
                        <>
                          <PauseCircle className="h-3.5 w-3.5" /> AI Active
                        </>
                      )}
                    </Button>
                  )}
                  <Button
                    variant={activeConv.status === 'resolved' ? 'secondary' : 'outline'}
                    size="sm"
                    onClick={() =>
                      patchConversation({ status: activeConv.status === 'resolved' ? 'open' : 'resolved' })
                    }
                    className="hidden lg:inline-flex h-7 text-[11px] gap-1"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {activeConv.status === 'resolved' ? 'Reopen' : 'Resolve'}
                  </Button>
                  <div className="relative">
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setShowChatMenu((v) => !v)}
                      className="h-7 w-7"
                      title="More actions"
                    >
                      <MoreVertical className="h-3.5 w-3.5" />
                    </Button>
                    {showChatMenu && (
                      <>
                        <div className="fixed inset-0 z-30" onClick={() => setShowChatMenu(false)} />
                        <div className="absolute right-0 top-8 z-40 w-44 rounded-lg border border-border bg-popover text-popover-foreground shadow-lg py-1">
                          <button
                            type="button"
                            onClick={() => {
                              setShowChatMenu(false);
                              setShowMobileDetails(true);
                            }}
                            className="lg:hidden w-full px-3 py-1.5 text-left text-xs font-medium hover:bg-muted flex items-center gap-2 cursor-pointer"
                          >
                            <User className="h-3.5 w-3.5 text-primary" /> Client Details
                          </button>
                          {config?.aiAutoReply && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowChatMenu(false);
                                patchConversation({ aiPaused: !activeConv.aiPaused });
                              }}
                              className="lg:hidden w-full px-3 py-1.5 text-left text-xs font-medium hover:bg-muted flex items-center gap-2 cursor-pointer"
                            >
                              {activeConv.aiPaused ? (
                                <>
                                  <PlayCircle className="h-3.5 w-3.5 text-primary" /> Resume AI
                                </>
                              ) : (
                                <>
                                  <PauseCircle className="h-3.5 w-3.5 text-muted-foreground" /> Pause AI
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setShowChatMenu(false);
                              patchConversation({ status: activeConv.status === 'resolved' ? 'open' : 'resolved' });
                            }}
                            className="lg:hidden w-full px-3 py-1.5 text-left text-xs font-medium hover:bg-muted flex items-center gap-2 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                            {activeConv.status === 'resolved' ? 'Reopen Chat' : 'Resolve Chat'}
                          </button>
                          <div className="lg:hidden my-1 border-t border-border" />
                          <button
                            type="button"
                            onClick={handleToggleArchive}
                            className="w-full px-3 py-1.5 text-left text-xs font-medium hover:bg-muted flex items-center gap-2 cursor-pointer"
                          >
                            {activeConv.isArchived ? (
                              <>
                                <ArchiveRestore className="h-3.5 w-3.5 text-primary" /> Unarchive
                              </>
                            ) : (
                              <>
                                <Archive className="h-3.5 w-3.5 text-muted-foreground" /> Archive
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowChatMenu(false);
                              handleDeleteConversation();
                            }}
                            className="w-full px-3 py-1.5 text-left text-xs font-medium text-destructive hover:bg-destructive/10 flex items-center gap-2 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-background/50">
                {activeConv.channel === 'fb_comment' && (
                  <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                    <div className="px-3 py-2 bg-muted/40 border-b border-border/60 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-foreground">Facebook Post / Ad</span>
                      {(activeConv.postUrl || activeConv.postId) && (
                        <a
                          href={activeConv.postUrl || `https://www.facebook.com/${activeConv.postId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 text-primary hover:underline font-semibold"
                        >
                          View on Facebook ↗
                        </a>
                      )}
                    </div>
                    <div className="p-2.5 flex items-start gap-2.5">
                      {activeConv.postImage && (
                        <a
                          href={activeConv.postUrl || activeConv.postImage}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 block"
                        >
                          <Image
                            src={activeConv.postImage}
                            alt="Facebook Post"
                            width={96}
                            height={96}
                            unoptimized
                            className="h-20 w-20 sm:h-24 sm:w-24 rounded-lg object-cover border border-border"
                          />
                        </a>
                      )}
                      <div className="min-w-0 flex-1 text-[11px] leading-relaxed text-foreground/90 whitespace-pre-wrap break-words">
                        {activeConv.postMessage ? (
                          <>
                            <p className={expandPost ? '' : 'line-clamp-3'}>{activeConv.postMessage}</p>
                            {activeConv.postMessage.length > 140 && (
                              <button
                                type="button"
                                onClick={() => setExpandPost((v) => !v)}
                                className="text-primary hover:underline font-semibold mt-0.5 cursor-pointer"
                              >
                                {expandPost ? 'Show less' : 'See more'}
                              </button>
                            )}
                          </>
                        ) : (
                          <p className="text-muted-foreground italic">Post preview will appear on next comment.</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
                {loadingMsgs ? (
                  <div className="text-center py-8">
                    <Loader2 className="h-5 w-5 animate-spin mx-auto text-primary" />
                  </div>
                ) : (
                  messages.map((m) => {
                    const isOutbound = m.sender === 'admin' || m.sender === 'ai';
                    const commentActionId =
                      activeConv.channel === 'fb_comment' && m.sender === 'customer'
                        ? m.externalMessageId || activeConv.commentId
                        : undefined;
                    const cState = commentActionId ? commentStates[commentActionId] : undefined;
                    const isCommentDeleted =
                      cState?.deleted || (typeof m.text === 'string' && m.text.includes('[Deleted from Facebook]'));
                    const isImageMsg = Boolean(m.mediaUrl && (!m.mediaType || m.mediaType === 'image'));
                    const trimmedMsgText = (m.text || '').trim();
                    const isAutoImageFilename =
                      isImageMsg &&
                      (!trimmedMsgText ||
                        trimmedMsgText === '[Image]' ||
                        trimmedMsgText === '[Attachment]' ||
                        /^📎\s+.+\.(jpe?g|png|webp|gif|bmp|avif|heic)$/i.test(trimmedMsgText));
                    const displayMsgText = isAutoImageFilename ? '' : m.text;
                    return (
                      <div key={m._id} className={`flex flex-col ${isOutbound ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[80%] rounded-2xl text-xs whitespace-pre-wrap break-words ${
                            isImageMsg ? 'p-0 overflow-hidden' : 'px-3.5 py-2 space-y-1'
                          } ${
                            isOutbound
                              ? 'bg-primary text-primary-foreground rounded-tr-sm'
                              : 'bg-muted text-foreground rounded-tl-sm'
                          }`}
                        >
                          {m.sender === 'ai' && (
                            <div className={`flex items-center gap-1 text-[10px] font-bold opacity-85 ${isImageMsg ? 'px-2.5 pt-1.5 pb-1' : ''}`}>
                              <Bot className="h-3 w-3" /> {m.senderName || 'AI Auto-Reply'}
                            </div>
                          )}
                          {m.sender === 'admin' && activeConv.channel === 'fb_comment' && m.senderName && (
                            <div className={`text-[10px] font-bold opacity-85 ${isImageMsg ? 'px-2.5 pt-1.5 pb-1' : ''}`}>
                              {m.senderName}
                            </div>
                          )}
                          {m.mediaUrl && (
                            isImageMsg ? (
                              <a href={m.mediaUrl} target="_blank" rel="noreferrer" className="block">
                                <Image
                                  src={m.mediaUrl}
                                  alt="Chat attachment"
                                  width={260}
                                  height={260}
                                  unoptimized
                                  className="block max-h-60 max-w-[260px] w-auto object-cover"
                                />
                              </a>
                            ) : m.mediaType === 'audio' ? (
                              <audio controls preload="metadata" src={m.mediaUrl} className="max-w-[230px] h-9" />
                            ) : m.mediaType === 'video' ? (
                              <video
                                controls
                                preload="metadata"
                                src={m.mediaUrl}
                                className="rounded-lg max-h-52 max-w-[240px] border border-border/30"
                              />
                            ) : (
                              <a
                                href={m.mediaUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-border/40 bg-background/20 px-2.5 py-1.5 text-[11px] font-semibold underline"
                              >
                                📎 Open File ↗
                              </a>
                            )
                          )}
                          {displayMsgText && (
                            <div className={isImageMsg ? 'px-2.5 pt-1.5' : ''}>{displayMsgText}</div>
                          )}
                          <div className={`flex items-center ${isImageMsg ? 'justify-between gap-3 px-2.5 py-1' : 'justify-end gap-1 mt-0.5'} text-[9px]`}>
                            {isImageMsg && m.mediaUrl && (
                              <a
                                href={m.mediaUrl}
                                download
                                target="_blank"
                                rel="noreferrer"
                                className="text-[10px] font-semibold underline opacity-85 hover:opacity-100"
                              >
                                Download
                              </a>
                            )}
                            <div className="flex items-center gap-1 ml-auto">
                              <span className="opacity-75">
                                {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              {isOutbound && (
                                m.deliveryStatus === 'read' ? (
                                  <span
                                    className="inline-flex items-center rounded-full bg-background px-1 py-[1px] text-primary shadow-xs"
                                    title="Read"
                                  >
                                    <CheckCheck className="h-2.5 w-2.5 stroke-[2.75]" />
                                  </span>
                                ) : m.deliveryStatus === 'delivered' ? (
                                  <span className="inline-flex items-center opacity-85" title="Delivered">
                                    <CheckCheck className="h-2.5 w-2.5" />
                                  </span>
                                ) : m.deliveryStatus === 'failed' ? (
                                  <span className="inline-flex items-center text-destructive-foreground" title="Failed">
                                    <AlertTriangle className="h-2.5 w-2.5" />
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center opacity-70" title="Sent">
                                    <Check className="h-2.5 w-2.5" />
                                  </span>
                                )
                              )}
                            </div>
                          </div>
                        </div>
                        {commentActionId && !isCommentDeleted && (
                          <div className="flex items-center gap-3 mt-1 px-1 text-[11px] font-semibold text-muted-foreground">
                            <button
                              type="button"
                              disabled={cState?.busy}
                              onClick={() => handleCommentAction(commentActionId, cState?.liked ? 'unlike' : 'like', m._id)}
                              className={`inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 ${
                                cState?.liked ? 'text-primary' : 'hover:text-foreground'
                              }`}
                            >
                              <ThumbsUp className={`h-3 w-3 ${cState?.liked ? 'fill-current' : ''}`} />
                              {cState?.liked ? 'Liked' : 'Like'}
                            </button>
                            <button
                              type="button"
                              disabled={cState?.busy}
                              onClick={() => handleCommentAction(commentActionId, cState?.hidden ? 'unhide' : 'hide', m._id)}
                              className={`inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 ${
                                cState?.hidden ? 'text-primary' : 'hover:text-foreground'
                              }`}
                            >
                              {cState?.hidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                              {cState?.hidden ? 'Unhide' : 'Hide'}
                            </button>
                            <button
                              type="button"
                              disabled={cState?.busy}
                              onClick={() => handleCommentAction(commentActionId, 'delete', m._id)}
                              className="inline-flex items-center gap-1 text-destructive/80 hover:text-destructive transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <div className="p-2 sm:p-2.5 border-t border-border bg-card space-y-1.5">
                {activeConv.channel === 'fb_comment' && (
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <span className="text-muted-foreground font-semibold">Reply as:</span>
                    <button
                      type="button"
                      onClick={() => setCommentReplyMode('public')}
                      className={`px-2 py-0.5 rounded font-semibold transition-colors cursor-pointer ${
                        commentReplyMode === 'public'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Reply
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommentReplyMode('private')}
                      className={`px-2 py-0.5 rounded font-semibold transition-colors cursor-pointer ${
                        commentReplyMode === 'private'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      DM
                    </button>
                  </div>
                )}
                <div className="flex flex-nowrap overflow-x-auto pb-1 gap-1 sm:flex-wrap sm:overflow-visible sm:pb-0 items-center">
                  {templates.map((qr) => (
                    <span
                      key={qr.shortcut}
                      className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 hover:bg-muted text-[10px] pl-2 pr-1 py-0.5 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setReplyText(qr.text)}
                        className="cursor-pointer font-medium"
                        title={qr.text}
                      >
                        /{qr.shortcut}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(qr.shortcut)}
                        className="hover:text-destructive cursor-pointer p-0.5"
                        title={`Delete /${qr.shortcut}`}
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowAddTemplate((v) => !v)}
                    className="shrink-0 whitespace-nowrap inline-flex items-center gap-0.5 text-[10px] px-2 py-0.5 rounded-full border border-dashed border-primary/50 text-primary hover:bg-primary/10 font-semibold cursor-pointer"
                  >
                    <Plus className="h-2.5 w-2.5" /> Template
                  </button>
                </div>
                {showAddTemplate && (
                  <div className="rounded-lg border border-border bg-background p-2 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={newTplShortcut}
                        onChange={(e) => setNewTplShortcut(e.target.value)}
                        placeholder="Shortcut (e.g. bkash)"
                        className="h-7 text-xs w-36"
                      />
                      <Input
                        value={newTplText}
                        onChange={(e) => setNewTplText(e.target.value)}
                        placeholder="Template message text..."
                        className="h-7 text-xs flex-1"
                      />
                      <Button type="button" size="sm" disabled={savingTpl} onClick={handleAddTemplate} className="h-7 text-xs px-2.5">
                        {savingTpl ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Save'}
                      </Button>
                    </div>
                  </div>
                )}
                {mediaUrl && (
                  <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-1.5">
                    <Image
                      src={mediaUrl}
                      alt="Upload preview"
                      width={40}
                      height={40}
                      unoptimized
                      className="h-10 w-10 rounded object-cover border border-border"
                    />
                    <span className="text-[11px] text-muted-foreground truncate flex-1">Ready to send (R2 chat-media)</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setMediaUrl('')}
                      className="h-6 w-6 shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
                {pendingFile && (
                  <div className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 p-1.5">
                    <span className="text-xs font-bold text-primary shrink-0">📎</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-foreground truncate">{pendingFile.name}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {(pendingFile.size / (1024 * 1024) >= 1
                          ? `${(pendingFile.size / (1024 * 1024)).toFixed(2)} MB`
                          : `${Math.max(1, Math.round(pendingFile.size / 1024))} KB`)} • Direct to Meta (No R2)
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setPendingFile(null)}
                      className="h-6 w-6 shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
                <form onSubmit={handleSendReply} className="flex flex-wrap sm:flex-nowrap items-center gap-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={
                      activeConv && ['messenger', 'instagram', 'whatsapp'].includes(activeConv.channel)
                        ? 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,.rar,.mp3,.wav,.ogg,.mp4,.mov'
                        : 'image/jpeg,image/png,image/webp,image/gif'
                    }
                    onChange={handleImageFileSelect}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={uploadingImage || sending}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-7 w-7 p-0 shrink-0 text-muted-foreground hover:text-foreground"
                    title={
                      activeConv && ['messenger', 'instagram', 'whatsapp'].includes(activeConv.channel)
                        ? 'Attach file or image (max 4 MB — direct to Meta, no R2)'
                        : 'Attach image (max 4 MB)'
                    }
                  >
                    {uploadingImage ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                  </Button>
                  {activeConv && ['messenger', 'instagram', 'whatsapp'].includes(activeConv.channel) && (
                    <Button
                      type="button"
                      variant={isRecording ? 'destructive' : 'ghost'}
                      size={isRecording ? 'sm' : 'icon'}
                      disabled={sending}
                      onClick={handleToggleVoiceRecord}
                      className={`h-7 shrink-0 ${isRecording ? 'px-1.5 gap-1 text-[11px] animate-pulse' : 'w-7 p-0 text-muted-foreground hover:text-foreground'}`}
                      title={isRecording ? 'Stop Recording Voice Note' : 'Record Voice Note (Direct to Meta, No R2)'}
                    >
                      {isRecording ? (
                        <>
                          <Square className="h-3 w-3 fill-current" />
                          {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')}
                        </>
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={generatingAi || sending}
                    onClick={handleGenerateAiDraft}
                    className="h-7 px-1.5 gap-0.5 text-[11px] font-bold shrink-0 text-primary hover:text-primary"
                    title="Generate 1-Click AI Reply Draft"
                  >
                    {generatingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-primary" />}
                    AI
                  </Button>
                  <textarea
                    ref={replyTextareaRef}
                    rows={1}
                    value={replyText}
                    onChange={(e) => {
                      setReplyText(e.target.value);
                      if (e.target.value.trim()) notifyAdminTyping(activeConv);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendReply();
                      }
                    }}
                    placeholder={`Reply via ${activeConv.channel}...`}
                    className="order-first w-full sm:order-none sm:w-auto sm:flex-1 min-w-0 min-h-[36px] max-h-[160px] overflow-y-auto resize-none rounded-md border border-input bg-background px-2.5 py-1.5 text-xs leading-relaxed text-foreground outline-none focus:border-primary"
                    disabled={sending}
                  />
                  <Button
                    type="submit"
                    size="icon"
                    disabled={sending || (!replyText.trim() && !mediaUrl.trim() && !pendingFile)}
                    className="ml-auto sm:ml-0 h-8 w-8 p-0 shrink-0"
                    title="Send"
                    aria-label="Send"
                  >
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </Button>
                </form>
              </div>
            </>
          )}
        </div>

        {/* Right: Client Details (also accessible on mobile via Details button) */}
        <div className={`${activeConv && showMobileDetails ? 'flex' : 'hidden lg:flex'} lg:col-span-3 border-l border-border flex-col p-3 space-y-4 overflow-y-auto bg-muted/10`}>
          {activeConv && (
            <div className="lg:hidden flex items-center justify-between pb-2 border-b border-border">
              <Button variant="ghost" size="sm" onClick={() => setShowMobileDetails(false)} className="h-7 px-2 text-xs">
                ← Back to Chat
              </Button>
              <span className="text-xs font-bold text-foreground">Client Details</span>
            </div>
          )}
          {!activeConv ? (
            <div className="text-xs text-muted-foreground text-center mt-10">Client details appear here.</div>
          ) : (
            <>
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Client Details</p>
                <div className="flex items-center justify-between gap-2">
                  {(() => {
                    const profileHref = getCustomerProfileHref(activeConv);
                    const displayName = getConversationDisplayName(activeConv);
                    return profileHref ? (
                      <a
                        href={profileHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-bold text-foreground truncate hover:text-primary hover:underline cursor-pointer"
                        title="Visit customer profile"
                      >
                        {displayName}
                      </a>
                    ) : (
                      <p className="text-sm font-bold text-foreground truncate">{displayName}</p>
                    );
                  })()}
                  {(() => {
                    const detailsDue = getActiveClientTotalDue();
                    if (detailsDue <= 0) return null;
                    return (
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-destructive text-white px-2 py-0.5 text-[10px] font-bold shrink-0 whitespace-nowrap"
                        title={`Total Due: ৳${detailsDue.toLocaleString()}`}
                      >
                        <AlertTriangle className="h-2.5 w-2.5" /> Due ৳{detailsDue.toLocaleString()}
                      </span>
                    );
                  })()}
                </div>
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5" /> Channel: <span className="capitalize font-medium text-foreground">{activeConv.channel}</span>
                </p>
              </div>
              {/* Internal Notes at top — visible without scrolling, double-click to edit */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-muted-foreground">Internal Notes</label>
                  {!editingNote && (
                    <span className="text-[10px] text-muted-foreground/70">Double-click to edit</span>
                  )}
                </div>
                {editingNote ? (
                  <textarea
                    autoFocus
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    onBlur={handleSaveInlineNote}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSaveInlineNote();
                      } else if (e.key === 'Escape') {
                        setNotesDraft(activeConv.notes || '');
                        setEditingNote(false);
                      }
                    }}
                    rows={2}
                    placeholder="Write note & press Enter..."
                    className="w-full rounded-lg border border-primary bg-background px-2.5 py-1.5 text-xs text-foreground outline-none shadow-xs"
                  />
                ) : (
                  <div
                    onDoubleClick={() => setEditingNote(true)}
                    title="Double-click to edit note"
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer select-none transition-colors whitespace-pre-wrap break-words ${
                      notesDraft.trim()
                        ? 'border-primary/40 bg-primary/10 text-foreground font-medium hover:bg-primary/15'
                        : 'border-dashed border-border bg-background text-muted-foreground italic hover:border-primary/50'
                    }`}
                  >
                    {notesDraft.trim() || 'Double-click to add note...'}
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <User className="h-3 w-3" /> Customer Name
                </label>
                <Input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder="Enter customer name..." className="h-8 text-xs" />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <Building2 className="h-3 w-3" /> Business Name
                </label>
                <Input value={businessNameDraft} onChange={(e) => setBusinessNameDraft(e.target.value)} placeholder="Optional business name..." className="h-8 text-xs" />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                    <Phone className="h-3 w-3" /> Phone Number
                  </label>
                  {(() => {
                    const waHref = buildWaHref(phoneDraft || activeConv.customerPhone || (activeConv.channel === 'whatsapp' ? activeConv.externalId : ''));
                    if (!waHref) return null;
                    return (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] font-bold text-primary hover:underline inline-flex items-center gap-0.5"
                        title="Open in WhatsApp Web / App"
                      >
                        WhatsApp ↗
                      </a>
                    );
                  })()}
                </div>
                <Input value={phoneDraft} onChange={(e) => setPhoneDraft(e.target.value)} placeholder="01XXXXXXXXX" className="h-8 text-xs" />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <Mail className="h-3 w-3" /> Email Address
                </label>
                <Input type="email" value={emailDraft} onChange={(e) => setEmailDraft(e.target.value)} placeholder="customer@email.com" className="h-8 text-xs" />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> Address
                </label>
                <Input value={addressDraft} onChange={(e) => setAddressDraft(e.target.value)} placeholder="Enter address..." className="h-8 text-xs" />
              </div>
              <Button
                  size="sm"
                  variant="outline"
                  disabled={savingMeta}
                  onClick={() =>
                    patchConversation({
                      customerName: nameDraft.trim(),
                      businessName: businessNameDraft.trim(),
                      customerPhone: phoneDraft,
                      customerEmail: emailDraft.trim(),
                      customerAddress: addressDraft.trim(),
                      notes: notesDraft,
                    })
                  }
                  className="w-full h-8 text-xs gap-1.5"
                >
                  {savingMeta ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save Details
                </Button>
              {/* JIA Sync: Live Due Badge, Bills, Edit, History, Receipt PDF, Collect Pay & + Invoice */}
              <div className="pt-2 border-t border-border space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <Receipt className="h-3 w-3" /> Bills &amp; Invoices {billSummary?.count ? `(${billSummary.count})` : ''}
                  </p>
                  {(() => {
                    const alert = getDueOrRenewalAlert();
                    if (!alert) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyText(alert.reminderText);
                          toast.success('Reminder pasted into reply box');
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-destructive text-destructive-foreground px-1.5 py-0.5 text-[9px] font-bold hover:opacity-90 cursor-pointer"
                        title="Click to paste Due/Renewal reminder into chat"
                      >
                        <AlertTriangle className="h-2.5 w-2.5" /> {alert.badge}
                      </button>
                    );
                  })()}
                </div>

                {billSummary && billSummary.count > 0 && (
                  <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-background p-1.5 text-center text-[10px]">
                    <div>
                      <div className="text-[9px] text-muted-foreground">Billed</div>
                      <div className="font-bold text-foreground">৳{Math.round(billSummary.totalBilled || 0).toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-muted-foreground">Paid</div>
                      <div className="font-bold text-primary">৳{Math.round(billSummary.totalPaid || 0).toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-muted-foreground">Due</div>
                      <div className={`font-bold ${Number(billSummary.totalDue || 0) > 0 ? 'text-destructive' : 'text-primary'}`}>
                        ৳{Math.round(billSummary.totalDue || 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => openCreateInvoiceModal()}
                  className="w-full h-7 text-xs gap-1 font-semibold border-primary/40 text-primary hover:bg-primary/10"
                >
                  <Plus className="h-3.5 w-3.5" /> Create Invoice (+ Link)
                </Button>

                {showInvoiceModal && (
                  <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3">
                    <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground shadow-2xl">
                      <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-3.5 border-b border-border bg-card">
                        <h3 className="text-sm font-bold flex items-center gap-2">
                          <Receipt className="h-4 w-4 text-primary" />
                          {editingBill ? `Edit Invoice #${editingBill.invoiceNo}` : 'Create New Invoice (Manage Bills)'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setShowInvoiceModal(false)}
                          className="p-1 rounded-lg hover:bg-muted text-muted-foreground cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="p-5 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">Client Name *</label>
                            <Input value={invClientName} onChange={(e) => setInvClientName(e.target.value)} placeholder="Client full name" className="h-8 text-xs" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">Business Name (Optional)</label>
                            <Input value={invBusinessName} onChange={(e) => setInvBusinessName(e.target.value)} placeholder="Business name" className="h-8 text-xs" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">WhatsApp # / Phone *</label>
                            <Input value={invClientPhone} onChange={(e) => setInvClientPhone(e.target.value)} placeholder="017XXXXXXXX" className="h-8 text-xs" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">Client Email(s)</label>
                            <Input value={invClientEmail} onChange={(e) => setInvClientEmail(e.target.value)} placeholder="a@gmail.com, b@gmail.com" className="h-8 text-xs" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">Client Address</label>
                            <Input value={invClientAddress} onChange={(e) => setInvClientAddress(e.target.value)} placeholder="Bangladesh" className="h-8 text-xs" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">Currency</label>
                            <select
                              value={invCurrency}
                              onChange={(e) => setInvCurrency(e.target.value === 'USD' ? 'USD' : 'BDT')}
                              className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs"
                            >
                              <option value="BDT">BDT (৳)</option>
                              <option value="USD">USD ($)</option>
                            </select>
                          </div>
                        </div>

                        {/* Invoice Items */}
                        <div className="space-y-2 pt-2 border-t border-border">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-foreground">Invoice Items *</label>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setInvItems((prev) => [...prev, { name: '', quantity: 1, price: 0 }])}
                              className="h-7 text-[11px] gap-1"
                            >
                              <Plus className="h-3 w-3" /> Add Item
                            </Button>
                          </div>
                          {invItems.map((it, idx) => (
                            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                              <Input
                                value={it.name}
                                onChange={(e) =>
                                  setInvItems((prev) => prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row)))
                                }
                                placeholder="Item description / service name"
                                className="col-span-6 h-8 text-xs"
                              />
                              <Input
                                type="number"
                                min={1}
                                value={it.quantity}
                                onChange={(e) =>
                                  setInvItems((prev) => prev.map((row, i) => (i === idx ? { ...row, quantity: Number(e.target.value) || 1 } : row)))
                                }
                                placeholder="Qty"
                                className="col-span-2 h-8 text-xs"
                              />
                              <Input
                                type="number"
                                min={0}
                                value={it.price}
                                onChange={(e) =>
                                  setInvItems((prev) => prev.map((row, i) => (i === idx ? { ...row, price: Number(e.target.value) || 0 } : row)))
                                }
                                placeholder="Price"
                                className="col-span-3 h-8 text-xs"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={invItems.length <= 1}
                                onClick={() => setInvItems((prev) => prev.filter((_, i) => i !== idx))}
                                className="col-span-1 h-8 w-8 text-destructive hover:bg-destructive/10"
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ))}
                        </div>

                        {/* Charges, Discount, Payment & Renewal */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-border">
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">Maintenance</label>
                            <Input type="number" min={0} value={invMaintenance} onChange={(e) => setInvMaintenance(e.target.value)} className="h-8 text-xs" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">Discount Type</label>
                            <select
                              value={invDiscountType}
                              onChange={(e) => setInvDiscountType(e.target.value === 'percentage' ? 'percentage' : 'fixed')}
                              className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs"
                            >
                              <option value="fixed">Fixed</option>
                              <option value="percentage">Percentage (%)</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">Discount Val</label>
                            <Input type="number" min={0} value={invDiscountValue} onChange={(e) => setInvDiscountValue(e.target.value)} className="h-8 text-xs" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">Prev Due</label>
                            <Input type="number" min={0} value={invPrevDue} onChange={(e) => setInvPrevDue(e.target.value)} className="h-8 text-xs" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">Cash In / Paid</label>
                            <Input type="number" min={0} value={invPaid} onChange={(e) => setInvPaid(e.target.value)} className="h-8 text-xs" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">Pay Method</label>
                            <select
                              value={invMethod}
                              onChange={(e) => setInvMethod(e.target.value)}
                              className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs"
                            >
                              <option value="bKash">bKash</option>
                              <option value="Nagad">Nagad</option>
                              <option value="Rocket">Rocket</option>
                              <option value="Bank">Bank</option>
                              <option value="Cash">Cash</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-muted-foreground">Renew Date (Optional)</label>
                            <Input type="date" value={invRenewDate} onChange={(e) => setInvRenewDate(e.target.value)} className="h-8 text-xs" />
                          </div>
                          <div className="space-y-1 sm:col-span-2">
                            <label className="text-[11px] font-semibold text-muted-foreground">Renewal Fee</label>
                            <Input type="number" min={0} value={invRenewFee} onChange={(e) => setInvRenewFee(e.target.value)} className="h-8 text-xs" />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-muted-foreground">Internal Admin Note (Hidden from Client)</label>
                          <textarea
                            value={invAdminNote}
                            onChange={(e) => setInvAdminNote(e.target.value)}
                            rows={2}
                            placeholder="Optional internal note..."
                            className="w-full rounded-lg border border-input bg-background p-2 text-xs outline-none focus:border-primary"
                          />
                        </div>

                        {/* Live Summary & Footer */}
                        <div className="rounded-xl border border-border bg-muted/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                          <span>Total: {invCurrSymbol}{invGrandTotal}</span>
                          <span className="text-primary">Paid: {invCurrSymbol}{invPaidNum}</span>
                          <span className="text-destructive">Due: {invCurrSymbol}{invDueNum}</span>
                        </div>

                        <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={invPasteToChat}
                            onChange={(e) => setInvPasteToChat(e.target.checked)}
                            className="h-3.5 w-3.5 accent-primary"
                          />
                          <span>Save করেই Invoice Link ও পেমেন্ট তথ্য চ্যাটে পেস্ট করো</span>
                        </label>
                      </div>
                      <div className="sticky bottom-0 flex items-center justify-end gap-2 px-5 py-3 border-t border-border bg-card">
                        <Button type="button" variant="outline" size="sm" onClick={() => setShowInvoiceModal(false)}>
                          Cancel
                        </Button>
                        <Button type="button" size="sm" disabled={creatingInv} onClick={handleCreateInvoice} className="gap-1.5 font-bold">
                          {creatingInv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Receipt className="h-3.5 w-3.5" />}
                          {editingBill ? 'Update Invoice' : 'Create Invoice'}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {Array.isArray(billSummary?.bills) && billSummary.bills.length > 0 && (
                  <div className="space-y-2">
                    {billSummary.bills.map((b: any) => {
                      const cur = b.currency === 'USD' ? '$' : '৳';
                      const gTotal = Number(b.gTotal || b.total || 0);
                      const paidAmt = Number(b.cashIn || 0);
                      const billDue = Math.max(0, Number(b.currentBillDue ?? b.due ?? gTotal - paidAmt));
                      const shareUrl =
                        b.shareUrl ||
                        b.publicUrl ||
                        (b.invoiceNo && typeof window !== 'undefined' ? `${window.location.origin}/bills/${b.invoiceNo}` : '');
                      const payments = Array.isArray(b.payments) ? b.payments : [];
                      const progressPct = gTotal > 0 ? Math.min(100, Math.round((paidAmt / gTotal) * 100)) : 0;
                      let runningPaid = 0;
                      const installments = payments.map((p: any, idx: number) => {
                        runningPaid += Number(p.amount || 0);
                        return {
                          ...p,
                          installNum: idx + 1,
                          paidSoFar: runningPaid,
                          remainingAfter: Math.max(0, gTotal - runningPaid),
                        };
                      });

                      return (
                        <div key={b._id} className="rounded-lg border border-border bg-background p-2 text-[11px] space-y-1.5">
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <a
                                href={shareUrl || '#'}
                                target="_blank"
                                rel="noreferrer"
                                className="font-mono font-bold text-primary hover:underline truncate"
                              >
                                #{b.invoiceNo} ↗
                              </a>
                              {b.date && (
                                <span className="text-[9px] text-muted-foreground shrink-0">
                                  {new Date(b.date).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                            {billDue > 0 ? (
                              <Badge variant="destructive" className="text-[9px] h-4 px-1">Due {cur}{Math.round(billDue).toLocaleString()}</Badge>
                            ) : (
                              <Badge className="text-[9px] h-4 px-1 bg-primary text-primary-foreground">Paid</Badge>
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-1 rounded bg-muted/40 px-1.5 py-1 text-[10px]">
                            <span>Total: <strong>{cur}{Math.round(gTotal).toLocaleString()}</strong></span>
                            <span className="text-primary">Paid: <strong>{cur}{Math.round(paidAmt).toLocaleString()}</strong></span>
                            <span className={billDue > 0 ? 'text-destructive' : 'text-primary'}>
                              Due: <strong>{cur}{Math.round(billDue).toLocaleString()}</strong>
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1">
                            {shareUrl && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  navigator.clipboard?.writeText(shareUrl).catch(() => {});
                                  toast.success(`Invoice link copied (#${b.invoiceNo})`);
                                }}
                                className="h-6 px-1.5 text-[10px] gap-1"
                              >
                                <Copy className="h-2.5 w-2.5" /> Copy
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setReplyText(buildBillInvoiceMessage(b));
                                toast.success(`Invoice #${b.invoiceNo} pasted into reply box`);
                              }}
                              className="h-6 px-1.5 text-[10px] gap-1"
                            >
                              <Send className="h-2.5 w-2.5" /> Send
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openCreateInvoiceModal(b)}
                              className="h-6 px-1.5 text-[10px] gap-1"
                            >
                              <Pencil className="h-2.5 w-2.5" /> Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={historyBillId === b._id ? 'secondary' : 'outline'}
                              onClick={() => setHistoryBillId(historyBillId === b._id ? null : b._id)}
                              className="h-6 px-1.5 text-[10px] gap-1"
                            >
                              <History className="h-2.5 w-2.5" /> History ({payments.length})
                            </Button>
                            {billDue > 0 && (
                              <Button
                                type="button"
                                size="sm"
                                variant={payBillId === b._id ? 'default' : 'outline'}
                                onClick={() => {
                                  setPayBillId(payBillId === b._id ? null : b._id);
                                  setPayAmount(String(Math.round(billDue)));
                                  setPayNote('');
                                }}
                                className="h-6 px-1.5 text-[10px] gap-1 border-primary/40 text-primary"
                              >
                                <CreditCard className="h-2.5 w-2.5" /> Collect Pay
                              </Button>
                            )}
                          </div>

                          {historyBillId === b._id && (
                            <div className="pt-1.5 border-t border-border space-y-1.5">
                              <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                                <span>Payment Progress</span>
                                <strong className="text-primary">{progressPct}%</strong>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                                <div className="h-full bg-primary transition-all" style={{ width: `${progressPct}%` }} />
                              </div>
                              {installments.length === 0 ? (
                                <p className="text-[10px] text-muted-foreground text-center py-1">No payments recorded yet.</p>
                              ) : (
                                <div className="space-y-1.5">
                                  {installments.slice().reverse().map((p: any, rIdx: number) => (
                                    <div key={p.installNum} className="rounded-md border border-border/70 bg-muted/20 p-1.5 space-y-1 text-[10px]">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-semibold truncate">
                                          #{p.installNum} {p.note || 'Payment'}
                                          {rIdx === 0 && (
                                            <Badge variant="secondary" className="ml-1 text-[8px] h-3.5 px-1">Latest</Badge>
                                          )}
                                          <Badge variant="outline" className="ml-1 text-[8px] h-3.5 px-1">{p.method || 'Cash'}</Badge>
                                        </span>
                                        <span className="font-bold text-primary shrink-0">+{cur}{Number(p.amount || 0).toLocaleString()}</span>
                                      </div>
                                      <div className="text-[9px] text-muted-foreground">
                                        {p.date ? new Date(p.date).toLocaleDateString() : ''} • Paid: {cur}{p.paidSoFar.toLocaleString()} • Due:{' '}
                                        <span className={p.remainingAfter > 0 ? 'text-destructive font-semibold' : 'text-primary font-semibold'}>
                                          {cur}{p.remainingAfter.toLocaleString()}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1 pt-0.5">
                                        {shareUrl && (
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => {
                                              const sep = shareUrl.includes('?') ? '&' : '?';
                                              window.open(`${shareUrl}${sep}downloadReceipt=${p.installNum}`, '_blank', 'noopener,noreferrer');
                                              toast.success(`Downloading Money Receipt PDF (#${b.invoiceNo} - #${p.installNum})`);
                                            }}
                                            className="h-5 px-1.5 text-[9px] gap-1"
                                          >
                                            <Printer className="h-2.5 w-2.5" /> Receipt PDF
                                          </Button>
                                        )}
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          onClick={() => {
                                            const msg = buildInstallmentReceiptMessage(b, p.installNum);
                                            if (msg) {
                                              setReplyText(msg);
                                              toast.success(`Payment Receipt #${p.installNum} pasted into reply box`);
                                            }
                                          }}
                                          className="h-5 px-1.5 text-[9px] gap-1"
                                        >
                                          <Send className="h-2.5 w-2.5" /> Send Receipt
                                        </Button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {payBillId === b._id && (
                            <div className="pt-1.5 border-t border-border space-y-1.5">
                              <div className="flex items-center gap-1">
                                <Input
                                  type="number"
                                  value={payAmount}
                                  onChange={(e) => setPayAmount(e.target.value)}
                                  placeholder="Amount"
                                  className="h-6 text-[11px] flex-1"
                                />
                                <select
                                  value={payMethod}
                                  onChange={(e) => setPayMethod(e.target.value)}
                                  className="h-6 rounded border border-input bg-background px-1 text-[10px]"
                                >
                                  <option value="bKash">bKash</option>
                                  <option value="Nagad">Nagad</option>
                                  <option value="Bank">Bank</option>
                                  <option value="Cash">Cash</option>
                                </select>
                              </div>
                              <Input
                                value={payNote}
                                onChange={(e) => setPayNote(e.target.value)}
                                placeholder="Note (e.g. TrxID / partial payment)"
                                className="h-6 text-[10px]"
                              />
                              <Button
                                type="button"
                                size="sm"
                                disabled={recordingPay}
                                onClick={() => handleRecordPayment(b._id)}
                                className="w-full h-6 text-[10px] font-bold"
                              >
                                {recordingPay ? 'Saving...' : 'Save Payment'}
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-border space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Request History {syncLead?.price ? `(৳${syncLead.price})` : ''}
                  </p>
                  {!syncLead && (phoneDraft || activeConv.customerPhone) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={addingLead}
                      onClick={handleQuickAddLead}
                      className="h-5 px-1.5 text-[10px] gap-0.5 border-primary/40 text-primary"
                    >
                      {addingLead ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Plus className="h-2.5 w-2.5" />}
                      Add Lead
                    </Button>
                  )}
                </div>
                {loadingRequests ? (
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                    <Loader2 className="h-3 w-3 animate-spin" /> Checking...
                  </div>
                ) : clientRequests.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">
                    {activeConv.customerPhone ? 'No previous requests found.' : 'Save phone number to check history.'}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {clientRequests.map((r) => (
                      <div key={r._id} className="rounded-lg border border-border bg-background p-2 text-[11px] space-y-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold truncate">{r.source || 'Request'}</span>
                          <Badge variant="outline" className="text-[9px] h-4 px-1 capitalize">{r.status || 'new'}</Badge>
                        </div>
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span>{r.price ? `৳${r.price}` : '—'}</span>
                          <span>{new Date(r.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-border">
                <Link href="/dashboard/admin/manage-requests">
                  <Button size="sm" className="w-full h-8 text-xs gap-1.5 font-semibold">
                    <FileText className="h-3.5 w-3.5" />
                    View Landing Requests
                  </Button>
                </Link>
              </div>
            </>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
