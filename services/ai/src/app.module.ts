import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    EventEmitterModule.forRoot({
      wildcard: true,
      delimiter: '.',
      maxListeners: 20,
    }),
    // LLMGatewayModule,     // P0.10b
    // SmartReplyModule,     // P0.10b
    // ChatPolishModule,     // P0.10b
    // ContentFilterModule,  // P0.10b
  ],
})
export class AppModule {}
