import { Module } from '@nestjs/common';
import { NotificationService } from './notification.service';
import { NotificationResolver } from './notification.resolver';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SocketStateService } from '../../gateway/socketio/socket-state.service';

@Module({
  providers: [NotificationService, NotificationResolver, PrismaService, SocketStateService],
  exports: [NotificationService],
})
export class NotificationModule {}
