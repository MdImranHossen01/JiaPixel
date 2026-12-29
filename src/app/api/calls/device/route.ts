/* eslint-disable @typescript-eslint/no-explicit-any */
import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import connectDB from '@/lib/db';
import User from '@/models/User';
import GlobalSettings from '@/models/GlobalSettings';

function generateDeviceToken() {
  return `jp_call_${crypto.randomBytes(18).toString('hex')}`;
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    await connectDB();
    const user: any = await User.findOne({ email: session.user.email });
    if (!user) {
      return NextResponse.json({ message: 'Admin user not found' }, { status: 404 });
    }

    if (!user.callDeviceToken) {
      user.callDeviceToken = generateDeviceToken();
      await user.save();
    }

    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    const mc = settings?.messagingConfig || {};

    const lastSeenMs = user.callDeviceLastSeenAt ? new Date(user.callDeviceLastSeenAt).getTime() : 0;
    const isOnline = lastSeenMs > 0 && Date.now() - lastSeenMs < 360_000;

    return NextResponse.json({
      adminName: user.name,
      adminEmail: user.email,
      callDeviceToken: user.callDeviceToken,
      callDevicePhone: user.callDevicePhone || user.phone || '',
      callDeviceName: user.callDeviceName || '',
      callDeviceLastSeenAt: user.callDeviceLastSeenAt || null,
      preferredSimSlot: Number(user.callDevicePreferredSim || 0),
      simCards: Array.isArray(user.callDeviceSims) ? user.callDeviceSims : [],
      autoStatusSmsEnabled: user.autoStatusSmsEnabled !== false,
      autoSpeaker: Boolean(user.callDeviceAutoSpeaker),
      isOnline,
      pusherKey: mc.pusherKey || '',
      pusherCluster: mc.pusherCluster || 'ap2',
    });
  } catch (err: any) {
    return NextResponse.json({ message: err?.message || 'Failed to load call device config' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    await connectDB();
    const user: any = await User.findOne({ email: session.user.email });
    if (!user) {
      return NextResponse.json({ message: 'Admin user not found' }, { status: 404 });
    }

    if (body.regenerate) {
      user.callDeviceToken = generateDeviceToken();
      user.callDeviceLastSeenAt = undefined;
    }
    if (typeof body.callDevicePhone === 'string') {
      user.callDevicePhone = body.callDevicePhone.trim();
    }
    if (typeof body.preferredSimSlot === 'number' && [0, 1, 2].includes(body.preferredSimSlot)) {
      user.callDevicePreferredSim = body.preferredSimSlot;
    }
    if (typeof body.autoStatusSmsEnabled === 'boolean') {
      user.autoStatusSmsEnabled = body.autoStatusSmsEnabled;
    }
    if (typeof body.autoSpeaker === 'boolean') {
      user.callDeviceAutoSpeaker = body.autoSpeaker;
    }
    await user.save();

    return NextResponse.json({
      success: true,
      callDeviceToken: user.callDeviceToken,
      callDevicePhone: user.callDevicePhone || '',
      preferredSimSlot: Number(user.callDevicePreferredSim || 0),
      autoStatusSmsEnabled: user.autoStatusSmsEnabled !== false,
      autoSpeaker: Boolean(user.callDeviceAutoSpeaker),
    });
  } catch (err: any) {
    return NextResponse.json({ message: err?.message || 'Failed to update call device' }, { status: 500 });
  }
}
