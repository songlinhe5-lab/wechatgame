# Checklist: TODO-MT-04 每日同图挑战 + 7 日连胜奖励 + 开放数据域好友榜

> 关联：`production/specs/beads-mt-04-daily-challenge/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1190`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带未授权改动）。**执行期用户授权追补三项**（2026-12-06，已登记 §4）：`tests/meta-state.test.ts`（version 2→3）、`tests/bead-style-settings.test.ts`（穷尽集补 `'daily'`）、`games/breakout/cocos/assets/scripts/framework/**`（sync 跨游戏镜像）；并发会话脏文件（`games/beads/package.json`、`ad-placements.ts`、`tuning/gameplay.ts`、`systems-index*.md`）全程未触碰未提交（K-045）
- [x] 导出类型、函数签名、常量、几何与协议（`RankBoard`、`RANK_BOARDS`、`DAILY_KV_KEY`、`parseDailyFriendRows`、`pickDailyLevelIndex`、`computeDailyClearProgress`、`META_SAVE_VERSION(3)`、`META_MIGRATIONS[2]`、`GameMode`、`startDailyLevel`、`DAILY_CLEAR_PANEL_TITLE`、`RankPanel` 双 Tab、`DAILY_MENU_BTN`、`DAILY_GEO`）与 `spec.md §3` 完全一致。**两项用户裁定偏差已登记 spec**：① §3.2 移位判据改「昨日最终选图」（2026-12-06 裁定，修三日碰撞链反例）；② §3.4「零改动 BeadsSnapshot 字段」下品质分经 `score` 槽复用投影、奖励原因行派生（2026-12-06 裁定）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（`systems-index.md §3` / `SAVE_VERSION(7)` / `palette.ts` / `wood-palette.ts` / S3 封箱夹具零改动；`games/breakout/**` 仅 `framework:sync` 机械镜像刷新 = §4 授权追补项）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [x] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`（`check:arch` 的 616 件 WARN 为编辑器生成件存量口径，非本单引入）
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`；`games/beads/src/**` 无 `import 'cc'` 及全局直访；`games/beads/opendata/**` 不 import 主域框架或业务代码（`check:arch` OK）
- [x] L4/L5/L6：全程零 `Math.random()`（选图走 FNV-1a 确定性哈希）；`buildRenderModel()` 只读、视图层零状态零裸 `#rrggbb`/`rgba()`、`game/ → ui/ → view/` 依赖方向合规
- [x] 热路径零分配：`CLEAR_OPTS_DAILY` 模块级冻结单例，每日选图/难度投影按日期键缓存于壳层（`_dailyCache` 就地覆写 + 每帧仅一次字符串比较），`projectPlayShard` / `drawHud` / `drawDailyChallengePage` / `drawRankPanel` 无每帧临时数组或闭包分配，无无闸门 `console.log`
- [x] 合同锁与协议生成：`packages/framework/contracts.lock.json` 经 `--freeze --approve-rfc=ADR-0035` 更新（+3 符号 / 1 类型变更），`games/beads/opendata/src/protocol.generated.ts` 经 `pnpm run opendata:protocol` 生成，双门禁全绿

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/daily-challenge.test.ts` 完整覆盖 `spec.md §6` Scenarios 1–6（25 例全绿；含 K-089 反假绿、K-177 非法日期护栏、K-245 逐检查点快照断言；S1 三日碰撞链反例经 2026-12-06 裁定转绿）
- [x] 既有锁单测同步且不削弱断言：`packages/framework/tests/core/opendata-protocol.test.ts`（补真导出对拍腿）、`games/beads/tests/opendata/{protocol,rank-data}.test.ts`、`powerups.test.ts`、`cloud-sync.test.ts`、`rank-panel.test.ts`（+7 双 Tab 例）、`meta-menu-wall.test.ts`、`beads-shell.test.ts`（10→11 钮）；另同步 `meta-state.test.ts` / `bead-style-settings.test.ts`（§4 授权追补）
- [x] `node tools/scripts/check-core-contracts.mjs` 与 `pnpm run opendata:protocol:check` 通过
- [x] `pnpm run typecheck` 通过（含 `opendata/tsconfig.json`）
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过（verify 内逐项 ✅）
- [x] 定向 `vitest` 全绿（framework opendata 24 + beads 每日 25 / 榜单 31 / 云同步+powerups 38 / 菜单+壳层+金样+封箱 151+13+31）
- [~] `pnpm run verify`：**PASS 25 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 1** —— 唯一红项 `selftest:fast`（exit 1），根因 = 其内嵌 `ctx:check` B 项：`production/specs/beads-mt-05-positive-iaa/spec.md` 8401 > 8000 tok（**他单规划包入 HEAD 引入，与本单零关联**；K-243 不代修）。mt-05 侧拆分或豁免后即回绿

## 4. 视觉 / 金样本 / 框架镜像 / 真机声明
- [x] 已执行 `pnpm run framework:sync` 同步全部 `framework` 与 `game` Cocos 镜像（beads framework 128 + game 168；breakout framework 128 + game 16），且 `pnpm run framework:sync:check` 通过
- [x] `wxg-t-298-ui-golden.json` 已在功能干净锚 `1b47fdf0` 经官方 `ui-golden-capture.ts` 两遍自证官采更新（十一帧确定性 PASS），实测**恰 5 菜单底页态漂移**（每态 +3 命令 = 钮面 rect + 文案 text + 红点 circle；total 1564→1567 / 4875→4878 / 4875→4878 / 1617→1620 / 1606→1609），其余 6 态 sha 逐字节不变；`ui-golden.test.ts` 对拍 13/13 绿；§12 归因登记已写入（WXG-T-1186 同构判例）。⚠ **夹具 + §12 的入库提交被外部 ctx 预算门阻塞**（`beads-mt-05-positive-iaa/spec.md` 超限 ⇒ 一切含 `.md` 的提交被 pre-commit 拦），待 mt-05 侧修复后随收尾批提交
- [x] S3 封箱 `bead-style-seal.test.ts` 零修改夹具直接全绿（`wxg-t-211-s3-seal.json` 未入本单任何提交）
- [x] 开放数据域真机项（微信 `setUserCloudStorage` 单键 `beads_daily_score` / `getFriendCloudStorage` 按日过滤 / `sharedCanvas` 定时重贴）按 `ADR-0035 §5.3` 如实标注：**代码与协议/Mock 单测就绪，真机待复验（缺 AppID/真机环境）**

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1190` 完成状态与实测摘要
- [ ] `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` Track E `TODO-MT-04` 已勾选回填
- [ ] `pnpm run kb:sync -- --task=WXG-T-1190` 已执行并记录沉淀统计（新增 / 修改 / 激活 / 归档）
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
