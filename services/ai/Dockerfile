# ─── Build Stage ───
FROM node:20-alpine AS builder

WORKDIR /app

# Copy root monorepo config
COPY package.json package-lock.json tsconfig.base.json ./

# Copy package manifests for workspace packages
COPY services/ai/package.json services/ai/
COPY packages/shared/package.json packages/shared/
COPY apps/backend/package.json apps/backend/

# Install ALL dependencies (including devDependencies for build)
RUN npm ci

# Copy source code
COPY services/ai/ services/ai/
COPY packages/shared/ packages/shared/

# Build the AI service
RUN cd services/ai && npm run build

# ─── Production Stage ───
FROM node:20-alpine AS runner

WORKDIR /app

# Copy production artifacts from builder
COPY --from=builder /app/services/ai/dist ./dist
COPY --from=builder /app/services/ai/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages

# Expose AI service port
EXPOSE 5000

# Health check — no HTTP routes are registered on the AI service (ConfigModule only),
# so check the Node.js process is alive instead of hitting an HTTP endpoint.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD pidof node || exit 1

# Start AI service
CMD ["node", "dist/main.js"]
