/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import connectDB from '@/lib/db';
import GlobalSettings from '@/models/GlobalSettings';
import ChatConversation from '@/models/ChatConversation';
import ChatMessage from '@/models/ChatMessage';
import { sendChannelMessage, triggerPusherEvent } from '@/lib/messaging';

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const conversationId = req.nextUrl.searchParams.get('conversationId');
    if (!conversationId) {
      return NextResponse.json({ message: 'conversationId is required' }, { status: 400 });
    }

    await connectDB();
    const messages = await ChatMessage.find({ conversationId })
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();

    await ChatConversation.updateOne({ _id: conversationId }, { $set: { unreadCount: 0 } });

    return NextResponse.json({ messages });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to load messages' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== 'admin') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { conversationId, text, mediaUrl } = body || {};
    const trimmedText = String(text || '').trim();
    const trimmedMedia = mediaUrl ? String(mediaUrl).trim() : undefined;

    if (!conversationId || (!trimmedText && !trimmedMedia)) {
      return NextResponse.json({ message: 'conversationId and text or mediaUrl are required' }, { status: 400 });
    }

    await connectDB();
    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    const mc = settings?.messagingConfig || {};

    const conversation = await ChatConversation.findById(conversationId);
    if (!conversation) {
      return NextResponse.json({ message: 'Conversation not found' }, { status: 404 });
    }

    const dispatch = await sendChannelMessage(mc, conversation, trimmedText, trimmedMedia);
    if (!dispatch.ok) {
      return NextResponse.json(
        { message: dispatch.error || 'Failed to send message via channel API' },
        { status: 502 }
      );
    }

    const savedMessage = await ChatMessage.create({
      conversationId: conversation._id,
      sender: 'admin',
      senderName: session.user.name || 'Admin',
      text: trimmedText,
      mediaUrl: trimmedMedia,
      mediaType: trimmedMedia ? 'image' : undefined,
      externalMessageId: dispatch.externalMessageId,
    });

    conversation.lastMessageText = trimmedText || '[Image]';
    conversation.lastMessageSender = 'admin';
    conversation.lastMessageAt = new Date();
    conversation.unreadCount = 0;
    conversation.aiPaused = true;
    await conversation.save();

    await triggerPusherEvent(mc, 'unified-inbox', 'new-message', {
      conversationId: String(conversation._id),
      message: savedMessage.toObject(),
    });

    return NextResponse.json({ message: savedMessage, conversation });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to send message' }, { status: 500 });
  }
}
