import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { QueueService } from './queue.service';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.get<string>('REDIS_HOST', 'localhost'),
          port: configService.get<number>('REDIS_PORT', 6379),
          password: configService.get<string>('REDIS_PASSWORD') ?? undefined,
        },
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
          removeOnComplete: {
            age: 60 * 60 * 24, // 24 hours
            count: 100,
          },
          removeOnFail: {
            age: 60 * 60 * 24 * 7, // 7 days
          },
        },
      }),
      inject: [ConfigService],
    }),

    // Register named queues
    BullModule.registerQueue(
      { name: 'blog-ai' },
      { name: 'avatar' },
      { name: 'group_settlement' },
    ),
  ],
  providers: [QueueService],
  exports: [QueueService, BullModule],
})
export class QueueModule {}
