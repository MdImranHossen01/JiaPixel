/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import connectDB from '@/lib/db';
import GlobalSettings from '@/models/GlobalSettings';

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();

    // Handle 1-click Support Online/Offline toggle
    if (typeof body?.supportOnline === 'boolean') {
      await connectDB();
      let settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 });
      if (!settings) {
        settings = await GlobalSettings.create({ messagingConfig: { supportOnline: body.supportOnline } });
      } else {
        settings.messagingConfig = {
          ...(settings.messagingConfig || {}),
          supportOnline: body.supportOnline,
        };
        settings.markModified('messagingConfig');
        await settings.save({ validateBeforeSave: false });
      }
      revalidateTag('messaging-config', 'max');
      revalidatePath('/', 'layout');
      return NextResponse.json({ supportOnline: body.supportOnline });
    }

    const rawList = Array.isArray(body?.quickReplies) ? body.quickReplies : [];
    const cleaned = rawList
      .map((item: any) => ({
        shortcut: String(item?.shortcut || '').trim().replace(/^\/+/, '').slice(0, 40),
        text: String(item?.text || '').trim().slice(0, 4000),
      }))
      .filter((item: any) => item.shortcut && item.text)
      .slice(0, 30);

    await connectDB();
    let settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 });
    if (!settings) {
      settings = await GlobalSettings.create({ messagingConfig: { quickReplies: cleaned } });
    } else {
      settings.messagingConfig = {
        ...(settings.messagingConfig || {}),
        quickReplies: cleaned,
      };
      settings.markModified('messagingConfig');
      await settings.save({ validateBeforeSave: false });
    }

    return NextResponse.json({ quickReplies: cleaned });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to save templates' }, { status: 500 });
  }
}
