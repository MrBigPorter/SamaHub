import { Controller, Get } from '@nestjs/common';
import {
  HealthCheckService,
  HealthCheck,
  HealthCheckResult,
  HealthIndicatorResult,
  PrismaHealthIndicator,
} from '@nestjs/terminus';
import { RedisService } from '../redis/redis.service';
import { PrismaService } from '../prisma/prisma.service';
import { Public } from '../decorators/public.decorator';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaHealth: PrismaHealthIndicator,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  @Public()
  @HealthCheck()
  async check(): Promise<HealthCheckResult> {
    return this.health.check([
      // Prisma / PostgreSQL
      () => this.prismaHealth.pingCheck('database', this.prisma, { timeout: 3000 }),

      // Redis
      async (): Promise<HealthIndicatorResult> => {
        try {
          await this.redis.ping();
          return {
            redis: {
              status: 'up',
            },
          };
        } catch {
          return {
            redis: {
              status: 'down',
              message: 'Redis is not responding',
            },
          };
        }
      },

      // Memory
      async (): Promise<HealthIndicatorResult> => ({
        memory: {
          status: 'up',
          heapUsed: `${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`,
          heapTotal: `${Math.round(process.memoryUsage().heapTotal / 1024 / 1024)}MB`,
          rss: `${Math.round(process.memoryUsage().rss / 1024 / 1024)}MB`,
        },
      }),

      // Uptime
      async (): Promise<HealthIndicatorResult> => ({
        uptime: {
          status: 'up',
          uptime: `${Math.floor(process.uptime())}s`,
        },
      }),
    ]);
  }
}
