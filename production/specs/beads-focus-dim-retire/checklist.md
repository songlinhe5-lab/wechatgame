# Checklist: Focus Dim 退役（抬起不再压暗邻珠）

> 关联：`production/specs/beads-focus-dim-retire/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1176` ｜ Base：`684390a2`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）——施工提交仅暂存白名单 10 件；工作区并发脏文件 `production/TASKS{,-DETAIL}.md`（Qoder 1145 盲审回写）**未夹带**（K-045）
- [x] `dimMix` 源头恒 0；`dimOn` / `focusInk` / 三处赋值表达式 / 飞行 `dimMix = 0` 逐字未动（spec §3）
- [x] `FOCUS_DIM_MIX = 0.26`、`FOCUS_DIM_MS = 120` 值与导出未动；`focusDimProgress` 状态斜坡未动
- [x] 框架 `tint-composite.ts` / `tint-blit-resolver.ts`、载体 `beads-blit-carrier.ts`、`bead-render.ts` 零改动（休眠基建）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（sync 脚本永不触碰 .meta）
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`（check:arch 绿）
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 热路径零分配：本单仅标量赋值与 import 变更，无新增对象/闭包/集合；无遗留无闸门 `console.log`

## 3. 测试覆盖与自动化门禁
- [x] 退役门覆盖 spec §6 全部场景：选中满档 / 斜坡中段 / reduceMotion / 默认帧 / 飞行珠（未削弱零图集扩张、base 色集、S4/S5/S6 既有断言）——flow-audit S1 两例 + ux03 S1 五例反转为零 dim；呼吸环强调由 selection-anchor/idle-hint 恒绿守卫覆盖
- [x] `selection-anchor.test.ts` / `idle-hint.test.ts` / `blit-carrier-reuse.test.ts` / `canvas2d-renderer-tint.test.ts` **零改动恒绿**（104/104 定向 + 10/10 + 14/14）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 vitest 全绿（无跳过/假绿）
- [x] `pnpm run verify` 全量门禁通过：**26 PASS / 0 WARN / 0 SKIP / 0 FAIL**

## 4. 视觉 / 金样本 / 框架镜像
- [x] `pnpm run framework:sync` 已执行且 `framework:sync:check` 通过；重写面仅 beads 侧 play-page / motion 两件镜像（写入 2、未变 286、删除 0；breakout 零变）
- [x] 默认帧金样 / 封箱夹具**零重抓零漂移**（ui-golden 13/13 绿含在 verify `test` 项内，未跑复取器）
- [x] ux-spec 划线注记 + CHANGELOG 追加一条完成；QA 历史基线报告未改写

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1176` 完成状态与实测摘要（盲审收口批，Qoder）
- [x] `pnpm run kb:sync -- --task=WXG-T-1176` 已执行并记录沉淀统计（新增/修改/激活/归档，见 §6）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证（收口提交哈希见台账）

## 6. 变异自证 / 盲审记录（执行端与盲审端填写）

- 变异自证（T1 先红后绿，旧实现 = 变异体）：
  - 红证据（Task 1，改判后未断流）：flow-audit S1 **2/2 红**（`fx.dim` 收到 `0.26` ≠ undefined，满档/中段/reduceMotion 三帧全中；余 25 例绿）；ux03 S1 **5/5 红**（C1×4 盘 + C3 飞行例，同因 dim=0.26 在场；S2–S6 共 17 例绿）。红 ⇒ 退役门有牙，坐实旧乘暗实现必被拦。
  - 绿证据（Task 2 断流后）：`flow-audit + ux03 + selection-anchor + idle-hint` 定向 **4 文件 104/104 绿**；`typecheck` Done；`check:frozen-values` OK；`framework:sync:check` 绿；`blit-carrier-reuse` 10/10、`canvas2d-renderer-tint` 14/14 零改动恒绿；`verify` **26/26 PASS**（金样/封箱含在 `test` 项，零重抓）。
- 盲审记录：**第 1 轮 · PASS**（Qoder，2026-12-05）｜range `8a8b311b..a9f8f80c`（本单提交 `a9f8f80c` 13 件全在白名单；区间内 `28361a27` 归属并发 WXG-T-1145 收口，非本单夹带）。零信任复核实测：定向 5 文件 **114/114** + canvas2d-tint **14/14** 绿；`typecheck`/`check:arch`/`check:es5spread`/`check:frozen-values`/`check:links`/`check:tasks` 全绿；`framework:sync:check` 绿（beads 128+160 / breakout 128+16 一致）；`verify` **26 PASS / 0 WARN / 0 SKIP / 0 FAIL**。**盲审端独立变异自证**：临时还原旧乘暗表达式（0.26 字面量等价变异）⇒ 恰好 **7 红**（flow-audit S1×2 + ux03 S1×5，含 C3 飞行例），余 42 绿，验毕 `git checkout` 还原、工作树全清 ⇒ 退役门有牙、非凑绿。P0/P1/P2：**零缺陷**。`kb:sync --task=WXG-T-1176`：新增 0 / 修改 0 / 激活 0 / 归档 0（零写入，无新沉淀候选；最小断流退役模式已有 K-110/K-117 覆盖）。