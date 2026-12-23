# Wave F6 · 切片目录扩编与体量棘轮收紧 Spec

- **Feature**: `beads-refactor-wave-f6-slice-guardrail-closeout`
- **Task ID**: `WXG-T-1411`
- **Target**: `tools`（零业务逻辑改动）
- **Task Type**: `guardrail`
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 4 · **串行在 F1 / `WXG-T-1410` 之后**；与 F1 共享 `check-architecture.mjs` 与 `arch-baseline.json`，禁止并行）
- **Base Commit**: `c50b1e54c2f1375f3711d5a6f327fa2031ddfc44`（签发锚。开工时 F1 必须已闭合；若 HEAD 已前进，按最新树复测棘轮与切片边，见 `K-051` / `K-183`）
- **用户拍板（2026-12-24）**：
  1. 本波 F6 扩切片目录并收紧棘轮。
  2. **不**宣称 `check:split-candidates` 的 beads 千行候选清零。
  3. **不**把本规划与基线归档到 `production/archive/`，**不**把真机 `[R]` 腿移交 Track 5。
  4. `beads-game.ts` 收到 `<1,000L` 推迟到后续波。
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v3.0 §5.5.2 Batch 4、§5.5.3 第 4 条；归档条款按本次拍板推迟）
  - `tools/scripts/check-architecture.mjs`（`BEADS_SLICE_HOSTS` L529–536、`BEADS_SLICE_DIRS` L539–550、`--selftest` 结构自检 L1034–1040）
  - `tools/scripts/arch-baseline.json`（`fileRatchets` 现 42 键；`game/beads-game.ts` 仍为 3014L / 53064 tok）
  - 命中教训：`K-045`、`K-046`、`K-051`、`K-053`、`K-183`、`K-243`
- **上下文读取预算声明**：`check-architecture.mjs` 分段读切片表 / 隔离函数 / selftest 尾 / 生产扫描（≈ 5k tok）+ `arch-baseline.json`（≈ 1.5k tok）+ 8 个待扩编目录的文件名清单（≈ 0.4k tok）≈ **7k tok**（远低于 60k）。禁止整读 `beads-game.ts`。

## 1. Why

Wave F Batch 1–3 已落地多组同名切片目录，但守卫仍只保护 9 个目录。体量棘轮也还停在拆分前上限，例如 `game/beads-game.ts` 现测 2,115L / 32,911 tok，基线仍允许 3,014L / 53,064 tok。本单把已落地切片纳入隔离门，并把 42 条棘轮收到当前实测，防止回潮。规划原文还要求 beads 千行清零并归档；签发时 `beads-game.ts` 仍是唯一 beads 拆分候选（`check:split-candidates` 计 2,116L），用户已拍板本波不做非纯瘦身，故归档与 Track 5 移交一并推迟。

## 2. What Changes

- 扩编 `BEADS_SLICE_DIRS` 与 `BEADS_SLICE_HOSTS`，覆盖 Wave F 已落地的 8 个切片目录。
- 将 `arch-baseline.json` 的 42 条 `fileRatchets` 收到 F6 开工时的实测行数 / 估算 tok（只减不增）。
- 同步 `--selftest` 精确快照计数；补新目录的隔离用例。
- 复跑 `check:split-candidates`，**登记** `beads-game.ts` 仍为 beads 候选，不把它写成清零。

## 3. 接口、数据与守卫契约

### 3.1 切片目录扩编（签发时磁盘实勘）

现表 9 目录保持不变，**追加**下列 8 项：

| 新增目录 | 宿主文件 | 说明 |
|---|---|---|
| `game/beads-game/board-camera` | `game/beads-game/board-camera-controller.ts` | F4c 子片；现仅 type-only 引 `state.ts` |
| `game/beads-game/wiring` | `game/beads-game.ts` | F5a 装配器；现零同级互引 |
| `game/cloud-sync` | `game/cloud-sync.ts` | F4a 子片；现仅 type-only 引 `announcements-and-policy.ts` |
| `view/bead-render` | `view/bead-render.ts` | F4b 子片；现仅 type-only 引 `types.ts` |
| `view/meta-layout` | `view/meta-layout.ts` | F3a 子片；现零同级互引 |
| `view/play-page/draw-grid` | `view/play-page/draw-grid.ts` | F2 子片；现仅 type-only 引 `base-helpers.ts` |
| `view/scene-vfx` | `view/scene-vfx.ts` | F4d 子片；现零同级互引 |
| `view/skins-content` | `view/skins-content.ts` | F3b 子片；现零同级互引 |

扩编后 `BEADS_SLICE_DIRS` 应为 **17** 项。`BEADS_SLICE_HOSTS` 在现 6 条之外追加与上表对应的 8 条（更长前缀写在更短前缀之前，避免 `game/beads-game/` 抢先匹配嵌套目录）。`config/tuning` 继续排除在切片保护之外。

### 3.2 扩编前复扫
- 开工时复扫 8 个新目录的 runtime 同级边与反引宿主。
- 签发实勘：新目录目前只有 type-only 同级边，按现行规则应放行。
- 若复扫发现 runtime 同级边：登记进 `legacySiblingEdges`（只减不增），并**精确**更新 `--selftest` 的 `legacySiblingEdges !== N`；禁止为过门改业务源码。
- 若发现反引宿主：停工回报，本单不改 `games/beads/src/**`。

### 3.3 体量棘轮收紧
- 42 个既有键全部保留，禁止删键、禁止增键（除非 §3.2 触发且用户另批）。
- 每条 `maxLines` / `maxTokens` 改为 F6 开工实测值。行数口径与 `check-architecture.mjs` 的 R-7 一致；tok 口径用仓内 `estimateTokens`。
- 签发参考（F1 尚未改 import，**不得直接抄进基线**）：`game/beads-game.ts` 2,115L / 32,911 tok；`game/beads-shell.ts` 897L / 14,997 tok；`view/scene-vfx.ts` 100L / 991 tok。F1 可能增加部分 importer 的 import 行数，故必须在 F1 闭合后重测（`K-051`）。
- `newFileLimits` 仍为 500 / 7,500，禁止改。
- F1 若已写入 `tuningBarrelMaxFanIn: 40`，本单保持该值，不改扇入上限。

### 3.4 `--selftest` 精确快照（`1e0cdf679`）
- 保持精确相等，禁止改成 `>`。
- 若未增删豁免边与棘轮键：继续断言 `legacySiblingEdges !== 7`、`legacyBackwardEdges !== 10`、`fileRatchets !== 42`。
- 若 §3.2 导致 `legacySiblingEdges` 条数变化：把断言改成新的精确整数，并在 checklist 登记。
- 为 8 个新目录至少各补 1 条「新增同级 runtime 互引被拦」用例；嵌套目录补 1 条「反引对应宿主被拦」。
- 收尾 `FAIL = 0`。F1 闭合后 selftest PASS 基线以 F1 实测为准（签发时为 85）。

### 3.5 拆分候选与归档（本次拍板）
- 复跑 `pnpm run check:split-candidates`。
- **预期**：beads 仍列出 `games/beads/src/game/beads-game.ts`；breakout 的登记不动项可继续存在。
- 本单验收 **不得**写「beads 清零」。
- 不移动 `production/plans/2026-12-21-beads-architecture-refactor-plan.md`，不移交 Track 5。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无

### 允许修改
- `tools/scripts/check-architecture.mjs`
- `tools/scripts/arch-baseline.json`
- `production/specs/beads-refactor-wave-f6-slice-guardrail-closeout/tasks.md`
- `production/specs/beads-refactor-wave-f6-slice-guardrail-closeout/checklist.md`

### 明确禁止触碰
- ⛔ 全部 `games/**`、`packages/**` 源码与测试（零业务改动）
- ⛔ `production/plans/2026-12-21-beads-architecture-refactor-plan.md` 的归档移动
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`

## 5. Out of Scope（明确不做）

- ❌ 不把 `beads-game.ts` 收到 `<1,000L`
- ❌ 不宣称 `check:split-candidates` beads 清零
- ❌ 不归档 Wave F 规划与基线，不移交真机 `[R]` 腿到 Track 5
- ❌ 不改 F1 的 barrel 去耦结果，不改 `tuningBarrelMaxFanIn`
- ❌ 不为过门改切片源码或补业务测试

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（扩编 + 收紧后守卫仍绿）
- **WHEN** F1 已闭合，完成本单后运行 `pnpm run check:arch` 与 `pnpm run check:arch:selftest`
- **THEN** `BEADS_SLICE_DIRS` 含 §3.1 的 17 项目录；42 条棘轮等于开工实测；`check:arch` 0 violation；`selftest` `FAIL = 0` 且快照计数为精确相等。

### Scenario: 边界 / 新目录出现 runtime 同级边
- **WHEN** 开工复扫发现新目录存在 runtime 同级互引
- **THEN** 将该边登记为 legacy 并精确更新 selftest 计数；不改业务源码；checklist 登记边键。

### Scenario: 异常 / 千行候选仍在与全仓门禁
- **WHEN** 运行 `pnpm run check:split-candidates && pnpm run verify`
- **THEN** 输出仍包含 `games/beads/src/game/beads-game.ts`；`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**；规划文件仍在 `production/plans/`；白名单外红项只报不修。
