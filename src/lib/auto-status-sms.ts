/* eslint-disable @typescript-eslint/no-explicit-any */
import User from '@/models/User';
import SmsLog from '@/models/SmsLog';
import ChatConversation from '@/models/ChatConversation';
import ChatMessage from '@/models/ChatMessage';
import GlobalSettings from '@/models/GlobalSettings';
import { normalizeBdPhone, triggerPusherEvent } from '@/lib/messaging';

export function buildAutoStatusSmsText(params: {
  status: string;
  customerName?: string;
  orderNumber?: string;
  projectTitle?: string;
}): string | null {
  const s = (params.status || '').trim().toLowerCase();
  const name = (params.customerName || '').trim() || 'স্যার/ম্যাম';
  const ref = params.orderNumber
    ? ` (#${params.orderNumber})`
    : params.projectTitle
      ? ` (${params.projectTitle})`
      : '';

  if (s === 'confirm' || s === 'confirmed') {
    return `আসসালামু আলাইকুম ${name}, আপনার অর্ডার${ref} কনফার্ম করা হয়েছে। খুব শীঘ্রই কাজ শুরু হবে। ধন্যবাদ — Jia Pixel`;
  }
  if (s === 'processing') {
    return `আসসালামু আলাইকুম ${name}, আপনার অর্ডার${ref}-এর কাজ বর্তমানে চলমান আছে। আপডেট শীঘ্রই জানানো হবে — Jia Pixel`;
  }
  if (s === 'ready to deliver') {
    return `আসসালামু আলাইকুম ${name}, আপনার অর্ডার${ref} ডেলিভারির জন্য প্রস্তুত! বিস্তারিত জানতে আমাদের সাথে যোগাযোগ করুন — Jia Pixel`;
  }
  if (s === 'delivered' || s === 'completed') {
    return `আসসালামু আলাইকুম ${name}, আপনার অর্ডার${ref} সফলভাবে ডেলিভারি হয়েছে! আমাদের সার্ভিস কেমন লাগল তা জানাতে পারেন: https://www.jiapixel.com — ধন্যবাদ, Jia Pixel`;
  }
  return null;
}

/**
 * Automatically queues a SIM SMS via the acting admin's paired Android Companion
 * when an Order or LandingRequest transitions to a key milestone status.
 * Non-blocking and safe: skips silently if admin disabled auto-SMS or has no paired phone.
 */
export async function dispatchAutoStatusSms(params: {
  adminEmail?: string | null;
  phone?: string | null;
  customerName?: string | null;
  status: string;
  orderNumber?: string;
  projectTitle?: string;
  leadId?: string;
}): Promise<{ queued: boolean; reason?: string }> {
  try {
    const rawPhone = String(params.phone || '').trim();
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.length < 9) return { queued: false, reason: 'invalid_phone' };

    const message = buildAutoStatusSmsText({
      status: params.status,
      customerName: params.customerName || undefined,
      orderNumber: params.orderNumber,
      projectTitle: params.projectTitle,
    });
    if (!message) return { queued: false, reason: 'status_not_configured' };

    let adminUser: any = null;
    if (params.adminEmail) {
      adminUser = await User.findOne({ email: params.adminEmail, role: 'admin' });
    }
    if (!adminUser?.callDeviceToken) {
      // Fallback to most recently online admin with auto-SMS enabled
      adminUser = await User.findOne({
        role: 'admin',
        callDeviceToken: { $exists: true, $ne: '' },
        autoStatusSmsEnabled: { $ne: false },
      }).sort({ callDeviceLastSeenAt: -1 });
    }

    if (!adminUser?.callDeviceToken) {
      return { queued: false, reason: 'no_paired_device' };
    }
    if (adminUser.autoStatusSmsEnabled === false) {
      return { queued: false, reason: 'auto_sms_disabled' };
    }

    const normalizedPhone = normalizeBdPhone(rawPhone) || rawPhone;

    let conv: any = await ChatConversation.findOne({ channel: 'sms', externalId: normalizedPhone });
    if (!conv) {
      conv = await ChatConversation.create({
        channel: 'sms',
        externalId: normalizedPhone,
        customerName: (params.customerName || '').trim() || normalizedPhone,
        customerPhone: normalizedPhone,
        lastMessageText: message,
        lastMessageSender: 'admin',
        lastMessageAt: new Date(),
        unreadCount: 0,
        aiPaused: true,
      });
    } else {
      conv.lastMessageText = message;
      conv.lastMessageSender = 'admin';
      conv.lastMessageAt = new Date();
      conv.isArchived = false;
      await conv.save();
    }

    const chatMsg = await ChatMessage.create({
      conversationId: conv._id,
      sender: 'admin',
      senderName: `${adminUser.name || 'Admin'} (Auto SMS)`,
      text: message,
      deliveryStatus: 'sent',
    });

    const smsLog = await SmsLog.create({
      adminId: adminUser._id,
      adminName: adminUser.name || 'Admin',
      adminEmail: adminUser.email,
      adminPhone: adminUser.callDevicePhone || adminUser.phone || '',
      customerPhone: normalizedPhone,
      customerName: conv.customerName,
      message,
      conversationId: conv._id,
      chatMessageId: chatMsg._id,
      leadId: params.leadId || undefined,
      status: 'queued',
    });

    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    const simSlot = Number(adminUser.callDevicePreferredSim || 0);

    await triggerPusherEvent(settings?.messagingConfig, `admin-call-${adminUser.callDeviceToken}`, 'send-sms', {
      smsId: String(smsLog._id),
      phone: normalizedPhone,
      message,
      customerName: conv.customerName,
      simSlot,
    }).catch(() => {});

    await triggerPusherEvent(settings?.messagingConfig, 'unified-inbox', 'new-message', {
      conversationId: String(conv._id),
      conversation: conv.toObject(),
      message: chatMsg.toObject(),
    }).catch(() => {});

    return { queued: true };
  } catch (err) {
    console.error('[AutoStatusSms] Dispatch failed:', err);
    return { queued: false, reason: 'error' };
  }
}
