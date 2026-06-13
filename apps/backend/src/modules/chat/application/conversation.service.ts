import { Injectable, NotFoundException, ForbiddenException, Logger } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { EventBusService } from '../../../events/event-bus.service';
import { BaseDomainEvent } from '../../../events/domain-event.interface';

class ConversationReadEvent extends BaseDomainEvent {
  eventName = 'conversation.read';
  constructor(
    public aggregateId: string,
    public payload: { conversationId: string; userId: string; lastReadSeqId: number },
  ) {
    super();
  }
}

@Injectable()
export class ConversationService {
  private readonly logger = new Logger(ConversationService.name);

  constructor(
    private prisma: PrismaService,
    private eventBus: EventBusService,
  ) {}

  // ─── P2.1 + P2.2: listConversations with pagination, partner info, unreadCount ───

  async listConversations(userId: string, page = 1, pageSize = 200) {
    const conversations = await this.prisma.conversation.findMany({
      where: {
        members: { some: { userId } },
        status: 1, // NORMAL
      },
      include: { members: { where: { userId } } },
      orderBy: { lastMsgTime: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    // Fetch partner info for DIRECT conversations
    const directIds = conversations
      .filter((c) => c.type === 'DIRECT')
      .map((c) => c.id);
    const partnersMap = new Map<string, { nickname: string | null; avatar: string | null }>();
    if (directIds.length > 0) {
      const partners = await this.prisma.chatMember.findMany({
        where: { conversationId: { in: directIds }, userId: { not: userId } },
        include: { user: { select: { nickname: true, avatar: true } } },
      });
      partners.forEach((p) => partnersMap.set(p.conversationId, p.user));
    }

    return conversations.map((conv) => {
      const partner = partnersMap.get(conv.id);
      const mySettings = conv.members[0];
      return {
        id: conv.id,
        type: conv.type,
        name: partner?.nickname || conv.name || 'Unknown',
        avatar: partner?.avatar || (conv as any).avatar,
        lastMsgContent: conv.lastMsgContent,
        lastMsgTime: conv.lastMsgTime?.getTime() || 0,
        lastMsgSeqId: conv.lastMsgSeqId,
        lastMsgType: conv.lastMsgType,
        isPinned: mySettings?.isPinned ?? false,
        isMuted: mySettings?.isMuted ?? false,
        unreadCount: Math.max(
          0,
          conv.lastMsgSeqId - (mySettings?.lastReadSeqId ?? 0),
        ),
        membership: {
          role: mySettings?.role,
          lastReadSeqId: mySettings?.lastReadSeqId ?? 0,
          clearedSeqId: mySettings?.clearedSeqId ?? 0,
          isPinned: mySettings?.isPinned ?? false,
          isMuted: mySettings?.isMuted ?? false,
        },
      };
    });
  }

  // ─── P2.3: Enhanced getConversation with applicationStatus, pendingRequestCount ───

  async getConversation(conversationId: string, userId: string) {
    const conv = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        members: {
          include: {
            user: { select: { id: true, nickname: true, avatar: true } },
          },
          orderBy: { role: 'asc' },
        },
      },
    });

    if (!conv) {
      throw new NotFoundException('Conversation not found');
    }

    // Derive display name/avatar for DIRECT conversations
    let displayName = conv.name;
    let displayAvatar = (conv as any).avatar;
    if (conv.type === 'DIRECT') {
      const partner = conv.members.find((m) => m.userId !== userId);
      if (partner) {
        displayName = partner.user.nickname;
        displayAvatar = partner.user.avatar;
      }
    }

    const myMember = conv.members.find((m) => m.userId === userId);

    // Check join request status for non-members on GROUP conversations
    let applicationStatus: 'NONE' | 'PENDING' = 'NONE';
    if (!myMember && conv.type === 'GROUP') {
      const pendingRequest = await this.prisma.groupJoinRequest.findFirst({
        where: {
          groupId: conversationId,
          applicantId: userId,
          status: 0, // PENDING
        },
      });
      if (pendingRequest) {
        applicationStatus = 'PENDING';
      }
    }

    // Count pending join requests for admins/owners
    let pendingRequestCount = 0;
    if (conv.type === 'GROUP' && myMember) {
      const isManager = myMember.role === 'OWNER' || myMember.role === 'ADMIN';
      if (isManager) {
        pendingRequestCount = await this.prisma.groupJoinRequest.count({
          where: {
            groupId: conversationId,
            status: 0, // PENDING
          },
        });
      }
    }

    const myLastReadSeqId = myMember?.lastReadSeqId ?? 0;
    const unreadCount = Math.max(0, conv.lastMsgSeqId - myLastReadSeqId);
    const isStranger = !myMember;

    return {
      id: conv.id,
      name: displayName,
      avatar: displayAvatar,
      type: conv.type,
      ownerId: conv.ownerId,

      announcement: conv.announcement,
      isMuteAll: conv.isMuteAll,
      joinNeedApproval: conv.joinNeedApproval,

      lastMsgSeqId: conv.lastMsgSeqId,
      myLastReadSeqId,
      unreadCount,
      isPinned: myMember?.isPinned ?? false,
      isMuted: myMember?.isMuted ?? false,

      applicationStatus,
      pendingRequestCount,

      memberCount: conv.members.length,
      members: isStranger
        ? []
        : conv.members.map((m) => ({
            userId: m.userId,
            nickname: m.user.nickname,
            avatar: m.user.avatar,
            role: m.role,
            mutedUntil: (m as any).mutedUntil
              ? new Date((m as any).mutedUntil).getTime()
              : null,
          })),
    };
  }

  async createDirectChat(userId: string, targetUserId: string) {
    // Check if direct chat already exists
    const existing = await this.prisma.conversation.findFirst({
      where: {
        type: 'DIRECT',
        members: {
          every: {
            userId: { in: [userId, targetUserId] },
          },
        },
      },
    });

    if (existing) {
      return existing;
    }

    // Create new direct conversation
    const conversation = await this.prisma.$transaction(async (tx) => {
      const conv = await tx.conversation.create({
        data: {
          type: 'DIRECT',
          status: 1,
        },
      });

      // Add both members
      await tx.chatMember.createMany({
        data: [
          { conversationId: conv.id, userId, role: 'MEMBER' },
          { conversationId: conv.id, userId: targetUserId, role: 'MEMBER' },
        ],
      });

      return conv;
    });

    this.logger.log(`Direct chat created: ${conversation.id} (${userId} <-> ${targetUserId})`);
    return conversation;
  }

  async markAsRead(userId: string, conversationId: string, lastReadSeqId: number) {
    const member = await this.prisma.chatMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });

    if (!member) {
      throw new ForbiddenException('Not a member of this conversation');
    }

    await this.prisma.chatMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadSeqId },
    });

    await this.eventBus.publish(
      new ConversationReadEvent(conversationId, { conversationId, userId, lastReadSeqId }),
    );

    return true;
  }

  // ─── P2.5: clearHistory — use conv.lastMsgSeqId instead of member.lastReadSeqId ───

  async clearHistory(userId: string, conversationId: string) {
    const conv = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { lastMsgSeqId: true },
    });

    if (!conv) {
      throw new NotFoundException('Conversation not found');
    }

    await this.prisma.chatMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { clearedSeqId: conv.lastMsgSeqId },
    });

    return true;
  }

  // ─── P2.4: muteConversation ───

  async muteConversation(userId: string, conversationId: string, isMuted: boolean) {
    const member = await this.prisma.chatMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });

    if (!member) {
      throw new ForbiddenException('Not a member of this conversation');
    }

    await this.prisma.chatMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { isMuted },
    });

    return { success: true, isMuted };
  }

  async pinConversation(userId: string, conversationId: string, sortOrder = 0) {
    await this.prisma.conversationPin.upsert({
      where: { conversationId_userId: { conversationId, userId } },
      create: { conversationId, userId, sortOrder },
      update: { sortOrder },
    });
    return true;
  }

  async unpinConversation(userId: string, conversationId: string) {
    await this.prisma.conversationPin.deleteMany({
      where: { conversationId, userId },
    });
    return true;
  }
}
