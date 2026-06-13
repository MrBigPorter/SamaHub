import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { ConversationService } from './conversation.service';
import { MessageService } from './message.service';
import { BusinessChatService } from './business-chat.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Conversation, Message, MessagesResult, BusinessChatResult } from './chat.dto';

@Resolver()
export class ChatResolver {
  constructor(
    private conversationService: ConversationService,
    private messageService: MessageService,
    private businessChatService: BusinessChatService,
  ) {}

  // ─── Conversation Queries ───

  @Query(() => [Conversation], { name: 'conversations' })
  async listConversations(
    @CurrentUser() user: any,
    @Args('page', { nullable: true, defaultValue: 1 }) page: number,
    @Args('pageSize', { nullable: true, defaultValue: 200 }) pageSize: number,
  ) {
    return this.conversationService.listConversations(user.id, page, pageSize);
  }

  @Query(() => Conversation, { name: 'conversation' })
  async getConversation(
    @CurrentUser() user: any,
    @Args('id') id: string,
  ) {
    return this.conversationService.getConversation(id, user.id);
  }

  @Query(() => MessagesResult, { name: 'messages' })
  async getMessages(
    @CurrentUser() user: any,
    @Args('conversationId') conversationId: string,
    @Args('cursor', { nullable: true }) cursor: string,
    @Args('limit', { nullable: true, defaultValue: 50 }) limit: number,
  ) {
    return this.messageService.getMessages(conversationId, user.id, cursor, limit);
  }

  // ─── Conversation Mutations ───

  @Mutation(() => Conversation, { name: 'createDirectChat' })
  async createDirectChat(
    @CurrentUser() user: any,
    @Args('userId') targetUserId: string,
  ) {
    return this.conversationService.createDirectChat(user.id, targetUserId);
  }

  @Mutation(() => Boolean, { name: 'markAsRead' })
  async markAsRead(
    @CurrentUser() user: any,
    @Args('conversationId') conversationId: string,
    @Args('lastReadSeqId') lastReadSeqId: number,
  ) {
    return this.conversationService.markAsRead(user.id, conversationId, lastReadSeqId);
  }

  @Mutation(() => Boolean, { name: 'clearHistory' })
  async clearHistory(
    @CurrentUser() user: any,
    @Args('conversationId') conversationId: string,
  ) {
    return this.conversationService.clearHistory(user.id, conversationId);
  }

  // ─── P2.4: muteConversation ───

  @Mutation(() => Conversation, { name: 'muteConversation' })
  async muteConversation(
    @CurrentUser() user: any,
    @Args('conversationId') conversationId: string,
    @Args('isMuted') isMuted: boolean,
  ) {
    return this.conversationService.muteConversation(user.id, conversationId, isMuted);
  }

  // ─── Message Mutations ───

  @Mutation(() => Message, { name: 'sendMessage' })
  async sendMessage(
    @CurrentUser() user: any,
    @Args('conversationId') conversationId: string,
    @Args('type') type: number,
    @Args('content') content: string,
    @Args('meta', { nullable: true }) meta?: string,
    @Args('clientTempId', { nullable: true }) clientTempId?: string,
  ) {
    return this.messageService.sendMessage(
      user.id,
      conversationId,
      type,
      content,
      meta ? JSON.parse(meta) : undefined,
      clientTempId,
    );
  }

  @Mutation(() => Message, { name: 'recallMessage' })
  async recallMessage(
    @CurrentUser() user: any,
    @Args('messageId') messageId: string,
  ) {
    return this.messageService.recallMessage(user.id, messageId);
  }

  @Mutation(() => Message, { name: 'deleteMessage' })
  async deleteMessage(
    @CurrentUser() user: any,
    @Args('messageId') messageId: string,
  ) {
    return this.messageService.deleteMessage(user.id, messageId);
  }

  @Mutation(() => Message, { name: 'forwardMessage' })
  async forwardMessage(
    @CurrentUser() user: any,
    @Args('messageId') messageId: string,
    @Args('targetConversationId') targetConversationId: string,
  ) {
    return this.messageService.forwardMessage(user.id, messageId, targetConversationId);
  }

  // ─── P7.3: Business/Support Chat ───

  @Mutation(() => BusinessChatResult, { name: 'joinBusinessChat' })
  async joinBusinessChat(
    @CurrentUser() user: any,
    @Args('businessId') businessId: string,
    @Args('type', { nullable: true, defaultValue: 'SUPPORT' }) type: 'SUPPORT' | 'BUSINESS',
  ) {
    return this.businessChatService.joinBusinessChat(user.id, businessId, type);
  }
}
