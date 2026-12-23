# Wave F5a · `game/beads-game.ts` 构造装配体迁出 `wiring/` 装配器 Spec

- **Feature**: `beads-refactor-wave-f5a-beads-game-wiring-split`
- **Task ID**: `WXG-T-1408`
- **Target**: `beads`
- **Task Type**: `pure-refactor`（零构造顺序/依赖注入语义/运行时行为变化，零改测试）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 3 · 与 `F4c`/`F4d`/`F5b` 并行，零白名单交集）
- **Base Commit**: `5ab6a85f9d0159aa00b7610db8bb155e575c2fcf`
- **用户拍板（2026-12-23）**：
  1. 本单只做纯构造装配迁出；宿主收到约 2,100 行。规划原写 `<1,000L` 本单达不到，破千行交 Batch 4 另议。
  2. 每个装配器自声明窄接口；宿主构造函数内只允许一处类型擦除后传入。
- **Authoritative Sources**：v3.0 规划 §5.5 / §7.3、`tools/scripts/arch-baseline.json`、命中教训 `K-045`、`K-046`、`K-051`、`K-053`、`K-183`、`K-243`
- **上下文读取预算声明**：`beads-game.ts` 仅读 L1–235（imports/types，≈3.8k tok）+ L680–1616（构造 935L / 21,384 tok）+ 静态门测试按 §3.3 行号定点读 ≈ 2k tok；合计 ≈ **28k tok**（低于 60k）。禁止整读 2,926L / 51,518 tok 全文。

## 1. Why

`beads-game.ts`（2,926L / 51,518 tok）业务域已在 Wave C 拆完，但构造函数仍有 **935L / 21,384 tok**（L681–1615），由依赖对象与协调器宿主面字面量构成。本单把装配体原样迁入 `game/beads-game/wiring/` 7 个装配器，构造函数降至 ≤120L 的「`new` 清单」。

> 诚实口径（`K-051`）：去掉构造后宿主仍余 **1,991L / 30,134 tok**（字段区 L236–679 = 444L / 8,682 tok + 公共 API 与其余方法）。加回 ≤120L 构造后，宿主约 **2,110L / 33k tok**。故本单硬验收为 **≤ 2,120L / ≤ 35,000 tok**。规划 `<1,000L` 需状态容器化等非纯搬迁，已登记交 Batch 4。本单后 `beads-game.ts` 仍留在 `check:split-candidates`（门：>1,000L）属预期。

## 2. What Changes

- `beads-game.ts`：构造函数改为「单点擦除 + 按原顺序调用装配器 + 保留全部 `this._x = new X(...)` 赋值」；瘦身至 **≤ 2,120L / ≤ 35,000 tok**，构造函数 **≤ 120L**；头部模块地图补登 `wiring/`。
- 新增 7 个装配器于 `games/beads/src/game/beads-game/wiring/`。

## 3. 接口、数据与守卫契约

### 3.1 装配器分工（原行区间 = 迁出源；上限含各自 `XxxWiringTarget` 接口与 import）

| 装配器 | 原区间 | 上限（行 / tok） | 产出 |
|---|---|---|---|
| `wiring/rank-snapshot-wiring.ts` | L686–898 | ≤ 430L / ≤ 6,300 | `RankPanel` 依赖 + 快照投影宿主面 |
| `wiring/core-systems-wiring.ts` | L899–1145 | ≤ 430L / ≤ 6,300 | `SolverFxController`/`GameSettings`/`FeedbackFx`/`BoardCameraController`/`HudRouter`/`BoardTapRouter`/`ProgressiveControlMap`/`PanelRouter` 依赖对象 |
| `wiring/input-powerup-crash-wiring.ts` | L1146–1255 | ≤ 260L / ≤ 3,600 | `InputRouter`/`BeadConservation`/`PowerupCoordinator`/`CrashSnapshotIO` 依赖对象 |
| `wiring/flow-panels-hosts.ts` | L1256–1396 | ≤ 330L / ≤ 5,200 | `runFlowHost`、`panelsRankAdHost` |
| `wiring/board-step-hosts.ts` | L1397–1541 | ≤ 340L / ≤ 5,400 | `boardInteractionHost`、`stepHintHost` |
| `wiring/boot-state-hosts.ts` | L1546–1592 | ≤ 300L / ≤ 6,800 | `stateMachineHost`、`bootSetupHost`（含音频派发回接腿） |
| `wiring/lifecycle-progression-hosts.ts` | L1595–1613 | ≤ 200L / ≤ 3,800 | `lifecycleHost`、`progressionHost` |

> 若实测任一装配器超上限，**沿表内区间再细分**，⛔ 合并、⛔ 放宽上限。L681–685 的字段赋值与 L1542–1545 / L1593 / L1605 / L1614 的 `new XxxCoordinator(...)` 赋值**留构造函数**。`board-camera-controller.ts` 属并行单 `F4c`，本单只搬 `new BoardCameraController({...})` 的依赖对象字面量，不改控制器文件。

### 3.2 装配模式（拍板，硬性）
1. 每个装配器导出 `interface XxxWiringTarget`（**只列本装配器真实读/写/调用的 `BeadsGame` 成员**，名称与类型逐一对齐宿主字段/方法，⛔ 抄全集）与 `buildXxx(t: XxxWiringTarget, …显式参数): 依赖或宿主面`；原 `self.` / `this.` → `t.`，getter / setter / 箭头回调逐行原样。
2. 宿主内定义 `type BeadsGameWiring = A & B & … & G`（各 `import type`），构造函数内**唯一一处新增** `const w = this as unknown as BeadsGameWiring;`。⛔ 构造函数或其他新增代码再出现 `as unknown as` / `any` 擦除。既有 `_emit` 内 L2890 的 `as unknown as` **原样保留、不得借本单清理**。
3. **装配器只返回对象、不写宿主字段**：所有 `this._x = …` 赋值（含 `readonly` 字段）留构造函数；装配器调用顺序与原构造顺序**逐段一致**。
4. 装配器之间**零互引（含 `import type`）**；允许 `import type`/runtime 自 `../<既有协调器>.js` 与其他非宿主模块；⛔ 反引 `../../beads-game.js`（`R-1-child-to-host`）；直连 `../../../config/tuning/<subfile>.js`，**严禁**新增 `config/tuning.js` barrel 导入。宿主 L72 barrel 行**仅允许删除迁出后不再使用的名字**（整体去耦属 Batch 4 `F1`）。
5. `[P2-1 追记 · 2026-12-23]` **编译期引用锚（用户裁定）**：构造装配体迁出后，仅被 wiring 窄接口引用的私有成员类内读点归零 ⇒ `noUnusedLocals` 报 226 处 TS6133。据此允许宿主尾部新增 `private static __f5aWiringAnchor(g: BeadsGame)`（`#region f5a-wiring-anchor`）：纯属性/函数引用清单、**永不调用**（构造函数不留 `void` 引用 ⇒ 零运行时足迹）；不改任何字段可见性、不改 tsconfig；声明前置 `// @ts-ignore TS6133` 仅抑制本锚自身的零调用告警（Cocos `strict:false` 下为无害空操作）。本锚不触碰 §3.2-2 的擦除禁令（无 `as unknown as` / `any`），亦不与 §5「不改字段可见性」冲突（锚不改任何既有成员）。裁定出处：执行端 2026-12-23 Trae 会话 `AskUserQuestion`（选项「编译期锚点方法（推荐）」）。
6. `[规划端追认 · 2026-12-24]` 用户在 Batch 4 签发前拍板：**追认现状**——保留 `private static __f5aWiringAnchor` 与前置 `// @ts-ignore TS6133`，公共面不变，字段继续 `private`。本条关闭 P2-1 的规划缺口；代码零改动。`<1,000L` 非纯搬迁不在本单，且已推迟出 Batch 4。

### 3.3 静态守卫（零改测试前提，⛔ 违反即 FAIL）
以下文本当前均在构造函数**之外**，本单不得移动或改写，且**装配器内不得出现**：
- `save-schema.test.ts:953-961`：`starsByUid` 仅允许既有 3 文件；`levelIdentityKeys(` 在宿主恰 2 处且全 `src/game` 仅宿主有。
- `save-identity-boot.test.ts:249-265, 313-321`：`lastPlayedKey:` 行首恰 2 处；`unlockAcrossArc(index: number): void {`；`this._levelKeys = Object.freeze(levelIdentityKeys(this._levels));`；`private _persistProgress()` 位于 hit testing 标记之前且含 `collapseStars(this._starsByLevel, this._levelKeys)`。
- `bead-style-settings.test.ts:618-628`：`cycle-bead-style` 串值仅住白名单文件（宿主在列，`wiring/` 不在列）⇒ 装配器不得出现该串。
- `game-view-decoupling.test.ts:107-166`：`beads-game.ts` 运行时闭包内 view 模块**恰为** `['view/palette.ts']`、宿主自身零 runtime view 边、`import type { BeadsPalette } from '../view/palette.js';` 逐字保留 ⇒ 装配器⛔ 新增任何 `view/**` runtime 导入。
- `vfx-theme-and-tray-skins.test.ts:1541,1570`：零裸 hex / `cc` / `Math.random`。

### 3.4 硬约束
- `BeadsGame` 全部公共成员、`BeadsGameOptions` 与构造签名零改动；构造期一次性分配，零每帧分配变化。
- 保留 `// #region constructor` / `// #endregion` 锚点与 Wave A3 既有 region；L1 禁手造或暂存 `.meta`。
- 存量/环境红只报不修（`K-243`）；抽取前 `git fetch` 对远端（`K-183`）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/beads-game/wiring/rank-snapshot-wiring.ts`
- `games/beads/src/game/beads-game/wiring/core-systems-wiring.ts`
- `games/beads/src/game/beads-game/wiring/input-powerup-crash-wiring.ts`
- `games/beads/src/game/beads-game/wiring/flow-panels-hosts.ts`
- `games/beads/src/game/beads-game/wiring/board-step-hosts.ts`
- `games/beads/src/game/beads-game/wiring/boot-state-hosts.ts`
- `games/beads/src/game/beads-game/wiring/lifecycle-progression-hosts.ts`
- （超限细分时）同目录追加件须在 `checklist §1` 登记理由
- 上述文件经 `pnpm run framework:sync` 生成的 Cocos 镜像 `.ts`（⛔ 不含 `.meta`）

### 允许修改
- `games/beads/src/game/beads-game.ts`（及其 Cocos 镜像 `.ts`）
- `production/specs/beads-refactor-wave-f5a-beads-game-wiring-split/tasks.md`、`checklist.md`

### 明确禁止触碰
- ⛔ 所有 `games/beads/tests/**`；`game/beads-game/*.ts` 既有协调器（含 `board-camera-controller.ts`，属 `F4c`）
- ⛔ `game/beads-shell.ts` 与 `game/beads-shell/**`（属 `F5b`）、`view/**`、`packages/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`；`production/TASKS.md`、`production/TASKS-DETAIL.md`

## 5. Out of Scope

- ❌ 不改字段可见性、不做状态容器化、不合并/删除公共转发方法（2026-12-24 拍板：推迟出 Batch 4，后续波另议）
- ❌ 不把 1:1 同名直通 host 改为直接传 `w`（非纯搬迁，后续波候选）
- ❌ 不追求本单退出 `check:split-candidates`

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（零改测试）
- **WHEN** 运行 `pnpm run check:arch` 与定向 10 套件（`save-schema`、`save-identity-boot`、`bead-style-settings`、`game-view-decoupling`、`snapshot-shards`、`skin-system`、`in-level-snapshot`、`board-tap-router`、`flow-hint-ui`、`ui-golden`）
- **THEN** 宿主 ≤ 2,120L / ≤ 35,000 tok、构造函数 ≤ 120L 且构造内唯一新增 `as unknown as`；7 装配器均 ≤ §3.1 上限、零互引、零反引宿主、零 barrel、零 view runtime 边；10 套件全绿，`ui-golden` 15/15 零漂移。

### Scenario: 边界 / 装配器超限
- **WHEN** 任一装配器实测超过 §3.1 上限
- **THEN** 沿原区间再细分并在 checklist 登记，不放宽 `R-7` 500L / 7,500 tok 硬顶，不把装配器合并回宿主。

### Scenario: 异常 / 存量红与全仓门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run framework:sync:check && pnpm run verify`，或出现白名单外存量/环境红
- **THEN** 0 类型错误、`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**；`R-7-long-function` 汇总中 `BeadsGame.constructor` 消失（`beads-game.ts` 仍在拆分候选属预期）；白名单外红项只报不修。
