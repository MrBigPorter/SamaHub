import DataLoader from 'dataloader';
import { PrismaService } from '../../common/prisma/prisma.service';

export function createUserLoader(prisma: PrismaService) {
  return new DataLoader<string, any>(async (ids: readonly string[]) => {
    const users = await prisma.user.findMany({
      where: { id: { in: ids as string[] } },
      select: { id: true, nickname: true, avatar: true, phone: true, status: true },
    });

    const userMap = new Map(users.map((u) => [u.id, u]));
    return ids.map((id) => userMap.get(id) ?? null);
  });
}
