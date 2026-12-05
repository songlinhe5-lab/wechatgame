# Focus Dim 退役：抬起不再压暗邻珠 Spec

- **Feature**: `beads-focus-dim-retire`
- **Task ID**: `WXG-T-1176`
- **Target**: `beads`（仅视图消费侧；框架与真机载体零改动）
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `684390a2638dcee9fe1b91948a71d024bcf34cff`
- **Authoritative Sources**:
  - 用户裁定（2026-12-05，本会话 AskUserQuestion）：**方案 A · 彻底停用变暗**——「珠面抬起时候，附近珠子不要变暗，大面积的变暗变亮会感觉整体在闪烁，盘面不稳定」
  - `games/beads/src/config/tuning/motion.ts` 的 `FOCUS_DIM_MS = 120`、`FOCUS_DIM_MIX = 0.26`（表现层参数，**不在** `systems-index.md §3`；本单**两个值都不改**，只退役消费）
  - 前序交接包 `production/specs/beads-focus-dim-multiply/spec.md`（WXG-T-1172，乘暗实现）与 `production/specs/beads-flow-01-04-audit-fixes/`（WXG-T-1146，Focus Dim 引入）——本单**取代其中「选中后非目标珠/底图乘暗」的行为契约**；历史包原文不改
  - `docs/architecture/adr/ADR-0028` §2.1 合成式、`ADR-0030`（生产 blit 走 `BeadsBlitCarrier`）——dim 基建保留休眠，契约不动
  - `knowledge/lessons/engine-cocos.md` K-110（改渲染真源字段前 grep 两侧消费方）；`knowledge/lessons/criteria-render.md` K-117（像素审计逐通道）；K-046（领号认工作树全局最大号）

## 1. Why

Focus Dim 与抬起同触发点（`resetLift`）：每次选中/换色/取消，全盘非目标珠 + 非目标底图在 120ms 内乘暗 26% 再回亮。大面积明暗往返 ⇒ 玩家感知「整体闪烁、盘面不稳定」。用户拍板 A：**彻底停用变暗**；选中组强调交给既有同色呼吸环、挡路环、抬起阴影（三者零改动）。

## 2. What Changes

- `games/beads/src/view/play-page.ts`：`dimMix` 源头恒 0（删 `FOCUS_DIM_MIX` 消费与 import），环门 `dimOn`/`focusInk` 不动；三处 `tileOpts.dimMix` / `draft.dimMix` 赋值表达式**原样保留**（恒算出 0，休眠接线便于日后恢复）。
- `games/beads/src/config/tuning/motion.ts`：仅 `FOCUS_DIM_MIX` 上方注释补退役注记；两个常量值不动。
- `games/beads/tests/flow-audit-regressions.test.ts`：S1 两例改判为「退役门」——选中满档/斜坡中段/reduceMotion 首帧全帧零 `dim`/`dimStop`/`alpha` 键；零图集扩张断言保留。
- `games/beads/tests/ux03-render-baseline.test.ts`：S1 的 C1/C3 断言反转为零 dim（含飞行珠例的「存在非飞行 dim」反证腿）；S4/S5/S6 不动。
- `games/beads/design/ux/ux-spec.md` + `CHANGELOG-ux-spec.md`：过关演出条目里「Focus Dim 于进相当帧清零」措辞划线注记退役；按现行版本惯例追加一条变更记录。
- **不改**：`bead-render.ts`（dim 腿休眠）、`state.ts` / `feedback-fx.ts` / `snapshot-shards.ts`（`focusDimProgress` 斜坡保留）、框架 `tint-composite.ts` / `tint-blit-resolver.ts`、真机 `beads-blit-carrier.ts`、`selection-anchor.test.ts` / `idle-hint.test.ts` / `blit-carrier-reuse.test.ts` / `canvas2d-renderer-tint.test.ts`。

## 3. 接口、数据与数值契约

**核心不变量（退役门）**：beads 盘面视图在**任意帧**（默认 / 选中满档 / 斜坡中段 / `reduceMotion` / 飞行在途）产出的所有 blit 命令均**不含 `fx.dim` / `fx.dimStop` 键**，也不含本特效引入的 `alpha` 键。

- `play-page.ts`：`const dimMix = 0;`（替换现 L977 表达式，注释引 WXG-T-1176 与用户裁定 A）。`dimOn = activeColor > 0` 与 `focusInk` 派生**逐字不动**（呼吸环/挡路环门仍依赖）。`FOCUS_DIM_MIX` 从 import 列表移除（`FOCUS_DIM_MS` 若未被本文件消费则一并核对，⛔ 误删仍在用的常量）。
- 数值：`FOCUS_DIM_MIX = 0.26`、`FOCUS_DIM_MS = 120` 值与导出不变（`bead-render.ts` 休眠腿与 `feedback-fx.ts` 斜坡仍消费）；⛔ 禁止把 0.26/0.74/120 写进新位置。
- 状态层：`snapshot.focusDimProgress` 斜坡（0→1，`FOCUS_DIM_MS`，`reduceMotion` 当帧满档）**保留不动**——`selection-anchor.test.ts` 两例据此恒绿。
- 框架/载体契约（`tintFxDim` / `tintFxDimRead` / `tintFxDimStop` / `scaleStraightRgb`、carrier dim 腿、resolver 满档缓存）**签名与行为零改动**，静态门测试原样恒绿。
- 图集键：`(maskId, base)` 键数上界不变（唯一键 ≤ 色数×2 + 槽底）；⛔ 任何新 hex 进 `fx.base`。
- 热路径零分配：本单只改一个标量赋值与 import，⛔ 新增对象/闭包/集合。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增

- `production/specs/beads-focus-dim-retire/{spec,tasks,checklist}.md`（本包，规划端已建）

### 允许修改

- `games/beads/src/view/play-page.ts`（仅 §3 所列：dimMix 恒 0 + import 清理 + 相邻过时注释）
- `games/beads/src/config/tuning/motion.ts`（仅 `FOCUS_DIM_MIX` 注释；值不动）
- `games/beads/tests/flow-audit-regressions.test.ts`（仅 S1 两例改判；⛔ 削弱 S2 及其余场景）
- `games/beads/tests/ux03-render-baseline.test.ts`（仅 S1 describe 内断言与标题；S4/S5/S6 逐字不动）
- `games/beads/design/ux/ux-spec.md`（仅过关演出条目「Focus Dim」措辞划线注记 + 头注版本号按现行惯例递增）
- `games/beads/design/ux/CHANGELOG-ux-spec.md`（仅追加一条退役裁定记录）
- `games/beads/cocos/assets/scripts/game/view/play-page.ts`、`games/beads/cocos/assets/scripts/game/config/tuning/motion.ts`（**仅 `pnpm run framework:sync` 产物**，禁止手改）
- `production/specs/beads-focus-dim-retire/tasks.md`、`checklist.md`
- `production/TASKS.md`、`production/TASKS-DETAIL.md`（领号占位与收尾回填）
- 预提交钩子改写的 `ctx/BUDGET.md`、`ctx/hot-files.md`、`ctx/index.json` 允许入提交

### 明确禁止触碰

- ⛔ `.scene` / `.prefab` / `.meta`（L1）
- ⛔ `packages/framework/src/**`（含 `tint-composite.ts` / `tint-blit-resolver.ts`）与 `packages/framework/tests/**`
- ⛔ `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`、`games/beads/src/view/bead-render.ts`
- ⛔ `games/beads/src/game/{state,snapshot-shards}.ts`、`games/beads/src/game/beads-game/feedback-fx.ts`
- ⛔ `games/beads/tests/{selection-anchor,idle-hint,blit-carrier-reuse}.test.ts`（恒绿守卫，改即越界）
- ⛔ `systems-index.md`、`palette.ts`、`games/breakout/src/**`、历史交接包与 QA 历史报告（`production/qa/beads/ux03-large-board-perf-baseline.md` 为测量史证，不改写）
- ⛔ 金样/封箱夹具重抓：默认帧逐字节零漂移（dim 只在选中帧出现）；若默认帧金样变红，**停下回报**

## 5. Out of Scope（明确不做）

- ❌ 删除框架 dim 基建、carrier dim 腿、resolver 满档缓存（保留休眠，日后可一键恢复）
- ❌ 删除 `focusDimProgress` 状态字段与斜坡、`FOCUS_DIM_*` 常量
- ❌ 改 `FOCUS_DIM_MIX` / `FOCUS_DIM_MS` 数值，或把它们写进 §3
- ❌ 取消/调整抬起、阴影、同色空格呼吸环、挡路环、闲置蓝环（WXG-T-1173）
- ❌ 用新的遮罩、混色、`UIOpacity`/`globalAlpha` 手段替代变暗做强调
- ❌ 重抓 UI 金样、封箱夹具或改写 QA 历史基线报告

## 6. 验收场景（WHEN / THEN）

### Scenario: 选中满档零变暗（主路径）
- **WHEN** tint 臂开、选中锚建起、`focusDimProgress = 1`
- **THEN** 全部 blit 无 `dim`/`dimStop`/`alpha` 键；`fx.base` 恒为色板原色 6 位 hex；唯一键 ≤ 色数×2 + 槽底；同色空格呼吸环仍逐格一枚（环数 > 0，强调未丢）。

### Scenario: 斜坡中段与 reduceMotion（边界）
- **WHEN** 锚建后 ≈60ms 中段帧；以及 `reduceMotion = true` 选中首帧
- **THEN** 两帧同样全帧零 `dim`/`alpha`；`snapshot.focusDimProgress` 状态斜坡仍按 0→1 走（状态层保留，`selection-anchor.test.ts` 恒绿）。

### Scenario: 默认帧与飞行珠（零漂移）
- **WHEN** 无任何选中的默认帧；以及盘→托飞行在途帧
- **THEN** 默认帧与 Base 逐字节一致（S5/金样恒绿，⛔ 重抓）；飞行珠 `flight` 标记仍在、无 `dim`。

### Scenario: 双宿主与休眠基建（异常/不兼容防线）
- **WHEN** `pnpm run framework:sync` 后跑 `framework:sync:check` 与载体/框架既有静态门
- **THEN** 镜像仅 play-page/motion 两件重写且 check 绿；`blit-carrier-reuse.test.ts`、`canvas2d-renderer-tint.test.ts` **零改动恒绿**（K-110：两侧消费方都已核对，carrier 读不到 dim ⇒ 颜色恒白腿不变）。

### Scenario: 变异自证（防假绿）
- **WHEN** 临时把 `dimMix` 恢复为旧表达式 `dimOn ? FOCUS_DIM_MIX * (snap.reduceMotion ? 1 : snap.focusDimProgress) : 0`
- **THEN** 退役门（flow-audit S1 + ux03 S1）**≥1 例必红**；还原后全绿。红/绿输出均记录入 checklist（T1 先红后绿即等效变异自证，旧实现 = 变异体）。