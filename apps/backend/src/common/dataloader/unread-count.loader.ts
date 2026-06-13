import DataLoader from 'dataloader';
import { PrismaService } from '../../common/prisma/prisma.service';

export function createUnreadCountLoader(prisma: PrismaService) {
  return new DataLoader<{ conversationId: string; userId: string }, number>(async (keys: readonly { conversationId: string; userId: string }[]) => {
    // Group by userId for efficiency
    const userIds = [...new Set(keys.map((k) => k.userId))];
    const conversationIds = [...new Set(keys.map((k) => k.conversationId))];

    const members = await prisma.chatMember.findMany({
      where: {
        conversationId: { in: conversationIds },
        userId: { in: userIds },
      },
      select: {
        conversationId: true,
        userId: true,
        lastReadSeqId: true,
        clearedSeqId: true,
      },
    });

    const memberMap = new Map(
      members.map((m) => [`${m.conversationId}:${m.userId}`, m]),
    );

    // Get current lastMsgSeqId for each conversation
    const conversations = await prisma.conversation.findMany({
      where: { id: { in: conversationIds } },
      select: { id: true, lastMsgSeqId: true },
    });

    const convSeqMap = new Map(conversations.map((c) => [c.id, c.lastMsgSeqId]));

    return keys.map((key) => {
      const member = memberMap.get(`${key.conversationId}:${key.userId}`);
      const lastSeq = convSeqMap.get(key.conversationId) ?? 0;

      if (!member) return 0;

      const readSeq = Math.max(member.lastReadSeqId, member.clearedSeqId);
      return Math.max(0, lastSeq - readSeq);
    });
  });
}
