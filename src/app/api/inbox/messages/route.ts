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

    const MAX_DIRECT_FILE_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel serverless body limit safe)
    const contentType = req.headers.get('content-type') || '';

    let conversationId = '';
    let trimmedText = '';
    let trimmedMedia: string | undefined;
    let replyMode: any;
    let directFile:
      | {
          buffer: Buffer;
          fileName: string;
          mimeType: string;
          mediaType: 'image' | 'file' | 'audio' | 'video';
        }
      | undefined;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      conversationId = String(formData.get('conversationId') || '').trim();
      trimmedText = String(formData.get('text') || '').trim();
      replyMode = formData.get('replyMode');
      const file = formData.get('file') as File | null;
      if (file && file.size > 0) {
        if (file.size > MAX_DIRECT_FILE_BYTES) {
          return NextResponse.json(
            { message: 'File size must be 4 MB or smaller.' },
            { status: 400 }
          );
        }
        const mimeType = file.type || 'application/octet-stream';
        const mediaType: 'image' | 'file' | 'audio' | 'video' = mimeType.startsWith('image/')
          ? 'image'
          : mimeType.startsWith('video/')
          ? 'video'
          : mimeType.startsWith('audio/')
          ? 'audio'
          : 'file';
        directFile = {
          buffer: Buffer.from(await file.arrayBuffer()),
          fileName: file.name || 'attachment',
          mimeType,
          mediaType,
        };
      }
    } else {
      const body = await req.json();
      conversationId = String(body?.conversationId || '').trim();
      trimmedText = String(body?.text || '').trim();
      trimmedMedia = body?.mediaUrl ? String(body.mediaUrl).trim() : undefined;
      replyMode = body?.replyMode;
    }

    const commentReplyMode: 'public' | 'private' = replyMode === 'private' ? 'private' : 'public';

    if (!conversationId || (!trimmedText && !trimmedMedia && !directFile)) {
      return NextResponse.json({ message: 'conversationId and text or attachment are required' }, { status: 400 });
    }

    await connectDB();
    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
    const mc = settings?.messagingConfig || {};

    const conversation = await ChatConversation.findById(conversationId);
    if (!conversation) {
      return NextResponse.json({ message: 'Conversation not found' }, { status: 404 });
    }

    const dispatch = await sendChannelMessage(mc, conversation, trimmedText, trimmedMedia, {
      commentReplyMode,
      directFile,
    });
    if (!dispatch.ok) {
      return NextResponse.json(
        { message: dispatch.error || 'Failed to send message via channel API' },
        { status: 502 }
      );
    }

    const baseAdminName = session.user.name || 'Admin';
    const senderLabel =
      conversation.channel === 'fb_comment'
        ? `${baseAdminName} (${commentReplyMode === 'private' ? 'Private DM' : 'Public Reply'})`
        : baseAdminName;

    const savedText = directFile
      ? trimmedText
        ? `📎 ${directFile.fileName}\n${trimmedText}`
        : `📎 ${directFile.fileName}`
      : trimmedText;

    const savedMessage = await ChatMessage.create({
      conversationId: conversation._id,
      sender: 'admin',
      senderName: senderLabel,
      text: savedText,
      mediaUrl: trimmedMedia,
      mediaType: directFile ? directFile.mediaType : trimmedMedia ? 'image' : undefined,
      externalMessageId: dispatch.externalMessageId,
    });

    conversation.lastMessageText = savedText || '[Attachment]';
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
