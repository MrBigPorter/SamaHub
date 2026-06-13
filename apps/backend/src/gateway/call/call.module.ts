import { Module } from '@nestjs/common';
import { CallGateway } from './call.gateway';
import { RedisService } from '../../common/redis/redis.service';
import { MessageService } from '../../modules/chat/application/message.service';
import { ConversationService } from '../../modules/chat/application/conversation.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';

@Module({
  providers: [
    CallGateway,
    RedisService,
    MessageService,
    ConversationService,
    PrismaService,
    EventBusService,
  ],
  exports: [CallGateway],
})
export class CallModule {}
