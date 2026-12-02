# 推文富卡片

> 本目录记录推文内嵌卡片的解析与渲染约定。范围：链接卡、媒体轮播卡、投票卡、Trending 卡、Space 卡。
> X Article（长文）暂不在此范围（本项目归档场景暂时用不到）。

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [carousel-card.md](./carousel-card.md) | `image_card` / `image_carousel` / `video_card` 的解析与渲染 |
| [poll-card.md](./poll-card.md) | 投票推文（文字 / 带图）的解析与只读展示 |
| [trending-card.md](./trending-card.md) | `jetfuel_attachment` → Trending 卡片增强 |
| [transaction-id.md](./transaction-id.md) | X client transaction ID 与外壳 cookie 修复 |

## 代码落点

| 层 | 文件 |
| --- | --- |
| 原始请求 | `@chilfish/tweet`（`src/lib/requests/Tweet.ts`） |
| 外壳 / transaction | `@chilfish/tweet`（`src/lib/transaction.ts` · `src/lib/services/public/FetcherService.ts`） |
| 卡片解析 | `@chilfish/tweet`（`src/lib/parse/{tweet,jetfuel,poll,space}.ts`） |
| 归档映射 | `apps/scripts/src/lib/tweet.ts`（SDK camelCase → 归档 snake_case） |
| 数据模型 | `packages/tweet-types/{card,poll,index}.ts`（归档契约） |
| 渲染 | `apps/web-react/app/components/tweet/{TweetCard,CarouselCard,PollCard,TrendingCard,TweetSpaceCard}.tsx` |

## 渲染顺序

在 `TweetNode` 中，正文之后的顺序固定为：

1. 投票卡（`tweet.poll`）
2. 媒体（`tweet.media_details`，图片 / 视频）
3. 媒体 alt 文本
4. 链接卡：Trending → 媒体轮播 → 普通卡（由 `TweetLinkCard` 内部分发）
5. Space 卡（`tweet.space`）
6. 引用推文（`tweet.quoted_tweet`）

同一份内容不重复渲染：Space / 文章 / 轮播卡承载的链接不再额外渲染成普通链接卡。

## 归档场景的差异

与在线 BFF 不同，本项目是离线归档阅读器：

- 媒体图片/视频统一走写死的代理：`proxyMedia()` 在绝对 http(s) URL 前拼 `https://proxy.chilfish.top/`（暂不做配置项）。统一出口是共享原语 `MediaImage` / `MediaVideo` / `AvatarImage`，因此推文媒体、头像、profile 横幅、Space/IG 头像、音乐封面等都自动代理；相对路径、本机地址（`LOCAL=1` 的本地桶）、data/blob 与已代理地址原样返回。直接使用原生 `<img>` 的少数位置（媒体墙缩略图、作者分隔头像、横幅、IG 音乐封面）显式调用 `proxyMedia()`。全站仍保留 `referrer=no-referrer` 兜底。
- 没有截图导出、翻译、AI Vision，卡片组件只负责只读展示。
- 没有读时回填：卡片解析在抓取入库时完成，旧数据重新抓取后自然升级。
