# Checklist: 阶段 2 感官升级包 B——动作拍连击重做与触底声画同拍

> 关联：`production/specs/beads-phase2-combo-audio-sync/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1286`（收编 `WXG-T-1276` / `1277` / `1278` + `[P2-1]`）

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（13 源码 + 13 镜像 + 4 文档 + 6 随迁测试 + 1 新增测试 + 2 交接单；零新增 `games/beads/src/**/*.ts`，未触碰 `ctx/savings-baseline.json`）。**[授权随迁 2 件成对留痕 · 用户 2026-12-14 授权，一轮盲审正式追认 · T-Fix-03]**：① `tests/seal-fixture.ts`（`clearComboPresentations()` 静态帧清池，⛔ 零改期望 sha/kinds/total/复评台账）；② `tests/bead-style-settings.test.ts` TC-STY-06 观察窗期望事件集加 `'combo:up'`（T-1286 触底延迟点火语义，改档零响应三腿零削弱，见 tasks.md Task 4 注 3）
- [x] `systems-index.md` v2.24、`systems-index-changelog.md`、`audio-events.md`、`audio-spec.md` 与 `tuning/audio.ts` 同步更新（K-190），`check:frozen-values` A/B 面零漂移
- [x] `placeCadenceForBatch`、`AUDIO_PLACE_PENTATONIC_RATES`（1.682×）、`placeVolumeForRate`（-6%）、`MATERIAL_PLACE_RATE_MAX`（1.85）、`sfx_place`（×0.92）、普通关柔和连击和弦（0.65/0.72/0.78 + 里程碑 1.06×）、动作拍连击/半窗续期/触底同步点火、5 个新 `combo-vfx.ts` 纯函数与 10 个快照特效片字段均与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 任何 Out of Scope 事项（零改 `packages/framework/**`、`beads-game-types.ts`、`sprint.ts`、`ux-spec.md`、`assets/audio/**` 与金样本/封箱期望值）

## 2. 工程红线（L1–L5、§3.8 与 D6）
- [x] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：零 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态；新增 10 字段全部登记进 `FX_SHARD_FIELDS`
- [x] 热路径零分配：`placeCadenceForBatch` 返回冻结常量、`_pendingCombos`（4 槽）/ `_comboToasts`（4 槽）/ 顶点与包络 scratch 全预分配复用；源码零对象展开（过 `check:es5spread`）；零裸 hex
- [x] §3.8 与 D6 红线：零位移屏震、所有视觉包络单峰 0 往复（≤3Hz）、`AUDIO_HEARABLE_FLASH_HZ ≤ 3` 且单帧 `≤ 6`；工艺飘字零分数/零倍率/零常驻 HUD、自动钳在棋盘可视带内不压 HUD/托盘；`reduceMotion` 全链路退化；`[P2-1]` 邻珠 30ms 延迟窗不再覆写 `deniedS`

## 3. 测试覆盖与自动化门禁
- [x] `tests/combo-audio-sync.test.ts` 覆盖全部 Scenario 1–6，6 份随迁测试未削弱覆盖
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values` 通过
- [x] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 通过
- [x] 定向 `vitest`、`tests/ui-golden.test.ts`（13/13 零漂移）与 `tests/bead-style-seal.test.ts`（12/12 零漂移）全绿
- [x] `pnpm run verify` 全量门禁通过（PASS 26 / WARN 0 / SKIP 0 / FAIL 0）

## 4. 视觉基线、Cocos 镜像与真机人工门 `[R]`
- [x] 静态默认帧零新增图元，未修改任何金样本/封箱夹具期望值
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（镜像写入 13 件 = 白名单源码）
- [x] `[R]` 真机听检（开发版 **1.0.284**，2026-12-15 出码 / 2026-12-16 复核定档；出码腿 = 微信开发者工具 CLI 编辑器登录态，本机出口 IPv4 `38.60.126.42`，IPv6 出口 `2409:8a00:…` 不在白名单 ⇒ CI 腿 `-10008` 弃用）：
  - ① `sfx_place` ×0.92 音量档 ⇒ **合适**（首轮反馈「偏弱」经本轮复听已消除）；
  - ② 直填批 2–5 拍自适应流珠节奏 ⇒ **自然**；
  - ③ 连击和弦柔度 Lv1/Lv2/Lv3（0.65/0.72/0.78）与 Lv3 里程碑 ×1.06 ⇒ **柔和达标**；
  - ④ 末珠触底帧声画 ⇒ **同步不糊**；
  - ⑤ 尾单复听：`WXG-T-1185` `sfx_timeup` 三音下行叹息音型 / `WXG-T-1188` 组内换锚不重播选音静默 ⇒ **未报异常**。
  - 非本单遗留：连击 `×3`（Lv1）阶段视觉偏素等用户 6 条设计反馈（连击易达/挂钩通关/飘字美术/过场/托盘触控）已诊断待拍板，另立新单，不属本单缺陷。

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/BACKLOG.md`（核销 `WXG-T-1276/1277/1278`）、`production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 `2.8b`）与 `production/plans/2026-12-14-beads-gameplay-juice-upgrade.md` 已更新
- [x] `pnpm run kb:sync -- --task=WXG-T-1286` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 独立盲审结案记录（2026-12-14 · 二轮复审 PASS）
- **审查范围**：Base Commit `7413fed7` → 一轮施工 `1809596c`（并入 `887a1145`）→ 一轮盲审 `FAIL` 追 `T-Fix-01..03`（`f6d4f077`）→ 二轮返工 `ed27df18`。
- **裁决**：✅ **PASS**（零 P0 / 零 P1，1 条非阻断 P2 测试日志记注）。
- **T-Fix 复核结论**：
  - `T-Fix-01`（P1，已闭环）：`FeedbackFx.armComboPulse` 补活性守卫 `wasActive = _comboPulseElapsedMs >= 0 && _comboPulseTier > 0`，`_stepComboPulse` 到期清零全部 4 个脉冲标量；`writeSnapshot` 显式清零未使用尾槽 `toastActive..length-1`；`combo-audio-sync.test.ts` S7 新增 2 条回归单测锁死。
  - `T-Fix-02`（P1，已闭环）：`play-page.ts::diamondVertsInto` 修正为标准 2D 旋转矩阵 `(cx ± rx*c, cy ± rx*s)` / `(cx ∓ ry*s, cy ± ry*c)`；`combo-audio-sync.test.ts` S5 增补 `rot = π/4` 对角线正交（`|dot| < 1e-6`）、轴比 `0.55` 与主轴 `2r` 几何断言。
  - `T-Fix-03`（P2，已闭环）：`checklist.md §1` 成对登记 2 件用户授权随迁测试（`tests/seal-fixture.ts` + `tests/bead-style-settings.test.ts`）；`tests/audio-cadence.test.ts:372` 8 颗批测试标题与上界对齐中档 `placeCadenceForBatch(8)`（48ms / 4 拍）。
- **验证门禁（二轮全绿）**：
  - 定向 14 套件 Vitest：**14 / 14 文件，260 / 260 PASS**（含 `combo-audio-sync.test.ts` 11/11、`ui-golden.test.ts` 13/13 零漂移、`bead-style-seal.test.ts` 12/12 零漂移）。
  - `node tools/scripts/sync-framework-to-cocos.mjs --check`：**OK**（beads framework 128 + game 171）。
  - `node tools/scripts/check-frozen-values.mjs`：**STATUS: OK**（beads §3 88 可比 ｜ A 面 77 ｜ B 面 119，零漂移）。
  - `pnpm run verify`：**PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（58s，逐项无短路）。
  - `node tools/scripts/kb-sync.mjs --task=WXG-T-1286`：**新增 0 / 修改 0 / 激活 0 / 归档 0**（活跃库 263 条，无文件变更）。
- **非阻断 P2 记注**：`games/beads/tests/combo-audio-sync.test.ts:225-230`（S1 夹具在 `noAssemble` 下手动调 `grid.fill`/`setBead` 未更新 `conservation.mark()`，`tryDirectFill` 期间打印 1 行良性 stderr 守恒告警；仅属测试夹具日志噪音，非生产缺陷）。
- **真机人工门 `[R]`（不阻断代码结案）**：§4 真机复听 `sfx_place ×0.92` / 2–5 拍流珠 / 普通关柔和连击和弦，并同批复听尾单 `WXG-T-1185`（`sfx_timeup`）与 `WXG-T-1188`（组内换锚静默）。
