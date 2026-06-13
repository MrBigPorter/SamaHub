import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { GqlExecutionContext } from '@nestjs/graphql';
import { Request, Response } from 'express';

/**
 * GraphQL-aware ThrottlerGuard.
 *
 * The default ThrottlerGuard calls `context.switchToHttp().getRequest()`,
 * which returns `undefined` in a GraphQL resolver context, causing
 * `TypeError: Cannot read properties of undefined (reading 'ip')`.
 *
 * This override extracts the Express `req`/`res` from the Apollo/GQL
 * context (injected via `GraphQLModule.forRootAsync({ context: ({ req, res }) => ({ req, res }) })`).
 */
@Injectable()
export class GqlThrottlerGuard extends ThrottlerGuard {
  override getRequestResponse(context: ExecutionContext): {
    req: Record<string, any>;
    res: Record<string, any>;
  } {
    // Attempt to resolve from the GraphQL context first
    const gqlCtx = GqlExecutionContext.create(context);
    if (gqlCtx.getType() === 'graphql') {
      const ctx = gqlCtx.getContext<{ req: Request; res: Response }>();
      if (ctx.req && ctx.res) {
        return { req: ctx.req, res: ctx.res };
      }
    }

    // Fall back to the default HTTP context (for REST endpoints like /health)
    return super.getRequestResponse(context);
  }
}
