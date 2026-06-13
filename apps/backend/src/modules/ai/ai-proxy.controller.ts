import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  Res,
  Header,
  Logger,
  HttpException,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';

// ─── DTOs ───

export class PolishDto {
  text!: string;
  tone?: 'casual' | 'friendly' | 'formal' | 'warm';
  context?: string;
}

export class PolishResult {
  original!: string;
  polished!: string;
  tone!: string;
}

export class SummaryDto {
  conversationId!: string;
  messages!: { role: string; content: string }[];
}

export class SummaryResult {
  summary!: string;
  keyPoints!: string[];
}

export class AskDto {
  question!: string;
  conversationId?: string;
}

// ─── AI API Client Service ───

@Controller('ai')
export class AiProxyController {
  private readonly logger = new Logger(AiProxyController.name);
  private readonly aiServiceBaseUrl: string;
  private readonly timeout: number;

  constructor(private readonly configService: ConfigService) {
    this.aiServiceBaseUrl = this.configService.get(
      'AI_SERVICE_URL',
      'http://localhost:5000',
    );
    this.timeout = this.configService.get('AI_SERVICE_TIMEOUT', 30000);
  }

  /**
   * Proxy: Chat Polish — rewrite message with emotional tone
   * POST /ai/polish → POST {aiServiceBaseUrl}/polish
   */
  @Post('polish')
  async polish(@Body() dto: PolishDto): Promise<PolishResult> {
    try {
      const response = await fetch(`${this.aiServiceBaseUrl}/polish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dto),
        signal: AbortSignal.timeout(this.timeout),
      });

      if (!response.ok) {
        throw new HttpException(
          `AI Service error: ${response.statusText}`,
          response.status,
        );
      }

      return response.json() as Promise<PolishResult>;
    } catch (error) {
      this.logger.error(`Polish proxy failed: ${(error as Error).message}`);
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException('AI Service unavailable');
    }
  }

  /**
   * Proxy: Chat Summary — summarize conversation
   * POST /ai/summary → POST {aiServiceBaseUrl}/summary
   */
  @Post('summary')
  async summary(@Body() dto: SummaryDto): Promise<SummaryResult> {
    try {
      const response = await fetch(`${this.aiServiceBaseUrl}/summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dto),
        signal: AbortSignal.timeout(this.timeout),
      });

      if (!response.ok) {
        throw new HttpException(
          `AI Service error: ${response.statusText}`,
          response.status,
        );
      }

      return response.json() as Promise<SummaryResult>;
    } catch (error) {
      this.logger.error(`Summary proxy failed: ${(error as Error).message}`);
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException('AI Service unavailable');
    }
  }

  /**
   * SSE Proxy: Ask AI question with streaming response
   * GET /ai/ask → GET {aiServiceBaseUrl}/ask (SSE stream)
   */
  @Get('ask')
  @Header('Content-Type', 'text/event-stream')
  @Header('Cache-Control', 'no-cache')
  @Header('Connection', 'keep-alive')
  async ask(
    @Query() dto: AskDto,
    @Res() res: Response,
  ): Promise<void> {
    try {
      const params = new URLSearchParams({ question: dto.question });
      if (dto.conversationId) {
        params.set('conversationId', dto.conversationId);
      }

      const aiResponse = await fetch(
        `${this.aiServiceBaseUrl}/ask?${params.toString()}`,
        {
          method: 'GET',
          headers: { Accept: 'text/event-stream' },
        },
      );

      if (!aiResponse.ok) {
        throw new HttpException(
          `AI Service error: ${aiResponse.statusText}`,
          aiResponse.status,
        );
      }

      // Stream the SSE response back to the client
      const reader = aiResponse.body!.getReader();
      const decoder = new TextDecoder();

      res.flushHeaders();

      const pump = async () => {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            res.end();
            break;
          }
          const chunk = decoder.decode(value, { stream: true });
          res.write(chunk);
        }
      };

      pump().catch((err) => {
        this.logger.error(`SSE stream error: ${(err as Error).message}`);
        res.end();
      });
    } catch (error) {
      this.logger.error(`Ask proxy failed: ${(error as Error).message}`);
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException('AI Service unavailable');
    }
  }
}
