export enum GroupJoinType {
  FREE = 'FREE',
  APPROVAL = 'APPROVAL',
  INVITE_ONLY = 'INVITE_ONLY',
}

export enum GroupStatus {
  ACTIVE = 1,
  DISBANDED = 2,
}

export interface IGroup {
  id: string;
  name: string | null;
  avatar: string | null;
  ownerId: string | null;
  status: number;
  isMuteAll: boolean;
  joinNeedApproval: boolean;
  announcement: string | null;
  announcementAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class Group {
  readonly id: string;
  name: string | null;
  avatar: string | null;
  readonly ownerId: string | null;
  status: number;
  isMuteAll: boolean;
  joinNeedApproval: boolean;
  announcement: string | null;
  announcementAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(data: IGroup) {
    this.id = data.id;
    this.name = data.name;
    this.avatar = data.avatar;
    this.ownerId = data.ownerId;
    this.status = data.status;
    this.isMuteAll = data.isMuteAll;
    this.joinNeedApproval = data.joinNeedApproval;
    this.announcement = data.announcement;
    this.announcementAt = data.announcementAt;
    this.createdAt = data.createdAt;
    this.updatedAt = data.updatedAt;
  }

  isOwner(userId: string): boolean {
    return this.ownerId === userId;
  }

  isActive(): boolean {
    return this.status === GroupStatus.ACTIVE;
  }
}
