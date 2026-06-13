import { Module } from '@nestjs/common';
import { LiveKitService } from './livekit.service';
import { LiveKitResolver } from './livekit.resolver';

@Module({
  providers: [LiveKitService, LiveKitResolver],
  exports: [LiveKitService],
})
export class LiveKitModule {}
