import { Module } from '@nestjs/common';
import { ConversationService } from './application/conversation.service';
import { MessageService } from './application/message.service';
import { ChatResolver } from './application/chat.resolver';
import { BusinessChatService } from './application/business-chat.service';

@Module({
  providers: [
    ConversationService,
    MessageService,
    ChatResolver,
    BusinessChatService,
  ],
  exports: [ConversationService, MessageService, BusinessChatService],
})
export class ChatModule {}
