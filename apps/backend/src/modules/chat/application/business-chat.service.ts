import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { EventBusService } from '../../../events/event-bus.service';
import { BaseDomainEvent } from '../../../events/domain-event.interface';
import { ConversationType, ConversationStatus, ChatMemberRole } from '@samahub/shared';

class BusinessConversationStartedEvent extends BaseDomainEvent {
  eventName = 'business_conversation_started';
  constructor(
    public aggregateId: string,
    public payload: {
      conversationId: string;
      businessId: string;
      userId: string;
    },
  ) {
    super();
  }
}

@Injectable()
export class BusinessChatService {
  private readonly logger = new Logger(BusinessChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
  ) {}

  /**
   * Join a business/support conversation.
   *
   * 1. Looks up an existing conversation by `businessId` and `type`.
   * 2. If the user is already a member, returns the conversation.
   * 3. Otherwise creates a new conversation (or reuses an existing one without the user)
   *    and adds the user as a MEMBER.
   *
   * @param userId   – The user wanting to join.
   * @param businessId – Business identifier (e.g. support channel id, order id, …).
   * @param type     – ConversationType.SUPPORT or ConversationType.BUSINESS (default SUPPORT).
   */
  async joinBusinessChat(
    userId: string,
    businessId: string,
    type: 'SUPPORT' | 'BUSINESS' = 'SUPPORT',
  ) {
    // 1. Try to find an existing NORMAL conversation for this businessId
    let conversation = await this.prisma.conversation.findFirst({
      where: {
        businessId,
        type: type as any,
        status: ConversationStatus.NORMAL,
      },
      include: {
        members: {
          where: { userId },
          take: 1,
        },
      },
    });

    // 2. If conversation exists and user is already a member → return it
    if (conversation && conversation.members.length > 0) {
      return conversation;
    }

    // 3. If conversation exists but user is NOT yet a member → add them
    if (conversation) {
      await this.prisma.chatMember.create({
        data: {
          conversationId: conversation.id,
          userId,
          role: ChatMemberRole.MEMBER,
        },
      });

      // Re-fetch with full relations
      conversation = await this.prisma.conversation.findUnique({
        where: { id: conversation.id },
        include: { members: true },
      });

      return conversation;
    }

    // 4. No conversation exists → create a new one with the user as the first member
    conversation = await this.prisma.$transaction(async (tx) => {
      const conv = await tx.conversation.create({
        data: {
          type: type as any,
          businessId,
          name: type === 'SUPPORT' ? 'Support' : 'Business',
          status: ConversationStatus.NORMAL,
          members: {
            create: {
              userId,
              role: ChatMemberRole.MEMBER,
            },
          },
        },
        include: { members: true },
      });
      return conv;
    });

    // 5. Emit domain event
    await this.eventBus.publish(
      new BusinessConversationStartedEvent(conversation.id, {
        conversationId: conversation.id,
        businessId,
        userId,
      }),
    );

    this.logger.log(`Business conversation created: conv=${conversation.id} business=${businessId} user=${userId}`);

    return conversation;
  }
}
