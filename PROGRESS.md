# SamaHub — 开发进度与状态追踪

> Sama 后端 monorepo，基于 NestJS + GraphQL + Socket.IO + Prisma
> 代码目录：`/Users/porter/Developer/SamaHub/`

---

## Phase 0 执行状态

| Step | 任务 | 状态 | 完成日期 |
|------|------|------|----------|
| P0.0 | 代码仓库初始化（monorepo + NestJS + 依赖安装） | ✅ | 2026-06-11 |
| P0.1 | Prisma Schema（8 张表） | ✅ | 2026-06-11 |
| P0.2 | DDD 项目结构骨架（7 个 Bounded Contexts + common 基础设施） | ✅ | 2026-06-11 |
| P0.3 | Identity Context（注册/登录/JWT/GraphQL Auth Guard） | ✅ | 2026-06-11 |
| P0.4 | Chat Context（发消息/历史/已读/Recall） | ✅ | 2026-06-11 |
| P0.5 | Group Context（建群/踢人/禁言/转让/申请） | ✅ | 2026-06-11 |
| P0.6 | Contact Context（好友/搜索/请求） | ✅ | 2026-06-11 |
| P0.7 | GraphQL Resolvers 收尾 + DataLoader 优化 | ✅ | 2026-06-11 |
| P0.8 | Socket.IO 网关 + Domain Event → Socket 推送 | ✅ | 2026-06-12 |
| P0.9 | File Context（S3 预签名上传/下载） | ✅ | 2026-06-12 |
| P0.10 | AI Proxy Context（Chat Polish / Smart Reply） | ✅ | 2026-06-12 |
| P0.11 | Notification Context（FCM 推送） | ✅ | 2026-06-12 |
| P0.12 | Redis 缓存层 | ✅ | 2026-06-12 |
| P0.13 | 安全审计（限流/输入校验/CORS/Helmet） | ✅ | 2026-06-12 |
| P0.14 | 可观测性（日志/Pino/Sentry/健康检查） | ✅ | 2026-06-12 |
| P0.15 | Docker Compose（PostgreSQL + Redis + Backend + AI） | ✅ | 2026-06-12 |
| | | |
| **P7** | **JoyMini Feature Porting** | | |
| P7.1 | WebRTC Call Signaling（call.gateway.ts + DTOs + 模块注册） | ✅ | 2026-06-13 |
| P7.2 | BullMQ Async Jobs 基础设施（queue.module + queue.service） | ✅ | 2026-06-13 |
| P7.3 | Business/Support Chat（business-chat.service + joinBusinessChat mutation） | ✅ | 2026-06-13 |
| P7.4 | FCM Push: sendCallWakeUpPush（data-only 推送） | ✅ | 2026-06-13 |

---

## 文件清单

### 配置层（11 文件）

| 文件 | 说明 | 状态 |
|------|------|------|
| [`package.json`](package.json) | npm workspaces root | ✅ |
| [`tsconfig.base.json`](tsconfig.base.json) | 共享 TS 配置（strict, ES2023） | ✅ |
| [`.env.example`](.env.example) | 20+ 环境变量模板 | ✅ |
| [`.gitignore`](.gitignore) | node_modules, dist, .env | ✅ |
| [`.prettierrc`](.prettierrc) | 代码格式化 | ✅ |
| [`apps/backend/package.json`](apps/backend/package.json) | @samahub/backend 依赖 | ✅ |
| [`apps/backend/tsconfig.json`](apps/backend/tsconfig.json) | backend TS 配置 | ✅ |
| [`apps/backend/nest-cli.json`](apps/backend/nest-cli.json) | NestJS CLI 配置 | ✅ |
| [`services/ai/package.json`](services/ai/package.json) | @samahub/ai-service 依赖 | ✅ |
| [`services/ai/tsconfig.json`](services/ai/tsconfig.json) | ai-service TS 配置 | ✅ |
| [`packages/shared/package.json`](packages/shared/package.json) | @samahub/shared 包 | ✅ |

### 源代码（35+ 文件）

| 文件 | 说明 | 状态 |
|------|------|------|
| [`apps/backend/src/main.ts`](apps/backend/src/main.ts) | Backend 入口（port 4000, helmet, CORS） | ✅ |
| [`apps/backend/src/app.module.ts`](apps/backend/src/app.module.ts) | 根模块（Config + GraphQL + Throttler + EventEmitter + CallModule + QueueModule） | ✅ |
| [`apps/backend/prisma/schema.prisma`](apps/backend/prisma/schema.prisma) | Prisma Schema（8 表） | ✅ |
| [`apps/backend/prisma/seed.ts`](apps/backend/prisma/seed.ts) | 种子数据 | ✅ |
| [`packages/shared/src/index.ts`](packages/shared/src/index.ts) | 18 SocketEvents + 9 enums + DomainEvent | ✅ |
| [`services/ai/src/main.ts`](services/ai/src/main.ts) | AI Service 入口（port 5000） | ✅ |
| [`services/ai/src/app.module.ts`](services/ai/src/app.module.ts) | AI 根模块（Config + EventEmitter） | ✅ |
| Identity Context (6 files) | auth.service, auth.resolver, jwt.strategy, jwt-auth.guard, user.entity, user-session.entity | ✅ |
| Chat Context (7 files) | conversation.service, message.service, chat.resolver, **business-chat.service**, conversation.entity, message.entity, chat-member.entity | ✅ |
| Group Context (5 files) | group.service, group.resolver, group.entity, group-member.entity, group.module | ✅ |
| Contact Context (5 files) | contact.service, contact.resolver, contact.entity, friend-request.entity, contact.module | ✅ |
| DataLoaders (5 files) | dataloader.service, user.loader, conversation.loader, last-message.loader, unread-count.loader | ✅ |
| Socket.IO Gateway (4 files) | socket.gateway, socket-auth.guard, socket-state.service, socketio.module | ✅ |
| **Call Gateway (3 files)** | **call.gateway, call-signaling.dto, call.module — P7.1 WebRTC** | ✅ |
| **Queue Module (2 files)** | **queue.module, queue.service — P7.2 BullMQ** | ✅ |
| Events (3 files) | domain-event.interface, event-bus.service, event-handler.registry | ✅ |
| File Context (3 files) | file.service, file.resolver, file.module | ✅ |
| AI Proxy Context (2 files) | ai-proxy.controller, ai.module | ✅ |
| Notification Context (3 files) | notification.service, notification.resolver, notification.module | ✅ |
| Redis Cache Layer (2 files) | redis.service, cache.service | ✅ |
| Security (3 files) | redis-throttler-storage, zod-validation.pipe, validation.schemas | ✅ |
| Observability (5 files) | pino-logger.service, sentry.service, health.controller, logging.interceptor, main.ts | ✅ |
| Docker Compose (3 files) | docker-compose.yml, apps/backend/Dockerfile, services/ai/Dockerfile | ✅ |

### 架构文档（位于 `../Sama/`）

| 文件 | 说明 |
|------|------|
| [`sama_backend_architecture_v2.md`](../Sama/plans/sama_backend_architecture_v2.md) | DDD + 微服务架构设计（7 个 Bounded Contexts） |
| [`sama_ai_backend_architecture.md`](../Sama/plans/sama_ai_backend_architecture.md) | AI 双服务架构（Backend :4000 + AI :5000） |
| [`sama_phase0_implementation_plan.md`](../Sama/plans/sama_phase0_implementation_plan.md) | 15 步执行计划（已更新 P0.0 状态） |

---

## 关键技术决策

### 1. SamaHub 独立性
- **SamaHub 是完全独立的** — 自有 PostgreSQL、自有 JWT（bcrypt）、自有 User 表、自有 S3，与 JoyMini 无共享
- 代码位于 `/Users/porter/Developer/SamaHub/`，与 Sama App（`/Users/porter/Developer/Sama/`）同级

### 2. Monorepo 结构
- npm workspaces: `apps/*`（后端服务）、`services/*`（AI/微服务）、`packages/*`（共享库）
- 共享包通过 workspace symlink: `node_modules/@samahub/shared -> ../../packages/shared`

### 3. 后端端口规划
| 服务 | 端口 | 类型 |
|------|------|------|
| Sama Backend | :4000 | GraphQL + Socket.IO + REST |
| Sama AI Service | :5000 | LLM Gateway |

### 4. API 协议策略（Hybrid）
- **GraphQL**: 登录用户、聊天列表、消息历史、搜索等 CRUD 操作
- **Socket.IO**: 实时消息推送、Typing 指示器、在线状态、WebRTC 信令

### 5. DDD Bounded Contexts（7 个）
| Context | 职责 | Phase |
|---------|------|-------|
| Identity | 注册、登录、JWT、Session 管理 | P0.3 |
| Chat | 消息发送/Recall/历史/已读/业务客服 | P0.4 + P7.3 |
| Group | 群管理/成员/申请 | P0.5 |
| Contact | 好友/搜索/请求 | P0.6 |
| File | S3 上传/下载/头像 | P0.9 |
| AI | Chat Polish / Smart Reply 代理 | P0.10 |
| Notification | FCM 推送 | P0.11 + P7.4 |

---

## 验证命令

```bash
# 安装依赖
npm install

# TypeScript 编译检查（所有 package）
npm run check-types

# 启动开发服务（需要 Docker PostgreSQL + Redis）
npm run backend:dev   # localhost:4000
npm run ai:dev        # localhost:5000
```

---

## Q&A

### Q: Prisma schema 放在哪里？
**A**: `apps/backend/prisma/schema.prisma` — 目录已创建，等待 P0.1 阶段实现。

### Q: 如何添加新的 Bounded Context？
**A**: 在 `apps/backend/src/` 下创建 `{context}/` 目录，包含 `*.module.ts`, `*.service.ts`, `*.resolver.ts`，然后在 `app.module.ts` imports 中注册。

### Q: AI Service 怎么访问数据库？
**A**: AI Service 不直接访问数据库。所有数据通过 Backend 的 GraphQL API 或 Redis pub/sub 传递。AI Service 只调 LLM API。

### Q: 开发需要哪些基础设施？
**A**: PostgreSQL（docker）、Redis（docker）、S3 兼容存储（MinIO 或 AWS）、可选 Firebase Admin SDK（推送）。
