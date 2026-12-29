/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import connectDB from '@/lib/db';
import CallLog from '@/models/CallLog';

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    await connectDB();
    const sp = req.nextUrl.searchParams;
    const phone = sp.get('phone')?.trim() || '';
    const leadId = sp.get('leadId')?.trim() || '';
    const conversationId = sp.get('conversationId')?.trim() || '';
    const limit = Math.min(100, Math.max(1, Number(sp.get('limit') || 30)));

    const query: Record<string, any> = {};
    if (phone) {
      const last10 = phone.replace(/\D/g, '').slice(-10);
      if (last10.length >= 7) {
        query.customerPhone = { $regex: `${last10}$` };
      }
    } else if (leadId) {
      query.leadId = leadId;
    } else if (conversationId) {
      query.conversationId = conversationId;
    }

    const calls = await CallLog.find(query).sort({ createdAt: -1 }).limit(limit).lean();

    const totalCalls = calls.length;
    const answeredCalls = calls.filter((c: any) => c.status === 'answered').length;
    const totalDurationSeconds = calls.reduce((sum: number, c: any) => sum + Number(c.durationSeconds || 0), 0);

    return NextResponse.json({
      calls,
      stats: { totalCalls, answeredCalls, totalDurationSeconds },
    });
  } catch (err: any) {
    return NextResponse.json({ message: err?.message || 'Failed to load call logs' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const callId = String(body.callId || '').trim();
    if (!callId) {
      return NextResponse.json({ message: 'callId is required' }, { status: 400 });
    }

    await connectDB();
    const update: Record<string, any> = {};
    if (typeof body.note === 'string') update.note = body.note.trim();
    if (typeof body.status === 'string') update.status = body.status;
    if (typeof body.durationSeconds === 'number') update.durationSeconds = Math.max(0, Math.round(body.durationSeconds));

    const updated = await CallLog.findByIdAndUpdate(callId, { $set: update }, { new: true }).lean();
    if (!updated) {
      return NextResponse.json({ message: 'Call log not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, call: updated });
  } catch (err: any) {
    return NextResponse.json({ message: err?.message || 'Failed to update call log' }, { status: 500 });
  }
}
