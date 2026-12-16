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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import Swal from 'sweetalert2';
import { UnifiedMessagingConfigCard } from '@/components/admin/UnifiedMessagingConfigCard';

type ChannelFilter = 'all' | 'unread' | 'website' | 'messenger' | 'instagram' | 'whatsapp';

interface ConversationItem {
  _id: string;
  channel: 'website' | 'messenger' | 'instagram' | 'whatsapp';
  externalId: string;
  customerName: string;
  customerPhone?: string;
  status: 'open' | 'pending' | 'resolved';
  tags: string[];
  notes?: string;
  aiPaused: boolean;
  unreadCount: number;
  lastMessageText: string;
  lastMessageSender: 'customer' | 'admin' | 'ai';
  lastMessageAt: string;
}

interface MessageItem {
  _id: string;
  conversationId: string;
  sender: 'customer' | 'admin' | 'ai';
  senderName?: string;
  text: string;
  mediaUrl?: string;
  createdAt: string;
}

const DEFAULT_QUICK_REPLIES = [
  { shortcut: 'Packages', text: 'আমাদের ই-কমার্স ওয়েবসাইট প্যাকেজ ১১,৯৯৯ টাকা থেকে শুরু (ডোমেইন ও ১ বছরের ক্লাউড হোস্টিং ফ্রি)।' },
  { shortcut: 'Call', text: 'আপনার মোবাইল নম্বরটি দিন অথবা আমাদের কল করুন — আমরা বিস্তারিত বুঝিয়ে দিচ্ছি।' },
  { shortcut: 'Thanks', text: 'ধন্যবাদ! যেকোনো প্রয়োজনে আমাদের মেসেজ করবেন।' },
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

function ChannelBadge({ channel }: { channel: string }) {
  const label =
    channel === 'whatsapp'
      ? 'WhatsApp'
      : channel === 'messenger'
      ? 'Messenger'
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
  });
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
  const [activeConv, setActiveConv] = useState<ConversationItem | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [sending, setSending] = useState(false);
  const [pusherConnected, setPusherConnected] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [phoneDraft, setPhoneDraft] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [clientRequests, setClientRequests] = useState<any[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [syncLead, setSyncLead] = useState<any>(null);
  const [billSummary, setBillSummary] = useState<any>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [invItemName, setInvItemName] = useState('E-Commerce Website Development');
  const [invPrice, setInvPrice] = useState('11999');
  const [invPaid, setInvPaid] = useState('0');
  const [invMethod, setInvMethod] = useState('bKash');
  const [creatingInv, setCreatingInv] = useState(false);
  const [payBillId, setPayBillId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('bKash');
  const [recordingPay, setRecordingPay] = useState(false);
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

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('inbox_sound_enabled');
      if (saved === 'false') {
        setSoundEnabled(false);
        soundEnabledRef.current = false;
      }
    }
  }, []);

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
    setPhoneDraft(conv.customerPhone || '');
    setLoadingMsgs(true);
    try {
      const res = await fetch(`/api/inbox/messages?conversationId=${encodeURIComponent(conv._id)}`);
      const data = await res.json();
      if (res.ok) {
        setMessages(data.messages || []);
        setConversations((prev) =>
          prev.map((c) => (c._id === conv._id ? { ...c, unreadCount: 0 } : c))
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
            if (incomingMsg?.sender === 'customer' && soundEnabledRef.current) {
              playInboxChime();
            }
            if (convId) {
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
                if (incomingConv) {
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

  const handleCreateInvoice = async () => {
    if (!activeConv) return;
    const phone = (phoneDraft || activeConv.customerPhone || '').trim();
    if (!phone) {
      toast.error('Please enter customer phone number first');
      return;
    }
    if (!invItemName.trim() || Number(invPrice) <= 0) {
      toast.error('Enter valid service name and price');
      return;
    }
    setCreatingInv(true);
    try {
      const res = await fetch('/api/whatsapp-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_bill',
          clientName: activeConv.customerName || 'Client',
          clientPhone: phone,
          paymentMethod: invMethod,
          cashIn: Number(invPaid) || 0,
          items: [{ name: invItemName.trim(), quantity: 1, price: Number(invPrice) }],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.message || 'Failed to create invoice');
      const link = data.publicUrl || data.bill?.publicUrl || (data.bill?.invoiceNo ? `${window.location.origin}/bills/${data.bill.invoiceNo}` : '');
      if (link) {
        setReplyText(`📄 Invoice #${data.bill?.invoiceNo || ''}\n🔗 ${link}`);
      }
      setShowInvoiceModal(false);
      toast.success(`Invoice #${data.bill?.invoiceNo || ''} created!`);
      fetchSyncData(phone);
    } catch (err: any) {
      toast.error(err?.message || 'Invoice creation failed');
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
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.message || 'Payment failed');
      toast.success(`Payment ৳${amt} recorded!`);
      setPayBillId(null);
      setPayAmount('');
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
    if (!activeConv || (!replyText.trim() && !mediaUrl.trim()) || sending) return;

    setSending(true);
    try {
      const res = await fetch('/api/inbox/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: activeConv._id,
          text: replyText.trim(),
          mediaUrl: mediaUrl.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || 'Failed to send reply');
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
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/inbox/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Image upload failed');
      setMediaUrl(data.url);
      toast.success('Image uploaded to R2 (chat-media/)');
    } catch (err: any) {
      toast.error(err?.message || 'Image upload failed');
    } finally {
      setUploadingImage(false);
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
    // Also sync status to LandingRequest (just like JIA Sync extension)
    if (activeConv.customerPhone) {
      fetch('/api/whatsapp-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: activeConv.customerPhone,
          status: label.toLowerCase(),
        }),
      }).catch(() => {});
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
    <div className="flex flex-col gap-3">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-primary" />
            Unified Inbox
          </h1>
          <p className="text-xs text-muted-foreground">
            Website Live Chat, Messenger, Instagram DM &amp; WhatsApp — all in one place.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1 text-xs h-8 px-2.5">
            {pusherConnected ? (
              <>
                <Wifi className="h-3.5 w-3.5 text-primary" /> Live
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 text-muted-foreground" /> Manual Refresh
              </>
            )}
          </Badge>
          <Button variant="outline" size="sm" onClick={() => setSoundEnabled((v) => !v)} className="h-8 gap-1.5 text-xs">
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-primary" /> : <VolumeX className="h-3.5 w-3.5 text-muted-foreground" />}
            {soundEnabled ? 'Sound ON' : 'Muted'}
          </Button>
          <Button variant="outline" size="sm" onClick={handleToggleSettings} className="h-8 gap-1.5 text-xs">
            <Settings className="h-3.5 w-3.5" />
            {showSettings ? 'Hide Controls' : 'Channel Controls'}
          </Button>
          <Button variant="outline" size="sm" onClick={fetchConversations} disabled={loadingList} className="h-8 gap-1.5 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            Refresh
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
      <div className="h-[calc(100vh-9rem)] min-h-[520px] grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-border bg-card overflow-hidden">
        {/* Left: Conversation List */}
        <div className={`lg:col-span-3 border-r border-border flex flex-col min-h-0 ${activeConv ? 'hidden lg:flex' : 'flex'}`}>
          <div className="p-3 border-b border-border space-y-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, message..."
                className="pl-8 h-8 text-xs"
              />
            </div>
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
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'unread', label: `Unread (${counts.unread})` },
                  { id: 'website', label: `Web (${counts.website})` },
                  { id: 'messenger', label: `FB (${counts.messenger})` },
                  { id: 'instagram', label: `IG (${counts.instagram})` },
                  { id: 'whatsapp', label: `WA (${counts.whatsapp})` },
                ] as { id: ChannelFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChannelFilter(tab.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    channelFilter === tab.id
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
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
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-foreground truncate">{conv.customerName}</span>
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
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Center: Active Chat Thread */}
        <div className={`lg:col-span-6 flex flex-col min-h-0 ${activeConv ? 'flex' : 'hidden lg:flex'}`}>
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
              <div className="p-3 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-muted/20">
                <div className="flex items-center gap-2 min-w-0">
                  <Button variant="ghost" size="sm" onClick={() => setActiveConv(null)} className="lg:hidden h-7 px-2 text-xs">
                    ← Back
                  </Button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm truncate">{activeConv.customerName}</span>
                      <ChannelBadge channel={activeConv.channel} />
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {activeConv.customerPhone || activeConv.externalId}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={(activeConv.tags || []).find((t) => CUSTOMER_LABELS.includes(t)) || ''}
                    onChange={(e) => setPrimaryLabel(e.target.value)}
                    className="h-7 rounded-md border border-input bg-background px-2 text-[11px] font-semibold text-foreground outline-none focus:border-primary cursor-pointer"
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
                      className="h-7 text-[11px] gap-1"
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
                    className="h-7 text-[11px] gap-1"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {activeConv.status === 'resolved' ? 'Reopen' : 'Resolve'}
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleDeleteConversation}
                    className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                    title="Delete Chat History"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-background/50">
                {loadingMsgs ? (
                  <div className="text-center py-8">
                    <Loader2 className="h-5 w-5 animate-spin mx-auto text-primary" />
                  </div>
                ) : (
                  messages.map((m) => {
                    const isOutbound = m.sender === 'admin' || m.sender === 'ai';
                    return (
                      <div key={m._id} className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs space-y-1 whitespace-pre-wrap break-words ${
                            isOutbound
                              ? 'bg-primary text-primary-foreground rounded-tr-sm'
                              : 'bg-muted text-foreground rounded-tl-sm'
                          }`}
                        >
                          {m.sender === 'ai' && (
                            <div className="flex items-center gap-1 text-[10px] font-bold opacity-85">
                              <Bot className="h-3 w-3" /> AI Auto-Reply
                            </div>
                          )}
                          {m.mediaUrl && (
                            <a href={m.mediaUrl} target="_blank" rel="noreferrer" className="block">
                              <Image
                                src={m.mediaUrl}
                                alt="Chat attachment"
                                width={220}
                                height={220}
                                unoptimized
                                className="rounded-lg max-h-48 w-auto object-cover border border-border/30"
                              />
                            </a>
                          )}
                          {m.text && <div>{m.text}</div>}
                          <div className="text-[9px] opacity-70 text-right">
                            {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <div className="p-2.5 border-t border-border bg-card space-y-2">
                <div className="flex flex-wrap items-center gap-1">
                  {templates.map((qr) => (
                    <span
                      key={qr.shortcut}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 hover:bg-muted text-[10px] pl-2 pr-1 py-0.5 text-muted-foreground hover:text-foreground transition-colors"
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
                    className="inline-flex items-center gap-0.5 text-[10px] px-2 py-0.5 rounded-full border border-dashed border-primary/50 text-primary hover:bg-primary/10 font-semibold cursor-pointer"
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
                <form onSubmit={handleSendReply} className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleImageFileSelect}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={uploadingImage || sending}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 w-9 shrink-0"
                    title="Upload Image to R2 (chat-media/)"
                  >
                    {uploadingImage ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={generatingAi || sending}
                    onClick={handleGenerateAiDraft}
                    className="h-9 px-2.5 gap-1 text-xs shrink-0"
                    title="Generate 1-Click AI Reply Draft"
                  >
                    {generatingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-primary" />}
                    AI Reply
                  </Button>
                  <Input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Reply via ${activeConv.channel}...`}
                    className="h-9 text-xs"
                    disabled={sending}
                  />
                  <Button type="submit" size="sm" disabled={sending || (!replyText.trim() && !mediaUrl.trim())} className="h-9 px-3 gap-1.5 shrink-0">
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    Send
                  </Button>
                </form>
              </div>
            </>
          )}
        </div>

        {/* Right: Client Details */}
        <div className="hidden lg:flex lg:col-span-3 border-l border-border flex-col p-3 space-y-4 overflow-y-auto bg-muted/10">
          {!activeConv ? (
            <div className="text-xs text-muted-foreground text-center mt-10">Client details appear here.</div>
          ) : (
            <>
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Client Details</p>
                <p className="text-sm font-bold text-foreground">{activeConv.customerName}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5" /> Channel: <span className="capitalize font-medium text-foreground">{activeConv.channel}</span>
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <Phone className="h-3 w-3" /> Phone Number
                </label>
                <Input value={phoneDraft} onChange={(e) => setPhoneDraft(e.target.value)} placeholder="01XXXXXXXXX" className="h-8 text-xs" />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <Tag className="h-3 w-3" /> Tags
                </label>
                <div className="flex flex-wrap gap-1">
                  {SUGGESTED_TAGS.map((tag) => {
                    const active = (activeConv.tags || []).includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`text-[10px] px-2 py-1 rounded-md border font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-background text-muted-foreground border-border hover:text-foreground'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1 pt-1">
                  <Input
                    value={customLabelInput}
                    onChange={(e) => setCustomLabelInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddCustomLabel())}
                    placeholder="Custom label..."
                    className="h-7 text-[11px]"
                  />
                  <Button type="button" size="sm" variant="outline" onClick={handleAddCustomLabel} className="h-7 px-2 text-[11px]">
                    Add
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-muted-foreground">Internal Notes</label>
                <textarea
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  rows={3}
                  placeholder="Add notes..."
                  className="w-full rounded-lg border border-input bg-background p-2 text-xs text-foreground outline-none focus:border-primary"
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={savingMeta}
                  onClick={() => patchConversation({ notes: notesDraft, customerPhone: phoneDraft })}
                  className="w-full h-8 text-xs gap-1.5"
                >
                  {savingMeta ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save Details
                </Button>
              </div>
              {/* JIA Sync: Live Due Badge, Bills, Payment Receive & + Invoice */}
              <div className="pt-2 border-t border-border space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <Receipt className="h-3 w-3" /> Bills &amp; Invoices
                  </p>
                  {billSummary && Number(billSummary.totalDue || 0) > 0 && (
                    <Badge variant="destructive" className="text-[10px] h-4 px-1.5">
                      Due ৳{Math.round(billSummary.totalDue)}
                    </Badge>
                  )}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowInvoiceModal((v) => !v)}
                  className="w-full h-7 text-xs gap-1 font-semibold border-primary/40 text-primary hover:bg-primary/10"
                >
                  <Plus className="h-3.5 w-3.5" /> Create Invoice (+ Link)
                </Button>

                {showInvoiceModal && (
                  <div className="rounded-lg border border-border bg-background p-2.5 space-y-2">
                    <Input
                      value={invItemName}
                      onChange={(e) => setInvItemName(e.target.value)}
                      placeholder="Service / Item name"
                      className="h-7 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <Input
                        type="number"
                        value={invPrice}
                        onChange={(e) => setInvPrice(e.target.value)}
                        placeholder="Total ৳"
                        className="h-7 text-xs"
                      />
                      <Input
                        type="number"
                        value={invPaid}
                        onChange={(e) => setInvPaid(e.target.value)}
                        placeholder="Paid ৳"
                        className="h-7 text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={invMethod}
                        onChange={(e) => setInvMethod(e.target.value)}
                        className="h-7 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="bKash">bKash</option>
                        <option value="Nagad">Nagad</option>
                        <option value="Bank">Bank</option>
                        <option value="Cash">Cash</option>
                      </select>
                      <Button size="sm" disabled={creatingInv} onClick={handleCreateInvoice} className="h-7 text-xs px-3">
                        {creatingInv ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Create'}
                      </Button>
                    </div>
                  </div>
                )}

                {Array.isArray(billSummary?.bills) && billSummary.bills.length > 0 && (
                  <div className="space-y-1.5">
                    {billSummary.bills.slice(0, 4).map((b: any) => {
                      const billDue = Math.max(0, Number(b.due ?? ((b.gTotal || b.total || 0) - (b.cashIn || 0))));
                      const link = b.publicUrl || (b.invoiceNo ? `${typeof window !== 'undefined' ? window.location.origin : ''}/bills/${b.invoiceNo}` : '');
                      return (
                        <div key={b._id} className="rounded-lg border border-border bg-background p-2 text-[11px] space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-bold">#{b.invoiceNo}</span>
                            {billDue > 0 ? (
                              <Badge variant="destructive" className="text-[9px] h-4 px-1">Due ৳{Math.round(billDue)}</Badge>
                            ) : (
                              <Badge className="text-[9px] h-4 px-1 bg-primary text-primary-foreground">Paid</Badge>
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                            <span>Total: ৳{Math.round(b.gTotal || b.total || 0)}</span>
                            <div className="flex items-center gap-1">
                              {link && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyText(`📄 Invoice #${b.invoiceNo}\n🔗 ${link}`);
                                    toast.success('Invoice link inserted in reply box');
                                  }}
                                  className="text-primary hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                  title="Insert invoice link into chat"
                                >
                                  <Copy className="h-2.5 w-2.5" /> Link
                                </button>
                              )}
                              {billDue > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPayBillId(payBillId === b._id ? null : b._id);
                                    setPayAmount(String(Math.round(billDue)));
                                  }}
                                  className="text-primary font-semibold hover:underline inline-flex items-center gap-0.5 cursor-pointer ml-1"
                                >
                                  <CreditCard className="h-2.5 w-2.5" /> Pay
                                </button>
                              )}
                            </div>
                          </div>
                          {payBillId === b._id && (
                            <div className="pt-1 flex items-center gap-1">
                              <Input
                                type="number"
                                value={payAmount}
                                onChange={(e) => setPayAmount(e.target.value)}
                                className="h-6 text-[11px] w-20"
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
                              <Button
                                type="button"
                                size="sm"
                                disabled={recordingPay}
                                onClick={() => handleRecordPayment(b._id)}
                                className="h-6 text-[10px] px-2"
                              >
                                {recordingPay ? '...' : 'Save'}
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
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Request History {syncLead?.price ? `(৳${syncLead.price})` : ''}
                </p>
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
  );
}
