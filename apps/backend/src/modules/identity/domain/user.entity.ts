export enum UserStatus {
  DISABLED = 0,
  ACTIVE = 1,
}

export interface IUser {
  id: string;
  phone: string;
  phoneMd5: string;
  nickname: string;
  avatar: string | null;
  passwordHash: string;
  status: number;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class User {
  readonly id: string;
  readonly phone: string;
  readonly phoneMd5: string;
  nickname: string;
  avatar: string | null;
  readonly passwordHash: string;
  status: number;
  lastLoginAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(data: IUser) {
    this.id = data.id;
    this.phone = data.phone;
    this.phoneMd5 = data.phoneMd5;
    this.nickname = data.nickname;
    this.avatar = data.avatar;
    this.passwordHash = data.passwordHash;
    this.status = data.status;
    this.lastLoginAt = data.lastLoginAt;
    this.createdAt = data.createdAt;
    this.updatedAt = data.updatedAt;
  }

  isActive(): boolean {
    return this.status === UserStatus.ACTIVE;
  }

  toSafeObject() {
    return {
      id: this.id,
      phone: this.phone,
      nickname: this.nickname,
      avatar: this.avatar,
      status: this.status,
      lastLoginAt: this.lastLoginAt,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
