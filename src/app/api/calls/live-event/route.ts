/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import User from '@/models/User';
import LandingRequest from '@/models/LandingRequest';
import ChatConversation from '@/models/ChatConversation';
import Order from '@/models/Order';
import Payment from '@/models/Payment';
import Bill from '@/models/Bill';
import GlobalSettings from '@/models/GlobalSettings';
import { normalizeBdPhone, triggerPusherEvent } from '@/lib/messaging';

/**
 * Android Companion App posts real-time call states (ringing / answered / ended)
 * for BOTH incoming & outgoing calls so the admin dashboard shows a Live Caller ID Screen Pop
 * with customer name, previous orders/leads, pending orders, internal notes, and live timer.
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
    const state = ['ringing', 'answered', 'ended'].includes(body.state) ? body.state : 'ringing';
    const direction = body.direction === 'outbound' ? 'outbound' : 'inbound';
    const rawPhone = String(body.phone || body.customerPhone || '').trim();
    const normalizedPhone = normalizeBdPhone(rawPhone) || rawPhone.replace(/\D/g, '');

    user.callDeviceLastSeenAt = new Date();
    await user.save();

    // Look up customer CRM context (leads, orders, payments, inbox notes)
    const last10 = normalizedPhone.replace(/\D/g, '').slice(-10);
    let customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    let conversationId = '';
    let internalNotes = '';
    let leads: any[] = [];
    let orders: any[] = [];
    let payments: any[] = [];
    let dueBills: any[] = [];
    let totalDue = 0;

    if (state !== 'ended' && last10.length >= 9) {
      const phoneRegex = new RegExp(`${last10}$`);
      const [foundLeads, foundConvs, matchedUsers, foundPayments, foundBills] = await Promise.all([
        LandingRequest.find({ phone: phoneRegex })
          .sort({ createdAt: -1 })
          .limit(5)
          .select('_id name phone status price projectTitle quickNote payment createdAt')
          .lean() as Promise<any[]>,
        ChatConversation.find({ customerPhone: phoneRegex })
          .sort({ lastMessageAt: -1 })
          .limit(3)
          .select('_id channel customerName internalNotes unreadCount lastMessageAt')
          .lean() as Promise<any[]>,
        User.find({ phone: phoneRegex }).select('_id name').limit(3).lean() as Promise<any[]>,
        Payment.find({
          $or: [{ clientMobile: phoneRegex }, { senderNumber: phoneRegex }],
        })
          .sort({ createdAt: -1 })
          .limit(3)
          .select('_id amount paymentMethod status transactionId createdAt')
          .lean() as Promise<any[]>,
        Bill.find({
          clientPhone: phoneRegex,
          status: 'Due',
          documentType: { $ne: 'chalan' },
        })
          .sort({ date: -1 })
          .limit(5)
          .select('_id invoiceNo currentBillDue gTotal cashIn currency clientName')
          .lean() as Promise<any[]>,
      ]);

      dueBills = foundBills
        .filter((b) => Number(b.currentBillDue || 0) > 0)
        .map((b) => ({
          _id: String(b._id),
          invoiceNo: b.invoiceNo,
          due: Number(b.currentBillDue || 0),
          total: Number(b.gTotal || 0),
          currency: b.currency || 'BDT',
        }));

      totalDue = dueBills.reduce((sum, b) => sum + b.due, 0);
      if (totalDue === 0) {
        for (const l of foundLeads) {
          if (l.status === 'due') {
            const diff = Math.max(0, Number(l.price || 0) - Number(l.payment || 0));
            totalDue += diff;
          }
        }
      }
      if (!customerName && foundBills.length > 0 && foundBills[0].clientName) {
        customerName = foundBills[0].clientName;
      }

      leads = foundLeads.map((l) => ({
        _id: String(l._id),
        name: l.name || '',
        status: l.status || '',
        price: Number(l.price || 0),
        projectTitle: l.projectTitle || '',
        quickNote: l.quickNote || '',
        payment: Number(l.payment || 0),
        createdAt: l.createdAt,
      }));

      if (foundConvs.length > 0) {
        conversationId = String(foundConvs[0]._id);
        const noteParts = foundConvs
          .map((c) => (c.internalNotes || '').trim())
          .filter(Boolean);
        internalNotes = noteParts[0] || '';
        if (!customerName && foundConvs[0].customerName) {
          customerName = foundConvs[0].customerName;
        }
      }

      if (!customerName && leads.length > 0 && leads[0].name) {
        customerName = leads[0].name;
      }

      if (matchedUsers.length > 0) {
        if (!customerName && matchedUsers[0].name) customerName = matchedUsers[0].name;
        const userIds = matchedUsers.map((u) => u._id);
        const foundOrders: any[] = await Order.find({ user: { $in: userIds } })
          .sort({ createdAt: -1 })
          .limit(5)
          .select('_id orderNumber status total createdAt')
          .lean();
        orders = foundOrders.map((o) => ({
          _id: String(o._id),
          orderNumber: o.orderNumber,
          status: o.status,
          total: Number(o.total || 0),
          createdAt: o.createdAt,
        }));
      }

      payments = foundPayments.map((p) => ({
        _id: String(p._id),
        amount: Number(p.amount || 0),
        paymentMethod: p.paymentMethod,
        status: p.status,
        transactionId: p.transactionId || '',
        createdAt: p.createdAt,
      }));
    }

    const payload = {
      state,
      direction,
      phone: normalizedPhone || rawPhone || 'Unknown',
      callId: typeof body.callId === 'string' ? body.callId : '',
      adminId: String(user._id),
      adminName: user.name || 'Admin',
      adminEmail: user.email,
      simSlot: typeof body.simSlot === 'number' ? body.simSlot : Number(user.callDevicePreferredSim || 0),
      startedAt: body.startedAt || new Date().toISOString(),
      durationSeconds: Math.max(0, Math.round(Number(body.durationSeconds || 0))),
      customer: {
        name: customerName || normalizedPhone || 'Unknown Caller',
        conversationId,
        internalNotes,
        totalDue,
        dueBills,
        leads,
        orders,
        payments,
      },
    };

    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    await triggerPusherEvent(settings?.messagingConfig, 'unified-inbox', 'call-live-event', payload).catch(
      () => {}
    );

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ message: err?.message || 'Failed to publish live call event' }, { status: 500 });
  }
}
