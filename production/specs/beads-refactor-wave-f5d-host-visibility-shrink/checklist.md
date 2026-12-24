# Checklist: Wave F5d · 收回对局宿主下划线外直面

> 关联：`production/specs/beads-refactor-wave-f5d-host-visibility-shrink/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1415`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [x] `spec.md` 文首含「上下文读取预算声明」，且施工按 `#region` 分段读宿主
- [x] `BeadsGame` 无下划线公共签名、构造选项、`createBeadsGame` 与 `spec.md §3.1` 一致
- [x] §3.2 的 61 个成员均为 `protected`；基线 5 个名字仍公开；无成员被改成 `private`
- [x] 宿主 `as unknown as` 仍恰 1 处；22 处操作调用已改吃保存下来的擦除句柄
- [x] 未触碰 `spec.md §5` Out of Scope（含规划归档与 Track 5）

### 1.1 开工基线（K-051 / K-183）
- 开工 HEAD：`e56cd419cd58e92d93621d170f819157d3d67923`（`git fetch` 后复测；签发 Base `20194c08` 为其祖先，`base..HEAD` 对 `beads-game.ts` 与 tests 零提交，集合无漂移）
- 宿主官方行数 / tok：976 / 20,183
- 无修饰符下划线成员 / 显式 public 翻出 / 保持公开 / 收回：62 / 4（`_clearHint` `_openFailModal` `_reportCommand` `_showHint`）/ 5 / 61（推导集与 spec §3.2 逐名相等；12 名 get/set 成对共 73 声明行）
- 宿主 `as unknown as` 处数：1（L344）；22 处 `this` 传参行号与 §3.3.3 锚点一致
- SubTask 1.2 盘点：33 个白名单测试全部命中集合均经既有收窄腿（`priv()` / `as any` / 局部窄型 / `as unknown as`）；完工 typecheck（tests 在 include 内，220 测试文件入编译程序）0 错 ⇒ **零直访违规，Task 3.1 零改测试文件**

### 1.2 完工体量与可见性
- 宿主官方行数 / tok：980 / 20,507（增量 +4L 全属保存擦除句柄一处：`this._wiring = w;` +1、字段声明 + 注释 +2、wiring 交集注释 +1；棘轮已收到实测，键集仍 42）
- 无修饰符下划线成员剩余：5（= 基线保持公开名，逐名核对一致）
- `protected` 收回名数：61（含 12 个 `protected get`+`protected set` 成对）
- 协调器 / wiring 是否改动（默认零改；若改须登记文件与 typecheck 证据）：**零改**。唯一结构补铉在宿主文件内：`BeadsGameWiring` 交集并入 `RunFlowOpsHost & SnapshotOpsHost`（beads-game.ts L107，含 import 两行 `type` 追加）。typecheck 证据：首轮仅改可见性 + 换句柄后 22 处报 TS2345 「`BeadsGameWiring` is missing … RunFlowOpsHost: `_syncSnapshot, _handleToggleAssist, setDebugInfo, setDebugGuides, setDebugPlaytest`；SnapshotOpsHost: `_hapticKindFor`」
- 22 处句柄传参复核：`this._wiring` 引用 23 = 构造赋值 1 + ops 传参 22；`as unknown as` 代码面恰 1 处（另 1 处为文件头注释非代码）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 性能与数据驱动：`update` / `step` / `buildRenderModel` 热路径零不必要对象分配，无遗留无闸门 `console.log`，色值进 `palette.ts`，魔法数字进 `tuning` / 关卡配置

## 3. 测试覆盖与自动化门禁
- [x] 白名单测试只改访问方式，未削弱既有断言（实际零改：tsc 证据显示全部读点已经收窄腿）
- [x] 新增 `beads-game-host-visibility.test.ts` 50L ≤400L，覆盖 `spec.md §3.4.3` 三条（含 `@ts-expect-error` 双向锁 + 写面腿）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过（`check:arch:selftest` 另跑 PASS=100 FAIL=0）
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过（含在 verify 28/28）
- [x] 定向 `vitest` 用例全绿（flow-modifiers/idle-hint/progressive-ui-and-shell/flow-combo-score-and-tray-fix 113 例 + 新增 3 例；无跳过/假绿）
- [x] `pnpm run verify` 全量门禁通过：28 PASS / 0 WARN / 0 SKIP / 0 FAIL

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [x] 已执行 `pnpm run framework:sync`（写入 1：宿主镜像 `beads-game.ts`）且 `framework:sync:check` 通过
- [x] 本单不改 UI 几何/颜色/渲染流；金样本不重抓

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1415` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1415` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 8. 执行端登记与披露
- **并发轨 `.meta` 只披露不触碰（K-045 / L1）**：开工前工作树干净；首轮变换后发现 `games/beads/cocos/assets/scripts/game/game/beads-game/` 下出现 5 个未跟踪 `.ts.meta`（`run-flow-ops` / `run-state-play` / `run-state-progress` / `run-state-session` / `snapshot-ops`），非本单产物（`framework:sync` 自报永不触碰 `.meta`），未暂存、未修改。
- **SubTask 3.1 零改结论的口径**：spec §3.4.1 「33 文件读到收回集合」属实（直访面盘点 591 处命中），但全部经既有收窄腿；`tests/**/*.ts` 在 beads tsconfig include 内且 typecheck 0 错，即编译器背书无直访违规。
- **静态门六件套**：零改（§3.4.4 条件未触发，verify 内 `check:host-tests` 等全绿）。
- **引用锚重算（SubTask 4.1 / K-272）**：整删锚 region → tsc 收 TS6133 恰 80 条 → 与原锚逐名比对零差异 → 原样回插；锚内仍只含 `private` 未用成员。
