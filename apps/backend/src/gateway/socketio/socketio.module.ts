import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { SocketGateway } from './socket.gateway';
import { SocketAuthGuard } from './socket-auth.guard';
import { SocketStateService } from './socket-state.service';
import { EventHandlerRegistry } from '../../events/event-handler.registry';
import { PrismaService } from '../../common/prisma/prisma.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET', 'samahub-dev-secret'),
        signOptions: { expiresIn: '7d' as any },
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [
    SocketGateway,
    SocketAuthGuard,
    SocketStateService,
    EventHandlerRegistry,
    PrismaService,
  ],
  exports: [SocketGateway, EventHandlerRegistry, SocketStateService],
})
export class SocketIOModule {}
