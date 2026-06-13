import { Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { GqlArgumentsHost, GqlExceptionFilter } from '@nestjs/graphql';
import { GraphQLError } from 'graphql';

@Catch()
export class GlobalExceptionFilter implements GqlExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const gqlHost = GqlArgumentsHost.create(host);

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();

      this.logger.warn(`HTTP ${status}: ${JSON.stringify(response)}`);

      throw new GraphQLError(exception.message, {
        extensions: {
          code: status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'BAD_REQUEST',
          statusCode: status,
          ...(typeof response === 'object' ? (response as any) : { message: response }),
        },
      });
    }

    const errorMessage = exception instanceof Error ? exception.stack || exception.message : String(exception);
    this.logger.error('Unhandled exception: ' + errorMessage);

    throw new GraphQLError('Internal server error', {
      extensions: {
        code: 'INTERNAL_SERVER_ERROR',
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      },
    });
  }
}
