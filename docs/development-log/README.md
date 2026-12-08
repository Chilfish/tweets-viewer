# 开发日志索引

按天记录。新的一天新建 `YYYY-MM-DD.md`，一天内多条变更按时间顺序用 `##` 段落记录。跨天工作按天分开记录，不在同一天续写昨天。

## 时间线（新 → 旧）

| 日期 | 主题 |
|---|---|
| [2026-12-08](2026-12-08.md) | 调度脚本 `fetch.ps1` 改写成单文件 TypeScript `fetch.ts`：保留 104 收尾 / 129 中止 / 其它非 0 重试的退出码契约，参数改为命名选项；按 runbook 全量归档 Ria_Yakushiji，并修 `mergeData` 去重失效、`insertToDB` 本地代理缺失 |
| [2026-11-24](2026-11-24.md) | 归档 API 的 Agent Skill 重构（入口换 TypeScript、`SKILL.md` 重写）；升级 devkit 0.2.0：`.env` → `.env.dev` / `.env.prod` 三层环境文件，抓取并发收敛到 `@chilfish/devkit/pipeline`，本机代理改 4445 |
| [2026-11-23](2026-11-23.md) | 定时任务不再每日跑 IG（改为 `DAILY_INS` / Actions `ins` 复选框手动开启）；推文抓取改为用户级有界并发 + 进程级闸门，`SYNC_CONCURRENCY` 缺省 Key 数 × 2 |
| [2026-11-22](2026-11-22.md) | IG 每日同步接上代理（issue #20–#22）：根因是 IG 拒绝数据中心出口，Cookie 并未过期；升级 `@chilfish/gallery-dl-instagram@0.3.0` 用 `createSDK({ proxy })`，新增 `IG_PROXY` 并回退 `TWEET_PROXY` |
| [2026-11-19](2026-11-19.md) | 升级 `@chilfish/gallery-dl-instagram` 0.2.7；Twitter 抓取运行时切到 `@chilfish/tweet@0.2.0` 并做边界映射；下线 `packages/rettiwt-api`，归档类型收敛到 `packages/tweet-types`；VRT 退出 CI 门禁（删 `visual` job + `update-screenshots` workflow，基线不入库，只留本地 `test:visual`） |
| [2026-11-18](2026-11-18.md) | 新增 IG 归档账号的标准流程（`engineering/ig-archive-onboarding.md`）；方案：把 gallery-dl-ins 的脚本搬进本仓库，改成 `bun run ig` 统一 CLI（`engineering/ig-cli.md`），并参考 ymmemita 搭本地 Postgres + Neon `/sql` 代理做验证（`engineering/local-database.md`） |
| [2026-11-04](2026-11-04.md) | 日期范围筛选与排序统一到事件时间（issue #19）：`start` / `end` 改按排序键的 snowflake 闭区间过滤，年统计同口径；清理 `rettiwt-api` 未使用的 `happy-dom` 依赖，关闭 3 条 Dependabot 告警 |
| [2026-10-31](2026-10-31.md) | VRT 门禁降噪：文案用 `screenshotOptions.mask` 排除、改由 RTL 断言；重试按钮行用 `[data-vrt-mask]` 固定遮罩；CI 与基线 workflow 固定 `ubuntu-24.04` / bun 版本（postmortem 007） |
| [2026-10-22](2026-10-22.md) | 每日抓取代理配置改由订阅动态生成（`MIHOMO_SUB_URL` + `prepareMihomo.ts`）；修 10/20–10/21 节点域名失效导致的 DNS 解析失败 |
| [2026-10-19](2026-10-19.md) | `DATABASE_URL` 支持逗号分隔多地址：`dailyUpdate` 对每个归档库并发跑一轮完整更新（单库失败不影响其他库、但整体 exit ≠ 0）；`parseDatabaseUrls()` 下沉 shared，`fetchTweetDaily()` 参数化并返回结构化结果；顺带修 `DATABASE_URL` 缺失与入库失败两处「假绿」 |
| [2026-09-25](2026-09-25.md) | 同步 anonTweet 的 rettiwt-api 数据层（JetFuel 解析 + `AudioSpaceById` 请求）并端到端移植 X Space 卡片：五态行动区（可回放/直播中/尚未开始/不可回放/已删除墓碑）、正文链接去重、抓取时挂载 `space`；顺带清掉失效的 Space 请求选项 |
| [2026-09-18](2026-09-18.md) | `fetch-tweet-daily` 每日抓取顺带刷新用户资料（`fetchUserDetailsRaw` + `createUser` upsert，粉丝/bio/推文数不再停在入库快照）；Key 级失败判定抽成 `getAbortReason()` 供资料与时间线共用 |
| [2026-09-17](2026-09-17.md) | API 加固（issue #8 / #9）：`noReplies`/`cursor`/`search` 字段级校验（非法游标 400 不再 500）、medias 日期范围下 total/hasMore 收敛、媒体 partial index（migration 0004） |
| [2026-09-14](2026-09-14.md) | 定时抓取全量 403 排查与修复（出口改走 mihomo 代理、`RettiwtPool` 错误分类硬化 + 明细日志、postmortem 006）；IG 抓取暂缓（cookie 过期） |
| [2026-09-13](2026-09-13.md) | 工程规范对标：文档体系（INDEX / engineering / reviews / backlog / SECURITY / CODE_OF_CONDUCT）+ 门禁约束（cross-env NODE_ENV、聚合脚本、pre-push 真实门禁）+ postmortem 005；定时任务异常处理修正（`fetch-tweet-daily` 静默 0 数据）＋ CI Node 24 对齐与失败通知 |
| [2026-09-08](2026-09-08.md) | 全量「那年今日」：`/memo` 无用户模式（按年→按用户两层分组，跨用户回忆）；Phase 6 废弃 |
| [2026-09-04](2026-09-04.md) | 滚动续载同步 URL 页码（page × cursor 双机制收敛）；视觉回归测试地基（VRT） |
| [2026-08-31](2026-08-31.md) | web-react `apiUrl` 去硬编码，改为从 `env.server.ts` / `.env` 环境变量读取（经 `vite.config.ts` 注入 bundle） |
| [2026-08-13](2026-08-13.md) | Phase 4 路线图规划（Apple 锐评续篇 r3）：roadmap 落盘、Fukuoka 确认为研究脚本不入库 |
| [2026-08-09](2026-08-09.md) | 流程规范化：对标 Float 建立文档体系（ADR/开发日志/postmortem/工程规范）；Fukuoka 归档抓取启动；日期范围筛选 + Calendar 迁移收尾 |

## 记录约定

- 新的一天新建 `YYYY-MM-DD.md`；跨天工作按天分开记录
- 一天内多条变更按时间顺序用 `##` 段落记录，同一天的多段共用该日期文件
- 踩坑同步沉淀到 [postmortem](../postmortem/README.md)，日志里可链接引用对应编号
- 文档目录分类见 [docs 索引](../README.md)
