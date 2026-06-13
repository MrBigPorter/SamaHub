import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { EventBusService } from '../../../events/event-bus.service';
import { BaseDomainEvent } from '../../../events/domain-event.interface';

class MessageSentEvent extends BaseDomainEvent {
  eventName = 'message.sent';
  constructor(
    public aggregateId: string,
    public payload: {
      messageId: string;
      conversationId: string;
      senderId: string;
      type: number;
      content: string;
      seqId: number;
      clientTempId: string;
    },
  ) {
    super();
  }
}

class MessageRecalledEvent extends BaseDomainEvent {
  eventName = 'message.recalled';
  constructor(
    public aggregateId: string,
    public payload: { messageId: string; conversationId: string; senderId: string; seqId: number },
  ) {
    super();
  }
}

class MessageDeletedEvent extends BaseDomainEvent {
  eventName = 'message.deleted';
  constructor(
    public aggregateId: string,
    public payload: { messageId: string; conversationId: string; userId: string },
  ) {
    super();
  }
}

@Injectable()
export class MessageService {
  private readonly logger = new Logger(MessageService.name);

  constructor(
    private prisma: PrismaService,
    private eventBus: EventBusService,
  ) {}

  async sendMessage(
    userId: string,
    conversationId: string,
    type: number,
    content: string,
    meta?: any,
    clientTempId?: string,
  ) {
    // Verify membership
    const member = await this.prisma.chatMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });

    if (!member) {
      throw new ForbiddenException('Not a member of this conversation');
    }

    // Check if muted
    if (member.mutedUntil && member.mutedUntil > new Date()) {
      throw new ForbiddenException('You are muted in this conversation');
    }

    // Check idempotency (if clientTempId provided)
    if (clientTempId) {
      const existing = await this.prisma.chatMessage.findUnique({
        where: { clientTempId },
      });
      if (existing) {
        this.logger.warn(`Duplicate message detected: clientTempId=${clientTempId}`);
        return existing;
      }
    }

    // === Rich meta handling (match JoyMini conventions) ===
    const finalMeta: Record<string, any> = meta ? { ...meta } : {};
    if (type === 2 /* AUDIO */ && meta?.duration) {
      finalMeta.duration = meta.duration;
    }
    if ((type === 1 /* IMAGE */ || type === 3 /* VIDEO */) && meta?.w && meta?.h) {
      finalMeta.w = meta.w;
      finalMeta.h = meta.h;
    }
    if (type === 4 /* FILE */) {
      if (meta?.fileName) finalMeta.fileName = meta.fileName;
      if (meta?.fileSize) finalMeta.fileSize = meta.fileSize;
      if (meta?.fileExt) finalMeta.fileExt = meta.fileExt;
    }
    if (type === 5 /* LOCATION */) {
      if (meta?.latitude) finalMeta.latitude = meta.latitude;
      if (meta?.longitude) finalMeta.longitude = meta.longitude;
      if (meta?.address) finalMeta.address = meta.address;
      if (meta?.title) finalMeta.title = meta.title;
    }

    // Get next seqId for this conversation
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { lastMsgSeqId: true },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    const seqId = conversation.lastMsgSeqId + 1;

    // Create message and update conversation snapshot in a transaction
    const message = await this.prisma.$transaction(async (tx) => {
      const msg = await tx.chatMessage.create({
        data: {
          conversationId,
          senderId: userId,
          type,
          content,
          meta: Object.keys(finalMeta).length > 0 ? finalMeta : undefined,
          seqId,
          clientTempId: clientTempId ?? undefined,
        },
      });

      await tx.conversation.update({
        where: { id: conversationId },
        data: {
          lastMsgContent: this._getPreviewText(type, content),
          lastMsgType: type,
          lastMsgTime: msg.createdAt,
          lastMsgSeqId: seqId,
          lastMsgSenderId: userId,
        },
      });

      // Auto-update sender's lastReadSeqId (match JoyMini behavior)
      await tx.chatMember.updateMany({
        where: { conversationId, userId },
        data: { lastReadSeqId: seqId },
      });

      return msg;
    });

    // Publish event
    await this.eventBus.publish(
      new MessageSentEvent(conversationId, {
        messageId: message.id,
        conversationId,
        senderId: userId,
        type,
        content,
        seqId,
        clientTempId: clientTempId ?? message.id,
      }),
    );

    this.logger.log(`Message sent: ${message.id} in conversation ${conversationId}`);
    return message;
  }

  // =================================================================
  //  deleteMessage: Soft delete via ChatMessageHide (match JoyMini)
  // =================================================================
  async deleteMessage(userId: string, messageId: string) {
    const message = await this.prisma.chatMessage.findUnique({
      where: { id: messageId },
    });
    if (!message) {
      // JoyMini silently returns if not found
      return { messageId };
    }

    await this.prisma.chatMessageHide.upsert({
      where: { userId_messageId: { userId, messageId } },
      update: {},
      create: { userId, messageId },
    });

    await this.eventBus.publish(
      new MessageDeletedEvent(message.conversationId, {
        messageId,
        conversationId: message.conversationId,
        userId,
      }),
    );

    return { messageId };
  }

  // =================================================================
  //  recallMessage: Add 2-minute window (match JoyMini)
  // =================================================================
  async recallMessage(userId: string, messageId: string) {
    const message = await this.prisma.chatMessage.findUnique({
      where: { id: messageId },
    });

    if (!message) {
      throw new NotFoundException('Message not found');
    }

    // Only the sender can recall
    if (message.senderId !== userId) {
      throw new ForbiddenException('Can only recall your own messages');
    }

    // Check if already recalled
    if (message.isRecalled) {
      throw new ConflictException('Message already recalled');
    }

    // === 2-minute recall window (match JoyMini TimeHelper.isWithinRange) ===
    const now = Date.now();
    const msgTime = message.createdAt.getTime();
    if (now - msgTime > 120000) {
      throw new ForbiddenException('Recall window expired (2 minutes)');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const msg = await tx.chatMessage.update({
        where: { id: messageId },
        data: {
          content: '[Message Recalled]',
          type: 99, // RECALLED type
          meta: {},
        },
      });

      // If this was the last message in the conversation, update the snapshot
      const conv = await tx.conversation.findUnique({
        where: { id: msg.conversationId },
        select: { lastMsgSeqId: true },
      });
      if (conv?.lastMsgSeqId === msg.seqId) {
        await tx.conversation.update({
          where: { id: msg.conversationId },
          data: {
            lastMsgContent: '[Message Recalled]',
            lastMsgType: 99,
          },
        });
      }

      return { messageId: msg.id, seqId: msg.seqId };
    });

    await this.eventBus.publish(
      new MessageRecalledEvent(message.conversationId, {
        messageId: message.id,
        conversationId: message.conversationId,
        senderId: userId,
        seqId: result.seqId,
      }),
    );

    this.logger.log(`Message recalled: ${messageId}`);
    return result;
  }

  async getMessages(
    conversationId: string,
    userId: string,
    cursor?: string,
    limit = 50,
  ) {
    // Verify membership
    const member = await this.prisma.chatMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });

    if (!member) {
      throw new ForbiddenException('Not a member of this conversation');
    }

    const where: any = { conversationId };

    // Filter out cleared messages
    if (member.clearedSeqId > 0) {
      where.seqId = { gt: member.clearedSeqId };
    }

    // Filter out hidden messages (ChatMessageHide)
    const hiddenIds = await this.prisma.chatMessageHide.findMany({
      where: { userId },
      select: { messageId: true },
    });
    if (hiddenIds.length > 0) {
      where.NOT = { id: { in: hiddenIds.map((h) => h.messageId) } };
    }

    // Cursor-based pagination
    if (cursor) {
      const cursorMessage = await this.prisma.chatMessage.findUnique({
        where: { id: cursor },
        select: { seqId: true },
      });
      if (cursorMessage) {
        where.seqId = { ...where.seqId, lt: cursorMessage.seqId };
      }
    }

    const messages = await this.prisma.chatMessage.findMany({
      where,
      orderBy: { seqId: 'desc' },
      take: limit + 1,
      include: {
        sender: {
          select: { id: true, nickname: true, avatar: true },
        },
      },
    });

    const hasMore = messages.length > limit;
    if (hasMore) messages.pop();

    return {
      messages: messages.reverse(),
      hasMore,
      nextCursor: hasMore ? messages[0]?.id : null,
    };
  }

  async forwardMessage(
    userId: string,
    messageId: string,
    targetConversationId: string,
  ) {
    const original = await this.prisma.chatMessage.findUnique({
      where: { id: messageId },
    });

    if (!original) {
      throw new NotFoundException('Original message not found');
    }

    return this.sendMessage(
      userId,
      targetConversationId,
      original.type,
      original.content,
      { forwardedFrom: original.id, originalMeta: original.meta },
    );
  }

  // =================================================================
  //  _getPreviewText: Map message types to preview text (match JoyMini)
  // =================================================================
  private _getPreviewText(type: number, content: string): string {
    switch (type) {
      case 0: // TEXT
        return content;
      case 1: // IMAGE
        return '[Image]';
      case 2: // AUDIO
        return '[Voice]';
      case 3: // VIDEO
        return '[Video]';
      case 4: // FILE
        return '[File]';
      case 5: // LOCATION
        return '[Location]';
      default:
        return '[Unsupported]';
    }
  }
}
