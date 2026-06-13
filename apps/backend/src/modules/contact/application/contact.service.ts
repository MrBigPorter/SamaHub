import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { EventBusService } from '../../../events/event-bus.service';
import { BaseDomainEvent } from '../../../events/domain-event.interface';

// ─── Domain Events ───

class FriendRequestSentEvent extends BaseDomainEvent {
  eventName = 'friend_request.sent';
  constructor(
    public aggregateId: string,
    public payload: { requestId: string; fromUserId: string; toUserId: string; reason?: string },
  ) {
    super();
  }
}

class FriendRequestAcceptedEvent extends BaseDomainEvent {
  eventName = 'friend_request.accepted';
  constructor(
    public aggregateId: string,
    public payload: { requestId: string; fromUserId: string; toUserId: string },
  ) {
    super();
  }
}

class FriendRequestRejectedEvent extends BaseDomainEvent {
  eventName = 'friend_request.rejected';
  constructor(
    public aggregateId: string,
    public payload: { requestId: string; fromUserId: string; toUserId: string },
  ) {
    super();
  }
}

class ContactRemovedEvent extends BaseDomainEvent {
  eventName = 'contact.removed';
  constructor(
    public aggregateId: string,
    public payload: { userId: string; friendId: string },
  ) {
    super();
  }
}

@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);

  constructor(
    private prisma: PrismaService,
    private eventBus: EventBusService,
  ) {}

  async listContacts(userId: string) {
    const contacts = await this.prisma.friend.findMany({
      where: { userId },
      include: {
        friend: {
          select: { id: true, nickname: true, avatar: true, phone: true, status: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return contacts.map((c) => ({
      id: c.id,
      userId: c.friendId,
      nickname: c.friend.nickname,
      avatar: c.friend.avatar,
      remark: c.remark,
      status: c.status,
      createdAt: c.createdAt,
    }));
  }

  async searchUsers(query: string, excludeUserId: string) {
    const users = await this.prisma.user.findMany({
      where: {
        OR: [
          { nickname: { contains: query, mode: 'insensitive' } },
          { phone: { contains: query } },
        ],
        id: { not: excludeUserId },
        status: 1,
      },
      select: {
        id: true,
        nickname: true,
        avatar: true,
        phone: true,
      },
      take: 20,
    });

    if (users.length === 0) return [];

    const userIds = users.map((u) => u.id);

    // Fetch friend relationships
    const friendships = await this.prisma.friend.findMany({
      where: {
        userId: excludeUserId,
        friendId: { in: userIds },
      },
      select: { friendId: true, status: true },
    });
    const friendMap = new Map(friendships.map((f) => [f.friendId, f.status]));

    // Fetch pending friend requests (both directions)
    const pendingRequests = await this.prisma.friendRequest.findMany({
      where: {
        OR: [
          { fromUserId: excludeUserId, toUserId: { in: userIds }, status: 0 },
          { fromUserId: { in: userIds }, toUserId: excludeUserId, status: 0 },
        ],
      },
      select: { fromUserId: true, toUserId: true, status: true },
    });

    const sentRequests = new Set(
      pendingRequests
        .filter((r) => r.fromUserId === excludeUserId)
        .map((r) => r.toUserId),
    );
    const receivedRequests = new Set(
      pendingRequests
        .filter((r) => r.toUserId === excludeUserId)
        .map((r) => r.fromUserId),
    );

    return users.map((u) => {
      let relationship: 'STRANGER' | 'FRIEND' | 'SENT' | 'RECEIVED' = 'STRANGER';

      if (friendMap.has(u.id) && friendMap.get(u.id) === 1) {
        relationship = 'FRIEND';
      } else if (sentRequests.has(u.id)) {
        relationship = 'SENT';
      } else if (receivedRequests.has(u.id)) {
        relationship = 'RECEIVED';
      }

      return {
        ...u,
        relationship,
      };
    });
  }

  async sendFriendRequest(userId: string, targetUserId: string, message?: string) {
    if (userId === targetUserId) {
      throw new BadRequestException('Cannot send friend request to yourself');
    }

    // Check if target user exists
    const targetUser = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });

    if (!targetUser || targetUser.status === 0) {
      throw new NotFoundException('User not found');
    }

    // Check if already friends
    const existingFriend = await this.prisma.friend.findUnique({
      where: { userId_friendId: { userId, friendId: targetUserId } },
    });

    if (existingFriend && existingFriend.status === 1) {
      throw new ConflictException('Already friends with this user');
    }

    // Check for existing pending request
    const existingRequest = await this.prisma.friendRequest.findFirst({
      where: {
        OR: [
          { fromUserId: userId, toUserId: targetUserId },
          { fromUserId: targetUserId, toUserId: userId },
        ],
        status: 0,
      },
    });

    if (existingRequest) {
      throw new ConflictException('A pending friend request already exists');
    }

    const request = await this.prisma.friendRequest.create({
      data: {
        fromUserId: userId,
        toUserId: targetUserId,
        reason: message,
        status: 0,
      },
    });

    await this.eventBus.publish(
      new FriendRequestSentEvent(request.id, {
        requestId: request.id,
        fromUserId: userId,
        toUserId: targetUserId,
        reason: message,
      }),
    );

    this.logger.log(`Friend request sent: ${request.id} (${userId} -> ${targetUserId})`);
    return request;
  }

  async handleFriendRequest(userId: string, requestId: string, accept: boolean) {
    const request = await this.prisma.friendRequest.findUnique({
      where: { id: requestId },
    });

    if (!request) {
      throw new NotFoundException('Friend request not found');
    }

    // Only the receiver can handle the request
    if (request.toUserId !== userId) {
      throw new ForbiddenException('Not your friend request to handle');
    }

    if (request.status !== 0) {
      throw new BadRequestException('Friend request already handled');
    }

    if (accept) {
      // Accept: create bidirectional friendship + update request status
      await this.prisma.$transaction(async (tx) => {
        await tx.friendRequest.update({
          where: { id: requestId },
          data: { status: 1 },
        });

        // Create bidirectional friend records
        await tx.friend.createMany({
          data: [
            { userId: request.fromUserId, friendId: request.toUserId, status: 1 },
            { userId: request.toUserId, friendId: request.fromUserId, status: 1 },
          ],
        });
      });

      await this.eventBus.publish(
        new FriendRequestAcceptedEvent(requestId, {
          requestId,
          fromUserId: request.fromUserId,
          toUserId: request.toUserId,
        }),
      );

      this.logger.log(`Friend request accepted: ${requestId}`);
    } else {
      // Reject
      await this.prisma.friendRequest.update({
        where: { id: requestId },
        data: { status: 2 },
      });

      await this.eventBus.publish(
        new FriendRequestRejectedEvent(requestId, {
          requestId,
          fromUserId: request.fromUserId,
          toUserId: request.toUserId,
        }),
      );

      this.logger.log(`Friend request rejected: ${requestId}`);
    }

    return request;
  }

  async listFriendRequests(userId: string) {
    const [sent, received] = await Promise.all([
      this.prisma.friendRequest.findMany({
        where: { fromUserId: userId },
        include: {
          toUser: { select: { id: true, nickname: true, avatar: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.friendRequest.findMany({
        where: { toUserId: userId },
        include: {
          fromUser: { select: { id: true, nickname: true, avatar: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return { sent, received };
  }

  async removeContact(userId: string, friendId: string) {
    const contact = await this.prisma.friend.findUnique({
      where: { userId_friendId: { userId, friendId } },
    });

    if (!contact) {
      throw new NotFoundException('Contact not found');
    }

    // Remove bidirectional friendship
    await this.prisma.friend.deleteMany({
      where: {
        OR: [
          { userId, friendId },
          { userId: friendId, friendId: userId },
        ],
      },
    });

    await this.eventBus.publish(
      new ContactRemovedEvent(friendId, { userId, friendId }),
    );

    return true;
  }

  async blockContact(userId: string, friendId: string) {
    const contact = await this.prisma.friend.findUnique({
      where: { userId_friendId: { userId, friendId } },
    });

    if (!contact) {
      throw new NotFoundException('Contact not found');
    }

    await this.prisma.friend.update({
      where: { userId_friendId: { userId, friendId } },
      data: { status: 2 },
    });

    return true;
  }

  async unblockContact(userId: string, friendId: string) {
    const contact = await this.prisma.friend.findUnique({
      where: { userId_friendId: { userId, friendId } },
    });

    if (!contact) {
      throw new NotFoundException('Contact not found');
    }

    await this.prisma.friend.update({
      where: { userId_friendId: { userId, friendId } },
      data: { status: 1 },
    });

    return true;
  }
}
