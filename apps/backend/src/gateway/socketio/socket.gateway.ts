import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { SocketAuthGuard } from './socket-auth.guard';
import { SocketStateService } from './socket-state.service';
import { SocketEvents } from '@samahub/shared';
import { PrismaService } from '../../common/prisma/prisma.service';

interface AuthenticatedSocket extends Socket {
  data: {
    user: {
      id: string;
      phone: string;
      nickname: string;
    };
  };
}

@WebSocketGateway({
  cors: {
    origin: '*',
    credentials: true,
  },
  namespace: '/',
})
export class SocketGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(SocketGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly socketAuthGuard: SocketAuthGuard,
    private readonly socketState: SocketStateService,
    private readonly prisma: PrismaService,
  ) {}

  afterInit(server: Server): void {
    this.socketState.setServer(server);
    this.logger.debug('Socket.IO server initialized and registered with SocketStateService');
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      // Authenticate using JWT
      const ctx = {
        switchToWs: () => ({
          getClient: () => client,
        }),
      } as any;

      if (!this.socketAuthGuard.canActivate(ctx)) {
        client.disconnect();
        return;
      }

      const authClient = client as AuthenticatedSocket;
      const userId = authClient.data.user.id;

      // Join user's personal room for targeted notifications
      await client.join(`user:${userId}`);
      this.logger.debug(`User ${userId} connected via socket`);

      // Join all conversation rooms the user is a member of
      const memberships = await this.prisma.chatMember.findMany({
        where: { userId },
        select: { conversationId: true },
      });

      for (const membership of memberships) {
        await client.join(`conversation:${membership.conversationId}`);
      }

      this.logger.debug(
        `User ${userId} joined ${memberships.length} conversation rooms`,
      );
    } catch (error) {
      this.logger.warn(`Socket connection rejected: ${(error as Error).message}`);
      client.disconnect();
    }
  }

  async handleDisconnect(client: Socket): Promise<void> {
    const authClient = client as AuthenticatedSocket;
    if (authClient.data?.user) {
      this.logger.debug(`User ${authClient.data.user.id} disconnected`);
    }
  }

  /**
   * Forward typing events to the conversation room (excluding sender)
   */
  @SubscribeMessage('typing:start')
  async handleTypingStart(
    client: AuthenticatedSocket,
    payload: { conversationId: string },
  ): Promise<void> {
    const userId = client.data.user.id;
    client.to(`conversation:${payload.conversationId}`).emit(SocketEvents.TYPING_START, {
      conversationId: payload.conversationId,
      userId,
    });
  }

  @SubscribeMessage('typing:stop')
  async handleTypingStop(
    client: AuthenticatedSocket,
    payload: { conversationId: string },
  ): Promise<void> {
    const userId = client.data.user.id;
    client.to(`conversation:${payload.conversationId}`).emit(SocketEvents.TYPING_STOP, {
      conversationId: payload.conversationId,
      userId,
    });
  }

  // ─── P6.3: Join / Leave Chat Rooms ───

  /**
   * Client explicitly joins a conversation room (e.g., after being added to a new chat)
   */
  @SubscribeMessage('chat:join')
  async handleJoinChat(
    client: AuthenticatedSocket,
    payload: { conversationId: string },
  ): Promise<void> {
    const userId = client.data.user.id;
    await client.join(`conversation:${payload.conversationId}`);
    this.logger.debug(`User ${userId} joined conversation room: ${payload.conversationId}`);
  }

  /**
   * Client explicitly leaves a conversation room (e.g., after leaving a group)
   */
  @SubscribeMessage('chat:leave')
  async handleLeaveChat(
    client: AuthenticatedSocket,
    payload: { conversationId: string },
  ): Promise<void> {
    const userId = client.data.user.id;
    await client.leave(`conversation:${payload.conversationId}`);
    this.logger.debug(`User ${userId} left conversation room: ${payload.conversationId}`);
  }
}
