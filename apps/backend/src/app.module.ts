import { Global, Module } from '@nestjs/common';
import { GqlThrottlerGuard } from './common/guards/gql-throttler.guard';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard, ThrottlerModuleOptions } from '@nestjs/throttler';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { APP_GUARD, APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { PassportModule } from '@nestjs/passport';
import { TerminusModule } from '@nestjs/terminus';
import { join } from 'path';
import type { Request, Response } from 'express';

// ─── Common Infrastructure ───
import { PrismaService } from './common/prisma/prisma.service';
import { RedisService } from './common/redis/redis.service';
import { CacheService } from './common/redis/cache.service';
import { RedisThrottlerStorage } from './common/redis/redis-throttler-storage';
import { JwtStrategy } from './common/auth/jwt.strategy';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { EventBusService } from './events/event-bus.service';
import { DataLoaderService } from './common/dataloader/dataloader.service';
import { PinoLoggerService } from './common/logger/pino-logger.service';
import { SentryService } from './common/sentry/sentry.service';
import { HealthController } from './common/health/health.controller';

// ─── Context Modules ───
import { IdentityModule } from './modules/identity/identity.module';
import { ChatModule } from './modules/chat/chat.module';
import { GroupModule } from './modules/group/group.module';
import { ContactModule } from './modules/contact/contact.module';
import { FileModule } from './modules/file/file.module';
import { SocketIOModule } from './gateway/socketio/socketio.module';
import { CallModule } from './gateway/call/call.module';
import { LiveKitModule } from './gateway/livekit/livekit.module';
import { QueueModule } from './modules/queue/queue.module';
import { AiModule } from './modules/ai/ai.module';
import { NotificationModule } from './modules/notification/notification.module';
@Global()
@Module({
  imports: [
    // ─── Config ───
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),

    // ─── Passport (JWT) ───
    PassportModule.register({ defaultStrategy: 'jwt' }),

    // ─── GraphQL ───
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      useFactory: (configService: ConfigService) => ({
        autoSchemaFile: join(process.cwd(), 'src/schema.gql'),
        sortSchema: true,
        playground: configService.get('NODE_ENV') !== 'production',
        introspection: configService.get('NODE_ENV') !== 'production',
        context: ({ req, res }: { req: Request; res: Response }) => ({ req, res }),
        formatError: (error) => ({
          message: error.message,
          code: error.extensions?.code || 'INTERNAL_SERVER_ERROR',
          path: error.path,
        }),
      }),
      inject: [ConfigService],
    }),

    // ─── Rate Limiting (in-memory; Redis-backed for multi-instance later) ───
    ThrottlerModule.forRootAsync({
      useFactory: (configService: ConfigService): ThrottlerModuleOptions => ({
        throttlers: [
          {
            ttl: 60000,
            limit: configService.get('NODE_ENV') === 'production' ? 120 : 1000,
          },
        ],
      }),
      inject: [ConfigService],
    }),

    // ─── Event Emitter (Domain Events) ───
    EventEmitterModule.forRoot({
      wildcard: true,
      delimiter: '.',
      maxListeners: 20,
    }),

    // ─── Observability ───
    TerminusModule,      // Health checks (P0.14)

    // ─── Context Modules ───
    IdentityModule,      // P0.3 ✅
    ChatModule,          // P0.4 ✅
    GroupModule,         // P0.5 ✅
    ContactModule,       // P0.6 ✅
    SocketIOModule,      // P0.8 ✅
    CallModule,          // P7.1 ✅ WebRTC Call Signaling
    LiveKitModule,       // P7.1b ✅ LiveKit WebRTC SFU Token
    QueueModule,         // P7.2 ✅ BullMQ Async Jobs
    FileModule,          // P0.9 ✅
    NotificationModule,  // P0.11 ✅
    AiModule,            // P0.10 ✅
  ],
  controllers: [
    HealthController,     // P0.14 ✅
  ],
  providers: [
    // ─── Infrastructure ───
    PrismaService,
    RedisService,
    CacheService,
    RedisThrottlerStorage,
    JwtStrategy,
    EventBusService,
    DataLoaderService,
    PinoLoggerService,
    SentryService,

    // ─── Global Guards ───
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: GqlThrottlerGuard,
    },

    // ─── Global Filters ───
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },

    // ─── Global Interceptors ───
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
  ],

  // ─── Shared Infrastructure Exports (made global by @Global()) ───
  exports: [
    PrismaService,
    EventBusService,
  ],
})
export class AppModule {}
