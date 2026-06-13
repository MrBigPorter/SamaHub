import DataLoader from 'dataloader';
import { PrismaService } from '../../common/prisma/prisma.service';

export function createConversationLoader(prisma: PrismaService) {
  return new DataLoader<string, any>(async (ids: readonly string[]) => {
    const conversations = await prisma.conversation.findMany({
      where: { id: { in: ids as string[] } },
      include: {
        members: {
          select: {
            userId: true,
            role: true,
            nickname: true,
            isMuted: true,
            lastReadSeqId: true,
          },
        },
      },
    });

    const convMap = new Map(conversations.map((c) => [c.id, c]));
    return ids.map((id) => convMap.get(id) ?? null);
  });
}
