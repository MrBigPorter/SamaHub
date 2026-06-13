export enum GroupMemberRole {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  MEMBER = 'MEMBER',
}

export interface IGroupMember {
  id: string;
  conversationId: string;
  userId: string;
  role: string;
  mutedUntil: Date | null;
  inviterId: string | null;
  nickname: string | null;
  isMuted: boolean;
  createdAt: Date;
}

export class GroupMember {
  readonly id: string;
  readonly conversationId: string;
  readonly userId: string;
  role: string;
  readonly mutedUntil: Date | null;
  readonly inviterId: string | null;
  nickname: string | null;
  isMuted: boolean;
  readonly createdAt: Date;

  constructor(data: IGroupMember) {
    this.id = data.id;
    this.conversationId = data.conversationId;
    this.userId = data.userId;
    this.role = data.role;
    this.mutedUntil = data.mutedUntil;
    this.inviterId = data.inviterId;
    this.nickname = data.nickname;
    this.isMuted = data.isMuted;
    this.createdAt = data.createdAt;
  }

  isOwner(): boolean {
    return this.role === GroupMemberRole.OWNER;
  }

  isAdminOrOwner(): boolean {
    return this.role === GroupMemberRole.OWNER || this.role === GroupMemberRole.ADMIN;
  }
}
