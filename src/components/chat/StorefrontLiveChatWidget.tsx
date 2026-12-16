/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { MessageCircle, X, Send, Loader2, Bot, Image as ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface ChatMsg {
  _id?: string;
  sender: 'customer' | 'admin' | 'ai';
  senderName?: string;
  text: string;
  mediaUrl?: string;
  createdAt?: string;
}

interface StorefrontLiveChatWidgetProps {
  brandName?: string;
  welcomeMessage?: string;
  pusherKey?: string;
  pusherCluster?: string;
}

export function StorefrontLiveChatWidget({
  brandName = 'Support',
  welcomeMessage = 'আসসালামু আলাইকুম! কীভাবে সাহায্য করতে পারি?',
  pusherKey = '',
  pusherCluster = 'ap2',
}: StorefrontLiveChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState('');
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [sending, setSending] = useState(false);
  const [loadedHistory, setLoadedHistory] = useState(false);
  const [livePusherKey, setLivePusherKey] = useState(pusherKey);
  const [livePusherCluster, setLivePusherCluster] = useState(pusherCluster || 'ap2');
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let sid = localStorage.getItem('store_live_chat_sid');
    if (!sid) {
      sid = `web_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem('store_live_chat_sid', sid);
    }
    setSessionId(sid);
    setCustomerName(localStorage.getItem('store_live_chat_name') || '');
    setCustomerPhone(localStorage.getItem('store_live_chat_phone') || '');
  }, []);

  // Load history only when user actually opens the chat box (zero API calls until opened!)
  useEffect(() => {
    if (!open || !sessionId || loadedHistory) return;
    fetch(`/api/inbox/live-chat?sessionId=${encodeURIComponent(sessionId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.messages) setMessages(d.messages);
        if (d?.pusherKey) setLivePusherKey(d.pusherKey);
        if (d?.pusherCluster) setLivePusherCluster(d.pusherCluster);
        setLoadedHistory(true);
      })
      .catch(() => setLoadedHistory(true));
  }, [open, sessionId, loadedHistory]);

  // Native zero-dependency Pusher WebSocket listener when chat is open & Pusher key is configured
  useEffect(() => {
    if (!open || !sessionId || !livePusherKey) return;
    let ws: WebSocket | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;

    try {
      const cluster = livePusherCluster || 'ap2';
      ws = new WebSocket(
        `wss://ws-${cluster}.pusher.com/app/${encodeURIComponent(livePusherKey)}?protocol=7&client=js&version=8.4.0&flash=false`
      );
      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          if (parsed.event === 'pusher:connection_established' && ws?.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                event: 'pusher:subscribe',
                data: { channel: `website-chat-${sessionId}` },
              })
            );
          } else if (parsed.event === 'new-message' && parsed.data) {
            const payload = typeof parsed.data === 'string' ? JSON.parse(parsed.data) : parsed.data;
            if (payload?.text || payload?.mediaUrl) {
              setMessages((prev) => [
                ...prev,
                {
                  sender: payload.sender || 'admin',
                  text: payload.text || '',
                  mediaUrl: payload.mediaUrl,
                  createdAt: payload.createdAt || new Date().toISOString(),
                },
              ]);
            }
          }
        } catch {
          // ignore malformed frames
        }
      };

      pingTimer = setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ event: 'pusher:ping', data: {} }));
        }
      }, 60000);
    } catch {
      // ignore WS failure
    }

    return () => {
      if (pingTimer) clearInterval(pingTimer);
      if (ws) ws.close();
    };
  }, [open, sessionId, livePusherKey, livePusherCluster]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/inbox/live-chat/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (res.ok && data?.url) {
        setMediaUrl(data.url);
      }
    } catch {
      // ignore upload error
    } finally {
      setUploading(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = input.trim();
    const img = mediaUrl.trim();
    if ((!text && !img) || !sessionId || sending) return;

    if (customerName.trim()) localStorage.setItem('store_live_chat_name', customerName.trim());
    if (customerPhone.trim()) localStorage.setItem('store_live_chat_phone', customerPhone.trim());

    setInput('');
    setMediaUrl('');
    setSending(true);
    setMessages((prev) => [
      ...prev,
      { sender: 'customer', text, mediaUrl: img || undefined, createdAt: new Date().toISOString() },
    ]);

    try {
      const res = await fetch('/api/inbox/live-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          text,
          mediaUrl: img || undefined,
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.aiMessage) {
        setMessages((prev) => [...prev, data.aiMessage]);
      }
    } catch {
      // keep optimistic message
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-14 right-2 md:bottom-14 md:right-4 z-50">
      {open ? (
        <div className="w-[calc(100vw-2rem)] sm:w-[350px] h-[460px] max-h-[75vh] rounded-2xl border border-border bg-card text-card-foreground shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
          {/* Header */}
          <div className="bg-primary text-primary-foreground px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-8 w-8 rounded-full bg-primary-foreground/20 flex items-center justify-center shrink-0">
                <MessageCircle className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{brandName} Live Chat</p>
                <p className="text-[11px] opacity-85">Typically replies instantly</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg hover:bg-primary-foreground/20 transition-colors"
              aria-label="Close chat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Optional quick visitor info */}
          {messages.length === 0 && (
            <div className="px-3 py-2 border-b border-border bg-muted/40 grid grid-cols-2 gap-2">
              <Input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Your Name (optional)"
                className="h-7 text-xs bg-background"
              />
              <Input
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Phone (optional)"
                className="h-7 text-xs bg-background"
              />
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-background/60">
            <div className="flex items-start gap-2">
              <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-muted px-3 py-2 text-xs text-foreground">
                {welcomeMessage}
              </div>
            </div>

            {messages.map((m, i) => {
              const isCustomer = m.sender === 'customer';
              return (
                <div key={m._id || i} className={`flex ${isCustomer ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs whitespace-pre-wrap break-words ${
                      isCustomer
                        ? 'bg-primary text-primary-foreground rounded-tr-sm'
                        : 'bg-muted text-foreground rounded-tl-sm'
                    }`}
                  >
                    {m.sender === 'ai' && (
                      <div className="flex items-center gap-1 text-[10px] font-semibold opacity-75 mb-0.5">
                        <Bot className="h-3 w-3" /> AI Assistant
                      </div>
                    )}
                    {m.mediaUrl && (
                      <a href={m.mediaUrl} target="_blank" rel="noreferrer" className="block mb-1">
                        <Image
                          src={m.mediaUrl}
                          alt="Attachment"
                          width={180}
                          height={180}
                          unoptimized
                          className="rounded-lg max-h-40 w-auto object-cover"
                        />
                      </a>
                    )}
                    {m.text}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {/* Upload preview + Input */}
          <div className="p-2.5 border-t border-border bg-card space-y-2">
            {mediaUrl && (
              <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-1">
                <Image src={mediaUrl} alt="Preview" width={32} height={32} unoptimized className="h-8 w-8 rounded object-cover" />
                <span className="text-[11px] text-muted-foreground flex-1 truncate">Image ready</span>
                <button type="button" onClick={() => setMediaUrl('')} className="p-1 hover:text-destructive">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <form onSubmit={handleSend} className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleImageSelect}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                disabled={uploading || sending}
                onClick={() => fileInputRef.current?.click()}
                title="Attach Image"
              >
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
              </Button>
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Write a message..."
                className="h-9 text-xs"
                disabled={sending}
              />
              <Button type="submit" size="icon" className="h-9 w-9 shrink-0" disabled={sending || (!input.trim() && !mediaUrl.trim())}>
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </form>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-12 w-12 rounded-full bg-primary text-primary-foreground shadow-lg hover:scale-105 transition-transform flex items-center justify-center cursor-pointer"
          aria-label="Open Live Chat"
          title="Live Chat"
        >
          <MessageCircle className="h-6 w-6" />
        </button>
      )}
    </div>
  );
}
