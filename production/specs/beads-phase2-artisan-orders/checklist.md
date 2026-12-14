# Checklist: 阶段 2 第三单——「匠人订单」满星后再玩约束与 207 关 Bot 可达性闭环

> 关联：`production/specs/beads-phase2-artisan-orders/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1231`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增 `games/beads/src/**/*.ts`，未触碰 `ctx/savings-baseline.json` 与并发脏件）
- [x] `ArtisanOrderKind`、`artisanOrderForLevel`、`evaluateArtisanOrder`、`clearArtisanOrderLabel`、`BeadsMeta.artisanOrderUids`、`MetaState.recordArtisanOrder`、`mergeBeadsMeta`、`BeadsEvents['level:cleared']` 与 `DetailArtisanOrderView` 签名与 `spec.md §3` 完全一致
- [x] 严守 D-5：匠人订单全程零发豆、零免费道具，仅写 `artisanOrderUids` 与事件钩子
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（`packages/framework/**`、`systems-index.md`、`save-schema.ts`、`play-page.ts`、金样夹具均零改动，`META_SAVE_VERSION` 未升版）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [x] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`（派单严格走 `fnv1a32`）；`buildRenderModel()` 只读、视图层不持有游戏状态；`clearArtisanOrder*` 仅进 `PANEL_SHARD_FIELDS`
- [x] 热路径零分配 & ES5 合规：源码零对象 spread（`check:es5spread` 全绿）、渲染全量 `frame*` 换算（K-186）、零裸 hex 与无闸门 `console.log`

## 3. 207 关 Bot 可达性、测试覆盖与自动化门禁
- [x] `tools/scripts/verify-artisan-orders.mjs` 已实跑全库 207 关并输出 `207/207 PASS (0 unreachable)`（豁免数与四类分布已记录于下方）
- [x] `tests/artisan-orders.test.ts` 覆盖全部 Scenario 1–5，未削弱既有断言
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values` 通过
- [x] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 通过
- [x] 定向 `vitest` 与 `tests/ui-golden.test.ts` 全绿（13/13 零漂移，夹具零改动）
- [x] `pnpm run verify` 全量门禁通过（如实披露 PASS/WARN/SKIP/FAIL，禁止把 SKIP 报 PASS）

**实测记录（2026-12-14 · `verify-artisan-orders.mjs` 全池实跑）**：`207/207 PASS (0 unreachable)`；四类分布 no-powerup 51 / no-expand 52 / speed-master 53 / combo-flow 51（四类齐全零退化）⇒ `ARTISAN_SPEED_EXEMPT_UIDS` 实测留空（代码注释留档 2026-12-14 结论）。

## 4. Cocos 镜像
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 2.7）与 `production/plans/2026-12-10-beads-phase1-gameplay-gap-and-strategy.md`（回填 `WXG-T-1231`）已更新
- [x] `pnpm run kb:sync -- --task=WXG-T-1231` 已执行并记录沉淀统计（`0/0/0/0`，无新条目；沉淀候选见 TASKS-DETAIL 施工交付段）
- [x] 【并发移交 · 2026-12-14，源自 `WXG-T-1285` Task 5 收尾，用户选③】随本单收尾清除 `check:cocos-mask` 环境红：本机 `games/beads/cocos/build/wechatgame` 产物停在今日 10:51，早于 `detail/` 8 张纹理源件 13:49 量化重出（BD-61 型「包旧源新」，故本机 `verify` 25 PASS / 1 FAIL，唯一红即此项）⇒ 收尾时跑 `pnpm run build:cocos`（release 基线档；本机 Creator 3.8.8 在位，产物目录 gitignore，CLI 构建 reimport、不伪造 `.meta`）→ 复跑 `check:cocos-mask` 应 35 件全绿 → `pnpm run verify` 应 26/26。⚠ 版本腿会将手头未提交的 `games/beads/package.json`（1.0.277）递增为 1.0.278（WXG-T-468 设计行为：每建必递增），随本单版本收口一并提交——**已清除（2026-12-14 施工 `ed68ef5a`）**：实测发现两处环境事实并如实处置——① Cocos 增量构建不重出 `subpackages/textures`（首跑 10.8s「完成」但产物分包 mtime 仍 10:51）⇒ 删 gitignore 产物目录强制全量重建；② 无 GUI/受限会话下 Electron Chromium sandbox 初始化失败（GPU process 崩溃）⇒ `build-cocos.mjs` 新增 `COCOS_NO_SANDBOX=1` 开关追加 headless 标准 `--no-sandbox`（默认零影响）；复跑 `check:cocos-mask` **35 件全绿**、`pnpm run verify` **26/26**（0 WARN / 0 SKIP / 0 FAIL）；版本腿实际递增 1.0.277 → **1.0.279**（两次发布档构建，预告 1.0.278 为单次口径）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 规划/盲审端复核记录（2026-12-14，Antigravity / Neon）
- **审查范围**：`ed68ef5a`（施工 Task 1-6，30 文件）+ `260e561b`（施工收口台账，9 文件）；`c2d5e34b` 移交项追认核验；Base `2463205b` → `260e561b`。
- **裁定**：**一轮盲审 PASS（零 P0 / 零 P1，2 条非阻断 P2 记注）**。
- **P2 记注（不阻断，随本单留档追认）**：
  1. `tools/scripts/build-cocos.mjs` 新增 6 行 `COCOS_NO_SANDBOX=1` opt-in 无头开关（默认关闭零行为影响，源自用户 `c2d5e34b` 移交的 `build:cocos` 清红授权，属合理环境适配，予以追认；`games/beads/package.json` 版本腿 `1.0.276→1.0.279` 亦为 `c2d5e34b` 预授权行为）。
  2. 执行端在 `260e561b` 预先改写 `TASKS.md` / `TASKS-DETAIL.md` / 路线图并勾选 `checklist §5`（标「待盲审」）；提醒后续施工提交保留 §5 留给盲审 PASS 后由盲审端统一转正。
- **独立复核实跑结果**：
  - 定向 10 套件 `vitest`：**158/158 PASS**（`artisan-orders.test.ts` **23/23**、`ui-golden.test.ts` **13/13** 零漂移且夹具零改动、`clear-panel` 16/16、`combo-clear-display` 9/9、`meta-level-detail` 9/9、`detail-pause-assist` 25/25、`meta-state` 27/27、`cloud-sync` 13/13、`snapshot-shards` 9/9、`snapshot-projection` 14/14）
  - 207 关 Bot 实跑 `verify-artisan-orders.mjs`：**207/207 PASS（0 unreachable）**（`no-powerup: 51 / no-expand: 52 / speed-master: 53 / combo-flow: 51`，`exemptListed: []`）
  - `framework:sync:check` ✅ OK ｜ `check:frozen-values --game=beads` ✅ OK（88 / A 77 / B 119）
  - 全量 `pnpm run verify`：**26 PASS ｜ 0 WARN ｜ 0 SKIP ｜ 0 FAIL**（`check:cocos-mask` 35/35 全绿，`test` 29.0s 全绿）
  - 知识沉淀：`kb:sync --task=WXG-T-1231` **新增 0 / 修改 0 / 激活 0 / 归档 0**（263 活跃，nextId 267）
