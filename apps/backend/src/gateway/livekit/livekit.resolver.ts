import { Args, Mutation, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { LiveKitService } from './livekit.service';
import {
  RequestLiveKitTokenInput,
  LiveKitTokenResponse,
} from './dto/livekit-token.dto';

@Resolver()
@UseGuards(JwtAuthGuard)
export class LiveKitResolver {
  constructor(private readonly liveKitService: LiveKitService) {}

  @Mutation(() => LiveKitTokenResponse)
  async requestLiveKitToken(
    @CurrentUser() user: { id: string; name?: string },
    @Args('input') input: RequestLiveKitTokenInput,
  ): Promise<LiveKitTokenResponse> {
    const roomName = input.roomName ?? input.sessionId;
    const token = await this.liveKitService.generateToken(
      user.id,
      roomName,
      user.name,
    );

    return {
      token,
      url: this.liveKitService.getServerUrl(),
      roomName,
    };
  }
}
