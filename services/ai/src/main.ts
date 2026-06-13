import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('AI_PORT', 5000);

  app.enableCors({
    origin: '*',
  });

  await app.listen(port);
  console.log(`🤖 SamaHub AI Service running on http://localhost:${port}`);
}

bootstrap();
