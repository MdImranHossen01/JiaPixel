/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import connectDB from '@/lib/db';
import GlobalSettings from '@/models/GlobalSettings';
import ChatConversation from '@/models/ChatConversation';
import ChatMessage from '@/models/ChatMessage';
import { normalizeBdPhone, sendWhatsAppTemplateMessage, triggerPusherEvent } from '@/lib/messaging';
import { deleteMultipleFromR2 } from '@/lib/r2';
import { attachBillSummariesToLeads, extractContactKeys } from '@/lib/bill-matcher';
import LandingRequest from '@/models/LandingRequest';

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    await connectDB();
    // Auto-archive chats with no activity for 3 months (90 days)
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    await ChatConversation.updateMany(
      { isArchived: { $ne: true }, lastMessageAt: { $lt: ninetyDaysAgo } },
      { $set: { isArchived: true } }
    );
    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    const mc = settings?.messagingConfig || {};

    const sp = req.nextUrl.searchParams;
    const channel = sp.get('channel') || 'all';
    const status = sp.get('status') || 'all';
    const label = sp.get('label')?.trim() || '';
    const search = sp.get('search')?.trim() || '';

    const query: any = {};
    if (channel === 'archived') {
      query.isArchived = true;
    } else {
      query.isArchived = { $ne: true };
      if (channel !== 'all' && channel !== 'unread') query.channel = channel;
      if (channel === 'unread') query.unreadCount = { $gt: 0 };
    }
    if (status !== 'all') query.status = status;
    if (label && label !== 'all') query.tags = label;
    if (search) {
      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matchedMsgConvIds = await ChatMessage.distinct('conversationId', {
        text: { $regex: safeSearch, $options: 'i' },
      });
      query.$or = [
        { customerName: { $regex: safeSearch, $options: 'i' } },
        { customerPhone: { $regex: safeSearch, $options: 'i' } },
        { customerEmail: { $regex: safeSearch, $options: 'i' } },
        { businessName: { $regex: safeSearch, $options: 'i' } },
        { customerAddress: { $regex: safeSearch, $options: 'i' } },
        { externalId: { $regex: safeSearch, $options: 'i' } },
        { lastMessageText: { $regex: safeSearch, $options: 'i' } },
        ...(matchedMsgConvIds.length > 0 ? [{ _id: { $in: matchedMsgConvIds } }] : []),
      ];
    }

    const [conversations, unreadTotal, websiteCount, messengerCount, instagramCount, whatsappCount, fbCommentCount, smsCount, archivedCount] =
      await Promise.all([
        ChatConversation.find(query).sort({ lastMessageAt: -1 }).limit(100).lean(),
        ChatConversation.countDocuments({ isArchived: { $ne: true }, unreadCount: { $gt: 0 } }),
        ChatConversation.countDocuments({ isArchived: { $ne: true }, channel: 'website' }),
        ChatConversation.countDocuments({ isArchived: { $ne: true }, channel: 'messenger' }),
        ChatConversation.countDocuments({ isArchived: { $ne: true }, channel: 'instagram' }),
        ChatConversation.countDocuments({ isArchived: { $ne: true }, channel: 'whatsapp' }),
        ChatConversation.countDocuments({ isArchived: { $ne: true }, channel: 'fb_comment' }),
        ChatConversation.countDocuments({ isArchived: { $ne: true }, channel: 'sms' }),
        ChatConversation.countDocuments({ isArchived: true }),
      ]);

    const enrichedInputs = conversations.map((c: any) => ({
      ...c,
      phone: c.customerPhone || (c.channel === 'whatsapp' ? c.externalId : ''),
      email: c.customerEmail || '',
    }));
    const withBills = await attachBillSummariesToLeads(enrichedInputs);

    // Also include LandingRequest leads with status === 'due' (matches inbox getDueOrRenewalAlert)
    const dueLeads = await LandingRequest.find({ status: 'due' })
      .select('phone email paymentNumber price payment')
      .lean();
    const indexedDueLeads = dueLeads.map((l: any) => ({
      remaining: Math.max(0, Number(l.price || 3500) - Number(l.payment || 0)),
      keys: extractContactKeys({ phone: l.phone, paymentNumber: l.paymentNumber, email: l.email }),
    }));

    const enrichedConversations = withBills.map(({ billSummary, phone, email, ...rest }: any) => {
      const billDue = Math.max(0, Math.round(Number(billSummary?.totalDue || 0)));
      if (billDue > 0) {
        return { ...rest, totalDue: billDue };
      }
      const cKeys = extractContactKeys({ phone, email });
      const matchedLead = indexedDueLeads.find(({ keys: lKeys }) =>
        cKeys.emails.some((e) => lKeys.emails.includes(e)) ||
        cKeys.tails.some((t) => lKeys.tails.includes(t)) ||
        cKeys.handles.some((h) => lKeys.handles.includes(h))
      );
      return {
        ...rest,
        totalDue: Math.max(0, Math.round(Number(matchedLead?.remaining || 0))),
      };
    });

    return NextResponse.json({
      conversations: enrichedConversations,
      counts: {
        all: websiteCount + messengerCount + instagramCount + whatsappCount + fbCommentCount + smsCount,
        unread: unreadTotal,
        website: websiteCount,
        messenger: messengerCount,
        instagram: instagramCount,
        whatsapp: whatsappCount,
        fb_comment: fbCommentCount,
        sms: smsCount,
        archived: archivedCount,
      },
      config: {
        enabled: Boolean(mc.enabled),
        websiteLiveChat: Boolean(mc.websiteLiveChat),
        messenger: Boolean(mc.messenger),
        instagram: Boolean(mc.instagram),
        whatsapp: Boolean(mc.whatsapp),
        aiAutoReply: Boolean(mc.aiAutoReply),
        fbCommentAutoReply: Boolean(mc.fbCommentAutoReply),
        mobileSmsCall: mc.mobileSmsCall !== false,
        pusherKey: mc.pusherKey || '',
        pusherCluster: mc.pusherCluster || 'ap2',
        supportOnline: mc.supportOnline !== false,
        quickReplies: Array.isArray(mc.quickReplies) ? mc.quickReplies : [],
      },
    });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to load conversations' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const {
      phone,
      customerName,
      businessName,
      customerEmail,
      customerAddress,
      sendTemplate,
      templateName,
      templateLang,
    } = body || {};

    const rawPhone = String(phone || '').trim();
    const digitsOnly = rawPhone.replace(/\D/g, '');
    if (!digitsOnly || digitsOnly.length < 7) {
      return NextResponse.json({ message: 'Valid WhatsApp phone number is required' }, { status: 400 });
    }

    const normBd = normalizeBdPhone(rawPhone);
    const isBdMobile = /^01[3-9]\d{8}$/.test(normBd);
    const customerPhone = isBdMobile ? normBd : digitsOnly;
    const waExternalId = isBdMobile ? `88${normBd}` : digitsOnly;

    await connectDB();
    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    const mc = settings?.messagingConfig || {};

    let conversation = await ChatConversation.findOne({
      channel: 'whatsapp',
      externalId: { $in: [waExternalId, customerPhone] },
    });

    const cleanName = String(customerName || '').trim();
    const cleanBiz = String(businessName || '').trim();
    const cleanEmail = String(customerEmail || '').trim().toLowerCase();
    const cleanAddr = String(customerAddress || '').trim();

    if (!conversation) {
      conversation = await ChatConversation.create({
        channel: 'whatsapp',
        externalId: waExternalId,
        customerName: cleanName || customerPhone,
        customerPhone,
        businessName: cleanBiz || undefined,
        customerEmail: cleanEmail || undefined,
        customerAddress: cleanAddr || undefined,
        status: 'open',
        unreadCount: 0,
        lastMessageText: '',
        lastMessageSender: 'admin',
        lastMessageAt: new Date(),
      });
    } else {
      let dirty = false;
      if (cleanName && (!conversation.customerName || conversation.customerName === conversation.customerPhone || conversation.customerName.endsWith('User'))) {
        conversation.customerName = cleanName;
        dirty = true;
      }
      if (!conversation.customerPhone) {
        conversation.customerPhone = customerPhone;
        dirty = true;
      }
      if (cleanBiz && !conversation.businessName) {
        conversation.businessName = cleanBiz;
        dirty = true;
      }
      if (cleanEmail && !conversation.customerEmail) {
        conversation.customerEmail = cleanEmail;
        dirty = true;
      }
      if (cleanAddr && !conversation.customerAddress) {
        conversation.customerAddress = cleanAddr;
        dirty = true;
      }
      if (conversation.isArchived) {
        conversation.isArchived = false;
        dirty = true;
      }
      if (dirty) await conversation.save();
    }

    let savedMessage = null;
    if (sendTemplate) {
      const tplName = String(templateName || 'hello_world').trim();
      const tplLang = String(templateLang || 'en_US').trim();
      const dispatch = await sendWhatsAppTemplateMessage(mc, conversation.externalId, tplName, tplLang);
      if (!dispatch.ok) {
        return NextResponse.json(
          { message: dispatch.error || 'Failed to send WhatsApp template', conversation },
          { status: 502 }
        );
      }

      const tplText = `📋 [WhatsApp Template: ${tplName}]`;
      savedMessage = await ChatMessage.create({
        conversationId: conversation._id,
        sender: 'admin',
        senderName: session.user.name || 'Admin',
        text: tplText,
        externalMessageId: dispatch.externalMessageId,
      });

      conversation.lastMessageText = tplText;
      conversation.lastMessageSender = 'admin';
      conversation.lastMessageAt = new Date();
      conversation.aiPaused = true;
      await conversation.save();

      await triggerPusherEvent(mc, 'unified-inbox', 'new-message', {
        conversationId: String(conversation._id),
        conversation: conversation.toObject(),
        message: savedMessage.toObject(),
      });
    }

    return NextResponse.json({ conversation, message: savedMessage });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to start WhatsApp chat' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { conversationId, status, tags, notes, aiPaused, isArchived, markRead, customerName, customerPhone, customerEmail, businessName, customerAddress } = body || {};
    if (!conversationId) {
      return NextResponse.json({ message: 'conversationId is required' }, { status: 400 });
    }

    await connectDB();
    const update: any = {};
    if (status && ['open', 'pending', 'resolved'].includes(status)) update.status = status;
    if (Array.isArray(tags)) update.tags = tags.map((t: any) => String(t).trim()).filter(Boolean);
    if (typeof notes === 'string') update.notes = notes;
    if (typeof aiPaused === 'boolean') update.aiPaused = aiPaused;
    if (typeof isArchived === 'boolean') update.isArchived = isArchived;
    if (markRead) update.unreadCount = 0;
    if (typeof customerName === 'string') update.customerName = customerName.trim();
    if (typeof customerEmail === 'string') update.customerEmail = customerEmail.trim().toLowerCase();
    if (typeof businessName === 'string') update.businessName = businessName.trim();
    if (typeof customerAddress === 'string') update.customerAddress = customerAddress.trim();
    if (typeof customerPhone === 'string') {
      const cleaned = customerPhone.trim();
      const norm = cleaned ? normalizeBdPhone(cleaned) : '';
      update.customerPhone = /^01[3-9]\d{8}$/.test(norm) ? norm : cleaned;
    }

    const updated = await ChatConversation.findByIdAndUpdate(
      conversationId,
      { $set: update },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ message: 'Conversation not found' }, { status: 404 });
    }

    return NextResponse.json({ conversation: updated });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to update conversation' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const conversationId = req.nextUrl.searchParams.get('conversationId')?.trim();
    if (!conversationId) {
      return NextResponse.json({ message: 'conversationId is required' }, { status: 400 });
    }

    await connectDB();

    const msgs = await ChatMessage.find({ conversationId, mediaUrl: { $exists: true, $ne: '' } })
      .select('mediaUrl')
      .lean();
    const r2Urls = msgs
      .map((m: any) => String(m.mediaUrl || ''))
      .filter((u) => u.includes('chat-media/'));
    if (r2Urls.length > 0) {
      await deleteMultipleFromR2(r2Urls).catch(() => {});
    }

    await ChatMessage.deleteMany({ conversationId });
    const deleted = await ChatConversation.findByIdAndDelete(conversationId);
    if (!deleted) {
      return NextResponse.json({ message: 'Conversation not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, deletedMediaCount: r2Urls.length });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to delete conversation' }, { status: 500 });
  }
}
