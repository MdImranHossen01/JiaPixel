/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import User from '@/models/User';
import ChatConversation from '@/models/ChatConversation';
import ChatMessage from '@/models/ChatMessage';
import LandingRequest from '@/models/LandingRequest';
import Payment from '@/models/Payment';
import MobilePaymentSms from '@/models/MobilePaymentSms';
import GlobalSettings from '@/models/GlobalSettings';
import { normalizeBdPhone, triggerPusherEvent } from '@/lib/messaging';
import { sendWebPushNotification } from '@/lib/webpush';
import { parseMobilePaymentSms } from '@/lib/mobile-payment-parser';

/**
 * Android Companion App forwards ALL incoming SIM SMS messages here (no spam filter).
 * Authenticated via header `x-device-token`.
 */
export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get('x-device-token')?.trim() || '';
    if (!token) {
      return NextResponse.json({ message: 'Missing device token' }, { status: 401 });
    }

    await connectDB();
    const user: any = await User.findOne({ callDeviceToken: token, role: 'admin' });
    if (!user) {
      return NextResponse.json({ message: 'Invalid device token' }, { status: 401 });
    }

    const preSettings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    if (preSettings?.messagingConfig?.mobileSmsCall === false) {
      return NextResponse.json({ success: true, skipped: true, reason: 'mobile_sms_disabled' });
    }

    const body = await req.json().catch(() => ({}));
    const rawSender = String(body.sender || body.from || body.phone || '').trim();
    const text = String(body.body || body.message || body.text || '').trim();
    if (!rawSender || !text) {
      return NextResponse.json({ message: 'sender and body are required' }, { status: 400 });
    }

    const normalizedSender = normalizeBdPhone(rawSender) || rawSender;
    const digits = rawSender.replace(/\D/g, '');
    const isPhoneLike = digits.length >= 7;

    let conv: any = await ChatConversation.findOne({ channel: 'sms', externalId: normalizedSender });
    if (!conv) {
      let resolvedName = normalizedSender;
      if (isPhoneLike) {
        const last10 = digits.slice(-10);
        const lead: any = await LandingRequest.findOne({ phone: { $regex: `${last10}$` } })
          .select('name')
          .lean()
          .catch(() => null);
        if (lead?.name) resolvedName = String(lead.name).trim();
      }
      conv = await ChatConversation.create({
        channel: 'sms',
        externalId: normalizedSender,
        customerName: resolvedName,
        customerPhone: isPhoneLike ? normalizedSender : '',
        lastMessageText: text.slice(0, 200),
        lastMessageSender: 'customer',
        lastMessageAt: new Date(),
        unreadCount: 1,
        aiPaused: true,
      });
    } else {
      conv.lastMessageText = text.slice(0, 200);
      conv.lastMessageSender = 'customer';
      conv.lastMessageAt = new Date();
      conv.unreadCount = (conv.unreadCount || 0) + 1;
      conv.isArchived = false;
      conv.status = 'open';
      await conv.save();
    }

    const savedMsg = await ChatMessage.create({
      conversationId: conv._id,
      sender: 'customer',
      senderName: conv.customerName || normalizedSender,
      text,
    });

    user.callDeviceLastSeenAt = new Date();
    await user.save();

    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    await triggerPusherEvent(settings?.messagingConfig, 'unified-inbox', 'new-message', {
      conversationId: String(conv._id),
      conversation: conv.toObject(),
      message: savedMsg.toObject(),
    }).catch(() => {});

    // Auto-parse & verify bKash / Nagad / Rocket incoming payment SMS
    let paymentVerification: any = null;
    try {
      const parsed = parseMobilePaymentSms(rawSender, text);
      if (parsed) {
        let smsPayDoc: any = await MobilePaymentSms.findOne({ trxId: parsed.trxId });
        if (!smsPayDoc) {
          smsPayDoc = await MobilePaymentSms.create({
            provider: parsed.provider,
            amount: parsed.amount,
            trxId: parsed.trxId,
            senderNumber: parsed.senderNumber,
            rawSender,
            rawText: text,
            receivedByAdminId: user._id,
            receivedAt: new Date(),
          });
        }

        if (smsPayDoc.status !== 'verified') {
          const escapedTrx = parsed.trxId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const cutoff48h = new Date(Date.now() - 48 * 60 * 60 * 1000);
          const senderLast10 = parsed.senderNumber.replace(/\D/g, '').slice(-10);

          const orClauses: any[] = [
            { transactionId: { $regex: `^${escapedTrx}$`, $options: 'i' } },
          ];
          if (senderLast10.length >= 9) {
            orClauses.push({
              paymentMethod: parsed.provider,
              senderNumber: { $regex: `${senderLast10}$` },
              amount: { $gte: parsed.amount - 1, $lte: parsed.amount + 1 },
              createdAt: { $gte: cutoff48h },
            });
          }

          const matchedPayment: any = await Payment.findOne({
            status: 'pending',
            $or: orClauses,
          }).sort({ createdAt: -1 });

          if (matchedPayment) {
            matchedPayment.status = 'confirmed';
            if (!matchedPayment.transactionId) matchedPayment.transactionId = parsed.trxId;
            if (!matchedPayment.senderNumber && parsed.senderNumber) {
              matchedPayment.senderNumber = parsed.senderNumber;
            }
            const autoTag = `[Auto-verified via ${parsed.provider} SMS: ${parsed.trxId}]`;
            matchedPayment.notes = matchedPayment.notes
              ? `${matchedPayment.notes}\n${autoTag}`
              : autoTag;
            await matchedPayment.save();

            smsPayDoc.status = 'verified';
            smsPayDoc.matchedPaymentId = matchedPayment._id;
            await smsPayDoc.save();

            paymentVerification = {
              verified: true,
              provider: parsed.provider,
              amount: parsed.amount,
              trxId: parsed.trxId,
              senderNumber: parsed.senderNumber,
              paymentId: String(matchedPayment._id),
              clientName: matchedPayment.clientName || parsed.senderNumber,
            };
          } else {
            paymentVerification = {
              verified: false,
              provider: parsed.provider,
              amount: parsed.amount,
              trxId: parsed.trxId,
              senderNumber: parsed.senderNumber,
            };
          }

          await triggerPusherEvent(
            settings?.messagingConfig,
            'unified-inbox',
            'payment-verified',
            paymentVerification
          ).catch(() => {});
        }
      }
    } catch (payErr) {
      console.error('[SMS Incoming] Payment auto-verify error:', payErr);
    }

    await sendWebPushNotification({
      title: paymentVerification?.verified
        ? `✅ ${paymentVerification.provider} ৳${paymentVerification.amount} Verified`
        : `SMS: ${conv.customerName || normalizedSender}`,
      body: paymentVerification?.verified
        ? `TrxID: ${paymentVerification.trxId} (${paymentVerification.clientName || paymentVerification.senderNumber})`
        : text.slice(0, 140),
      url: paymentVerification?.verified ? `/dashboard/admin/manage-payments` : `/dashboard/admin/inbox`,
      tag: `sms-${String(savedMsg._id)}`,
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      conversationId: String(conv._id),
      messageId: String(savedMsg._id),
      paymentVerification,
    });
  } catch (err: any) {
    return NextResponse.json({ message: err?.message || 'Failed to save incoming SMS' }, { status: 500 });
  }
}
