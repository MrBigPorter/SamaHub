import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';

@Injectable()
export class SocketAuthGuard implements CanActivate {
  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const client: Socket = context.switchToWs().getClient();
    const token =
      client.handshake.auth?.token ||
      client.handshake.query?.token as string;

    if (!token) {
      throw new WsException('Missing authentication token');
    }

    try {
      const secret = this.configService.get<string>('JWT_SECRET', 'samahub-dev-secret');
      const payload = this.jwtService.verify(token, { secret });
      // Attach user to socket data for downstream use
      client.data.user = {
        id: payload.sub,
        phone: payload.phone,
        nickname: payload.nickname,
      };
      return true;
    } catch {
      throw new WsException('Invalid or expired token');
    }
  }
}
