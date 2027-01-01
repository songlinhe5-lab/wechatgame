# Tasks: Block Blast M3（纯 IAA 商业化双态闭环、Banner 适配、构建收口与删 `platform/` 冗余）

> 关联 Spec：`production/specs/block-blast-m3-iaa-wechat-release/spec.md` ｜ Task ID：`WXG-T-1513`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 在 `/Users/stephenhe/Development/wechatgame-block-blast`（分支 `block-blast/develop`）执行任务 `production/specs/block-blast-m3-iaa-wechat-release/`：
1. 完整阅读 `production/specs/block-blast-m3-iaa-wechat-release/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-111 / K-124 / K-156 / K-260 / K-102` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、零 L0 冻结契约改动、热路径零分配、`BlockBlastBootstrap.ts` 零裸 `wx.` 访问、零敏感值入仓）；不得触碰 `packages/framework/src/contracts/**`、`packages/framework/src/core/**`、`games/block-blast/src/core/**`、`systems-index.md §3`、`pnpm-lock.yaml` 与 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync && node tools/scripts/sync-framework-to-cocos.mjs --check && pnpm run check:contracts && ./node_modules/.bin/tsc -p packages/framework/tsconfig.json --noEmit && ./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit && ./node_modules/.bin/tsc -p tsconfig.harness.json --noEmit && node tools/scripts/check-frozen-values.mjs --game=block-blast && pnpm run check:es5spread && pnpm --filter @wxgame/framework test && pnpm --filter @wxgame/block-blast test && node tools/scripts/build-cocos.mjs --game=block-blast --no-build`，更新 `checklist.md` 并回传工具调用清单。
5. 不要执行 `git commit` 或 `git push`（由盲审端 PASS 后统一收尾）。
```

## Tasks

- [ ] Task 1: 框架层薄 `BannerAdPort` 与 `build-cocos.mjs` Banner 配置注入
  - [ ] SubTask 1.1: 扩展 `MiniGameDriver` 与 `WechatMiniGameDriver` 支持 `createBannerAd`
    - **目标文件**：`packages/framework/src/platform/minigame/driver.ts`、`packages/framework/src/platform/minigame/drivers/wechat.ts`
    - **具体改法**：按 `spec.md §3.1` 新增 `RawBannerAdStyle`、`RawBannerAdResizeEvent`、`RawBannerAdInstance` 与可选 `createBannerAd`；`WxApi` 补 `createBannerAd?`、`buildWechatCaps` 补 `'banner-ad'`；零改动 L0 `contracts/**`
    - **验证命令**：`./node_modules/.bin/tsc -p packages/framework/tsconfig.json --noEmit && pnpm run check:contracts`
  - [ ] SubTask 1.2: 新增 `banner-ad.ts` 并接入 `MiniGamePlatform` 与 `platform/index.ts`
    - **目标文件**：`packages/framework/src/platform/minigame/banner-ad.ts`、`packages/framework/src/platform/minigame/minigame-platform.ts`、`packages/framework/src/platform/index.ts`
    - **具体改法**：按 `spec.md §3.1` 实现 `BannerAdPort`、`NoopBannerAdPort`、`MiniGameBannerAdPort`（≤140L，空 `adUnitId` 不建实例、`onResize` 贴底并广播、`onError` 静默吞错、`destroy` 全解绑）并重导出
    - **验证命令**：`./node_modules/.bin/tsc -p packages/framework/tsconfig.json --noEmit && pnpm run check:contracts`
  - [ ] SubTask 1.3: `build-cocos.mjs` 补齐 `WECHAT_BANNER_AD_UNIT_ID` 注入
    - **目标文件**：`tools/scripts/build-cocos.mjs`
    - **具体改法**：仅改 `stagePlatformConfig`：trim 非空才写入 `platform-config.js` 的 `bannerAdUnitId`，日志打印 `Banner位 有/无`
    - **验证命令**：`node tools/scripts/build-cocos.mjs --game=block-blast --no-build`

- [ ] Task 2: `ad-placements.ts`、`AdCoordinator.ts` 与删除冗余 `platform/`
  - [ ] SubTask 2.1: 新增 `ad-placements.ts`（白名单解析器）
    - **目标文件**：`games/block-blast/src/config/ad-placements.ts`
    - **具体改法**：按 `spec.md §3.3` 实现 `BLOCK_BLAST_AD_PLACEMENTS`、`BLOCK_BLAST_INTERSTITIAL_PLACEMENTS`、`DEFAULT_BLOCK_BLAST_SHARE`、`resolveBlockBlastPlatformConfig` 与 `resolveBlockBlastBannerUnitId`（≤120L）
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`
  - [ ] SubTask 2.2: 新增 `AdCoordinator.ts`（双态 IAA 编排器）
    - **目标文件**：`games/block-blast/src/game/AdCoordinator.ts`
    - **具体改法**：按 `spec.md §3.4` 实现冷启动每局免费 1 次换一换/复活、正式 IAA 激励成败与单飞锁、插屏前 2 局免打扰与 60s 冷却判定、Banner `playing` 显隐与 `onResize` 绑定释放（≤180L，零 `wx`/`cc`/DOM）
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`
  - [ ] SubTask 2.3: 删除重复未接线的 `games/block-blast/platform/` 并更新 `concept.md`
    - **目标文件**：删除 `games/block-blast/platform/AdAdapter.ts`、`games/block-blast/platform/StorageAdapter.ts`；修改 `games/block-blast/design/concept.md`
    - **具体改法**：移除两个未接线文件与空目录，仅更新 `concept.md` 中过时的 `platform/` 目录说明
    - **验证命令**：`test ! -e games/block-blast/platform && echo "PLATFORM_REMOVED"`

- [ ] Task 3: `BlockBlastGame`、`JuiceSystem`、`index.ts` 与 `BlockBlastBootstrap.ts` 接线
  - [ ] SubTask 3.1: `BlockBlastGame` 接入 `AdCoordinator`、动态 Banner 高度、分享与 M2 P2-2
    - **目标文件**：`games/block-blast/src/game/block-blast-game.ts`、`games/block-blast/src/juice/JuiceSystem.ts`、`games/block-blast/src/index.ts`
    - **具体改法**：按 `spec.md §3.5` 接线 `bannerAd`、`syncLayout`、`refreshTray`/`revive` 双态上限与文案、`enterGameOver` 插屏频控与持久化、主被动分享、`dispose()`；`JuiceSystem.onAllClear` 飘字改为 `'完美清盘 +200'`；`refreshTray`/`revive` 补调 `this.juice.onTrayDeal()`；从 `index.ts` 导出新增模块
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit && pnpm --filter @wxgame/block-blast test`
  - [ ] SubTask 3.2: 收口 `BlockBlastBootstrap.ts` 生产配置注入、动态高与 Banner 创建
    - **目标文件**：`games/block-blast/cocos/assets/scripts/BlockBlastBootstrap.ts`
    - **具体改法**：按 `spec.md §3.5` 覆写 `createPlatformConfig()`、`useDynamicHeight()`（返回 `true`）与 `createGame()`（经 `this.getHostEnv()` 取平台，零裸 `wx.` 访问），构造 `bannerAd` 与调试开关透传
    - **验证命令**：`./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit`

- [ ] Task 4: 聚焦单测、Cocos 镜像同步与全套门禁自验
  - [ ] SubTask 4.1: 新增框架 Banner 单测与 Block Blast M3 单测（各 ≤ 400L）
    - **目标文件**：`packages/framework/tests/platform/banner-ad.test.ts`、`games/block-blast/tests/m3-iaa-banner-share.test.ts`
    - **具体改法**：覆盖 `spec.md §6` 全部 6 组正常/边界/异常场景（空 `adUnitId` 不建实例、`onResize` 贴底与广播、错误静默吞掉、冷启动双免费 1 次、正式 IAA 激励成败与 reject 兜底、插屏前 2 局与 60s 冷却持久化、Banner `playing` 显隐与 `bannerSafeGap >= 40`、`__proto__` 防注入、主被动分享、`'完美清盘 +200'` 与 `onTrayDeal()`）
    - **验证命令**：`pnpm --filter @wxgame/framework test && pnpm --filter @wxgame/block-blast test`
  - [ ] SubTask 4.2: 同步 Cocos 镜像并跑通全套门禁
    - **目标文件**：`games/{beads,block-blast,breakout}/cocos/assets/scripts/framework/**`、`games/block-blast/cocos/assets/scripts/game/**`（由脚本生成）
    - **具体改法**：执行 `pnpm run framework:sync` 并逐项跑通验证命令
    - **验证命令**：`pnpm run framework:sync && node tools/scripts/sync-framework-to-cocos.mjs --check && pnpm run check:contracts && ./node_modules/.bin/tsc -p packages/framework/tsconfig.json --noEmit && ./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit && ./node_modules/.bin/tsc -p tsconfig.harness.json --noEmit && node tools/scripts/check-frozen-values.mjs --game=block-blast && pnpm run check:es5spread && pnpm --filter @wxgame/framework test && pnpm --filter @wxgame/block-blast test && node tools/scripts/build-cocos.mjs --game=block-blast --no-build`

## Task Dependencies

- Task 2 可与 Task 1 并行推进
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
