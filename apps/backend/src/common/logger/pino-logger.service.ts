import { Injectable, LoggerService, Scope } from '@nestjs/common';
import pino from 'pino';
import { ConfigService } from '@nestjs/config';

@Injectable({ scope: Scope.TRANSIENT })
export class PinoLoggerService implements LoggerService {
  private readonly logger: pino.Logger;
  private context?: string;

  constructor(private readonly configService: ConfigService) {
    const isProduction = configService.get<string>('NODE_ENV') === 'production';

    this.logger = pino({
      level: isProduction ? 'info' : 'debug',
      transport: isProduction
        ? undefined
        : {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'SYS:standard',
              ignore: 'pid,hostname',
            },
          },
      formatters: {
        level: (label) => ({ level: label }),
      },
      serializers: {
        err: pino.stdSerializers.err,
        req: pino.stdSerializers.req,
        res: pino.stdSerializers.res,
      },
      redact: {
        paths: ['req.headers.authorization', 'req.headers.cookie', 'password', 'token', 'refreshToken'],
        censor: '[REDACTED]',
      },
    });
  }

  setContext(context: string): void {
    this.context = context;
  }

  private buildMessage(message: any, context?: string): string {
    const ctx = context ?? this.context;
    return ctx ? `[${ctx}] ${message}` : `${message}`;
  }

  verbose(message: any, ...optionalParams: any[]): void {
    this.logger.trace({ context: this.context }, this.buildMessage(message), ...optionalParams);
  }

  debug(message: any, ...optionalParams: any[]): void {
    this.logger.debug({ context: this.context }, this.buildMessage(message), ...optionalParams);
  }

  log(message: any, ...optionalParams: any[]): void {
    this.logger.info({ context: this.context }, this.buildMessage(message), ...optionalParams);
  }

  warn(message: any, ...optionalParams: any[]): void {
    this.logger.warn({ context: this.context }, this.buildMessage(message), ...optionalParams);
  }

  error(message: any, ...optionalParams: any[]): void {
    this.logger.error({ context: this.context }, this.buildMessage(message), ...optionalParams);
  }

  fatal(message: any, ...optionalParams: any[]): void {
    this.logger.fatal({ context: this.context }, this.buildMessage(message), ...optionalParams);
  }

  /**
   * Log with structured metadata
   */
  logWithMeta(level: 'info' | 'warn' | 'error' | 'debug', message: string, meta?: Record<string, unknown>): void {
    this.logger[level]({ context: this.context, ...meta }, message);
  }
}
