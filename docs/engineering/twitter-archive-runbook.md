# 抓取一个推特用户的全部推文（Agent 操作手册）

目标：把一个 twitter 用户的公开推文完整落到本地 `apps/scripts/cache/`，再入库。

分两段：先翻个人时间线，翻到底之后改用搜索结果按时间窗补齐。时间线翻不到历史，搜索能按 `since:` / `until:` 指定年份，这是唯一能碰到早期推文的入口。

本文的事实来源是 `apps/scripts/src/` 下的脚本与 `@chilfish/tweet` 的实现，改动代码后请同步回来。

---

## 0. 开工前

### 0.1 环境变量

`apps/scripts/src/common.ts` 会 import `env.server.ts`，所以哪怕只抓不写库，也必须有 `DATABASE_URL`：

| 变量 | 用途 | 缺失时 |
| --- | --- | --- |
| `TWEET_KEYS` | 抓取 Key，逗号分隔；池子会轮换并给 429 的 Key 冷却 | `readTweetKeys()` 直接抛错 |
| `DATABASE_URL` | `env.server.ts` 的必填项；抓取阶段不连接 | `env.server.ts` 抛错，进程起不来 |
| `TWEET_PROXY` | 可选，HTTP(S) 代理；出口被限时加上 | 直连，容易 403/429 |

`bunfig.toml` 关掉了 Bun 的自动 `.env` 加载，分层由 `env.layer.ts` 负责：`.env` 打底，`LOCAL=1` 叠加 `.env.dev`，否则叠加 `.env.prod`。所有脚本入口都会调 `loadLayeredEnv()`。

确认 Key 可用：

```bash
bun -e "import {readTweetKeys} from './apps/scripts/src/lib/tweet'; console.log(readTweetKeys().length)"
```

### 0.2 把脚本指向目标用户

`apps/scripts/src/common.ts` 里的 `userId` 是硬编码的常量，所有抓取脚本共用它：

```ts
export const userId = 'ritsu_yumemita'
```

换成目标账号的 screen name（不带 `@`）。这个常量同时决定：

- 缓存文件 `cache/user-<userId>.json`（用户资料）
- 数据目录 `cache/data/<userId>/`、原始响应目录 `cache/raw/<userId>/`
- 游标文件 `cache/data/<userId>/cursor.txt`

别在多个用户之间共用同一个 `userId` 的缓存目录，合并阶段会把别人的推文一起算进去。

### 0.3 确认账号存在

`common.ts` 在 import 时就会拉一次用户资料，取不到 `id` 会 `process.exit(104)`。所以第一次跑任何脚本都能顺带验证账号名：

```bash
bun apps/scripts/src/fetchTimeline.ts
# 打印 Fetched USER_DETAILS_BY_ID-<id> data 说明账号没问题
```

---

## 1. 阶段一：翻个人时间线

### 1.1 单页与循环的关系

`fetchTimeline.ts` 每次只抓一页，删不掉的三个动作：

1. 读 `cache/data/<userId>/cursor.txt` 作为起点（没有游标就是第一页）；
2. 抓一页，富化，写 `cache/data/<userId>/timeline-<screenName>-<毫秒时间戳>.json`；
3. 把返回的下一页游标写回 `cursor.txt`。

所以「抓完一个用户」= 反复跑这个脚本直到它说没有数据。

`apps/scripts/fetch.ts` 就是那个循环器：

```bash
# 默认 100 轮、单次 20 秒超时、失败重试 3 次
bun apps/scripts/fetch.ts

# 历史很长时放宽轮数；网络慢就放宽超时
bun apps/scripts/fetch.ts --max-tasks 500 --timeout-ms 40000

# 先看要跑什么，不真的抓
bun apps/scripts/fetch.ts --help
```

### 1.2 退出码就是判据

`fetch.ts` 只是解释 `fetchTimeline.ts` 的退出码，判断收敛全靠这张表：

| 退出码 | 含义 | 循环器行为 |
| --- | --- | --- |
| `0` | 抓到一页，有下一页 | 进入下一轮 |
| `104` | 这一页没有推文（时间线到底） | 打印 `No data` 后以 `0` 退出 |
| `129` | 限流 | 立刻中止，以 `1` 退出 |
| 其它非 0 | 临时失败（含 404、5xx、超时） | 间隔 1 秒重试，用完 `--max-retries` 以 `1` 退出 |

### 1.3 「一直 404 了」到底长什么样

`fetchTimeline.ts` 只在「推文数组为空」时退出 `104`。真正翻到头时 X 也可能直接回 404，此时 SDK 抛 `NotFoundError`，脚本没有 catch，进程以非 0 退出，被 `fetch.ts` 当成临时失败重试。

两种信号都要认：

```
# 信号 A：空页
[Task 12][Attempt 1] Executing...
 -> Result: No data. Timeline exhausted.

# 信号 B：404 重试耗尽
 -> Result: Non-zero Exit Code (1).
CRITICAL: Task 1 failed after 3 attempts.
```

看到 B 之前要确认 stderr 里的错误是 404。404 是时间线终点，401/403/429 是凭据或配额问题，处理完全不同（见第 6 节）。`@chilfish/tweet` 导出 `NotFoundError` / `RateLimitError` / `AuthError`，判类型比匹配 message 可靠：

```ts
import { NotFoundError } from '@chilfish/tweet'

try {
  await apiClient.fetchUserTimelineWithRepliesRaw(user.id, cursor)
}
catch (error) {
  if (error instanceof NotFoundError)
    console.log('时间线到底了，切搜索')
  throw error
}
```

翻到终点后 `cursor.txt` 里通常留着最后一页的游标，再跑一次会先重放那一页，然后才判定到底——这一页重复抓是正常的，合并阶段会去重。判定到底之后就可以停手了，别再为「把游标清干净」而删除 `cursor.txt`，那等于从头再翻一遍。

> 已知上限：X 的个人资料时间线只覆盖最近一段历史（通常说的 3200 条），更早的部分不会出现在时间线里。所以时间线跑完 ≠ 抓完了，必须进入第二阶段。

---

## 2. 阶段二：用搜索补历史

### 2.1 搜索接口的形状

`apiClient.searchTweetsRaw(filter, cursor?, count?)`：

- `filter.fromUsers` 限定作者，`startDate` / `endDate` 转成 `since:` / `until:`；
- `count` 每页上限约 20，不要指望加大它；
- 返回值 `{ tweets, cursor }`，`cursor` 为空表示这一窗搜完了。

`since:` / `until:` 由 `TweetFilter._dateToTwitterString()` 生成 `YYYY-MM-DD_HH:MM:SS_UTC`。`until:` 不含当天，相邻窗口要重叠一天，否则边界那天的推文两边都不收。

### 2.2 一个时间窗一个游标

要点是：**不要复用 `cursor.txt`**。它属于时间线，而且是**搜索脚本也会写它**——`fetchSearch.ts` 通过 `writeCursor()` 写到同一个 `cache/data/<userId>/cursor.txt`。跑完搜索再跑时间线，时间线会从搜索的游标开始，直接丢一大段。

正确做法：一个窗口一个独立游标，跑完就丢；窗口之间靠日期推进，不靠游标串联。

```ts
// apps/scripts/src/fetchSearchRange.ts（按需临时建，用完删）
import type { ITweetFilter } from '@chilfish/tweet'
import { NotFoundError } from '@chilfish/tweet'
import { apiClient, enrichmentService, userId } from './common'
import { toArchivedTweets } from './lib/tweet'
import { writeJson } from './utils'

const from = new Date(process.argv[2] ?? '2019-01-01T00:00:00Z')
const to = new Date(process.argv[3] ?? '2020-01-01T00:00:00Z')

const filter: ITweetFilter = { fromUsers: [userId], startDate: from, endDate: to }

const collected: unknown[] = []
let cursor = ''
let page = 0

while (true) {
  page++
  const data = await apiClient.searchTweetsRaw(filter, cursor).catch((error) => {
    if (error instanceof NotFoundError)
      return { tweets: [], cursor: '' }
    throw error
  })

  if (!data.tweets.length) {
    console.log({ page, action: 'search-empty', from, to })
    break
  }

  const enriched = enrichmentService.enrichTweets(data.tweets)
  collected.push(...toArchivedTweets(enriched))

  console.log({ page, thisPage: data.tweets.length, total: collected.length })

  if (!data.cursor)
    break
  cursor = data.cursor
}

if (collected.length > 0) {
  const stamp = from.toISOString().slice(0, 10)
  await writeJson(
    { tweets: collected, cursor: '', range: { from, to } },
    `data/${userId}/search-${stamp}-${Date.now()}.json`,
  )
}
```

窗口怎么切：

- 默认按 **7 天**切，一个窗口几页就结束，中断了只重跑这一天段；
- 窗口太长会提前返回空页，看起来像「这年没发推」，实际是搜索被截断。切细是验证手段；
- 每跑完一个窗口用推文数量对照下一节，数量明显不对就继续切细。

```bash
bun apps/scripts/src/fetchSearchRange.ts 2019-01-01T00:00:00Z 2019-01-08T00:00:00Z
```

### 2.3 不要用 `fetchSearch.ts` 做全量

它是给「增量抓最近一页」用的单页脚本，另外写死了 `endDate: new Date('2023-11-21')`，并且会覆盖 `cursor.txt`。抓历史用上面的窗口循环。

### 2.4 时间窗与时间线的关系

搜索会重复命中时间线已经抓到的推文，这是预期的。合并阶段按推文 id 去重，不要指望第二阶段「只补旧的」。

### 2.5 置顶推文不在时间线里

`fetchUserTimelineWithRepliesRaw` 返回的是按时间排列的推文，置顶推文（`user-<userId>.json` 的 `data.pinnedTweets`）不在其中。它的 id 可以单独 `fetchTweetRaw()` 后按 `toArchivedTweets` 写进 `data/<userId>/search-pinned-*.json`，让 `mergeData.ts` 一起合并。判断归档是否漏了置顶，先看 `merged.json` 里有没有这个 id。

另一类差额是已删除/不可见推文：`statusesCount` 与能抓到的条数本来就不总相等，差几条属于正常。

---

## 3. 游标与缓存的落点

跑之前先知道这些文件在哪、哪些能动：

```
apps/scripts/cache/
├─ user-<userId>.json                  # 用户资料缓存（TTL 1 小时，见下）
├─ raw/<userId>/                       # 每次请求的原始响应备份，排障用
│  ├─ USER_DETAILS_BY_ID-<userId>-<ts>.json
│  └─ USER_TIMELINE_AND_REPLIES-<userId>-<ts>.json
└─ data/<userId>/
   ├─ cursor.txt                       # 时间线游标（搜索也会写！）
   ├─ timeline-<screenName>-<ts>.json  # 每页一个文件
   ├─ search-<date>-<ts>.json          # 搜索窗口产物
   └─ merged.json                      # mergeData 的合并结果
```

| 想做的事 | 操作 |
| --- | --- |
| 从头重新翻时间线 | 删除 `cursor.txt` |
| 强制刷新用户资料 | 删除 `user-<userId>.json` |
| 保留现场排查 | 什么都别删，`raw/` 里是原始响应 |
| 重做某个搜索窗口 | 删除对应的 `search-*.json`，不影响时间线 |

用户资料缓存不是普通磁盘缓存：`getLocalCache()` 默认 TTL 1 小时，过期后文件仍在但下次读取会判过期并重新请求。`insertToDB.ts` 直接读这个文件，读的时候不看 TTL，所以入库前若资料太旧，先删掉再跑一次抓取。

`localCache.ts` 另有请求合并（同一个 key 的并发请求共用一次 fetch），调试时别期待重复请求能绕过它。

---

## 4. 合并与入库

两段都跑完之后：

```bash
bun apps/scripts/src/mergeData.ts   # 扫 data/<userId>/*.json → merged.json
bun apps/scripts/src/insertToDB.ts  # user-<userId>.json + merged.json → 库
```

`mergeData.ts` 的规则：

- 读目录下所有 `.json`，排除以 `merged` 开头的；
- 按推文 `id` 去重，按 `created_at` 倒序；
- 输出 `merged.json`。

`insertToDB.ts` 先 `createUser`，再 `createTweets`，两者都是 upsert，重复执行不会产生重复行。

多库时注意：`DATABASE_URL` 逗号分隔是给每日增量用的，这两个脚本只用第一个地址（主库）。

---

## 5. 验收

抓完先看数字，再入库，最后用 API 复核。

| 检查点 | 做法 | 期望 |
| --- | --- | --- |
| 页数是否连续 | `ls cache/data/<userId>/timeline-*.json \| wc -l` | 与循环日志的 Task 数一致 |
| 时间跨度是否到底 | 取 `merged.json` 里最早一条的 `created_at` | 接近该账号首条推文年份 |
| 去重后条数 | `mergeData.ts` 输出的 `uniqueTweets` | 大于等于 `timeline-*.json` 里最大的一页累计 |
| 与账号推文数对照 | `cache/user-<userId>.json` 的 `data.statusesCount` | 归档条数接近，差太多说明搜索窗口有洞 |
| 循环是否在原地打转 | 连续两轮产物条数不变、`cursor.txt` 内容不变 | 见第 6 节的空游标死循环 |
| 入库结果 | `GET /v3/tweets/stats/<screenName>` | 年份分布连续、无整年缺失 |

「整年缺失」通常不是账号没发推，而是那个时间窗的搜索被截断：把窗口切到 1 天重跑，能查出来就说明窗口太大。

---

## 6. 异常排查

先分清错误属于哪一类，别把所有非 0 都当网络抖动重试。

| 现象 | 判据 | 处理 |
| --- | --- | --- |
| 一直重试后 `exit 1`，stderr 含 404 / `NotFoundError` | 时间线到底 | 正常，进入第二阶段搜索 |
| `exit 129` 或 `PoolExhaustedError` | 全部 Key 限流冷却中 | 停下来等，或加 `TWEET_PROXY`；不要换账号继续打 |
| `AuthError` / 401 / 403 | Key 失效，或出口 IP 被拒 | 换 Key；数据中心出口通常需要代理 |
| `TWEET_KEYS is empty` | 变量没读到 | 检查 `.env` / `.env.dev`，确认 `readTweetKeys()` 能拿到 |
| `Invalid environment variables` | 通常是缺 `DATABASE_URL` | 补上，抓取阶段用不到它但 `env.server.ts` 要求必填 |
| `User not found` + `exit 104` | 账号名写错或已删号 | 核对 `userId`，确认账号存在 |
| 搜出来一页就空，但账号那年明显发过推 | 时间窗太大被截断 | 窗口切到 7 天甚至 1 天重试 |
| 相邻窗口边界漏推文 | `until:` 不含当天 | 让窗口重叠一天 |
| 时间线从半路开始 | `cursor.txt` 被搜索覆盖过 | 删掉 `cursor.txt` 重翻 |
| 每轮都成功但条数不变 | 这一页之后没有 `Bottom` 游标，`rawTweets.cursor` 为空，`fetchTimeline.ts` 不写 `cursor.txt`，下一轮又读旧游标 | 认作到底，改走搜索；不要靠 `--max-tasks` 硬顶 |
| 入库条数少于合并条数 | `merged.json` 是旧的 | 重跑 `mergeData.ts` 再入库 |

排障顺序：先看 `raw/<userId>/` 里最后一次原始响应的 `cursor` 与推文数，再看 `timeline-*.json` 是否写成功，最后才怀疑解析或入库。原始响应还在，就不用重新打网络。

---

## 7. 一天后如何增量

全量跑完之后，日常只需要：

```bash
bun apps/scripts/src/fetch-tweet-daily.ts
```

它按 `SYNC_SINCE`（默认 3 天前）从时间线首页往前翻，顺带刷新用户资料，写库；多库地址时对每个库并发跑一轮。`SYNC_MAX_PAGES` / `SYNC_CONCURRENCY` 是这一条的旋钮，不影响本文的全量流程。

时间线游标在新推文到来后会失效（首页已经变了），所以增量不走 `cursor.txt`，每次从首页开始。这也是为什么全量阶段的游标只对「往回翻历史」有意义。
