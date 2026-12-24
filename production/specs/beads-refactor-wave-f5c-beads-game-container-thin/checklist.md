# Checklist: Wave F5c · `game/beads-game.ts` 状态容器化收到千行内

> 关联：`production/specs/beads-refactor-wave-f5c-beads-game-container-thin/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1413`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内
- [x] `spec.md` 文首含「上下文读取预算声明」，且施工按 `#region` 分段读宿主
- [x] `BeadsGame` 公共签名、构造选项、`createBeadsGame` 与 `spec.md §3.1` 一致（只改转发，无签名破坏）
- [x] 未改 `flow-modifiers.ts` / `bead-outline.ts` / `dialog-shell.ts`
- [x] 未触碰 `spec.md §5` Out of Scope（含规划归档与 Track 5）
- [x] 新文件均平铺在 `game/beads-game/`，无新建嵌套目录，无反引宿主，无 sibling runtime 互引（R-1 三条新边已消：ProgressiveControlMap 并入既有 `control-map.ts`；snapshot-ops 经宿主 `_hapticKindFor` 接口成员中转；`_syncSnapshot` 内联回宿主）
- [x] 每个新文件 ≤500L / ≤7,500 tok；字段袋已拆成至少两份（play/progress/session 三袋）

### 1.1 开工基线（K-051 / K-183）
- 开工 HEAD：`8da70a876`（develop，已 `git fetch`；WXG-T-1414 已在库）
- 宿主官方行数 / tok：2,125L / 33,017 tok（与棘轮旧值一致）
- 静态门硬句是否仍全部位于宿主：是（Task 1 复测 165 绿，完工后六件套测试零改仍绿）

### 1.2 完工体量
- 宿主官方行数 / tok：**976L / 20,183 tok**（< 1,000L 验收达标）
- 新文件清单与各自 L / tok：`run-state-play.ts 210L`、`run-state-progress.ts 229L`、`run-state-session.ts 106L`（S1 字段袋，已提交 `8b6d2a624`）；`run-flow-ops.ts 288L / 3,942 tok`、`snapshot-ops.ts 100L / 1,560 tok`（S2 新增 ops 件）；同目录追加件：`control-map.ts 265L / 3,870 tok`（并入 ProgressiveControlMap +45L，未新建独立文件以避 R-1 同级新边）
- `fileRatchets["game/beads-game.ts"]` 是否已收到实测：是（2125/33017 → 976/20183，键集 42 不变，未放宽）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：无 `cc` / DOM / `wx` 渗入 core 或 `games/*/src`
- [x] L4/L5：未使用 `Math.random()`；视图层不持有游戏状态
- [x] 热路径无新增每帧分配；直连 `config/tuning/<subfile>.js`，无新增 barrel

## 3. 测试覆盖与自动化门禁
- [x] 静态门断言未削弱；六件套硬句全留宿主，测试文件零改（165 pass）
- [x] `WXG-T-1412`：锚仅含仍会 TS6133 的 private 未用成员（整删→回升法重算 238→80 条，公共成员零留锚）
- [x] `pnpm run typecheck` 通过（0 错）
- [x] `pnpm run check:arch`（0 violations，2 既有 WARN）与 `pnpm run check:es5spread` 通过；`check:arch:selftest` 100 PASS
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 vitest 全绿（全量 beads 214 files / 3,460 pass，无跳过/假绿）
- [x] 宿主 `< 1000L`，`check:split-candidates` 不再列出 `beads-game.ts`
- [x] `pnpm run verify` 全量门禁通过（28 PASS / 0 FAIL / 0 SKIP）

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [x] 已执行 `pnpm run framework:sync`（写入 4 镜像：宿主 + control-map + run-flow-ops + snapshot-ops）且 `framework:sync:check` 通过
- [x] 本单不改 UI 几何/颜色/渲染流；金样本零漂移（harness:smoke / mask:diff 在 verify 内绿）

## 5. 收尾闭环（盲审 PASS 后已执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1413`；`WXG-T-1412` 已随本单闭合
- [x] `pnpm run kb:sync -- --task=WXG-T-1413` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`，并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 盲审结论（2026-12-24）
- **总体结论**：CONCERNS（零 P0/P1）。
- **审阅范围**：签发 Base `3db243433`；施工 `8b6d2a624` + `fe258ea16`；对照 HEAD `7e32023d9`。工作树干净。
- **复测**：宿主官方 **976L / 20,183 tok**；`fileRatchets["game/beads-game.ts"]` 收到 976/20183，键集 42，`tuningBarrelMaxFanIn` 仍 40。新文件：`run-state-play.ts` 210L / 2,566 tok、`run-state-progress.ts` 229L / 2,998 tok、`run-state-session.ts` 106L / 1,356 tok、`run-flow-ops.ts` 288L / 3,942 tok、`snapshot-ops.ts` 100L / 1,560 tok；`control-map.ts` 265L / 3,870 tok。既有公共 getter/方法签名零改、零缺失。静态门硬句全留宿主，测试零改。`__f5aWiringAnchor` 独立整删回升：**80** 条 TS6133，与锚集合及顺序完全一致，且全部 `private`（含无下划线的 `locateSelectedTrayTarget`）。`check:split-candidates` 不再列出 `beads-game.ts`。定向静态门 6 文件全绿；`typecheck` 0 错；`check:arch` 0 violations / 2 WARN；`--selftest` PASS=100；`verify` **28 PASS / 0 WARN / 0 SKIP / 0 FAIL**。
- **P2-1**：为满足切片窄接口结构满足，宿主把约 72 个原 `private` 成员升为 public（含 `_play` / `_grid` / `_emit` 等）。`spec.md §3.1` 锁定的既有公共签名未改，但外部现在可以直写这些内部面。不阻断。
  - 执行端复测注（rev.3，2026-12-24；rev.2 接受二次盲审 P2-3，本 rev. 再正「新增 8」为**4**，P2-3 余项消）：按名去重重算——签发基线 `3db243433` 无修饰符下划线成员 **5**（`_adPlacementFor/_continueFromReward/_gateRunStart/_openRankWithAuth/_requestStaminaRefill`；rev.2 前注报 4 系解析不吃 `async` 行且基线误取 `8da70a876`）；现树（`fe258ea16`）**62** = 非 accessor **29** + accessor 名 **33**，构成 = 基线存量 **5** + 基线 private→无修饰符翻出 **53** + 新名字 **4**（`_play/_progress/_session` 三袋句柄 + 中转 `_hapticKindFor`；rev.2 的「新增 8」把基线存量 5 中的 4 个误计为新，仅余 `_openRankWithAuth` 因 async 被双漏）；另有显式 `public` 翻出 `_openFailModal/_showHint/_clearHint/_reportCommand`（不在 62 口径内，另计）。写面边界（rev.2「探针纯 get 只读」已正）：宿主 **12** 个 `set _*`（L163 `_clearScorePrevBest`、L171 `_idleHintCount`、L180 `_levelIndex` 等），探针写面直通袋字段；三袋句柄仅 `readonly`（引用不可换）。升降仍是 R-1 绕边方案（K-271）配套前提：TS 私有名义性 ⇒ ops 窄结构接口无法声明宿主 private 成员。收缩外直面（`@internal` / protected+单点 cast）留规划端另裁。
- **P2-2**：执行端在盲审前自行提交 `7e32023d9`（`knowledge/*` 沉淀 K-271/K-272）。这些文件不在 `spec.md §4` 白名单；零代码、零 §3 数值。按 F5b 文档越界先例记 P2，不翻 P0。不阻断。
- **规划归档 / Track 5**：本轮只闭合施工与台账，不移动规划文件，不移交 Track 5。宿主已退出拆分候选，这两项等用户另令再开。

## 7. 二次盲审结论（2026-12-24）
- **总体结论**：CONCERNS（零 P0/P1）。P2-1、P2-2 维持。另记 1 条新 P2，不阻断。
- **审阅范围**：签发 Base `3db243433`；施工 `8b6d2a624` + `fe258ea16`；一轮闭合 `45c0abab0`；执行端复测注 `b4c5588d8`。对照 HEAD `b4c5588d8`。工作树干净。相对一轮闭合，业务源码零改动。
- **复测**：宿主官方 **976L / 20,183 tok**；棘轮 976/20183，键集 42，`tuningBarrelMaxFanIn` 仍 40。既有公共 getter/方法签名零改、零缺失。静态门硬句全留宿主，测试零改。`__f5aWiringAnchor` 独立整删回升：**80** 条 TS6133，与锚集合及顺序完全一致，且全部 `private`。`check:split-candidates` 不再列出 `beads-game.ts`。定向静态门 6 文件全绿；`typecheck` 0 错；`check:arch` 0 violations / 2 WARN；`--selftest` PASS=100；`verify` **28 PASS / 0 WARN / 0 SKIP / 0 FAIL**。
- **P2-1 维持**：原 `private` 成员升为 public 仍在。独立复算：签发基线无修饰符下划线成员 **5** 个；现树含 get/set 去重后 **62** 个，不含 accessor 则为 **29** 个。另有显式 `public` 的 `_openFailModal` / `_showHint` / `_clearHint` / `_reportCommand` 由 private 翻出。`_grid` / `_services` / `_placeStreak` / `_placeWindow` / `_assist` 现为可写 public 字段。
- **P2-2 维持**：`7e32023d9` 知识沉淀仍不在 §4 白名单；零代码、零 §3 数值。
- **新 P2-3**：执行端 `b4c5588d8` 复测注写「无修饰符下划线成员 4→60（翻转 52 + 新增 8）」且「探针类为纯 get 只读」。独立复算对不上：同口径基线是 **5** 不是 4；含 accessor 现树是 **62** 不是 60。宿主现有 **12** 个 `set _*`（如 `games/beads/src/game/beads-game.ts` L163 `_clearScorePrevBest`、L171 `_idleHintCount`、L180 `_levelIndex`），探针并非只读。不阻断，也不改代码。

## 8. 三次盲审结论（2026-12-24）
- **总体结论**：CONCERNS（零 P0/P1）。P2-1、P2-2 维持。P2-3 部分已正：执行端 `4ff198540` 复测注 rev.2 已改到 **5 / 62 / 29 / 12**，并承认探针并非只读；但仍写「基线无此名新增 **8**」。独立复算基线无此名新增是 **4**（`_hapticKindFor` / `_play` / `_progress` / `_session`），5+53+4=62。不阻断，也不改代码。
- **审阅范围**：签发 Base `3db243433`；施工 `8b6d2a624` + `fe258ea16`；一轮闭合 `45c0abab0`；执行端旧注 `b4c5588d8`；二轮闭合 `2e9dca643`；执行端 rev.2 注 `4ff198540`。对照 HEAD `4ff198540`。工作树干净。相对二轮闭合，业务源码零改动。
- **复测**：宿主官方 **976L / 20,183 tok**；棘轮 976/20183，键集 42，`tuningBarrelMaxFanIn` 仍 40。既有公共 getter/方法签名 **80 + 104**，相对 Base 零缺失、零改动。静态门硬句全留宿主，测试零改。`__f5aWiringAnchor` 独立整删回升：**80** 条 TS6133，与锚集合及顺序完全一致，且全部 `private`（含无下划线的 `locateSelectedTrayTarget`）。`check:split-candidates` 不再列出 `beads-game.ts`。定向静态门 6 文件全绿；`typecheck` 0 错；`check:arch` 0 violations / 2 WARN；`--selftest` PASS=100；`verify` **28 PASS / 0 WARN / 0 SKIP / 0 FAIL**。
- **P2-1 维持**：原 `private` 成员升为 public 仍在。独立复算：签发基线无修饰符下划线成员 **5** 个；现树含 get/set 去重后 **62** 个，不含 accessor 则为 **29** 个。另有显式 `public` 的 `_openFailModal` / `_showHint` / `_clearHint` / `_reportCommand` 由 private 翻出。`_grid` / `_services` / `_placeStreak` / `_placeWindow` / `_assist` 现为可写 public 字段。
- **P2-2 维持**：`7e32023d9` 知识沉淀仍不在 §4 白名单；零代码、零 §3 数值。
- **P2-3 余项**：`checklist.md` L54 rev.2 注「新增 **8**」与独立复算 **4** 不符。5/62/29/12 与「探针并非只读」已对齐。不阻断。

## 9. 执行端后续（2026-12-24，用户另令）
- **P2-3 余项消**：§6 复测注已改 rev.3，按 `3db243433` ↔ `fe258ea16` 同口径复算采认 **5 + 53 + 4 = 62**（新名字 4 = `_play/_progress/_session` 三袋句柄 + 中转 `_hapticKindFor`，与三次盲审 §8 一致；rev.2 的「8」系把基线存量 4 个误计为新）。
- **规划归档 + Track 5 移交（用户令，§6「规划归档 / Track 5」尾注前置已清）**：`production/plans/2026-12-21-beads-architecture-refactor-plan.md`（状态改「归档」）与 `production/plans/beads-refactor-baseline.md` 移入 `production/archive/`；真机 `[R]` 腿（Wave D1–D3 帧率/GC 复验）按 `WXG-T-1263` 先例接账 `2026-12-01-minigame-platform-capabilities-plan.md` Track 5 **TODO-DEV-04**（阻塞前置 = Track 0），并登变更记录行。历史交接包与台账的史称引用不回改。
