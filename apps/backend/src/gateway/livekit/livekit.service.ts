import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccessToken } from 'livekit-server-sdk';

@Injectable()
export class LiveKitService {
  private readonly logger = new Logger(LiveKitService.name);
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly livekitUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('LIVEKIT_API_KEY') ?? 'devkey';
    this.apiSecret = this.configService.get<string>('LIVEKIT_API_SECRET') ?? 'devsecret';
    this.livekitUrl = this.configService.get<string>('LIVEKIT_URL') ?? 'ws://localhost:7880';
  }

  /**
   * Generate a LiveKit access token for a user to join a specific room.
   */
  async generateToken(userId: string, sessionId: string, userName?: string): Promise<string> {
    const at = new AccessToken(this.apiKey, this.apiSecret, {
      identity: userId,
      name: userName ?? userId,
    });

    at.addGrant({
      roomJoin: true,
      room: sessionId,
      canPublish: true,
      canSubscribe: true,
    });

    const token = await at.toJwt();
    this.logger.log(`LiveKit token generated: user=${userId} room=${sessionId}`);
    return token;
  }

  /**
   * Get the LiveKit server URL that clients should connect to.
   */
  getServerUrl(): string {
    return this.livekitUrl;
  }
}
