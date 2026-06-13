import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { createUserLoader } from './user.loader';
import { createConversationLoader } from './conversation.loader';
import { createLastMessageLoader } from './last-message.loader';
import { createUnreadCountLoader } from './unread-count.loader';
import DataLoader from 'dataloader';

@Injectable()
export class DataLoaderService implements OnModuleDestroy {
  // Per-request DataLoader instances (created on demand)
  private userLoader?: DataLoader<string, any>;
  private conversationLoader?: DataLoader<string, any>;
  private lastMessageLoader?: DataLoader<string, any>;
  private unreadCountLoader?: DataLoader<{ conversationId: string; userId: string }, number>;

  constructor(private prisma: PrismaService) {}

  // Lazily create loaders (ensures per-request isolation)
  get user(): DataLoader<string, any> {
    if (!this.userLoader) {
      this.userLoader = createUserLoader(this.prisma);
    }
    return this.userLoader;
  }

  get conversation(): DataLoader<string, any> {
    if (!this.conversationLoader) {
      this.conversationLoader = createConversationLoader(this.prisma);
    }
    return this.conversationLoader;
  }

  get lastMessage(): DataLoader<string, any> {
    if (!this.lastMessageLoader) {
      this.lastMessageLoader = createLastMessageLoader(this.prisma);
    }
    return this.lastMessageLoader;
  }

  get unreadCount(): DataLoader<{ conversationId: string; userId: string }, number> {
    if (!this.unreadCountLoader) {
      this.unreadCountLoader = createUnreadCountLoader(this.prisma);
    }
    return this.unreadCountLoader;
  }

  // Clear all caches at the end of request lifecycle
  clearAll(): void {
    this.userLoader = undefined;
    this.conversationLoader = undefined;
    this.lastMessageLoader = undefined;
    this.unreadCountLoader = undefined;
  }

  onModuleDestroy(): void {
    this.clearAll();
  }
}
