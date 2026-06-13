import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { GqlExecutionContext } from '@nestjs/graphql';
import { v4 as uuidv4 } from 'uuid';
import { PinoLoggerService } from '../logger/pino-logger.service';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: PinoLoggerService) {
    this.logger.setContext('GraphQL');
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const requestId = uuidv4().slice(0, 8);
    const ctx = GqlExecutionContext.create(context);
    const info = ctx.getInfo();
    const operation = info?.fieldName || 'unknown';
    const args = info?.variableValues || {};

    // Get user ID from context if available
    const gqlCtx = ctx.getContext();
    const userId = gqlCtx?.req?.user?.id || 'anonymous';
    const start = Date.now();

    this.logger.logWithMeta('info', `[${requestId}] → ${operation}`, {
      requestId,
      operation,
      userId,
    });

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - start;
          this.logger.logWithMeta('info', `[${requestId}] ← ${operation} +${duration}ms`, {
            requestId,
            operation,
            duration,
            userId,
          });
        },
        error: (error: Error) => {
          const duration = Date.now() - start;
          this.logger.logWithMeta('error', `[${requestId}] ✗ ${operation} +${duration}ms`, {
            requestId,
            operation,
            duration,
            userId,
            error: error.message,
          });
        },
      }),
    );
  }
}
