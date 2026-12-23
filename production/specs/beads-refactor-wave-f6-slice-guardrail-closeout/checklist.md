# Checklist: Wave F6 · 切片目录扩编与体量棘轮收紧

> 关联：`production/specs/beads-refactor-wave-f6-slice-guardrail-closeout/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1411`

## 1. 契约与白名单
- [x] 仅修改 `check-architecture.mjs`、`arch-baseline.json` 与本包 `tasks.md` / `checklist.md`
- [x] `spec.md` 文首含「上下文读取预算声明」
- [x] F1 / `WXG-T-1410` 已闭合后才开工
- [x] `BEADS_SLICE_DIRS` 含原 9 项 + §3.1 新增 8 项，合计 17
- [x] `BEADS_SLICE_HOSTS` 已追加 8 条，嵌套前缀位于短前缀之前
- [x] 42 条棘轮已收到开工实测，键集未增删，`tuningBarrelMaxFanIn` 仍为 40
- [x] 未宣称 beads 拆分候选清零；未归档规划；未移交 Track 5
- [x] 未触碰 `spec.md §5` Out of Scope

### 1.1 开工基线（K-051 / K-183）
- 开工 HEAD：`bef774b9e`（F1 提交 `010b82f68` 之上另落两笔 docs 提交 `146b3065c`、`bef774b9e`，无业务代码变化）。
- F1 扇入实测：`analyze-beads-arch.mjs --json → tuningBarrelFanIn.count = 2`（远低于 F1 引入的 `tuningBarrelMaxFanIn: 40`）。
- 8 个新目录同级 / 反引宿主复扫（对应 §3.2）：
  - `game/beads-game/board-camera/` → 3 条 sibling 全 `import type`；无宿主反引。
  - `game/beads-game/wiring/` → 无 sibling、无宿主反引。
  - `game/cloud-sync/` → 1 条 sibling `sync-ops.ts -> announcements-and-policy.ts` 为 `import type`；无宿主反引。
  - `view/bead-render/` → 3 条 sibling 全 `import type` 且 peer 为 `types.ts`（既有 `types.ts` 共享叶豁免）。
  - `view/meta-layout/` `view/scene-vfx/` `view/skins-content/` → 无 sibling、无宿主反引。
  - `view/play-page/draw-grid/` → 5 条 sibling 全 `import type` 且 peer 为 `base-helpers.ts`；无宿主反引。
- 结论：0 条 runtime sibling 边、0 条宿主反引 ⇒ `legacySiblingEdges` 保持 7、`legacyBackwardEdges` 保持 10，selftest 结构精确断言 `7 / 10 / 42` 全部维持原值。

### 1.2 42 条棘轮实测（`lines / tokens` · 全部 ≤ 原基线，无放宽）
| key | measured | old baseline | Δ |
|---|---|---|---|
| config/audio-voices.ts | 657 / 7427 | 716 / 7668 | -59 / -241 |
| config/tuning/bead-style.ts | 458 / 9638 | 472 / 9928 | -14 / -290 |
| game/beads-game.ts | 2125 / 33017 | 3014 / 53064 | -889 / -20047 |
| game/beads-game/board-camera-controller.ts | 424 / 4703 | 1223 / 13808 | -799 / -9105 |
| game/beads-game/board-interaction-coordinator.ts | 880 / 14324 | 904 / 14671 | -24 / -347 |
| game/beads-game/boot-setup-coordinator.ts | 556 / 9341 | 571 / 9539 | -15 / -198 |
| game/beads-game/feedback-fx.ts | 848 / 12550 | 877 / 12858 | -29 / -308 |
| game/beads-game/feedback-fx/flight-pool.ts | 510 / 7216 | 529 / 7390 | -19 / -174 |
| game/beads-game/panels-rank-ad-coordinator.ts | 634 / 8333 | 651 / 8500 | -17 / -167 |
| game/beads-game/powerup-coordinator.ts | 693 / 10452 | 715 / 10735 | -22 / -283 |
| game/beads-game/run-flow-coordinator.ts | 582 / 8043 | 599 / 8240 | -17 / -197 |
| game/beads-game/snapshot-projection.ts | 754 / 12321 | 781 / 12626 | -27 / -305 |
| game/beads-game/step-hint-coordinator.ts | 644 / 10037 | 661 / 10252 | -17 / -215 |
| game/beads-shell.ts | 895 / 15031 | 1529 / 25663 | -634 / -10632 |
| game/beads-shell/meta-action-coordinator.ts | 624 / 9539 | 639 / 9780 | -15 / -241 |
| game/cloud-sync.ts | 455 / 4614 | 1607 / 16684 | -1152 / -12070 |
| game/meta-save-schema.ts | 764 / 10370 | 799 / 10626 | -35 / -256 |
| game/misplaced-assembler.ts | 568 / 6032 | 590 / 6199 | -22 / -167 |
| game/save-schema.ts | 888 / 12083 | 919 / 12396 | -31 / -313 |
| systems/clear-panel.ts | 540 / 6614 | 561 / 6776 | -21 / -162 |
| systems/idle-hint.ts | 537 / 5541 | 557 / 5683 | -20 / -142 |
| systems/powerups.ts | 789 / 10132 | 822 / 10436 | -33 / -304 |
| systems/rank-panel.ts | 549 / 5345 | 568 / 5481 | -19 / -136 |
| view/bead-render.ts | 248 / 3008 | 1530 / 24015 | -1282 / -21007 |
| view/bead-tint-mask.ts | 535 / 6824 | 561 / 7014 | -26 / -190 |
| view/gallery-view.ts | 637 / 7975 | 651 / 8162 | -14 / -187 |
| view/menu-signage.ts | 713 / 11891 | 748 / 12203 | -35 / -312 |
| view/meta-layout.ts | 494 / 6364 | 1163 / 15498 | -669 / -9134 |
| view/meta-menu.ts | 839 / 13078 | 858 / 13381 | -19 / -303 |
| view/meta-types.ts | 743 / 11485 | 762 / 11787 | -19 / -302 |
| view/palette.ts | 784 / 12024 | 808 / 12385 | -24 / -361 |
| view/play-page/draw-combo-vfx.ts | 785 / 10966 | 830 / 11240 | -45 / -274 |
| view/play-page/draw-grid.ts | 241 / 4650 | 1583 / 26393 | -1342 / -21743 |
| view/play-page/draw-hud.ts | 639 / 7987 | 671 / 8135 | -32 / -148 |
| view/play-page/draw-tray.ts | 702 / 13043 | 714 / 13319 | -12 / -276 |
| view/replay-page.ts | 539 / 5977 | 562 / 6107 | -23 / -130 |
| view/scene-vfx.ts | 101 / 991 | 1136 / 12946 | -1035 / -11955 |
| view/settings-content.ts | 566 / 7338 | 587 / 7523 | -21 / -185 |
| view/signin-content.ts | 796 / 9366 | 816 / 9605 | -20 / -239 |
| view/skins-content.ts | 289 / 2979 | 1414 / 15125 | -1125 / -12146 |
| view/view-model/clear-panel.ts | 545 / 7620 | 566 / 7783 | -21 / -163 |
| view/wood-controls.ts | 644 / 7686 | 662 / 7900 | -18 / -214 |

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] 零改 `games/**` 业务源码与测试
- [x] 未放宽任何棘轮或 `newFileLimits`

## 3. 测试覆盖与自动化门禁
- [x] `pnpm run check:arch` 通过（0 violation，2 WARN 属既存观察项：R-7-long 51 个 >120 行函数 + L1 cocos 编辑器产物计数，与 F6 无关）
- [x] `pnpm run check:arch:selftest`：`PASS=100 / FAIL=0`；F1 基线 89 + Wave F6 新增 11 = 100；快照计数保持精确相等（`legacySiblingEdges=7` / `legacyBackwardEdges=10` / `fileRatchets=42` / `tuningBarrelMaxFanIn=40` / `newFileLimits=500/7500` / `version=1`）
- [x] 新目录隔离用例已补且全绿：8 条同级 runtime 拦截 + 3 条嵌套目录反引对应宿主拦截（`board-camera → board-camera-controller.ts`、`wiring → beads-game.ts`、`view/play-page/draw-grid → draw-grid.ts`）
- [x] `pnpm run check:split-candidates` 仍列出 `games/beads/src/game/beads-game.ts`（2125L ×162 次改动，STATUS: WARN，符合 spec §3.5「beads 候选未清零，属本次拍板预期」）
- [x] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 通过（详见 §3.6）
- [x] `pnpm run verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**（WARN = check:split-candidates 观察项，非本单引入）

### 3.6 定向门禁复跑摘要
- `pnpm run check:arch`：`beads guardrails: 280 files (42 ratcheted, 3 generated-exempt)` · OK / 2 WARN
- `pnpm run check:arch:selftest`：`PASS=100 FAIL=0`
- `pnpm run check:split-candidates`：beads 候选 = `games/beads/src/game/beads-game.ts` 2125L，breakout 登记不动项 = `games/breakout/src/game/breakout-game.ts` 1227L（未变）
- `pnpm run verify`：28 步全绿（1 WARN 同上），`typecheck` 5.3s、`test` 44.3s、`selftest:fast` 10.0s 无回归

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [x] 不适用（本单零业务与零渲染改动）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1411` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1411` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 8. 施工登记（供盲审 / 规划端追认）
- **白名单外只报不修（K-243）**：开工前工作树曾见 `ctx/BUDGET.md`、`ctx/hot-files.md`、`ctx/index.json`、`production/BACKLOG.md`、`production/TASKS.md`、`production/specs/beads-refactor-wave-f5b-beads-shell-wiring-split/checklist.md` 处于暂存或未暂存状态；期间他轨落 `146b3065c` + `bef774b9e` 两笔 docs 提交后工作树自然干净。本单最终提交仅含 §4 白名单四件，`git diff --cached --stat` 已核对（K-045）。
- **规划文件与 Track 5**：`production/plans/2026-12-21-beads-architecture-refactor-plan.md` 未移动；未新建 `production/archive/` 条目；未把 `[R]` 腿移交 Track 5（对应 §5 用户拍板 3、4）。
- **`tuningBarrelMaxFanIn`**：F1 已写入 `40`，本单保持原值（对应 §3.3 尾）。
- **selftest 结构断言**：`7 / 10 / 42 / 40 / 500/7500 / version=1` 六个精确相等断言全部维持；未改成 `>`；新增 11 条 F6 用例（8 同级 + 3 反引宿主），FAIL=0。

## 9. 盲审结论（2026-12-24）
- **总体结论**：CONCERNS（零 P0/P1）。
- **审阅范围**：施工提交 `b9e5601bf`。白名单四件 + 钩子 `ctx/index.json`。`games/**` 零改动。
- **复测**：`BEADS_SLICE_DIRS` 17 项；`BEADS_SLICE_HOSTS` 14 条，嵌套前缀在短前缀之前。8 个新目录复扫仅 type-only 同级边，零 runtime 同级、零反引宿主。42 条棘轮与现树官方行数/tok **逐键相等、零余量、零超限**。`tuningBarrelMaxFanIn` 仍为 40。`beads-game.ts` 官方 2,125L / 33,017 tok，仍留拆分候选。规划文件未移动。`--selftest` **PASS=100 FAIL=0**。`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**。
- **P2-1**：开工时 `WXG-T-1410` 台账仍写「规划就绪」，F1 盲审尚未落笔。代码提交顺序已是先 `010b82f68` 后 `b9e5601bf`，共享守卫文件没有并行改写。不阻断。
