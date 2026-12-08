# Tweets Viewer

读离线推文归档的网页。数据存在 PostgreSQL 里，前端可以一直往下滚，也可以按页跳；只能看，不能发推、点赞或关注。

线上实例：<https://tweet.chilfish.top> ｜ API 基址：<https://tweet-api.chilfish.top/v3>

## 功能

- **时间线**：滚到底自动加载，也可以按页跳；支持排序、日期范围、排除回复
- **图片和视频**：网格浏览
- **搜索**：按关键词搜全部归档，或限定某个用户
- **那年今日**：`/memo` 单用户或全量（按年分组），回看往年今天
- **Instagram**：`/ins/:name` 浏览归档用户的 IG 帖子
- **PWA**：可安装到桌面
- **分享**：链接指向原推文；普通点击优先调系统分享，不支持时新标签打开

## 技术栈

- **框架**：React Router v8（SPA-first + 静态壳）
- **运行时**：Bun 1.3+，TypeScript
- **仓库**：Bun Workspaces Monorepo
- **数据源**：Twitter/X 归档（运行时 `@chilfish/tweet`，归档类型 `packages/tweet-types`）、Instagram 归档
- **后端**：Hono v4 + Drizzle ORM + Neon Postgres（Serverless），Nitro v3 → Cloudflare Workers
- **UI**：Tailwind CSS v4、Base UI/COSS、Lucide
- **状态**：Zustand（客户端持久化）、URL 驱动 loader（服务端数据）
- **部署**：Vercel（前端）+ Cloudflare Workers（API）
- **测试**：Vitest（unit / stories / vrt）

## 仓库结构

```
apps/
├── web-react/   # 前端（React Router v8 + Tailwind v4 + Zustand）
├── server/      # API（Hono v4 + Drizzle，部署到 Cloudflare Workers）
└── scripts/     # 离线归档脚本（抓取 / 合并 / 入库）
packages/
├── database/    # Drizzle schema + 查询/写入模块
├── tweet-types/ # Twitter 归档 JSON 契约（type-only）
└── shared/      # 共享常量、类型、工具
docs/            # 文档入口：docs/INDEX.md
```

## 快速开始

环境要求：Bun 1.3 以上（仓库 `packageManager` 为 `bun@1.3.14`）。

```bash
git clone https://github.com/Chilfish/tweets-viewer.git
cd tweets-viewer
bun install
```

### 配置

把 `example.env` 复制成根目录 `.env`，按需修改：

```env
DATABASE_URL="postgresql://..."   # 连接串；逗号分隔多地址 = 每日抓取并发更新多个归档库（首个为主库）
TWEET_KEYS=""                     # 逗号分隔的抓取 key 列表（仅抓取脚本用）
INSTAGRAM_COOKIES=""              # Instagram 登录 Cookie（仅 IG 抓取用）
IG_PROXY=""                       # IG 抓取代理；不设时回退 TWEET_PROXY（数据中心出口会被 IG 拒绝）
API_URL="https://tweet-api.chilfish.top"  # 前端 API 基址（经 vite 注入 bundle）
ENVIRONMENT="development"         # development / production
```

变量由根级 `env.server.ts` 用 Zod 校验，敏感凭据只走 `.env`，不要提交到仓库。

### 启动

```bash
bun dev              # 同时启动 API (localhost:3000) + 前端 (localhost:9080)
```

或分别启动：

```bash
bun run dev:server
bun run dev:client
```

### 数据库（可选）

前端只读依赖已有归档数据。若要自己抓取入库：

```bash
bun --cwd packages/database db:push       # 推送 schema（原型阶段）
bun --cwd packages/database db:generate   # 或生成迁移文件
bun --cwd packages/database db:migrate
```

> `schema.ts` 声明了全部查询索引，因此 `db:push` 不会删除它们；生产库变更优先走 `db:migrate`（迁移文件带 `--> statement-breakpoint`）。

## 归档 / 同步数据（scripts）

`apps/scripts` 提供抓取与入库能力（依赖 `DATABASE_URL`、`TWEET_KEYS`、`INSTAGRAM_COOKIES`）。

> `DATABASE_URL` 支持逗号分隔多地址（`url1,url2`，地址内若含逗号需写成 `%2C`）：`dailyUpdate.ts` 会对每个库**并发**跑一轮完整更新，
> 任一库失败都会让进程以非 0 退出（cron 会标记失败），但不影响其他库；首个地址为主库，API / `drizzle-kit` / 单库脚本只用它。

| 脚本                                                           | 用途                                                                                      |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `dailyUpdate.ts`                                               | 每日增量同步（Twitter + IG），由 GitHub Actions cron 调用；多地址时并发更新多个库         |
| `fetch-tweet-daily.ts` / `fetchTimeline.ts` / `fetchSearch.ts` | 推文增量抓取                                                                              |
| `fetch.ts`                                                     | 反复执行 `fetchTimeline.ts` 直到拉完：104 收尾、129 中止、其它非 0 重试                   |
| `insertToDB.ts` / `mergeData.ts`                               | 本地 JSON 批量入库 / 合并                                                                 |
| `cli.ts`（`bun run ig`）                                       | IG 归档唯一入口：`ins add/export/media/import/sync/verify/upload`、`dev db/proxy/storage` |

> IG 归档流程见 [`docs/engineering/ig-cli.md`](docs/engineering/ig-cli.md)；本地验证见 [`docs/engineering/local-database.md`](docs/engineering/local-database.md)。
> 一个新用户的推文全量归档（时间线 → 时间窗搜索 → 入库）见 [`docs/engineering/twitter-archive-runbook.md`](docs/engineering/twitter-archive-runbook.md)。
> IG→twitter 映射只认 `users.ins_username` 列，不再有常量表。

> `fukuoka/` 与 `fetchSearchFukuoka.ts` 是研究脚本，**不入库**。

## 部署

- **前端（Vercel）**：push `main` 自动部署；`bun run build:client` 构建
- **API（Cloudflare Workers）**：`bun run deploy`（Nitro 构建后 `nitro deploy --prebuilt`），需配置 `wrangler.json` 的 `DATABASE_URL` / `TWEET_KEYS` / 限流器

发布前检查见 [`docs/engineering/release-checklist.md`](docs/engineering/release-checklist.md)。

## API 概览

详细接口见 [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md)：

- `GET /v3/users/all` · `GET /v3/users/get/:name`
- `GET /v3/tweets/get/:name`（`page` / `pageSize` / `cursor` / `reverse` / `start` / `end` / `noReplies`）
- `GET /v3/tweets/medias/:name`
- `GET /v3/tweets/search?q=&name?`
- `GET /v3/tweets/get/:name/last-years-today` · `GET /v3/tweets/last-years-today`
- `GET /v3/tweets/stats/:name`
- `GET /v3/ins/:name`
- `GET /v3/image/get`（随机归档图片，可选 `name` 按用户）

## 常用命令

```bash
bun dev                  # 开发（server + client）
bun run build:client     # 前端构建
bun run deploy           # API 部署
bun run lint             # ESLint --fix
bun run lint:check       # ESLint --max-warnings=0
bun run typecheck        # 类型检查
bun run test             # 全包测试
bun run test:visual      # 视觉回归（本地可选，基线不进仓库）
```

## 文档

项目文档索引：[`docs/INDEX.md`](docs/INDEX.md)（规格 / 架构 / API / 需求 / 规划 / 工程规范 / 复盘记录）。

## 贡献

见 [CONTRIBUTING.md](CONTRIBUTING.md)。提交前请确保 `bun run lint:check && bun run typecheck && bun run test` 通过。

## License

私有项目（`private: true`）。
