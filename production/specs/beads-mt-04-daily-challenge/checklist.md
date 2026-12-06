# Checklist: TODO-MT-04 每日同图挑战 + 7 日连胜奖励 + 开放数据域好友榜

> 关联：`production/specs/beads-mt-04-daily-challenge/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1190`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带未授权改动）
- [ ] 导出类型、函数签名、常量、几何与协议（`RankBoard`、`RANK_BOARDS`、`DAILY_KV_KEY`、`parseDailyFriendRows`、`pickDailyLevelIndex`、`computeDailyClearProgress`、`META_SAVE_VERSION(3)`、`META_MIGRATIONS[2]`、`GameMode`、`startDailyLevel`、`DAILY_CLEAR_PANEL_TITLE`、`RankPanel` 双 Tab、`DAILY_MENU_BTN`、`DAILY_GEO`）与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（不动 `systems-index.md §3`、`SAVE_VERSION(7)`、`palette.ts` / `wood-palette.ts`、`games/breakout/**`、S3 封箱夹具）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [ ] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`；`games/beads/src/**` 无 `import 'cc'` 及全局直访；`games/beads/opendata/**` 不 import 主域框架或业务代码
- [ ] L4/L5/L6：全程零 `Math.random()`（选图走 FNV-1a 确定性哈希）；`buildRenderModel()` 只读、视图层零状态零裸 `#rrggbb`/`rgba()`、`game/ → ui/ → view/` 依赖方向合规
- [ ] 热路径零分配：`CLEAR_OPTS_DAILY` 模块级冻结单例，每日选图/难度投影按日期键缓存于壳层（非每帧重算），`projectPlayShard` / `drawHud` / `drawDailyChallengePage` / `drawRankPanel` 无每帧临时数组或闭包分配，无无闸门 `console.log`
- [ ] 合同锁与协议生成：`packages/framework/contracts.lock.json` 经 `--freeze --approve-rfc=ADR-0035` 更新，`games/beads/opendata/src/protocol.generated.ts` 经 `pnpm run opendata:protocol` 生成，双门禁全绿

## 3. 测试覆盖与自动化门禁
- [ ] `games/beads/tests/daily-challenge.test.ts` 完整覆盖 `spec.md §6` Scenarios 1–6（含 K-089 反假绿、K-177 非法日期护栏、K-245 逐检查点快照断言）
- [ ] 既有锁单测同步且不削弱断言：`packages/framework/tests/core/opendata-protocol.test.ts`、`games/beads/tests/opendata/{protocol,rank-data}.test.ts`、`powerups.test.ts`、`cloud-sync.test.ts`、`rank-panel.test.ts`、`meta-menu-wall.test.ts`、`beads-shell.test.ts`
- [ ] `node tools/scripts/check-core-contracts.mjs` 与 `pnpm run opendata:protocol:check` 通过
- [ ] `pnpm run typecheck` 通过（含 `opendata/tsconfig.json`）
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest` 全绿（framework opendata + beads 每日/榜单/云同步/菜单/壳层/金样/封箱）
- [ ] `pnpm run verify` 全量门禁通过（记录 PASS / WARN / SKIP / FAIL 原文）

## 4. 视觉 / 金样本 / 框架镜像 / 真机声明
- [ ] 已执行 `pnpm run framework:sync` 同步全部 `framework` 与 `game` Cocos 镜像，且 `pnpm run framework:sync:check` 通过
- [ ] `wxg-t-298-ui-golden.json` 已在干净提交锚经 `ui-golden-capture.ts` 两遍自证官采更新，确认仅 5 个菜单底页态（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin`）漂移，其余 6 态（`play` / `pause` / `clear` / `fail` / `sprint-settle` / `finish`）sha 逐字节不变，且已在 `docs/architecture/ui-architecture-beads.md §12` 登记归因
- [ ] S3 封箱 `bead-style-seal.test.ts` 零修改夹具直接全绿
- [ ] 开放数据域真机项（微信 `setUserCloudStorage` / `getFriendCloudStorage` / `sharedCanvas` 定时重贴）按 `ADR-0035 §5.3` 如实标注「代码与协议/Mock 单测就绪，真机待复验（缺 AppID/真机环境）」

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1190` 完成状态与实测摘要
- [ ] `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` Track E `TODO-MT-04` 已勾选回填
- [ ] `pnpm run kb:sync -- --task=WXG-T-1190` 已执行并记录沉淀统计（新增 / 修改 / 激活 / 归档）
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
