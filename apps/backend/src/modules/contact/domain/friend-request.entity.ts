export enum FriendRequestStatusEnum {
  PENDING = 0,
  ACCEPTED = 1,
  REJECTED = 2,
}

export interface IFriendRequest {
  id: string;
  fromUserId: string;
  toUserId: string;
  reason: string | null;
  status: number;
  createdAt: Date;
  updatedAt: Date;
}

export class FriendRequest {
  readonly id: string;
  readonly fromUserId: string;
  readonly toUserId: string;
  readonly reason: string | null;
  status: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(data: IFriendRequest) {
    this.id = data.id;
    this.fromUserId = data.fromUserId;
    this.toUserId = data.toUserId;
    this.reason = data.reason;
    this.status = data.status;
    this.createdAt = data.createdAt;
    this.updatedAt = data.updatedAt;
  }

  isPending(): boolean {
    return this.status === FriendRequestStatusEnum.PENDING;
  }

  accept(): void {
    this.status = FriendRequestStatusEnum.ACCEPTED;
  }

  reject(): void {
    this.status = FriendRequestStatusEnum.REJECTED;
  }
}
