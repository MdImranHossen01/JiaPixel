/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import connectDB from '@/lib/db';
import GlobalSettings from '@/models/GlobalSettings';
import { encrypt } from '@/lib/encryption';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    await connectDB();
    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    const mc = settings?.messagingConfig || {};

    return NextResponse.json({
      messagingConfig: {
        ...mc,
        pusherSecret: mc.pusherSecret ? '********************' : '',
        metaPageAccessToken: mc.metaPageAccessToken ? '********************' : '',
        whatsappAccessToken: mc.whatsappAccessToken ? '********************' : '',
      },
      hasGeminiKey: Boolean(settings?.aiConfig?.geminiApiKey || process.env.GEMINI_API_KEY),
    });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to load config' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const incomingMc = body?.messagingConfig || {};
    const incomingGeminiKey = body?.geminiApiKey;

    await connectDB();
    let settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 });
    if (!settings) {
      settings = await GlobalSettings.create({});
    }

    const mergedMc = { ...(settings.messagingConfig || {}) };
    for (const [k, v] of Object.entries(incomingMc)) {
      if (v === '********************') continue;
      if (['pusherSecret', 'metaPageAccessToken', 'whatsappAccessToken'].includes(k)) {
        mergedMc[k] = v ? encrypt(String(v).trim()) : '';
      } else {
        mergedMc[k] = v;
      }
    }

    settings.messagingConfig = mergedMc;
    settings.markModified('messagingConfig');

    if (typeof incomingGeminiKey === 'string' && incomingGeminiKey && incomingGeminiKey !== '********************') {
      settings.aiConfig = {
        ...(settings.aiConfig || {}),
        geminiApiKey: encrypt(incomingGeminiKey.trim()),
      };
      settings.markModified('aiConfig');
    }

    await settings.save();
    revalidateTag('messaging-config', 'max');
    revalidatePath('/', 'layout');
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to save config' }, { status: 500 });
  }
}
