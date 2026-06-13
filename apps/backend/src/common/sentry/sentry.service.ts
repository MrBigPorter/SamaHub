import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Sentry from '@sentry/node';

@Injectable()
export class SentryService implements OnModuleInit {
  private readonly logger = new Logger(SentryService.name);
  private initialized = false;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit(): void {
    const dsn = this.configService.get<string>('SENTRY_DSN');
    if (!dsn) {
      this.logger.warn('SENTRY_DSN not configured — Sentry disabled');
      return;
    }

    const environment = this.configService.get<string>('SENTRY_ENVIRONMENT', 'development');

    Sentry.init({
      dsn,
      environment,
      tracesSampleRate: environment === 'production' ? 0.2 : 0.0,
      debug: environment === 'development',
      attachStacktrace: true,
    });

    this.initialized = true;
    this.logger.log(`Sentry initialized (environment: ${environment})`);
  }

  /**
   * Capture an exception and send to Sentry
   */
  captureException(error: Error, context?: Record<string, unknown>): void {
    if (!this.initialized) return;
    Sentry.withScope((scope) => {
      if (context) {
        scope.setExtras(context);
      }
      Sentry.captureException(error);
    });
  }

  /**
   * Capture a message
   */
  captureMessage(message: string, level: Sentry.SeverityLevel = 'info'): void {
    if (!this.initialized) return;
    Sentry.captureMessage(message, level);
  }

  /**
   * Set user context for Sentry scope
   */
  setUser(user: { id: string; phone?: string } | null): void {
    if (!this.initialized) return;
    Sentry.setUser(user ? { id: user.id, phone: user.phone } : null);
  }

  /**
   * Add breadcrumb
   */
  addBreadcrumb(breadcrumb: { message: string; category?: string; level?: Sentry.SeverityLevel }): void {
    if (!this.initialized) return;
    Sentry.addBreadcrumb({
      message: breadcrumb.message,
      category: breadcrumb.category || 'app',
      level: breadcrumb.level || 'info',
    });
  }
}
