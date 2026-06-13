import { PrismaClient, ConversationType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding SamaHub database...');

  // ─── Clean existing data ───
  await prisma.conversationPin.deleteMany();
  await prisma.friendRequest.deleteMany();
  await prisma.friend.deleteMany();
  await prisma.chatMember.deleteMany();
  await prisma.chatMessage.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.userSession.deleteMany();
  await prisma.user.deleteMany();

  // ─── Users ───
  const passwordHash = await bcrypt.hash('password123', 10);

  const alice = await prisma.user.create({
    data: {
      id: 'user_alice_001',
      phone: '639123456001',
      phoneMd5: 'md5_alice_001',
      nickname: 'Alice',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Alice',
      passwordHash,
      status: 1,
    },
  });

  const bob = await prisma.user.create({
    data: {
      id: 'user_bob_002',
      phone: '639123456002',
      phoneMd5: 'md5_bob_002',
      nickname: 'Bob',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bob',
      passwordHash,
      status: 1,
    },
  });

  const charlie = await prisma.user.create({
    data: {
      id: 'user_charlie_003',
      phone: '639123456003',
      phoneMd5: 'md5_charlie_003',
      nickname: 'Charlie',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Charlie',
      passwordHash,
      status: 1,
    },
  });

  console.log(`  ✓ Created ${3} users`);

  // ─── Friends ───
  await prisma.friend.createMany({
    data: [
      { userId: alice.id, friendId: bob.id, status: 1 },
      { userId: bob.id, friendId: alice.id, status: 1 },
      { userId: alice.id, friendId: charlie.id, status: 1 },
      { userId: charlie.id, friendId: alice.id, status: 1 },
    ],
  });

  console.log(`  ✓ Created friends`);

  // ─── Conversations ───
  const directConv = await prisma.conversation.create({
    data: {
      id: 'conv_direct_ab',
      type: ConversationType.DIRECT,
      name: 'Alice & Bob',
      status: 1,
    },
  });

  const groupConv = await prisma.conversation.create({
    data: {
      id: 'conv_group_abc',
      type: ConversationType.GROUP,
      name: 'Group Chat',
      ownerId: alice.id,
      status: 1,
      announcement: 'Welcome to the group!',
    },
  });

  console.log(`  ✓ Created ${2} conversations`);

  // ─── Chat Members ───
  await prisma.chatMember.createMany({
    data: [
      { conversationId: directConv.id, userId: alice.id, role: 'MEMBER' },
      { conversationId: directConv.id, userId: bob.id, role: 'MEMBER' },
      { conversationId: groupConv.id, userId: alice.id, role: 'OWNER' },
      { conversationId: groupConv.id, userId: bob.id, role: 'ADMIN' },
      { conversationId: groupConv.id, userId: charlie.id, role: 'MEMBER' },
    ],
  });

  console.log(`  ✓ Created chat members`);

  // ─── Messages ───
  const msg1 = await prisma.chatMessage.create({
    data: {
      conversationId: directConv.id,
      senderId: alice.id,
      type: 0,
      content: 'Hey Bob! How are you?',
      seqId: 1,
      clientTempId: 'tmp-msg-001',
    },
  });

  const msg2 = await prisma.chatMessage.create({
    data: {
      conversationId: directConv.id,
      senderId: bob.id,
      type: 0,
      content: 'Hi Alice! I\'m doing great, thanks!',
      seqId: 2,
      clientTempId: 'tmp-msg-002',
    },
  });

  // Update conversation last message snapshot
  await prisma.conversation.update({
    where: { id: directConv.id },
    data: {
      lastMsgContent: msg2.content,
      lastMsgType: 0,
      lastMsgTime: msg2.createdAt,
      lastMsgSeqId: 2,
      lastMsgSenderId: bob.id,
    },
  });

  const msg3 = await prisma.chatMessage.create({
    data: {
      conversationId: groupConv.id,
      senderId: alice.id,
      type: 0,
      content: 'Hello everyone! Welcome to the group 🎉',
      seqId: 1,
      clientTempId: 'tmp-msg-003',
    },
  });

  await prisma.conversation.update({
    where: { id: groupConv.id },
    data: {
      lastMsgContent: msg3.content,
      lastMsgType: 0,
      lastMsgTime: msg3.createdAt,
      lastMsgSeqId: 1,
      lastMsgSenderId: alice.id,
    },
  });

  console.log(`  ✓ Created ${3} messages`);

  console.log('\n✅ Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
