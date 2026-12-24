# Wave F5d · 收回对局宿主下划线外直面 Spec

- **Feature**: `beads-refactor-wave-f5d-host-visibility-shrink`
- **Task ID**: `WXG-T-1415`
- **Target**: `beads`
- **Task Type**: `non-pure-refactor`（玩法语义不变；允许测试改访问方式，不得削弱断言）
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `20194c084490309bc1b4363b6eea5a99d3aed16e`（签发锚。开工时 `git fetch` 后按最新树复测可见性集合与宿主行数/tok，见 `K-051` / `K-183`）
- **用户拍板（2026-12-24）**：真收回。F5c 翻出的下划线成员改 `protected`；构造期仍只留一处类型擦除；操作函数改吃这个擦除句柄；测试改走既有 `as unknown as` 窄类型。基线已公开的 5 个名字保持不动。
- **Authoritative Sources**:
  - `production/specs/beads-refactor-wave-f5c-beads-game-container-thin/spec.md` §3.1 / §3.3（公共签名硬锁、构造唯一擦除）
  - `games/beads/design/gdd/systems-index.md` §3（冻结常量唯一真源；本单不改数值）
  - `docs/architecture/control-manifest.md` L1–L6
  - `tools/scripts/arch-baseline.json`（`game/beads-game.ts` 棘轮 976L / 20183 tok；键集 42）
  - 命中教训：`K-045`、`K-046`、`K-051`、`K-183`、`K-243`、`K-271`、`K-272`
- **上下文读取预算声明**：`beads-game.ts` 按 `#region` 分段读，单次不超过约 8k tok，禁止一次整读 976L / 20,183 tok。分段：L1–142 头/导入；L143–334 字段袋；L335–387 构造；L388–530 公共 API；L531–875 生命周期到落盘；L876–975 命中/快照/锚。协调器与 wiring 只读各自 Host / Target 接口头。测试按 §4 白名单逐文件读。合计分段后工作集约 **28k tok**。

## 1. Why

F5c 为让切片窄接口结构满足宿主，把约 61 个原内部下划线成员升成对外可见（签发复测：无修饰符 **62** = 基线存量 **5** + private 翻出 **53** + 新名字 **4**；另有显式 `public` 翻出 **4**）。`BeadsGame` 经 `games/beads/src/index.ts` 的 `export *` 对外导出，外部现在可以直读直写 `_grid` / `_levelIndex` 等内部面。三次盲审把这项记为 P2-1，并写明收缩方案留规划端另裁。

本仓 `tsconfig` 为 `noEmit`，且未开 `stripInternal`。只加 `@internal` 注释不会让编译器拦住外部访问。TypeScript 里 `protected` / `private` 成员不能赋给声明了同名 public 成员的窄接口；宿主现有 **22** 处把 `this` 传给 `run-flow-ops` / `snapshot-ops`。因此收回必须同时改可见性，并让这 22 处改吃构造期已经存在的那一处擦除句柄。

## 2. What Changes

- 把 §3.2 列出的 61 个成员从隐式/显式 public 改为 `protected`。名字、参数、返回类型、读写语义不变。
- 基线已公开的 5 个名字保持现状，不纳入本单收缩。
- 构造函数继续只保留一处 `this as unknown as BeadsGameWiring`。把该擦除结果存成宿主私有字段，供 22 处操作调用复用。禁止新增第二处 `as unknown as` / `any`。
- 测试里对已收回成员的直读直写，改为既有的 `as unknown as { ... }` 窄类型。断言语义与条数不变。
- 新增一份聚焦测试，用 `@ts-expect-error` 锁住外部不能再直访已收回成员。
- 宿主官方行数仍须 `< 1,000`。棘轮收到完工实测。

## 3. 接口、数据与数值契约

### 3.1 宿主公共面（硬锁）
- `BeadsGame` 对外 getter / 方法的**名字、参数表、返回类型、可选参数默认值**零改动。签发复测：约 80 个 getter + 104 个方法。
- `BeadsGameOptions`、`createBeadsGame`、`export class BeadsGame` 路径与导出零改动。
- 玩法、存档、事件、热路径分配语义不变。禁止改 `systems-index.md` §3。
- 下划线成员的可见性变化不算公共 API 签名变化；公共 API 仍指无下划线 getter / 方法。

### 3.2 可见性集合（签发复测，开工须按同口径重算）

**保持公开（5）**，基线 `3db243433` 已是无修饰符成员，本单不改：

`_adPlacementFor`、`_continueFromReward`、`_gateRunStart`、`_openRankWithAuth`、`_requestStaminaRefill`

**改为 `protected`（61）**：

- 三袋句柄：`_play`、`_progress`、`_session`
- 可写字段：`_grid`、`_services`、`_placeStreak`、`_placeWindow`、`_assist`
- 协作对象与出口：`_board`、`_fx`、`_settings`、`_snapshot`、`_snapshotSource`、`_failModal`、`_conservation`、`_emit`、`_syncSnapshot`、`_sfx`、`_hapticKindFor`
- 流程方法：`_afterTrayInsert`、`_handleToggleAssist`、`_requestPause`、`_trayCanExpand`、`_trayDrawRows`、`_openFailModal`、`_showHint`、`_clearHint`、`_reportCommand`
- 探针 accessor（含 12 个 setter）：`_blindStreak`、`_clearApprenticeUnlockLine`、`_clearNextTeaserLine`、`_clearPostcardShareVisible`、`_clearScorePrevBest`、`_clearSkinsShortcutVisible`、`_comboBonusMilestoneCount`、`_comboBonusSec`、`_comboBonusTimeGivenMask`、`_freezeRemainingSec`、`_idleAvoidMask`、`_idleHintCount`、`_idleMs`、`_idleNeedMs`、`_inRunGuidesEnabled`、`_lastAnyHintMs`、`_lastValidActionMs`、`_levelIndex`、`_locateCooldownMs`、`_maxPlaceCombo`、`_onboardDone`、`_openingHintMs`、`_placeWindowMax`、`_playingMs`、`_powerupBarVisible`、`_retrieveExtendedSincePlace`、`_runClockMs`、`_runFlowScore`、`_safeBottom`、`_safeTop`、`_starJudgeBonusSec`、`_urgentVisual`、`_wrongStreak`

`protected get` / `protected set` 合法。禁止改回 `private`：协调器与 wiring 继续走结构接口，不把宿主类当参数类型。

### 3.3 单点擦除与操作调用
1. 构造函数保留唯一一处 `const w = this as unknown as BeadsGameWiring;`（现 `beads-game.ts` L344）。
2. 允许新增一个 `private` 字段保存 `w`，例如 `private readonly _wiring: BeadsGameWiring`。该字段本身必须是 `private`，不得对外可见。
3. 现有 22 处把 `this` 传给操作函数的调用，改为传这个保存下来的擦除句柄。签发锚点：L595、L597、L622、L624、L625、L626、L628、L630、L632、L634、L636、L706、L880、L881、L882、L885、L916、L930、L932、L934、L944、L948。
4. 禁止在这 22 处各自再写 `as unknown as`。禁止把 `BeadsGame` 改成继承或把容器类型从 `index.ts` 新导出。
5. 协调器与 wiring 已经通过 `build*Host(w)` 吃擦除句柄。默认零改这些文件。只有 `pnpm run typecheck` 证明某文件仍把宿主当成 `BeadsGame` 实例去读已收回成员时，才允许改该文件，并在 checklist 登记。

### 3.4 测试访问
1. 签发复测：33 个测试文件读到了 §3.2 的收回集合。白名单见 §4。只许改访问方式，不许删断言、不许放宽期望。
2. 已使用 `as unknown as { ... }` 的读点可保持。原先直接写 `g._levelIndex = 0` 这类语句，改成先收窄再读写。
3. 新增 `games/beads/tests/beads-game-host-visibility.test.ts`，单文件 ≤400L。至少覆盖：
   - 外部直访 `_grid` / `_play` / `_levelIndex` / `_openFailModal` 必须 `@ts-expect-error`
   - 保持公开的 `_gateRunStart` 仍可从测试调用
   - 公共 API `levelIndex` / `createBeadsGame` 仍可调用
4. 静态门六件套默认零改。只有硬句因本单可见性改写而无法留在宿主时，才改对应测试路径，且不得削弱断言。

### 3.5 引用锚
- 可见性从 public 改为 `protected` 后，若 `pnpm run typecheck` 的 TS6133 集合变化，按 `K-272` 整删回升法重算 `__f5aWiringAnchor`。
- 锚内仍只许 `private` 未用成员。`protected` / 公共成员不得进入锚。
- 若重算后集合为空：删除 `__f5aWiringAnchor` 与前置 `// @ts-ignore TS6133`。

### 3.6 体量与棘轮
- 官方行数只认 `split('\n').length`。验收：宿主 **`< 1000`**。签发实测 **976L / 20,183 tok**。
- 若因保存擦除句柄导致行数或 tok 高于 976 / 20183，只允许这一处增量；完工后把 `fileRatchets["game/beads-game.ts"]` 收到实测。禁止放宽其他键，禁止改 `tuningBarrelMaxFanIn`。
- 键集默认仍 42。若增删棘轮键，必须同步 `--selftest` 精确计数。

### 3.7 硬约束
- 存量/环境红只报不修（`K-243`）。开工前 `git fetch`（`K-183`）。
- L1 禁手造或暂存 `.meta`。
- 工作树若已有他人未提交改动，只披露不代填、不暂存（`K-045` / `K-158`）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/beads-game-host-visibility.test.ts`
- 上述文件不进入 Cocos 镜像

### 允许修改
- `games/beads/src/game/beads-game.ts` 及其 Cocos 镜像 `.ts`
- `games/beads/src/game/beads-game/wiring/*.ts` 及其 Cocos 镜像 `.ts`（仅当 §3.3.5 的 typecheck 证据成立）
- `games/beads/src/game/beads-game/*.ts` 既有协调器与操作文件及其 Cocos 镜像 `.ts`（仅当 §3.3.5 的 typecheck 证据成立；不含 `board-camera/`、`feedback-fx/` 子目录，除非该子目录文件同样被 typecheck 点名）
- 下列测试（只改访问方式，不削弱断言）：
  - `games/beads/tests/arc-ticket-gate.test.ts`
  - `games/beads/tests/audio-cadence.test.ts`
  - `games/beads/tests/bead-material-feedback.test.ts`
  - `games/beads/tests/board-camera.test.ts`
  - `games/beads/tests/board-drag-follow.test.ts`
  - `games/beads/tests/board-input-timing.test.ts`
  - `games/beads/tests/camera-feel.test.ts`
  - `games/beads/tests/camera-glide-panorama-fixes.test.ts`
  - `games/beads/tests/camera-phase-gate.test.ts`
  - `games/beads/tests/color-clear-bonus.test.ts`
  - `games/beads/tests/combo-audio-sync.test.ts`
  - `games/beads/tests/core-loop.test.ts`
  - `games/beads/tests/craft-audio-and-powerup-vfx.test.ts`
  - `games/beads/tests/dynamic-height.test.ts`
  - `games/beads/tests/e4-e6-locate-and-guide-ui.test.ts`
  - `games/beads/tests/effects-dispatch.test.ts`
  - `games/beads/tests/fail-confirm.test.ts`
  - `games/beads/tests/flow-audit-regressions.test.ts`
  - `games/beads/tests/flow-combo-score-and-tray-fix.test.ts`
  - `games/beads/tests/flow-hint-core.test.ts`
  - `games/beads/tests/flow-hint-ui.test.ts`
  - `games/beads/tests/flow-modifiers.test.ts`
  - `games/beads/tests/gallery.test.ts`
  - `games/beads/tests/helpers.ts`
  - `games/beads/tests/idle-hint.test.ts`
  - `games/beads/tests/in-level-snapshot.test.ts`
  - `games/beads/tests/phase2-transition-polish-and-perf.test.ts`
  - `games/beads/tests/positive-iaa.test.ts`
  - `games/beads/tests/powerup-inventory-and-hourglass.test.ts`
  - `games/beads/tests/powerup-upgrade-ui-and-aura-shell.test.ts`
  - `games/beads/tests/progressive-ui-and-shell.test.ts`
  - `games/beads/tests/smart-cadence.test.ts`
  - `games/beads/tests/ux03-render-baseline.test.ts`
- 静态门六件套（仅当 §3.4.4 成立）：
  - `games/beads/tests/save-schema.test.ts`
  - `games/beads/tests/save-identity-boot.test.ts`
  - `games/beads/tests/bead-style-settings.test.ts`
  - `games/beads/tests/skin-system.test.ts`
  - `games/beads/tests/game-view-decoupling.test.ts`
  - `games/beads/tests/vfx-theme-and-tray-skins.test.ts`
- `tools/scripts/arch-baseline.json`（只把 `game/beads-game.ts` 收到完工实测）
- `production/specs/beads-refactor-wave-f5d-host-visibility-shrink/tasks.md`
- `production/specs/beads-refactor-wave-f5d-host-visibility-shrink/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/**`、`games/breakout/**`、`systems-index.md` §3
- ⛔ `games/beads/src/game/beads-shell.ts` 与 `beads-shell/**`（壳层 `_services` 不是本单宿主面）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（盲审闭合后由盲审端回填）
- ⛔ 规划归档、`production/archive/`、Track 5 移交
- ⛔ 把收回成员改成 `private`，或只加 `@internal` 而不改可见性

## 5. Out of Scope（明确不做）

- ❌ 不改玩法数值、不改无下划线公共签名、不把容器类型对外导出
- ❌ 不收回基线已公开的 5 个名字
- ❌ 不把成员改成 `private`，也不靠 `@internal` 充当收回
- ❌ 不重拆宿主、不改三袋字段布局、不新增切片目录
- ❌ 不归档 Wave F 规划，不移交 Track 5
- ❌ 不借本单放宽其他棘轮

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（外直面收回）
- **WHEN** 完工后按签发同口径重算宿主下划线成员可见性，并跑 `pnpm run typecheck` 与新增可见性测试
- **THEN** 无修饰符下划线成员只剩基线 5 个；§3.2 的 61 个名字均为 `protected`；外部直访 `_grid` / `_play` / `_levelIndex` / `_openFailModal` 被类型检查拒绝；公共 API 仍可调用。

### Scenario: 边界 / 测试白盒与单点擦除
- **WHEN** 既有测试需要读写已收回探针，或宿主把自身传给操作函数
- **THEN** 测试只通过 `as unknown as` 窄类型访问；宿主 `as unknown as` 仍恰 1 处；22 处操作调用改吃保存下来的擦除句柄；断言条数与语义不变。

### Scenario: 异常 / 存量红与全仓门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run framework:sync:check && pnpm run check:arch && pnpm run verify`，或出现白名单外存量/环境红
- **THEN** 0 类型错误；宿主仍 `< 1000L`；`verify` 无本单引入的 FAIL；白名单外红项只报不修。引用锚若重算，仍只含 `private` 未用成员。
