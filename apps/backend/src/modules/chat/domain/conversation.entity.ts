export enum ConversationStatus {
  NORMAL = 1,
  ARCHIVED = 2,
  MUTED = 3,
}

export interface IConversation {
  id: string;
  type: string;
  businessId: string | null;
  name: string | null;
  avatar: string | null;
  ownerId: string | null;
  status: number;
  isMuteAll: boolean;
  joinNeedApproval: boolean;
  announcement: string | null;
  announcementAt: Date | null;
  lastMsgContent: string | null;
  lastMsgType: number | null;
  lastMsgTime: Date | null;
  lastMsgSeqId: number;
  lastMsgSenderId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export class Conversation {
  readonly id: string;
  readonly type: string;
  readonly businessId: string | null;
  name: string | null;
  avatar: string | null;
  readonly ownerId: string | null;
  status: number;
  isMuteAll: boolean;
  joinNeedApproval: boolean;
  announcement: string | null;
  announcementAt: Date | null;
  lastMsgContent: string | null;
  lastMsgType: number | null;
  lastMsgTime: Date | null;
  lastMsgSeqId: number;
  lastMsgSenderId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(data: IConversation) {
    this.id = data.id;
    this.type = data.type;
    this.businessId = data.businessId;
    this.name = data.name;
    this.avatar = data.avatar;
    this.ownerId = data.ownerId;
    this.status = data.status;
    this.isMuteAll = data.isMuteAll;
    this.joinNeedApproval = data.joinNeedApproval;
    this.announcement = data.announcement;
    this.announcementAt = data.announcementAt;
    this.lastMsgContent = data.lastMsgContent;
    this.lastMsgType = data.lastMsgType;
    this.lastMsgTime = data.lastMsgTime;
    this.lastMsgSeqId = data.lastMsgSeqId;
    this.lastMsgSenderId = data.lastMsgSenderId;
    this.createdAt = data.createdAt;
    this.updatedAt = data.updatedAt;
  }

  isDirect(): boolean {
    return this.type === 'DIRECT';
  }

  isGroup(): boolean {
    return this.type === 'GROUP';
  }

  isActive(): boolean {
    return this.status === ConversationStatus.NORMAL;
  }
}
