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
- [ ] `[R]` 真机听检（不阻塞代码盲审）：复听本单 `sfx_place ×0.92` / 2–5 拍流珠 / 普通关柔和连击和弦，并同批复听尾单 `WXG-T-1185`（`sfx_timeup`）与 `WXG-T-1188`（组内换锚静默）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/BACKLOG.md`（核销 `WXG-T-1276/1277/1278`）、`production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 `2.8b`）与 `production/plans/2026-12-14-beads-gameplay-juice-upgrade.md` 已更新
- [ ] `pnpm run kb:sync -- --task=WXG-T-1286` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
