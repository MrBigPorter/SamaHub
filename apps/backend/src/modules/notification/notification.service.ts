import {
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import * as admin from 'firebase-admin';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SocketStateService } from '../../gateway/socketio/socket-state.service';
import { BaseDomainEvent } from '../../events/domain-event.interface';

@Injectable()
export class NotificationService implements OnModuleInit {
  private readonly logger = new Logger(NotificationService.name);
  private fcmApp: admin.app.App | null = null;
  private initialized = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly socketState: SocketStateService,
  ) {}

  onModuleInit(): void {
    this.initializeFirebase();
  }

  private initializeFirebase(): void {
    const projectId = this.configService.get<string>('FCM_PROJECT_ID');
    const privateKey = this.configService.get<string>('FCM_PRIVATE_KEY');
    const clientEmail = this.configService.get<string>('FCM_CLIENT_EMAIL');

    if (!projectId || !privateKey || !clientEmail) {
      this.logger.warn(
        'FCM credentials not fully configured — push notifications disabled',
      );
      return;
    }

    try {
      this.fcmApp = admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          privateKey: privateKey.replace(/\\n/g, '\n'),
          clientEmail,
        }),
      });
      this.initialized = true;
      this.logger.log('Firebase Admin SDK initialized successfully');
    } catch (error) {
      this.logger.error(
        `Failed to initialize Firebase Admin SDK: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Register a push token for the authenticated user.
   */
  async registerPushToken(
    userId: string,
    pushToken: string,
    platform: string,
  ): Promise<boolean> {
    // Upsert: same userId + pushToken combination updates platform
    await this.prisma.userDevice.upsert({
      where: {
        userId_pushToken: { userId, pushToken },
      },
      update: { platform },
      create: { userId, pushToken, platform },
    });

    this.logger.debug(`Push token registered for user ${userId} (${platform})`);
    return true;
  }

  /**
   * Remove a push token (e.g. when user logs out or token expires).
   */
  async unregisterPushToken(userId: string, pushToken: string): Promise<boolean> {
    await this.prisma.userDevice.deleteMany({
      where: { userId, pushToken },
    });
    return true;
  }

  /**
   * Event-driven push: listen to message.sent → push to offline conversation members.
   */
  @OnEvent('message.sent')
  async handleMessageSent(event: BaseDomainEvent): Promise<void> {
    if (!this.initialized || !this.fcmApp) {
      return; // FCM not configured, skip
    }

    const payload = event.payload as {
      messageId: string;
      conversationId: string;
      senderId: string;
      type: number;
      content: string;
      seqId: number;
    };

    try {
      // Get all members of the conversation
      const members = await this.prisma.chatMember.findMany({
        where: {
          conversationId: payload.conversationId,
          userId: { not: payload.senderId }, // exclude sender
          isMuted: false,                    // exclude muted users
        },
        include: {
          user: {
            select: { nickname: true },
          },
        },
      });

      if (members.length === 0) return;

      // For each member, check if offline → send push
      for (const member of members) {
        // Check online status via Socket.IO
        const isOnline = await this.isUserOnline(member.userId);

        if (isOnline) {
          // User is online — socket will deliver, skip push
          continue;
        }

        // Get push tokens for this offline user
        const devices = await this.prisma.userDevice.findMany({
          where: { userId: member.userId },
        });

        if (devices.length === 0) continue;

        // Build push payload
        const senderName = member.user.nickname || 'Someone';
        const body =
          payload.type === 0
            ? payload.content
            : this.getTypeLabel(payload.type);

        // Send to all registered devices for this user
        const tokens = devices.map((d) => d.pushToken);
        await this.sendPushNotification(tokens, {
          title: senderName,
          body,
          data: {
            conversationId: payload.conversationId,
            messageId: payload.messageId,
            senderId: payload.senderId,
            type: String(payload.type),
            seqId: String(payload.seqId),
          },
        });
      }
    } catch (error) {
      this.logger.error(
        `Failed to process push for message ${payload.messageId}: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Send a pure-data wake-up push for incoming/ending calls (WebRTC).
   * Contains NO notification field — only data payload,
   * so the Flutter app can handle call UI directly.
   */
  async sendCallWakeUpPush(
    targetUserId: string,
    callData: {
      /** 'call_invite' | 'call_end', must pass through; never hardcode to 'call_invite' */
      type?: string;
      sessionId?: string;
      senderId?: string;
      mediaType?: string;
      /** Display name for CallKit incoming call screen */
      senderName?: string;
      senderAvatar?: string;
      /** Optional, for Flutter to send call_end with conversationId when rejecting */
      conversationId?: string;
    },
  ): Promise<void> {
    if (!this.initialized || !this.fcmApp) return;

    // 1. Find all device tokens for the target user
    const devices = await this.prisma.userDevice.findMany({
      where: { userId: targetUserId },
    });

    if (devices.length === 0) return;
    const tokens = devices.map((d) => d.pushToken);

    // 2. Lookup sender info for CallKit display
    let senderName = callData.senderName || '';
    let senderAvatar = callData.senderAvatar || '';
    if (callData.senderId && (!senderName || !senderAvatar)) {
      try {
        const sender = await this.prisma.user.findUnique({
          where: { id: callData.senderId },
          select: { nickname: true, avatar: true },
        });
        senderName = sender?.nickname || '';
        senderAvatar = sender?.avatar || '';
      } catch {
        // lookup failure should not block push
      }
    }

    // 3. Build pure-data FCM payload (no notification field!)
    try {
      const result = await admin.messaging(this.fcmApp).sendEachForMulticast({
        tokens,
        // CRITICAL: Only data field — no notification field!
        // A notification field would make FCM show a system notification,
        // which interferes with the Flutter call UI.
        data: {
          type: String(callData.type || 'call_invite'),
          sessionId: callData.sessionId || '',
          senderId: callData.senderId || '',
          mediaType: callData.mediaType || '',
          senderName,
          senderAvatar,
          conversationId: callData.conversationId || '',
          timestamp: String(Date.now()),
        },
        // Android: must be high priority to bypass Doze mode
        android: {
          priority: 'high',
        },
        // iOS: must be background push with contentAvailable
        apns: {
          headers: {
            'apns-priority': '10',
            'apns-push-type': 'background',
          },
          payload: {
            aps: {
              contentAvailable: true,
            },
          },
        },
      });

      this.logger.log(
        `[Call WakeUp] Sent to ${targetUserId}: ${result.successCount} success, ${result.failureCount} failed`,
      );

      // Clean up invalid tokens
      if (result.failureCount > 0) {
        const invalidTokens: string[] = [];
        result.responses.forEach((resp, idx) => {
          if (
            !resp.success &&
            resp.error &&
            (resp.error.code === 'messaging/invalid-registration-token' ||
              resp.error.code === 'messaging/registration-token-not-registered')
          ) {
            invalidTokens.push(tokens[idx]);
          }
        });

        if (invalidTokens.length > 0) {
          await this.prisma.userDevice.deleteMany({
            where: { pushToken: { in: invalidTokens } },
          });
          this.logger.warn(
            `[Call WakeUp] Cleaned up ${invalidTokens.length} invalid tokens`,
          );
        }
      }
    } catch (error) {
      this.logger.error(
        `[Call WakeUp Error] ${(error as Error).message}`,
      );
    }
  }

  private async isUserOnline(userId: string): Promise<boolean> {
    try {
      const sockets = await this.socketState.server
        .in(`user:${userId}`)
        .fetchSockets();
      return sockets.length > 0;
    } catch {
      return false;
    }
  }

  private async sendPushNotification(
    tokens: string[],
    message: {
      title: string;
      body: string;
      data: Record<string, string>;
    },
  ): Promise<void> {
    if (!this.fcmApp) return;

    try {
      const result = await admin.messaging(this.fcmApp).sendEachForMulticast({
        tokens,
        notification: {
          title: message.title,
          body: message.body,
        },
        data: message.data,
        android: {
          priority: 'high',
          notification: {
            channelId: 'chat_messages',
            priority: 'high',
          },
        },
        apns: {
          payload: {
            aps: {
              sound: 'default',
              badge: 1,
              contentAvailable: true,
            },
          },
        },
      });

      // Log and clean up invalid tokens
      if (result.failureCount > 0) {
        const invalidTokens: string[] = [];
        result.responses.forEach((resp, idx) => {
          if (
            !resp.success &&
            resp.error &&
            (resp.error.code === 'messaging/invalid-registration-token' ||
              resp.error.code === 'messaging/registration-token-not-registered')
          ) {
            invalidTokens.push(tokens[idx]);
          }
        });

        if (invalidTokens.length > 0) {
          // Clean up invalid tokens (silent)
          await this.prisma.userDevice.deleteMany({
            where: { pushToken: { in: invalidTokens } },
          });
          this.logger.warn(
            `Cleaned up ${invalidTokens.length} invalid push tokens`,
          );
        }
      }
    } catch (error) {
      this.logger.error(
        `Failed to send push notification: ${(error as Error).message}`,
      );
    }
  }

  private getTypeLabel(type: number): string {
    const labels: Record<number, string> = {
      0: 'Text',
      1: '[Image]',
      2: '[Audio]',
      3: '[Video]',
      99: '[System Message]',
    };
    return labels[type] || '[Unknown]';
  }
}
