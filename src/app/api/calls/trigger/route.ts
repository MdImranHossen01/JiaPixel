/* eslint-disable @typescript-eslint/no-explicit-any */
import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import connectDB from '@/lib/db';
import User from '@/models/User';
import CallLog from '@/models/CallLog';
import GlobalSettings from '@/models/GlobalSettings';
import { normalizeBdPhone, triggerPusherEvent } from '@/lib/messaging';

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const sessionRole = (session?.user as any)?.role;
    const isSessionAdmin = Boolean(session?.user && (sessionRole === 'admin' || sessionRole === 'super_admin'));

    const syncSecretHeader = (req.headers.get('x-sync-secret') || '').trim();
    const envSyncSecret = (process.env.WHATSAPP_SYNC_SECRET || '').trim();
    const isValidSyncSecret = Boolean(syncSecretHeader && envSyncSecret && syncSecretHeader === envSyncSecret);

    if (!isSessionAdmin && !isValidSyncSecret) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const rawPhone = String(body.phone || body.customerPhone || '').trim();
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.length < 7) {
      return NextResponse.json({ message: 'Valid customer phone number is required' }, { status: 400 });
    }

    const normalizedPhone = normalizeBdPhone(rawPhone) || digits;

    await connectDB();
    let user: any = null;
    if (isSessionAdmin && session?.user?.email) {
      user = await User.findOne({ email: session.user.email });
    } else {
      user =
        (await User.findOne({ email: 'imranshuvo101@gmail.com' })) ||
        (await User.findOne({ role: { $in: ['super_admin', 'admin'] }, callDeviceToken: { $exists: true, $ne: '' } }));
    }
    if (!user) {
      return NextResponse.json({ message: 'Admin user not found' }, { status: 404 });
    }

    if (!user.callDeviceToken) {
      user.callDeviceToken = `jp_call_${crypto.randomBytes(18).toString('hex')}`;
      await user.save();
    }

    const callLog = await CallLog.create({
      adminId: user._id,
      adminName: user.name || session?.user?.name || 'Admin',
      adminEmail: user.email,
      adminPhone: user.callDevicePhone || user.phone || '',
      customerPhone: normalizedPhone,
      customerName: typeof body.customerName === 'string' ? body.customerName.trim() : '',
      conversationId: body.conversationId || undefined,
      leadId: body.leadId || undefined,
      direction: 'outbound',
      status: 'initiated',
      durationSeconds: 0,
      startedAt: new Date(),
    });

    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    const channelName = `admin-call-${user.callDeviceToken}`;

    const simSlot =
      typeof body.simSlot === 'number' && [0, 1, 2].includes(body.simSlot)
        ? body.simSlot
        : Number(user.callDevicePreferredSim || 0);

    await triggerPusherEvent(settings?.messagingConfig, channelName, 'dial-call', {
      callId: String(callLog._id),
      phone: normalizedPhone,
      customerName: callLog.customerName || normalizedPhone,
      simSlot,
      speakerOn: Boolean(user.callDeviceAutoSpeaker),
      createdAt: callLog.createdAt,
    }).catch(() => {});

    const lastSeenMs = user.callDeviceLastSeenAt ? new Date(user.callDeviceLastSeenAt).getTime() : 0;
    const deviceOnline = lastSeenMs > 0 && Date.now() - lastSeenMs < 360_000;

    return NextResponse.json({
      success: true,
      call: callLog,
      deviceOnline,
    });
  } catch (err: any) {
    return NextResponse.json({ message: err?.message || 'Failed to trigger call' }, { status: 500 });
  }
}
