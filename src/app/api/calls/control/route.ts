/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import connectDB from '@/lib/db';
import User from '@/models/User';
import GlobalSettings from '@/models/GlobalSettings';
import { triggerPusherEvent } from '@/lib/messaging';

/**
 * Remote call control from laptop Live Call Popup (Answer / End Call).
 * Dispatches Pusher `call-control` event to the admin's paired Android phone.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const allowed = ['answer', 'end', 'speaker_on', 'speaker_off'] as const;
    const action = allowed.includes(body.action) ? body.action : 'end';

    await connectDB();
    const user: any = await User.findOne({ email: session.user.email }).lean();
    if (!user?.callDeviceToken) {
      return NextResponse.json({ message: 'No Android phone paired' }, { status: 400 });
    }

    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    const channelName = `admin-call-${user.callDeviceToken}`;

    await triggerPusherEvent(settings?.messagingConfig, channelName, 'call-control', {
      action,
      ts: Date.now(),
    }).catch(() => {});

    return NextResponse.json({ success: true, action });
  } catch (err: any) {
    return NextResponse.json({ message: err?.message || 'Failed to send call control' }, { status: 500 });
  }
}
