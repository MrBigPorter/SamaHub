export interface IUserSession {
  id: string;
  userId: string;
  refreshToken: string;
  expiresAt: Date;
  createdAt: Date;
}

export class UserSession {
  readonly id: string;
  readonly userId: string;
  readonly refreshToken: string;
  readonly expiresAt: Date;
  readonly createdAt: Date;

  constructor(data: IUserSession) {
    this.id = data.id;
    this.userId = data.userId;
    this.refreshToken = data.refreshToken;
    this.expiresAt = data.expiresAt;
    this.createdAt = data.createdAt;
  }

  isExpired(): boolean {
    return this.expiresAt < new Date();
  }
}
