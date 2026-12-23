# Wave F5b · `game/beads-shell.ts` 构造装配与视图数据切片 Spec

- **Feature**: `beads-refactor-wave-f5b-beads-shell-wiring-split`
- **Task ID**: `WXG-T-1409`
- **Target**: `beads`
- **Task Type**: `pure-refactor`（零路由/绘制/存档/体力门语义变化，零改测试）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 3 · 与 `F4c`/`F4d`/`F5a` 并行，零白名单交集）
- **Base Commit**: `5ab6a85f9d0159aa00b7610db8bb155e575c2fcf`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v3.0 §5.5 Wave F）
  - `tools/scripts/arch-baseline.json`（`newFileLimits: 500L / 7,500 tok`）
  - 命中教训：`K-045`、`K-046`、`K-051`、`K-053`、`K-183`、`K-243`
- **上下文读取预算声明**：`games/beads/src/game/beads-shell.ts`（1,493L / 25,197 tok）+ 静态门测试定点读 ≈ 2k tok ≈ **27k tok**（低于 60k）。构造区 L541–1022、`_viewData` L304–485 可分段读。

## 1. Why

`beads-shell.ts`（1,493L / 25,197 tok，`check:split-candidates` 热点）在 Wave C4 已拆出 7 个协调器，但仍把 **182L / 2,954 tok** 的 `_viewData` 字面量（L304–485）和 **482L / 9,250 tok** 的构造装配（L541–1022）留在宿主。只迁构造、留下 `_viewData`，宿主仍约 1,010L，退不出拆分候选（门：>1,000L）。规划目标 `<900L` 要求两者都离开宿主，同时静态门字符串必须留在 `beads-shell.ts`。

> 诚实口径：去掉 `_viewData` 与构造后宿主余 **829L / 12,993 tok**。宿主须留回 `_viewData` 工厂调用、构造骨架，以及含静态门字符串的 `_bindPlayRoutes()`，合计控制在 **≤ 899L / ≤ 15,000 tok**。

## 2. What Changes

- `beads-shell.ts`：`_viewData` 改为 `createBeadsShellViewData()` 一次分配；构造函数改为「选项落字段 + 单点擦除 + 调装配器 + 调 `_bindPlayRoutes()`」；瘦身至 **≤ 899L / ≤ 15,000 tok**。
- 新增 3 件于 `games/beads/src/game/beads-shell/`：`view-data.ts`、`play-wiring.ts`、`coordinator-wiring.ts`。

## 3. 接口、数据与守卫契约

### 3.1 子片分工

| 子片 | 上限（行 / tok） | 迁出内容 |
|---|---|---|
| `beads-shell/view-data.ts` | ≤ 240L / ≤ 3,800 tok | 原 L304–485 `_viewData` 对象字面量；导出 `BeadsShellViewData` 与 `createBeadsShellViewData()`。字段初值、注释与单实例语义不变 |
| `beads-shell/play-wiring.ts` | ≤ 220L / ≤ 4,200 tok | 原 L557–680：拥有态 resolver 装配 + `BeadsGame` 选项对象；`[P2-2 追记 · 2026-12-24]` 另含原 L681–712 三体 `buildProjectionConfig` / `applyPowerupFreeUsed` / `buildUiRootConfig`（宿主 ≤899L 预算要求构造区整体离开；`new` 赋值仍留宿主且按原顺序调用，见 checklist §1-1）。其中 `applyPowerupFreeUsed` 为本包唯一带一次启动副作用的迁出体（meta 载档后 `setPowerupFreeDepleted` 注入，非装配对象） |
| `beads-shell/coordinator-wiring.ts` | ≤ 420L / ≤ 6,800 tok | 原构造内协调器 host 字面量（回放/元动作/菜单/渐进/初始化等）。导出窄接口 `CoordinatorWiringTarget` 与 `buildXxxHost(...)`。**不含** `PhaseRouteBinder` 与 §3.2 静态门字符串 |

超限则把 `coordinator-wiring.ts` 再拆为同目录追加件，⛔ 放宽 `R-7`。`[P2-1 追记 · 2026-12-24]` 实测执行：单件 563L 超 420L 上限 ⇒ 按本条拆二为 `coordinator-wiring.ts` 276L + `coordinator-wiring-init.ts` 282L（均 ≤ 新件门 500L / 7,500 tok），已在 checklist §1-2 登记。

### 3.2 必须留在 `beads-shell.ts` 的静态门（零改测试，⛔ 违反即 FAIL）
- `bead-style-settings.test.ts:1288-1293`：宿主含逐字 `this._uiRoot.draw(builder, this.play.palette);`；`buildMetaView(` **恰 1 处**；`renderPlayPage(this.play, b)` **恰 1 处**；`new PhaseRouteBinder` 出现在 `buildMetaView(` 之前。
- `bead-style-settings.test.ts:630-631`：宿主 `applySettingsAction(` **恰 1 处**（现 L882）。装配器不得出现该调用，也不得出现 `cycle-bead-style`。
- `meta-menu-wall.test.ts:420-421`：宿主含 `btn.slot`，且不含 `btn.levelIndex`；全 shell 零 `.sort(`。
- `game-view-decoupling.test.ts:132-135`：宿主含 `renderPlayPage(`，不含 `this.play.buildRenderModel(`。
- `save-schema.test.ts:967-972`：shell 不得出现 `starsByUid|levelIdentityKeys|normalizeBeadsSave|flattenStars|collapseStars`。
- `vfx-theme-and-tray-skins.test.ts:1536,1565`：零裸 hex / `cc` / `Math.random`。

因此：`_bindPlayRoutes()`（或等价宿主私有方法）必须留在 `beads-shell.ts`，内含 `new PhaseRouteBinder(...)` 与 `buildMetaView(` / `renderPlayPage(this.play, b)`；`applySettingsAction(` 以宿主一处转发保留（可留在 `_bindPlayRoutes` 之后的 host 装配，或宿主私有方法，但全文仍恰 1 处）。`_applyMetaAction` 的 `btn.slot` 与 `buildRenderModel` 的 `_uiRoot.draw` 本就不在构造内，禁止搬走。

### 3.3 装配模式（与 F5a 同口径）
1. 每个装配器自声明窄接口，只列本装配器真实读写的壳成员。
2. 宿主构造函数内**唯一一处** `const w = this as unknown as BeadsShellWiring;`（`BeadsShellWiring` = 各窄接口之交）。本文件当前无既有 `as unknown as`。
3. 装配器只返回对象；`this.play = new BeadsGame(...)`、`this._phase = ...`、`this._metaActions = new ...` 等字段赋值留宿主。
4. 子片之间零 runtime 互引（`game/beads-shell` 已在 `BEADS_SLICE_DIRS`）；仅允许 `import type`；严禁反引 `../beads-shell.js`；直连 `../../config/tuning/<subfile>.js`，严禁新增 barrel。
5. `_viewData` 仍为构造期一次分配的可变单实例；`buildRenderModel` 热路径零新增分配。
6. `[P2-3 追记 · 2026-12-24]` **接线自证锚（宿主 `init()` 末）**：77 个仅被装配切片经窄接口读写的 private 成员对 tsc `noUnusedLocals` 不可见（跨文件引用）⇒ 误报 TS6133；宿主 `init()` 末新增 `void [...]` 纯属性读取清单（含懒构造 getter `_pacer`）。⚠️ 位置约束：必须留 `_shellInit.init(services)` 之后的 init 末，⛔ 不得放构造内——构造期求值 `_pacer` 会以空星账预建频控器（positive-iaa 判红实证）；init 末 shellInit 已预建 pacer ⇒ 读缓存零副作用。非调用（方法仅作引用）、零公共面变化（§3.4 兼容不破）；⛔ 删成员须同步删引用。

> **追记追认（规划端 · 2026-12-24）**：上标 `[P2-1 / P2-2 / P2-3 追记 · 2026-12-24]` 三处已由规划端逐条对照代码核实（`play-wiring.ts` L179/L191/L204、`coordinator-wiring.ts` 276L + `coordinator-wiring-init.ts` 282L、`beads-shell.ts` L575–577 位于 L573 `_shellInit.init(services)` 之后且零调用表达式），**确认为规范正文**，非待核草稿。出处：返工提交 `ca2eedb6d`（执行端落笔）→ 本笔规划端追认。
>
> **正文维护权**：此后 `spec.md` 正文归**规划端**落笔。执行端发现 spec 疏漏或与实测不符（含本包这类纯文档偏差），只在 `checklist.md §8` 登记并自标待追认，⛔ 不自行追记 spec 正文。口径正本见 `my-skills/wxgame-handoff-exec/SKILL.md` Step 2。

### 3.4 硬约束
- `BeadsShell` 公共成员、`BeadsShellOptions`、构造签名零改动。
- 保留 `// #region constructor` 与模块地图；模块地图补登 3 新件。
- L1 禁手造或暂存 `.meta`。存量/环境红只报不修（`K-243`）。抽取前 `git fetch`（`K-183`）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/beads-shell/view-data.ts`
- `games/beads/src/game/beads-shell/play-wiring.ts`
- `games/beads/src/game/beads-shell/coordinator-wiring.ts`
- （超限细分时）同目录追加件须在 `checklist §1` 登记理由
- 上述文件经 `pnpm run framework:sync` 生成的 Cocos 镜像 `.ts`（⛔ 不含 `.meta`）

### 允许修改
- `games/beads/src/game/beads-shell.ts`（及其 Cocos 镜像 `.ts`）
- `production/specs/beads-refactor-wave-f5b-beads-shell-wiring-split/tasks.md`
- `production/specs/beads-refactor-wave-f5b-beads-shell-wiring-split/checklist.md`

### 明确禁止触碰
- ⛔ 所有 `games/beads/tests/**`
- ⛔ `game/beads-shell/` 既有 7 个协调器、`game/beads-game.ts` 与 `game/beads-game/**`（`F4c`/`F5a`）、`view/**`、`packages/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`

## 5. Out of Scope

- ❌ 不改 7 个既有协调器实现
- ❌ 不改菜单/对局绘制实现，不把 `buildMetaView` / `renderPlayPage` 迁出宿主
- ❌ 不改 `beads-game.ts` 构造（属 `F5a`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（零改测试）
- **WHEN** 运行 `pnpm run check:arch` 与定向 10 套件（`bead-style-settings`、`meta-menu-wall`、`game-view-decoupling`、`save-schema`、`vfx-theme-and-tray-skins`、`play-page`、`pause-settings`、`progressive-unlock`、`stamps-and-daily-prep`、`ui-golden`）
- **THEN** 宿主 ≤ 899L / ≤ 15,000 tok 并退出 `check:split-candidates`；3 子片均 ≤ §3.1 上限；§3.2 静态门全部仍指向宿主；10 套件全绿，`ui-golden` 15/15 零漂移。

### Scenario: 边界 / 静态门字符串
- **WHEN** 静态测试读取 `game/beads-shell.ts`
- **THEN** 仍能命中 `btn.slot`、`buildMetaView(` 恰 1 次、`renderPlayPage(this.play, b)` 恰 1 次、`applySettingsAction(` 恰 1 次、`this._uiRoot.draw(builder, this.play.palette);`，且 `new PhaseRouteBinder` 位于 `buildMetaView(` 之前。

### Scenario: 异常 / 存量红与全仓门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run framework:sync:check && pnpm run verify`，或出现白名单外存量/环境红
- **THEN** 0 类型错误、`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**，且 `beads-shell.ts` 不再出现在拆分候选列表；白名单外红项只报不修。
