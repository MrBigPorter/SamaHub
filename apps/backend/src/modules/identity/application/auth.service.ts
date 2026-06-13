import { Injectable, UnauthorizedException, ConflictException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { EventBusService } from '../../../events/event-bus.service';
import { BaseDomainEvent } from '../../../events/domain-event.interface';

class UserRegisteredEvent extends BaseDomainEvent {
  eventName = 'user.registered';
  constructor(public aggregateId: string, public payload: { userId: string; phone: string }) {
    super();
  }
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly accessExpiresIn: string;
  private readonly refreshExpiresIn: string;

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private eventBus: EventBusService,
  ) {
    this.accessExpiresIn = this.configService.get('JWT_ACCESS_EXPIRES_IN', '15m');
    this.refreshExpiresIn = this.configService.get('JWT_REFRESH_EXPIRES_IN', '30d');
  }

  async register(phone: string, password: string, nickname: string) {
    // Check if phone already exists
    const existing = await this.prisma.user.findUnique({ where: { phone } });
    if (existing) {
      throw new ConflictException('Phone number already registered');
    }

    const phoneMd5 = crypto.createHash('md5').update(phone).digest('hex');
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await this.prisma.user.create({
      data: {
        phone,
        phoneMd5,
        nickname,
        passwordHash,
        status: 1,
      },
    });

    // Generate tokens
    const tokens = await this.generateTokens(user.id, user.phone);

    // Publish event
    await this.eventBus.publish(
      new UserRegisteredEvent(user.id, { userId: user.id, phone: user.phone }),
    );

    this.logger.log(`User registered: ${user.id} (${phone})`);

    return {
      user: this.sanitizeUser(user),
      ...tokens,
    };
  }

  async login(phone: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) {
      throw new UnauthorizedException('Invalid phone or password');
    }

    if (user.status === 0) {
      throw new UnauthorizedException('Account is disabled');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid phone or password');
    }

    // Update last login
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await this.generateTokens(user.id, user.phone);

    this.logger.log(`User logged in: ${user.id}`);

    return {
      user: this.sanitizeUser(user),
      ...tokens,
    };
  }

  async refreshToken(refreshToken: string) {
    const session = await this.prisma.userSession.findUnique({
      where: { refreshToken },
      include: { user: true },
    });

    if (!session || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // Delete old session (token rotation)
    await this.prisma.userSession.delete({ where: { id: session.id } });

    const tokens = await this.generateTokens(session.userId, session.user.phone);

    this.logger.log(`Token refreshed for user: ${session.userId}`);

    return {
      user: this.sanitizeUser(session.user),
      ...tokens,
    };
  }

  async logout(userId: string, refreshToken: string) {
    await this.prisma.userSession.deleteMany({
      where: { userId, refreshToken },
    });

    this.logger.log(`User logged out: ${userId}`);
    return true;
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.sanitizeUser(user);
  }

  async updateProfile(userId: string, data: { nickname?: string; avatar?: string }) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data,
    });
    return this.sanitizeUser(user);
  }

  private async generateTokens(userId: string, phone: string) {
    const accessToken = this.jwtService.sign(
      { sub: userId, phone },
      { expiresIn: this.accessExpiresIn } as any,
    );

    const refreshToken = crypto.randomUUID();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30); // 30 days

    // Store refresh token
    await this.prisma.userSession.create({
      data: {
        userId,
        refreshToken,
        expiresAt,
      },
    });

    return { accessToken, refreshToken };
  }

  private sanitizeUser(user: any) {
    const { passwordHash, ...rest } = user;
    return rest;
  }
}
