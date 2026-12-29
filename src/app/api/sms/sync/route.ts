/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import User from '@/models/User';
import SmsLog from '@/models/SmsLog';
import ChatMessage from '@/models/ChatMessage';
import GlobalSettings from '@/models/GlobalSettings';
import { triggerPusherEvent } from '@/lib/messaging';

/**
 * Android Companion App reports SIM SMS delivery result.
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

    const body = await req.json().catch(() => ({}));
    const smsId = String(body.smsId || '').trim();
    if (!smsId) {
      return NextResponse.json({ message: 'smsId is required' }, { status: 400 });
    }

    const status = body.status === 'failed' ? 'failed' : 'sent';
    const error = typeof body.error === 'string' ? body.error.trim() : '';

    const updated: any = await SmsLog.findOneAndUpdate(
      { _id: smsId, adminId: user._id },
      {
        $set: {
          status,
          dispatchedToDevice: true,
          ...(status === 'sent' ? { sentAt: new Date() } : {}),
          ...(error ? { error } : {}),
        },
      },
      { new: true }
    ).lean();

    if (updated?.chatMessageId) {
      const nextDelivery = status === 'failed' ? 'failed' : 'delivered';
      await ChatMessage.findByIdAndUpdate(updated.chatMessageId, {
        $set: { deliveryStatus: nextDelivery },
      }).catch(() => {});

      const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
      if (updated.conversationId) {
        await triggerPusherEvent(settings?.messagingConfig, 'unified-inbox', 'message-status', {
          conversationId: String(updated.conversationId),
          messageId: String(updated.chatMessageId),
          deliveryStatus: nextDelivery,
        }).catch(() => {});
      }
    }

    user.callDeviceLastSeenAt = new Date();
    await user.save();

    return NextResponse.json({ success: true, sms: updated });
  } catch (err: any) {
    return NextResponse.json({ message: err?.message || 'Failed to sync SMS status' }, { status: 500 });
  }
}
