export enum MemberRole {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  MEMBER = 'MEMBER',
}

export interface IChatMember {
  id: string;
  conversationId: string;
  userId: string;
  role: string;
  mutedUntil: Date | null;
  inviterId: string | null;
  nickname: string | null;
  isPinned: boolean;
  isMuted: boolean;
  lastReadSeqId: number;
  clearedSeqId: number;
  createdAt: Date;
}

export class ChatMember {
  readonly id: string;
  readonly conversationId: string;
  readonly userId: string;
  role: string;
  readonly mutedUntil: Date | null;
  readonly inviterId: string | null;
  nickname: string | null;
  isPinned: boolean;
  isMuted: boolean;
  lastReadSeqId: number;
  clearedSeqId: number;
  readonly createdAt: Date;

  constructor(data: IChatMember) {
    this.id = data.id;
    this.conversationId = data.conversationId;
    this.userId = data.userId;
    this.role = data.role;
    this.mutedUntil = data.mutedUntil;
    this.inviterId = data.inviterId;
    this.nickname = data.nickname;
    this.isPinned = data.isPinned;
    this.isMuted = data.isMuted;
    this.lastReadSeqId = data.lastReadSeqId;
    this.clearedSeqId = data.clearedSeqId;
    this.createdAt = data.createdAt;
  }

  isOwner(): boolean {
    return this.role === MemberRole.OWNER;
  }

  isAdmin(): boolean {
    return this.role === MemberRole.ADMIN || this.role === MemberRole.OWNER;
  }

  isMutedNow(): boolean {
    if (!this.mutedUntil) return this.isMuted;
    return this.mutedUntil > new Date();
  }
}
