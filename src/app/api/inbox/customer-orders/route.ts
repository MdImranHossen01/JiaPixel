/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import connectDB from '@/lib/db';
import LandingRequest from '@/models/LandingRequest';

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const rawPhone = req.nextUrl.searchParams.get('phone')?.trim() || '';
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.length < 7) {
      return NextResponse.json({ requests: [], totalRequests: 0 });
    }

    const last10 = digits.slice(-10);
    const regex = new RegExp(last10 + '$');

    await connectDB();
    const requests = await LandingRequest.find({ phone: regex })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('_id name phone status source price createdAt')
      .lean();

    const totalRequests = await LandingRequest.countDocuments({ phone: regex });

    return NextResponse.json({ requests, totalRequests });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to load client history' }, { status: 500 });
  }
}
