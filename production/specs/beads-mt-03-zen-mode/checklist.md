# Checklist: TODO-MT-03 禅意无倒计时重拼模式（Zen Mode）

> 关联：`production/specs/beads-mt-03-zen-mode/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1189`
> 执行端回填（2026-12-06，Trae / wxgame-handoff-exec）：§1–§4 全勾；§5 收尾项留待盲审 PASS 后执行。

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带未授权改动）
  - 实测改动面 = 白名单 16 份 `src/` + `tests/zen-mode.test.ts`（新增）+ `tests/poster-share.test.ts`（仅 Scenario 1 几何）+ 16 份 cocos 镜像（`framework:sync` 自动写入）+ 本交接包 tasks/checklist；`games/beads/package.json` 为他方并发脏文件，按 K-045 未触碰未提交。
- [x] 导出类型、函数签名、常量与几何（`GameMode`、`startZenLevel`、`ZEN_CLEAR_PANEL_TITLE`、`clearPanelLabel`、`GALLERY_GEO.cardBack/cardZen/cardShare`、`MetaAction`）与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（不动 `packages/framework/**`、`level-detail`、`SAVE_VERSION(7)`、`§3`、`palette.ts` / `wood-palette.ts`）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [x] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`（零新增 `src/` 文件 ⇒ 零新增 `.ts.meta`）
- [x] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src/**` 无 `import 'cc'` 及 `wx.`/`window.`/`document.` 全局直访
- [x] L4/L5/L6：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层零状态零裸 `#rrggbb`/`rgba()`、`game/ → ui/ → view/` 依赖方向合规
- [x] 热路径零分配：`CLEAR_OPTS_ZEN` 模块级冻结单例，`projectPlayShard` 与 `drawHud` / `drawClearPanel` 无每帧对象分配，无遗留无闸门 `console.log`

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/zen-mode.test.ts` 覆盖 `spec.md §6` Scenarios 1–6（8 条 it：0 心免体力、2000s 永不超时、道具/扩槽双保险禁用、过关零主线/LV-04/崩溃快照/回放污染、完工三钮闭环、主线游标还原、未通关/越界拦截；K-089 反假绿 + K-245 逐检查点重取快照）
- [x] `games/beads/tests/poster-share.test.ts` 仅更新 Scenario 1 纪念卡底部三钮几何断言，未削弱既有断言
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过（arch 仅存量 L1 编辑器产物 WARN，非本单引入）
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`zen-mode` / `poster-share` / `gallery` / `clear-panel` / `audio-cadence` / `effects-dispatch` / `snapshot-shards` / `ui-golden` / `bead-style-seal` / `beads-shell` / `in-level-snapshot` / `replay-page`）全绿
- [x] `pnpm run verify` 全量门禁通过：**PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（2026-12-06 20:16 实测）

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已执行 `pnpm run framework:sync` 同步全部 16 份 `games/beads/cocos/assets/scripts/game/**` 镜像（写入 16、未变 277、删除 0），且 `pnpm run framework:sync:check` 通过
- [x] 全部 11 态 `ui-golden.test.ts`（13 tests）与 S3 封箱 `bead-style-seal.test.ts`（12 tests）**零修改夹具直接全绿**

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1189` 完成状态与实测摘要
- [x] `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` Track E `TODO-MT-03` 已勾选回填
- [x] `pnpm run kb:sync -- --task=WXG-T-1189` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 独立盲审记录（2026-12-06，Neon·盲审轨）
- **审查范围**：`00e341c4..901d21e9`（Base `5252fb64` + 规划 `00e341c4` + 施工 `901d21e9`），共 37 件改动（`ctx/index.json`、`games/beads/src/**` × 16、`games/beads/cocos/assets/scripts/game/**` × 16、`tests/zen-mode.test.ts`、`tests/poster-share.test.ts`、`tasks.md`、`checklist.md`），零白名单外改动。
- **重点核验**：
  - `_startGalleryZen()`（`beads-shell.ts:1619-1632`）：显式调用 `this._cancelPageFx()` 清理转场残余 `pageFade`（与 `_openGallery` T-Fix-04 ③ 同源口径），再执行 `_phase.resetTo('play')` → `_emitOverlay(false)` → `play.startZenLevel(index)`，符合 `spec.md §3.2`。
  - `showMenu()`（`beads-shell.ts:1141-1160`）：在 `play.exitToMenu()` 清除 `mode`/`_zenSavedLevelIndex` 之前先读取 `const returnToGallery = this._zenReturnToGallery && this.play.mode === 'zen'` 并清零 `_zenReturnToGallery`，在 `if (returnToGallery)` 分支调用 `this._openGallery(true); return;` 使 `_emitOverlay(true)` 仅触发一次并保留 `_galleryArc`，符合 `spec.md §3.2`。
- **门禁实测**：定向 10 文件 161/161 passed（含 `zen-mode.test.ts` 8 例 + `poster-share.test.ts`）；`pnpm run verify` 26 PASS / 0 WARN / 0 SKIP / 0 FAIL（`check:arch` 仅存量 Cocos 770 编辑器文件提示）。
- **结论**：**PASS（零缺陷）**。
