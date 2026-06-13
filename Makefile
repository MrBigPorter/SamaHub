.PHONY: setup up down logs psql redis-cli db-backup show-secrets restart build clean nginx-up nginx-down nginx-logs

# ─── Auto-load .env ───
ifneq (,$(wildcard deploy/.env.dev))
include deploy/.env.dev
export
endif

# ─── Colors ───
BLUE := \033[36m
GREEN := \033[32m
YELLOW := \033[33m
RED := \033[31m
RESET := \033[0m

# ─── Default ───
default: setup

# ─── Setup ───

## 打开浏览器配置向导
setup:
	@echo "$(BLUE)🔧 启动 SamaHub 配置向导...$(RESET)"
	@node scripts/setup.js

# ─── Docker Compose ───

## 启动所有服务
up:
	@echo "$(GREEN)🚀 启动 SamaHub...$(RESET)"
	@docker compose up -d --build
	@echo "$(GREEN)✅ 启动完成！$(RESET)"
	@echo ""
	@echo "  后端 API:  http://localhost:4000"
	@echo "  AI 服务:   http://localhost:5000"
	@echo "  PostgreSQL: localhost:5432"
	@echo "  Redis:      localhost:6379"
	@echo ""
	@echo "  查看日志:        make logs"
	@echo "  启动独立 Nginx:  make nginx-up"
	@echo ""
	@echo "  ⚠️  默认通过 @joymini monorepo 的共享 Nginx 代理"
	@echo "     如需独立 Nginx (不依赖 JoyMini): make nginx-up"

## 停止所有服务
down:
	@echo "$(YELLOW)🛑 停止 SamaHub...$(RESET)"
	@docker compose down

## 重启所有服务
restart: down up

## 查看日志
logs:
	@docker compose logs -f

## 重新构建并启动
build:
	@docker compose build --no-cache
	@docker compose up -d

# ─── Database ───

## 备份数据库 (保存到 backups/ 目录)
db-backup:
	@mkdir -p backups
	@echo "$(BLUE)📦 备份数据库...$(RESET)"
	@docker compose exec -T postgres pg_dump -U samahub samahub > backups/samahub_$(shell date +%Y%m%d_%H%M%S).sql
	@echo "$(GREEN)✅ 数据库已备份到 backups/ 目录$(RESET)"

## 恢复数据库 (用法: make db-restore FILE=backup.sql)
db-restore:
	@if [ -z "$(FILE)" ]; then echo "$(RED)❌ 请指定备份文件: make db-restore FILE=backup.sql$(RESET)"; exit 1; fi
	@echo "$(YELLOW)📦 恢复数据库从 $(FILE)...$(RESET)"
	@docker compose exec -T postgres psql -U samahub samahub < $(FILE)
	@echo "$(GREEN)✅ 数据库已恢复$(RESET)"

## 进入 PostgreSQL 交互终端
psql:
	@docker compose exec postgres psql -U samahub samahub

# ─── Redis ───

## 进入 Redis CLI
redis-cli:
	@docker compose exec redis redis-cli -a $(REDIS_PASSWORD)

# ─── Secrets ───

## 查看所有自动生成的凭据
show-secrets:
	@echo ""
	@echo "━━━ SamaHub 凭据表 ━━━"
	@echo ""
	@echo "  $(GREEN)JWT_SECRET:$(RESET)         $(JWT_SECRET)"
	@echo "  $(GREEN)JWT_REFRESH_SECRET:$(RESET)  $(JWT_REFRESH_SECRET)"
	@echo "  $(GREEN)POSTGRES_PASSWORD:$(RESET)   $(POSTGRES_PASSWORD)"
	@echo "  $(GREEN)REDIS_PASSWORD:$(RESET)      $(REDIS_PASSWORD)"
	@echo "  $(GREEN)ENCRYPTION_KEY:$(RESET)      $(ENCRYPTION_KEY)"
	@echo ""
	@echo "  查看完整配置: $(YELLOW)cat deploy/.env.dev$(RESET)"
	@echo ""

# ─── Nginx (Standalone Backup) ───

## 启动独立 Nginx (仅在需要独立代理时使用)
nginx-up:
	@echo "$(GREEN)🌐 启动 SamaHub 独立 Nginx...$(RESET)"
	@docker compose up -d sama-nginx
	@echo "$(GREEN)✅ 独立 Nginx 已启动！$(RESET)"
	@echo ""
	@echo "  Proxy:  http://localhost → http://sama-backend:4000"
	@echo "  HTTPS:  https://localhost (self-signed cert)"
	@echo ""
	@echo "  ⚠️  默认使用 @joymini 共享 Nginx (host.docker.internal:4000)"
	@echo "     仅当 JoyMini Nginx 不可用时启用以备独立部署场景"

## 停止独立 Nginx
nginx-down:
	@echo "$(YELLOW)🛑 停止独立 Nginx...$(RESET)"
	@docker compose stop sama-nginx
	@echo "$(GREEN)✅ 独立 Nginx 已停止$(RESET)"

## 查看 Nginx 日志
nginx-logs:
	@docker compose logs -f sama-nginx

# ─── Maintenance ───

## 清理 Docker 资源（停止并删除容器、卷）
clean: down
	@echo "$(YELLOW)🧹 清理 Docker 资源...$(RESET)"
	@docker compose down -v
	@echo "$(GREEN)✅ 清理完成$(RESET)"

## 显示帮助
help:
	@echo ""
	@echo "  SamaHub 管理命令"
	@echo "  ─────────────────────────────────"
	@echo ""
	@echo "  配置:"
	@echo "    $(GREEN)make setup$(RESET)        打开浏览器配置向导"
	@echo ""
	@echo "  启动/停止:"
	@echo "    $(GREEN)make up$(RESET)           启动所有服务"
	@echo "    $(GREEN)make down$(RESET)          停止所有服务"
	@echo "    $(GREEN)make restart$(RESET)       重启所有服务"
	@echo "    $(GREEN)make logs$(RESET)          查看实时日志"
	@echo ""
	@echo "  Nginx (独立模式):"
	@echo "    $(GREEN)make nginx-up$(RESET)     启动独立 Nginx 代理"
	@echo "    $(GREEN)make nginx-down$(RESET)   停止独立 Nginx"
	@echo "    $(GREEN)make nginx-logs$(RESET)   查看 Nginx 日志"
	@echo "    $(YELLOW)⚠️  默认使用 @joymini 共享 Nginx 代理$(RESET)"
	@echo "    $(YELLOW)   独立 Nginx 仅用于不依赖 JoyMini 的部署场景$(RESET)"
	@echo ""
	@echo "  数据库:"
	@echo "    $(GREEN)make db-backup$(RESET)     备份数据库"
	@echo "    $(GREEN)make db-restore$(RESET)    恢复数据库 FILE=backup.sql"
	@echo "    $(GREEN)make psql$(RESET)           进入 PostgreSQL"
	@echo ""
	@echo "  Redis:"
	@echo "    $(GREEN)make redis-cli$(RESET)      进入 Redis (自动带密码)"
	@echo ""
	@echo "  凭据:"
	@echo "    $(GREEN)make show-secrets$(RESET)   查看所有密码和密钥"
	@echo ""
	@echo "  维护:"
	@echo "    $(GREEN)make clean$(RESET)          清理所有 Docker 数据"
	@echo ""
