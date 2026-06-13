#!/bin/sh
#
# SamaHub Backend Entrypoint
# ===========================
# - Waits for PostgreSQL to be ready
# - Runs Prisma migrations automatically
# - Starts the backend server
#
set -e

echo "⏳ Waiting for database to be ready..."
until pg_isready -h postgres -U samahub -d samahub 2>/dev/null; do
  sleep 2
done
echo "✅ Database is ready!"

echo "📦 Running Prisma migrations..."
npx prisma migrate deploy
echo "✅ Prisma migrations completed!"

echo "🚀 Starting backend server..."
exec node dist/main.js
