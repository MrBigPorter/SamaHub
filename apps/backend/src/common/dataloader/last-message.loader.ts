import DataLoader from 'dataloader';
import { PrismaService } from '../../common/prisma/prisma.service';

export function createLastMessageLoader(prisma: PrismaService) {
  return new DataLoader<string, any>(async (conversationIds: readonly string[]) => {
    // Get the latest message for each conversation using the lastMsgSeqId snapshot
    const conversations = await prisma.conversation.findMany({
      where: { id: { in: conversationIds as string[] } },
      select: {
        id: true,
        lastMsgContent: true,
        lastMsgType: true,
        lastMsgTime: true,
        lastMsgSeqId: true,
        lastMsgSenderId: true,
      },
    });

    const msgMap = new Map(
      conversations.map((c) => [
        c.id,
        c.lastMsgSeqId > 0
          ? {
              content: c.lastMsgContent,
              type: c.lastMsgType,
              createdAt: c.lastMsgTime,
              seqId: c.lastMsgSeqId,
              senderId: c.lastMsgSenderId,
            }
          : null,
      ]),
    );

    return conversationIds.map((id) => msgMap.get(id) ?? null);
  });
}
