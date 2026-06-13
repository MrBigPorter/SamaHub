import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { PinoLoggerService } from './common/logger/pino-logger.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  // Use our Pino logger instead of NestJS default
  // PinoLoggerService is transient-scoped, so use resolve() instead of get()
  const pinoLogger = await app.resolve(PinoLoggerService);
  pinoLogger.setContext('Bootstrap');
  app.useLogger(pinoLogger);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT', 4000);

  // Security
  app.use(helmet());
  app.enableCors({
    origin: process.env.CORS_ORIGINS?.split(',') || '*',
    credentials: true,
  });

  // Global prefix (optional)
  // app.setGlobalPrefix('api');

  await app.listen(port);
  pinoLogger.log(`🚀 SamaHub Backend running on http://localhost:${port}`);
  pinoLogger.log(`📊 GraphQL endpoint: http://localhost:${port}/graphql`);
  pinoLogger.log(`❤️  Health check: http://localhost:${port}/health`);
}

bootstrap();
