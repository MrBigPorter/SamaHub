export enum MessageTypeEnum {
  TEXT = 0,
  IMAGE = 1,
  AUDIO = 2,
  VIDEO = 3,
  SYSTEM = 99,
}

export interface IMessage {
  id: string;
  conversationId: string;
  senderId: string | null;
  type: number;
  content: string;
  meta: any;
  seqId: number;
  clientTempId: string | null;
  isRecalled: boolean;
  createdAt: Date;
}

export class Message {
  readonly id: string;
  readonly conversationId: string;
  readonly senderId: string | null;
  type: number;
  content: string;
  meta: any;
  readonly seqId: number;
  readonly clientTempId: string | null;
  isRecalled: boolean;
  readonly createdAt: Date;

  constructor(data: IMessage) {
    this.id = data.id;
    this.conversationId = data.conversationId;
    this.senderId = data.senderId;
    this.type = data.type;
    this.content = data.content;
    this.meta = data.meta;
    this.seqId = data.seqId;
    this.clientTempId = data.clientTempId;
    this.isRecalled = data.isRecalled;
    this.createdAt = data.createdAt;
  }

  recall(): void {
    this.isRecalled = true;
  }

  isSystemMessage(): boolean {
    return this.type === MessageTypeEnum.SYSTEM;
  }
}
