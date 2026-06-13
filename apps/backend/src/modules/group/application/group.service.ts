import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { EventBusService } from '../../../events/event-bus.service';
import { BaseDomainEvent } from '../../../events/domain-event.interface';

// ─── Domain Events ───

class GroupCreatedEvent extends BaseDomainEvent {
  eventName = 'group.created';
  constructor(
    public aggregateId: string,
    public payload: { groupId: string; ownerId: string; name: string; memberIds: string[] },
  ) {
    super();
  }
}

class MemberJoinedEvent extends BaseDomainEvent {
  eventName = 'member.joined';
  constructor(
    public aggregateId: string,
    public payload: { groupId: string; userId: string; inviterId: string },
  ) {
    super();
  }
}

class MemberLeftEvent extends BaseDomainEvent {
  eventName = 'member.left';
  constructor(
    public aggregateId: string,
    public payload: { groupId: string; userId: string },
  ) {
    super();
  }
}

class MemberKickedEvent extends BaseDomainEvent {
  eventName = 'member.kicked';
  constructor(
    public aggregateId: string,
    public payload: { groupId: string; userId: string; operatorId: string },
  ) {
    super();
  }
}

class MemberMutedEvent extends BaseDomainEvent {
  eventName = 'member.muted';
  constructor(
    public aggregateId: string,
    public payload: { groupId: string; userId: string; mutedUntil: Date },
  ) {
    super();
  }
}

class OwnerTransferredEvent extends BaseDomainEvent {
  eventName = 'owner.transferred';
  constructor(
    public aggregateId: string,
    public payload: { groupId: string; oldOwnerId: string; newOwnerId: string },
  ) {
    super();
  }
}

class GroupInfoUpdatedEvent extends BaseDomainEvent {
  eventName = 'group.info_updated';
  constructor(
    public aggregateId: string,
    public payload: { groupId: string; updates: Record<string, any> },
  ) {
    super();
  }
}

class GroupDisbandedEvent extends BaseDomainEvent {
  eventName = 'group.disbanded';
  constructor(
    public aggregateId: string,
    public payload: { groupId: string; ownerId: string },
  ) {
    super();
  }
}

// ─── Group Apply Events (match JoyMini GroupApplyNew/Result/Handled) ───

class GroupApplyNewEvent extends BaseDomainEvent {
  eventName = 'group.apply_new';
  constructor(
    public aggregateId: string,
    public payload: {
      groupId: string;
      applicantId: string;
      nickname: string;
      avatar: string | null;
      reason: string;
      adminIds: string[];
    },
  ) {
    super();
  }
}

class GroupApplyResultEvent extends BaseDomainEvent {
  eventName = 'group.apply_result';
  constructor(
    public aggregateId: string,
    public payload: {
      groupId: string;
      applicantId: string;
      groupName: string;
      approved: boolean;
    },
  ) {
    super();
  }
}

class GroupRequestHandledEvent extends BaseDomainEvent {
  eventName = 'group.request_handled';
  constructor(
    public aggregateId: string,
    public payload: {
      requestId: string;
      groupId: string;
      status: number;
      handlerId: string;
      handlerName: string;
      adminIds: string[];
    },
  ) {
    super();
  }
}

// ─── System Message Event ───

class SystemMessageCreatedEvent extends BaseDomainEvent {
  eventName = 'SystemMessageCreated';
  constructor(
    public aggregateId: string,
    public payload: {
      messageId: string;
      conversationId: string;
      content: string;
      seqId: number;
    },
  ) {
    super();
  }
}

@Injectable()
export class GroupService {
  private readonly logger = new Logger(GroupService.name);

  constructor(
    private prisma: PrismaService,
    private eventBus: EventBusService,
  ) {}

  async createGroup(userId: string, name: string, memberIds: string[]) {
    // Deduplicate and ensure creator is included
    const allMemberIds = [...new Set([userId, ...memberIds])];

    const conversation = await this.prisma.$transaction(async (tx) => {
      const group = await tx.conversation.create({
        data: {
          type: 'GROUP',
          name,
          ownerId: userId,
          status: 1,
        },
      });

      // Add all members
      await tx.chatMember.createMany({
        data: allMemberIds.map((uid) => ({
          conversationId: group.id,
          userId: uid,
          role: uid === userId ? 'OWNER' : 'MEMBER',
          inviterId: uid === userId ? null : userId,
        })),
      });

      return group;
    });

    await this.eventBus.publish(
      new GroupCreatedEvent(conversation.id, {
        groupId: conversation.id,
        ownerId: userId,
        name,
        memberIds: allMemberIds,
      }),
    );

    this.logger.log(`Group created: ${conversation.id} (${name}) by ${userId}`);
    return conversation;
  }

  async getGroup(groupId: string) {
    const group = await this.prisma.conversation.findUnique({
      where: { id: groupId },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, nickname: true, avatar: true },
            },
          },
        },
      },
    });

    if (!group || group.type !== 'GROUP') {
      throw new NotFoundException('Group not found');
    }

    if (group.status === 2) {
      throw new NotFoundException('Group has been disbanded');
    }

    return group;
  }

  async searchGroups(query: string, userId: string) {
    const groups = await this.prisma.conversation.findMany({
      where: {
        type: 'GROUP',
        status: 1,
        OR: [
          { id: query },
          { name: { contains: query, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        name: true,
        avatar: true,
        ownerId: true,
        joinNeedApproval: true,
        createdAt: true,
        _count: { select: { members: true } },
      },
      take: 20,
    });

    // Check which groups the user is a member of
    const groupIds = groups.map((g) => g.id);
    const memberships = await this.prisma.chatMember.findMany({
      where: { conversationId: { in: groupIds }, userId },
      select: { conversationId: true },
    });
    const joinedSet = new Set(memberships.map((m) => m.conversationId));

    return groups.map((g) => ({
      id: g.id,
      name: g.name,
      avatar: g.avatar,
      ownerId: g.ownerId,
      memberCount: g._count.members,
      joinNeedApproval: g.joinNeedApproval,
      isMember: joinedSet.has(g.id),
      createdAt: g.createdAt,
    }));
  }

  // =================================================================
  //  applyToGroup: Apply to join a group (match JoyMini pattern)
  // =================================================================
  async applyToGroup(userId: string, groupId: string, reason?: string) {
    const group = await this.prisma.conversation.findUnique({
      where: { id: groupId, status: 1 },
      select: { joinNeedApproval: true, name: true, type: true },
    });

    if (!group) throw new NotFoundException('Group not found or disbanded');
    if (group.type !== 'GROUP') throw new BadRequestException('Not a group');

    // Check if already a member
    const isMember = await this.prisma.chatMember.count({
      where: { conversationId: groupId, userId },
    });
    if (isMember > 0) {
      throw new BadRequestException('Already a member');
    }

    // If no approval needed, join directly
    if (!group.joinNeedApproval) {
      await this.prisma.chatMember.create({
        data: { conversationId: groupId, userId, role: 'MEMBER' },
      });
      return { status: 'ACCEPTED', message: 'Joined directly' };
    }

    // Deduplicate: check for existing pending application
    const existingApplication = await this.prisma.groupJoinRequest.findFirst({
      where: { groupId, applicantId: userId, status: 0 },
    });
    if (existingApplication) {
      throw new BadRequestException('Application already pending');
    }

    // Create application record
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { nickname: true, avatar: true },
    });
    const request = await this.prisma.groupJoinRequest.create({
      data: { groupId, applicantId: userId, reason: reason || '', status: 0 },
    });

    // Notify admins asynchronously
    void this._notifyAdminsOfNewRequest(
      groupId,
      userId,
      user?.nickname || 'Unknown',
      user?.avatar || null,
      reason || '',
    );

    this.logger.log(`User ${userId} applied to join group ${groupId}`);
    return {
      status: 'PENDING',
      requestId: request.id,
      message: 'Application submitted, pending approval',
    };
  }

  // =================================================================
  //  getJoinRequests: Get pending join requests (Admin/Owner only)
  // =================================================================
  async getJoinRequests(operatorId: string, groupId: string) {
    await this.requireAdmin(groupId, operatorId);

    return this.prisma.groupJoinRequest.findMany({
      where: { groupId },
      include: {
        applicant: { select: { id: true, nickname: true, avatar: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // =================================================================
  //  handleJoinRequest: Accept or reject a join request
  // =================================================================
  async handleJoinRequest(
    operatorId: string,
    requestId: string,
    action: 'accept' | 'reject',
  ) {
    const operator = await this.prisma.user.findUnique({
      where: { id: operatorId },
      select: { nickname: true },
    });

    return this.prisma.$transaction(async (tx) => {
      const request = await tx.groupJoinRequest.findUnique({
        where: { id: requestId },
        include: { conversation: { select: { name: true, id: true } } },
      });

      if (!request) throw new NotFoundException('Request not found');
      if (request.status !== 0) throw new BadRequestException('Request already processed');

      // Permission check
      await this.requireAdmin(operatorId, request.groupId);

      const newStatus = action === 'accept' ? 1 : 2;

      // Clean up old processed records for the same applicant+group
      if (action === 'accept') {
        await tx.groupJoinRequest.deleteMany({
          where: {
            groupId: request.groupId,
            applicantId: request.applicantId,
            status: { in: [1, 2] },
            id: { not: requestId },
          },
        });
      }

      // Update request status
      await tx.groupJoinRequest.update({
        where: { id: requestId },
        data: { status: newStatus, handlerId: operatorId },
      });

      // If accepted, add member and create system message
      if (action === 'accept') {
        await tx.chatMember.upsert({
          where: {
            conversationId_userId: {
              conversationId: request.groupId,
              userId: request.applicantId,
            },
          },
          update: { role: 'MEMBER' },
          create: {
            conversationId: request.groupId,
            userId: request.applicantId,
            role: 'MEMBER',
          },
        });

        const applicant = await tx.user.findUnique({
          where: { id: request.applicantId },
          select: { nickname: true },
        });

        await this._createSystemMessage(
          tx,
          request.groupId,
          `${applicant?.nickname || 'New member'} joined the group`,
        );
      }

      // Publish apply result event to applicant
      await this.eventBus.publish(
        new GroupApplyResultEvent(request.groupId, {
          groupId: request.groupId,
          applicantId: request.applicantId,
          groupName: request.conversation.name ?? 'Group',
          approved: action === 'accept',
        }),
      );

      // Publish request handled event to admins
      const admins = await tx.chatMember.findMany({
        where: {
          conversationId: request.groupId,
          role: { in: ['OWNER', 'ADMIN'] },
        },
        select: { userId: true },
      });

      await this.eventBus.publish(
        new GroupRequestHandledEvent(requestId, {
          requestId,
          groupId: request.groupId,
          status: newStatus,
          handlerId: operatorId,
          handlerName: operator?.nickname || 'Admin',
          adminIds: admins.map((a) => a.userId),
        }),
      );

      return { success: true, status: newStatus };
    });
  }

  async inviteToGroup(groupId: string, operatorId: string, targetUserIds: string[]) {
    const group = await this.requireGroup(groupId);
    await this.requireAdmin(groupId, operatorId);

    const existingMembers = await this.prisma.chatMember.findMany({
      where: { conversationId: groupId, userId: { in: targetUserIds } },
      select: { userId: true },
    });
    const existingIds = new Set(existingMembers.map((m) => m.userId));
    const newIds = targetUserIds.filter((id) => !existingIds.has(id));

    if (newIds.length === 0) {
      throw new BadRequestException('All users are already members');
    }

    await this.prisma.chatMember.createMany({
      data: newIds.map((uid) => ({
        conversationId: groupId,
        userId: uid,
        role: 'MEMBER',
        inviterId: operatorId,
      })),
    });

    for (const uid of newIds) {
      await this.eventBus.publish(
        new MemberJoinedEvent(groupId, { groupId, userId: uid, inviterId: operatorId }),
      );
    }

    this.logger.log(`Users invited to group ${groupId}: ${newIds.join(',')}`);
    return { invited: newIds };
  }

  async leaveGroup(groupId: string, userId: string) {
    const group = await this.requireGroup(groupId);

    // Owner cannot leave; must transfer ownership first
    if (group.ownerId === userId) {
      throw new ForbiddenException('Group owner cannot leave; transfer ownership first');
    }

    await this.prisma.chatMember.deleteMany({
      where: { conversationId: groupId, userId },
    });

    await this.eventBus.publish(
      new MemberLeftEvent(groupId, { groupId, userId }),
    );

    this.logger.log(`User ${userId} left group ${groupId}`);
    return true;
  }

  async kickMember(groupId: string, operatorId: string, targetUserId: string) {
    if (operatorId === targetUserId) {
      throw new BadRequestException('Cannot kick yourself');
    }

    const operator = await this.prisma.chatMember.findUnique({
      where: { conversationId_userId: { conversationId: groupId, userId: operatorId } },
      select: { role: true },
    });

    if (!operator || (operator.role !== 'OWNER' && operator.role !== 'ADMIN')) {
      throw new ForbiddenException('Admin privileges required');
    }

    const group = await this.requireGroup(groupId);

    if (targetUserId === group.ownerId) {
      throw new ForbiddenException('Cannot kick the group owner');
    }

    const target = await this.prisma.chatMember.findUnique({
      where: { conversationId_userId: { conversationId: groupId, userId: targetUserId } },
      include: { user: { select: { nickname: true } } },
    });

    if (!target) throw new NotFoundException('Member not found');

    // ADMIN can only kick MEMBER, not another ADMIN or OWNER
    if (operator.role === 'ADMIN' && target.role === 'ADMIN') {
      throw new ForbiddenException('Admin cannot kick another admin');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.chatMember.delete({
        where: {
          conversationId_userId: {
            conversationId: groupId,
            userId: targetUserId,
          },
        },
      });

      await this._createSystemMessage(
        tx,
        groupId,
        `${target.user.nickname} was removed from the group`,
      );
    });

    await this.eventBus.publish(
      new MemberKickedEvent(groupId, { groupId, userId: targetUserId, operatorId }),
    );

    this.logger.log(`User ${targetUserId} kicked from group ${groupId} by ${operatorId}`);
    return true;
  }

  async muteMember(
    groupId: string,
    operatorId: string,
    targetUserId: string,
    durationMinutes: number,
  ) {
    await this.requireAdmin(groupId, operatorId);

    const mutedUntil = new Date();
    mutedUntil.setMinutes(mutedUntil.getMinutes() + durationMinutes);

    await this.prisma.chatMember.updateMany({
      where: { conversationId: groupId, userId: targetUserId },
      data: { mutedUntil },
    });

    await this.eventBus.publish(
      new MemberMutedEvent(groupId, { groupId, userId: targetUserId, mutedUntil }),
    );

    this.logger.log(`User ${targetUserId} muted in group ${groupId} until ${mutedUntil}`);
    return { mutedUntil };
  }

  async transferOwner(groupId: string, operatorId: string, newOwnerId: string) {
    const group = await this.requireGroup(groupId);

    if (group.ownerId !== operatorId) {
      throw new ForbiddenException('Only the group owner can transfer ownership');
    }

    const targetMember = await this.prisma.chatMember.findUnique({
      where: { conversationId_userId: { conversationId: groupId, userId: newOwnerId } },
    });

    if (!targetMember) {
      throw new NotFoundException('Target user is not a member of this group');
    }

    await this.prisma.$transaction(async (tx) => {
      // Demote old owner to member
      await tx.chatMember.updateMany({
        where: { conversationId: groupId, userId: operatorId },
        data: { role: 'MEMBER' },
      });

      // Promote new owner
      await tx.chatMember.updateMany({
        where: { conversationId: groupId, userId: newOwnerId },
        data: { role: 'OWNER' },
      });

      // Update conversation owner
      await tx.conversation.update({
        where: { id: groupId },
        data: { ownerId: newOwnerId },
      });
    });

    await this.eventBus.publish(
      new OwnerTransferredEvent(groupId, {
        groupId,
        oldOwnerId: operatorId,
        newOwnerId,
      }),
    );

    this.logger.log(`Group ${groupId} ownership transferred from ${operatorId} to ${newOwnerId}`);
    return true;
  }

  async setAdmin(groupId: string, operatorId: string, targetUserId: string, role: string) {
    await this.requireOwner(groupId, operatorId);

    const validRoles = ['ADMIN', 'MEMBER'];
    if (!validRoles.includes(role)) {
      throw new BadRequestException(`Invalid role: ${role}. Must be ADMIN or MEMBER`);
    }

    await this.prisma.chatMember.updateMany({
      where: { conversationId: groupId, userId: targetUserId },
      data: { role },
    });

    return true;
  }

  async updateGroup(groupId: string, userId: string, data: { name?: string; avatar?: string; announcement?: string; joinNeedApproval?: boolean; isMuteAll?: boolean }) {
    await this.requireAdmin(groupId, userId);
    await this.requireGroup(groupId);

    const updated = await this.prisma.conversation.update({
      where: { id: groupId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.avatar !== undefined && { avatar: data.avatar }),
        ...(data.announcement !== undefined && {
          announcement: data.announcement,
          announcementAt: new Date(),
        }),
        ...(data.joinNeedApproval !== undefined && { joinNeedApproval: data.joinNeedApproval }),
        ...(data.isMuteAll !== undefined && { isMuteAll: data.isMuteAll }),
      },
    });

    await this.eventBus.publish(
      new GroupInfoUpdatedEvent(groupId, { groupId, updates: data }),
    );

    return updated;
  }

  async disbandGroup(groupId: string, userId: string) {
    const group = await this.requireGroup(groupId);

    if (group.ownerId !== userId) {
      throw new ForbiddenException('Only the group owner can disband the group');
    }

    await this.prisma.conversation.update({
      where: { id: groupId },
      data: { status: 2 },
    });

    await this.eventBus.publish(
      new GroupDisbandedEvent(groupId, { groupId, ownerId: userId }),
    );

    this.logger.log(`Group ${groupId} disbanded by ${userId}`);
    return true;
  }

  // ─── System Message Helper ───

  private async _notifyAdminsOfNewRequest(
    groupId: string,
    applicantId: string,
    nickname: string,
    avatar: string | null,
    reason: string,
  ) {
    const admins = await this.prisma.chatMember.findMany({
      where: {
        conversationId: groupId,
        role: { in: ['OWNER', 'ADMIN'] },
      },
      select: { userId: true },
    });

    await this.eventBus.publish(
      new GroupApplyNewEvent(groupId, {
        groupId,
        applicantId,
        nickname,
        avatar,
        reason,
        adminIds: admins.map((a) => a.userId),
      }),
    );
  }

  private async _createSystemMessage(
    tx: any,
    conversationId: string,
    content: string,
  ) {
    const conv = await tx.conversation.update({
      where: { id: conversationId },
      data: {
        lastMsgSeqId: { increment: 1 },
        lastMsgContent: content,
        lastMsgType: 99,
        lastMsgTime: new Date(),
      },
      select: { lastMsgSeqId: true },
    });

    const message = await tx.chatMessage.create({
      data: {
        conversationId,
        senderId: null,
        type: 99,
        content,
        seqId: conv.lastMsgSeqId,
      },
    });

    await this.eventBus.publish(
      new SystemMessageCreatedEvent(conversationId, {
        messageId: message.id,
        conversationId,
        content,
        seqId: conv.lastMsgSeqId,
      }),
    );

    return message;
  }

  // ─── Private Helpers ───

  private async requireGroup(groupId: string) {
    const group = await this.prisma.conversation.findUnique({
      where: { id: groupId },
    });

    if (!group || group.type !== 'GROUP') {
      throw new NotFoundException('Group not found');
    }

    if (group.status === 2) {
      throw new NotFoundException('Group has been disbanded');
    }

    return group;
  }

  private async requireAdmin(groupId: string, userId: string) {
    const member = await this.prisma.chatMember.findUnique({
      where: { conversationId_userId: { conversationId: groupId, userId } },
    });

    if (!member) {
      throw new ForbiddenException('Not a member of this group');
    }

    if (member.role !== 'OWNER' && member.role !== 'ADMIN') {
      throw new ForbiddenException('Admin privileges required');
    }
  }

  private async requireOwner(groupId: string, userId: string) {
    const member = await this.prisma.chatMember.findUnique({
      where: { conversationId_userId: { conversationId: groupId, userId } },
    });

    if (!member || member.role !== 'OWNER') {
      throw new ForbiddenException('Owner privileges required');
    }
  }
}
