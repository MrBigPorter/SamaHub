import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Inject, Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { v4 as uuidv4 } from 'uuid';
import { CallMediaType, CallEndReason, MessageType } from '@samahub/shared';
import {
  CallAcceptDto,
  CallEndDto,
  CallIceCandidateDto,
  CallInviteDto,
} from './call-signaling.dto';
import { RedisService } from '../../common/redis/redis.service';
import { MessageService } from '../../modules/chat/application/message.service';
import { ConversationService } from '../../modules/chat/application/conversation.service';

const PENDING_CALL_TTL_SEC = 60;

@WebSocketGateway({
  namespace: '/',
  cors: { origin: '*', credentials: true },
})
export class CallGateway {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(CallGateway.name);

  constructor(
    @Inject(EventEmitter2) private readonly eventEmitter: EventEmitter2,
    @Inject(RedisService) private readonly redisService: RedisService,
    @Inject(MessageService) private readonly messageService: MessageService,
    @Inject(ConversationService) private readonly conversationService: ConversationService,
  ) {}

  /**
   * Safely get the user ID from socket data (set by SocketGateway.handleConnection).
   */
  private getUserId(client: Socket): string | null {
    const data = client.data as Record<string, unknown>;
    const user = data.user as { id: string } | undefined;
    return user?.id ?? null;
  }

  // ==========================================
  // 1. Call Invite
  // ==========================================
  @SubscribeMessage('call_invite')
  async handleCallInvite(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: CallInviteDto,
  ) {
    const senderId = this.getUserId(client);
    if (!senderId) {
      this.logger.warn(`Call Invite rejected: No user ID on socket ${client.id}`);
      return;
    }

    this.logger.log(
      `[Call Invite] ${senderId} -> ${payload.targetId} (Session: ${payload.sessionId})`,
    );

    const targetRoom = `user:${payload.targetId}`;
    const invitePayload = { ...payload, senderId };

    // Cache to Redis for FCM wake-up reconnection fallback
    await this.redisService.setex(
      `pending_call:${payload.targetId}`,
      PENDING_CALL_TTL_SEC,
      JSON.stringify(invitePayload),
    );

    // Forward to target user's personal room (if online)
    const roomClients = (this.server as any).adapter?.rooms?.get(targetRoom);
    const onlineCount = roomClients ? roomClients.size : 0;
    this.logger.log(
      `[Call Invite] target room "${targetRoom}" has ${onlineCount} socket(s)`,
    );
    this.server.to(targetRoom).emit('call_invite', invitePayload);

    // Pre-fetch conversation ID for FCM payload
    let conversationId: string | undefined;
    try {
      const conv = await this.conversationService.createDirectChat(
        senderId,
        payload.targetId,
      );
      conversationId = conv.id;
    } catch {
      // Non-blocking
    }

    // Emit wake-up event for FCM push to offline users
    this.eventEmitter.emit('call.wake_up', {
      type: 'call_invite',
      targetId: payload.targetId,
      sessionId: payload.sessionId,
      senderId,
      mediaType: payload.mediaType,
      conversationId,
    });
  }

  // ==========================================
  // 2. Call Accept (Answer SDP)
  // ==========================================
  @SubscribeMessage('call_accept')
  handleCallAccept(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: CallAcceptDto,
  ) {
    const senderId = this.getUserId(client);
    if (!senderId) {
      this.logger.warn(`Call Accept rejected: No user ID on socket ${client.id}`);
      return;
    }

    this.logger.log(
      `[Call Accept] ${senderId} -> ${payload.targetId} (Session: ${payload.sessionId})`,
    );

    const targetRoom = `user:${payload.targetId}`;
    this.server.to(targetRoom).emit('call_accept', {
      ...payload,
      senderId,
    });
  }

  // ==========================================
  // 3. ICE Candidate Exchange
  // ==========================================
  @SubscribeMessage('call_ice')
  handleIceCandidate(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: CallIceCandidateDto,
  ) {
    const senderId = this.getUserId(client);
    if (!senderId) return;

    this.logger.debug(`[ICE] ${senderId} -> ${payload.targetId}`);

    const targetRoom = `user:${payload.targetId}`;
    this.server.to(targetRoom).emit('call_ice', {
      ...payload,
      senderId,
    });
  }

  // ==========================================
  // 4. Call End / Reject / Cancel
  // ==========================================
  @SubscribeMessage('call_end')
  async handleCallEnd(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: CallEndDto,
  ) {
    const senderId = this.getUserId(client);
    if (!senderId) return;

    this.logger.log(
      `[Call End] ${senderId} -> ${payload.targetId} (Reason: ${payload.reason})`,
    );

    const targetRoom = `user:${payload.targetId}`;
    this.server.to(targetRoom).emit('call_end', {
      ...payload,
      senderId,
    });

    // Clear Redis pending call cache for both parties
    await this.redisService.del(`pending_call:${payload.targetId}`);
    await this.redisService.del(`pending_call:${senderId}`);

    // Send call end system message to chat
    await this.sendCallEndMessage(senderId, payload);

    // Emit wake-up for missed/rejected call FCM push
    this.eventEmitter.emit('call.wake_up', {
      targetId: payload.targetId,
      sessionId: payload.sessionId,
      senderId,
      mediaType: payload.mediaType ?? 'audio',
      type: 'call_end',
    });
  }

  // ==========================================
  // Private Helpers
  // ==========================================

  /**
   * Send a call end system message to the conversation.
   */
  private async sendCallEndMessage(callerId: string, payload: CallEndDto) {
    try {
      const { targetId, reason, conversationId } = payload;
      const duration = payload.duration || 0;
      const mediaType = payload.mediaType || CallMediaType.AUDIO;

      const mediaTypeText =
        mediaType === CallMediaType.VIDEO ? 'Video' : 'Audio';
      let content = '';

      if (reason === CallEndReason.MISSED) {
        content = '[Missed]';
      } else if (reason === CallEndReason.REJECTED) {
        content = '[Rejected]';
      } else if (reason === CallEndReason.CANCELLED) {
        content = '[Cancelled]';
      } else if (duration > 0) {
        const durationText = this.formatDuration(duration);
        content = `[${mediaTypeText}Call] Time ${durationText}`;
      } else {
        content = '[Cancelled]';
      }

      // Ensure direct conversation exists
      const conversation = conversationId
        ? { id: conversationId }
        : await this.conversationService.createDirectChat(callerId, targetId);

      // Send system message
      await this.messageService.sendMessage(
        callerId,
        conversation.id,
        MessageType.SYSTEM,
        content,
        {
          callType: mediaType,
          duration,
          startedAt: payload.startedAt,
          sessionId: payload.sessionId,
          reason,
          isSystemCallEnd: true,
        },
      );

      this.logger.log(
        `Call end message sent: ${callerId} -> ${targetId}, status: ${content}`,
      );
    } catch (error) {
      this.logger.error(`Failed to send call end message: ${error}`);
    }
  }

  /**
   * Format duration (seconds -> hms string).
   */
  private formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}h${minutes}m${secs}s`;
    } else if (minutes > 0) {
      return `${minutes}m${secs}s`;
    }
    return `${secs}s`;
  }
}
