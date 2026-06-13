export enum ContactStatusEnum {
  ACTIVE = 1,
  BLOCKED = 2,
}

export interface IContact {
  id: string;
  userId: string;
  friendId: string;
  remark: string | null;
  status: number;
  createdAt: Date;
}

export class Contact {
  readonly id: string;
  readonly userId: string;
  readonly friendId: string;
  remark: string | null;
  status: number;
  readonly createdAt: Date;

  constructor(data: IContact) {
    this.id = data.id;
    this.userId = data.userId;
    this.friendId = data.friendId;
    this.remark = data.remark;
    this.status = data.status;
    this.createdAt = data.createdAt;
  }

  isBlocked(): boolean {
    return this.status === ContactStatusEnum.BLOCKED;
  }

  isActive(): boolean {
    return this.status === ContactStatusEnum.ACTIVE;
  }

  block(): void {
    this.status = ContactStatusEnum.BLOCKED;
  }

  unblock(): void {
    this.status = ContactStatusEnum.ACTIVE;
  }
}
