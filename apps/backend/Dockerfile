# ─── Build Stage ───
# NOTE: Pin to Alpine 3.20 because Alpine 3.23 repos have TLS connectivity
# issues from Docker containers on some networks (OrbStack/macOS).
FROM node:20-alpine3.20 AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache python3 make g++ openssl-dev

# Copy root monorepo config
COPY package.json package-lock.json tsconfig.base.json ./

# Copy package manifests for workspace packages
COPY apps/backend/package.json apps/backend/
COPY packages/shared/package.json packages/shared/
COPY services/ai/package.json services/ai/

# Install ALL dependencies (including devDependencies for build)
RUN npm ci

# Copy source code
COPY apps/backend/ apps/backend/
COPY packages/shared/ packages/shared/

# Generate Prisma client
RUN cd apps/backend && npx prisma generate

# Build the backend
RUN cd apps/backend && npm run build

# ─── Production Stage ───
# NOTE: Same Alpine 3.20 pin — see builder stage comment for rationale.
FROM node:20-alpine3.20 AS runner

WORKDIR /app

# Install openssl + postgresql-client for Prisma and entrypoint health check
RUN apk add --no-cache openssl postgresql-client

# Copy production artifacts from builder
# NOTE: nest build outputs to dist/apps/backend/src/ (monorepo-style path
# due to TypeScript path aliases pulling in workspace packages).
COPY --from=builder /app/apps/backend/dist/apps/backend/src ./dist
COPY --from=builder /app/apps/backend/prisma ./prisma
COPY --from=builder /app/apps/backend/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages

# Copy entrypoint script
COPY apps/backend/docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

# Expose backend port
EXPOSE 4000

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:4000/health || exit 1

# Start backend with entrypoint (auto-migrate then run)
ENTRYPOINT ["/entrypoint.sh"]
