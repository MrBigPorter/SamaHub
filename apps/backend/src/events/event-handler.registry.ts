import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { SocketEvents } from '@samahub/shared';
import { SocketStateService } from '../gateway/socketio/socket-state.service';

/**
 * Bridges domain events to Socket.IO real-time notifications.
 * Listens to EventEmitter2 domain events and emits corresponding
 * socket events to the appropriate rooms.
 */
@Injectable()
export class EventHandlerRegistry {
  private readonly logger = new Logger(EventHandlerRegistry.name);

  constructor(private readonly socketState: SocketStateService) {}

  // ─── Message Events ───

  @OnEvent('MessageSent')
  handleMessageSent(event: any): void {
    const { conversationId } = event.payload;
    this.socketState.server
      .to(`conversation:${conversationId}`)
      .emit(SocketEvents.MESSAGE_CREATED, event.payload);
    this.logger.debug(`Emitted message:created to conversation:${conversationId}`);
  }

  @OnEvent('MessageRecalled')
  handleMessageRecalled(event: any): void {
    const { conversationId } = event.payload;
    this.socketState.server
      .to(`conversation:${conversationId}`)
      .emit(SocketEvents.MESSAGE_RECALLED, event.payload);
  }

  // ─── Conversation Events ───

  @OnEvent('ConversationRead')
  handleConversationRead(event: any): void {
    const { conversationId } = event.payload;
    this.socketState.server
      .to(`conversation:${conversationId}`)
      .emit(SocketEvents.CONVERSATION_READ, event.payload);
  }

  @OnEvent('ConversationUpdated')
  handleConversationUpdated(event: any): void {
    const { conversationId } = event.payload;
    this.socketState.server
      .to(`conversation:${conversationId}`)
      .emit(SocketEvents.CONVERSATION_UPDATED, event.payload);
  }

  // ─── Member Events ───

  @OnEvent('MemberJoined')
  handleMemberJoined(event: any): void {
    const { conversationId, userId } = event.payload;
    this.socketState.server
      .to(`conversation:${conversationId}`)
      .emit(SocketEvents.MEMBER_JOINED, event.payload);
    // Also emit CONVERSATION_ADDED to the joining user
    if (userId) {
      this.socketState.server
        .to(`user:${userId}`)
        .emit(SocketEvents.CONVERSATION_ADDED, event.payload);
    }
  }

  @OnEvent('MemberLeft')
  handleMemberLeft(event: any): void {
    const { conversationId } = event.payload;
    this.socketState.server
      .to(`conversation:${conversationId}`)
      .emit(SocketEvents.MEMBER_LEFT, event.payload);
  }

  @OnEvent('MemberKicked')
  handleMemberKicked(event: any): void {
    const { conversationId, targetUserId } = event.payload;
    // Notify the conversation
    this.socketState.server
      .to(`conversation:${conversationId}`)
      .emit(SocketEvents.MEMBER_KICKED, event.payload);
    // Also notify the kicked user personally
    if (targetUserId) {
      this.socketState.server
        .to(`user:${targetUserId}`)
        .emit(SocketEvents.MEMBER_KICKED, event.payload);
    }
  }

  @OnEvent('MemberMuted')
  handleMemberMuted(event: any): void {
    const { conversationId } = event.payload;
    this.socketState.server
      .to(`conversation:${conversationId}`)
      .emit(SocketEvents.MEMBER_MUTED, event.payload);
  }

  // ─── Group Events ───

  @OnEvent('GroupUpdated')
  handleGroupUpdated(event: any): void {
    const { conversationId } = event.payload;
    this.socketState.server
      .to(`conversation:${conversationId}`)
      .emit(SocketEvents.GROUP_UPDATED, event.payload);
  }

  @OnEvent('GroupDisbanded')
  handleGroupDisbanded(event: any): void {
    const { conversationId } = event.payload;
    this.socketState.server
      .to(`conversation:${conversationId}`)
      .emit(SocketEvents.GROUP_DISBANDED, event.payload);
  }

  // ─── Contact Events ───

  @OnEvent('FriendRequestSent')
  handleFriendRequestSent(event: any): void {
    const { targetUserId } = event.payload;
    if (targetUserId) {
      this.socketState.server
        .to(`user:${targetUserId}`)
        .emit(SocketEvents.CONTACT_REQUEST, event.payload);
    }
  }

  @OnEvent('FriendRequestHandled')
  handleFriendRequestHandled(event: any): void {
    const { fromUserId } = event.payload;
    if (fromUserId) {
      this.socketState.server
        .to(`user:${fromUserId}`)
        .emit(SocketEvents.CONTACT_REQUEST_HANDLED, event.payload);
    }
  }

  // ─── Group Apply Events ───

  @OnEvent('group.apply_new')
  handleGroupApplyNew(event: any): void {
    const { adminIds, ...payload } = event.payload;
    if (adminIds && Array.isArray(adminIds)) {
      for (const adminId of adminIds) {
        this.socketState.server
          .to(`user:${adminId}`)
          .emit(SocketEvents.GROUP_APPLY, payload);
      }
    }
  }

  @OnEvent('group.apply_result')
  handleGroupApplyResult(event: any): void {
    const { applicantId } = event.payload;
    if (applicantId) {
      this.socketState.server
        .to(`user:${applicantId}`)
        .emit(SocketEvents.GROUP_APPLY_RESULT, event.payload);
    }
  }

  @OnEvent('group.request_handled')
  handleGroupRequestHandled(event: any): void {
    const { adminIds, ...payload } = event.payload;
    if (adminIds && Array.isArray(adminIds)) {
      for (const adminId of adminIds) {
        this.socketState.server
          .to(`user:${adminId}`)
          .emit(SocketEvents.GROUP_REQUEST_HANDLED, payload);
      }
    }
  }

  // ─── System Message Events ───

  @OnEvent('SystemMessageCreated')
  handleSystemMessageCreated(event: any): void {
    const { conversationId } = event.payload;
    this.socketState.server
      .to(`conversation:${conversationId}`)
      .emit(SocketEvents.MESSAGE_CREATED, event.payload);
  }
}
