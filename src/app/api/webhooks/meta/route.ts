/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import GlobalSettings from '@/models/GlobalSettings';
import ChatConversation, { ChatChannel } from '@/models/ChatConversation';
import ChatMessage from '@/models/ChatMessage';
import {
  extractBdPhoneFromText,
  generateAiAutoReply,
  normalizeBdPhone,
  safeDecrypt,
  sendChannelMessage,
  triggerPusherEvent,
} from '@/lib/messaging';

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const mode = sp.get('hub.mode');
    const token = sp.get('hub.verify_token');
    const challenge = sp.get('hub.challenge');

    await connectDB();
    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    const verifyToken =
      settings?.messagingConfig?.metaWebhookVerifyToken?.trim() ||
      process.env.META_WEBHOOK_VERIFY_TOKEN ||
      '';

    if (mode === 'subscribe' && token && verifyToken && token === verifyToken) {
      return new NextResponse(challenge || '', { status: 200 });
    }

    return NextResponse.json({ message: 'Webhook verification failed' }, { status: 403 });
  } catch (err: any) {
    return NextResponse.json({ message: err?.message || 'Verification error' }, { status: 500 });
  }
}

async function handleIncomingChannelMessage(params: {
  settings: any;
  channel: ChatChannel;
  externalId: string;
  customerName?: string;
  customerPhone?: string;
  text: string;
  mediaUrl?: string;
  externalMessageId?: string;
}) {
  const { settings, channel, externalId, customerName, customerPhone, text, mediaUrl, externalMessageId } = params;
  const mc = settings?.messagingConfig || {};

  if (externalMessageId) {
    const exists = await ChatMessage.exists({ externalMessageId });
    if (exists) return;
  }

  const rawPhone = customerPhone || (channel === 'whatsapp' ? externalId : '');
  const normalizedRawPhone = rawPhone ? normalizeBdPhone(rawPhone) : '';
  const detectedPhone =
    (/^01[3-9]\d{8}$/.test(normalizedRawPhone) ? normalizedRawPhone : normalizedRawPhone || '') ||
    extractBdPhoneFromText(text) ||
    '';

  let conversation = await ChatConversation.findOne({ channel, externalId });
  if (!conversation) {
    conversation = await ChatConversation.create({
      channel,
      externalId,
      customerName: customerName || `${channel.toUpperCase()} User`,
      customerPhone: detectedPhone || undefined,
      status: 'open',
      unreadCount: 1,
      lastMessageText: text || '[Attachment]',
      lastMessageSender: 'customer',
      lastMessageAt: new Date(),
    });
  } else {
    if (customerName && conversation.customerName.endsWith('User')) {
      conversation.customerName = customerName;
    }
    if (detectedPhone && !conversation.customerPhone) {
      conversation.customerPhone = detectedPhone;
    }
    conversation.lastMessageText = text || '[Attachment]';
    conversation.lastMessageSender = 'customer';
    conversation.lastMessageAt = new Date();
    conversation.unreadCount = (conversation.unreadCount || 0) + 1;
    if (conversation.status === 'resolved') conversation.status = 'open';
    if (conversation.isArchived) conversation.isArchived = false;
    await conversation.save();
  }

  const savedMsg = await ChatMessage.create({
    conversationId: conversation._id,
    sender: 'customer',
    senderName: conversation.customerName,
    text,
    mediaUrl,
    mediaType: mediaUrl ? 'image' : undefined,
    externalMessageId,
  });

  await triggerPusherEvent(mc, 'unified-inbox', 'new-message', {
    conversationId: String(conversation._id),
    conversation: conversation.toObject(),
    message: savedMsg.toObject(),
  });

  if (mc.aiAutoReply && !conversation.aiPaused && text) {
    const history = await ChatMessage.find({ conversationId: conversation._id })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean();
    const aiText = await generateAiAutoReply(
      settings,
      text,
      history.reverse().map((m: any) => ({ sender: m.sender, text: m.text }))
    );

    if (aiText) {
      const dispatch = await sendChannelMessage(mc, conversation, aiText);
      if (dispatch.ok) {
        const aiMsg = await ChatMessage.create({
          conversationId: conversation._id,
          sender: 'ai',
          senderName: 'AI Assistant',
          text: aiText,
          externalMessageId: dispatch.externalMessageId,
        });
        conversation.lastMessageText = aiText;
        conversation.lastMessageSender = 'ai';
        conversation.lastMessageAt = new Date();
        await conversation.save();

        await triggerPusherEvent(mc, 'unified-inbox', 'new-message', {
          conversationId: String(conversation._id),
          message: aiMsg.toObject(),
        });
      }
    }
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    await connectDB();
    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    const mc = settings?.messagingConfig || {};

    if (!mc.enabled) {
      return NextResponse.json({ status: 'ignored_disabled' }, { status: 200 });
    }

    const objectType = body?.object;
    const entries = Array.isArray(body?.entry) ? body.entry : [];

    if (objectType === 'whatsapp_business_account' && mc.whatsapp) {
      for (const entry of entries) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const change of changes) {
          const value = change?.value;
          const contacts = Array.isArray(value?.contacts) ? value.contacts : [];
          const messages = Array.isArray(value?.messages) ? value.messages : [];
          for (const msg of messages) {
            const from = msg?.from;
            if (!from) continue;
            const contactName =
              contacts.find((c: any) => c.wa_id === from)?.profile?.name || from;
            const text =
              msg?.text?.body ||
              msg?.button?.text ||
              msg?.interactive?.button_reply?.title ||
              '';
            await handleIncomingChannelMessage({
              settings,
              channel: 'whatsapp',
              externalId: from,
              customerName: contactName,
              customerPhone: from,
              text: text || `[${msg?.type || 'media'}]`,
              externalMessageId: msg?.id,
            });
          }
        }
      }
      return NextResponse.json({ status: 'ok' }, { status: 200 });
    }

    if (objectType === 'page') {
      for (const entry of entries) {
        if (mc.messenger && Array.isArray(entry?.messaging)) {
          for (const event of entry.messaging) {
            if (event?.message?.is_echo) continue;
            const senderId = event?.sender?.id;
            if (!senderId || !event?.message) continue;
            const text = event.message.text || '';
            const attachmentUrl = event.message.attachments?.[0]?.payload?.url;
            await handleIncomingChannelMessage({
              settings,
              channel: 'messenger',
              externalId: senderId,
              text,
              mediaUrl: attachmentUrl,
              externalMessageId: event.message.mid,
            });
          }
        }

        if (mc.fbCommentAutoReply && Array.isArray(entry?.changes)) {
          const pageToken = safeDecrypt(mc.metaPageAccessToken)?.trim();
          const keywords = String(mc.fbCommentKeywords || 'price,dam,দাম,কত,order,অর্ডার,inbox,website')
            .split(',')
            .map((k) => k.trim().toLowerCase())
            .filter(Boolean);

          for (const change of entry.changes) {
            if (change?.field !== 'feed') continue;
            const val = change?.value;
            if (val?.item !== 'comment' || val?.verb !== 'add') continue;
            if (!val?.comment_id || !val?.message) continue;
            if (mc.metaPageId && val?.from?.id === mc.metaPageId) continue;

            const commentText = String(val.message).toLowerCase();
            const matched = keywords.length === 0 || keywords.some((k) => commentText.includes(k));
            if (!matched || !pageToken) continue;

            if (mc.fbCommentPublicReply) {
              await fetch(
                `https://graph.facebook.com/v21.0/${val.comment_id}/comments?access_token=${encodeURIComponent(pageToken)}`,
                {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ message: mc.fbCommentPublicReply }),
                }
              ).catch(() => {});
            }

            if (mc.fbCommentPrivateReply) {
              await fetch(
                `https://graph.facebook.com/v21.0/me/messages?access_token=${encodeURIComponent(pageToken)}`,
                {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    recipient: { comment_id: val.comment_id },
                    message: { text: mc.fbCommentPrivateReply },
                  }),
                }
              ).catch(() => {});
            }
          }
        }
      }
      return NextResponse.json({ status: 'ok' }, { status: 200 });
    }

    if (objectType === 'instagram' && mc.instagram) {
      for (const entry of entries) {
        if (!Array.isArray(entry?.messaging)) continue;
        for (const event of entry.messaging) {
          if (event?.message?.is_echo) continue;
          const senderId = event?.sender?.id;
          if (!senderId || !event?.message) continue;
          const text = event.message.text || '';
          const attachmentUrl = event.message.attachments?.[0]?.payload?.url;
          await handleIncomingChannelMessage({
            settings,
            channel: 'instagram',
            externalId: senderId,
            text,
            mediaUrl: attachmentUrl,
            externalMessageId: event.message.mid,
          });
        }
      }
      return NextResponse.json({ status: 'ok' }, { status: 200 });
    }

    return NextResponse.json({ status: 'ignored' }, { status: 200 });
  } catch (error: any) {
    console.error('[Meta Webhook Error]', error);
    return NextResponse.json({ status: 'error', message: error?.message }, { status: 200 });
  }
}
