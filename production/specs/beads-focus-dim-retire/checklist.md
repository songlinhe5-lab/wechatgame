# Checklist: Focus Dim 退役（抬起不再压暗邻珠）

> 关联：`production/specs/beads-focus-dim-retire/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1176` ｜ Base：`684390a2`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [ ] `dimMix` 源头恒 0；`dimOn` / `focusInk` / 三处赋值表达式 / 飞行 `dimMix = 0` 逐字未动（spec §3）
- [ ] `FOCUS_DIM_MIX = 0.26`、`FOCUS_DIM_MS = 120` 值与导出未动；`focusDimProgress` 状态斜坡未动
- [ ] 框架 `tint-composite.ts` / `tint-blit-resolver.ts`、载体 `beads-blit-carrier.ts`、`bead-render.ts` 零改动（休眠基建）
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [ ] 热路径零分配：本单仅标量赋值与 import 变更，无新增对象/闭包/集合；无遗留无闸门 `console.log`

## 3. 测试覆盖与自动化门禁
- [ ] 退役门覆盖 spec §6 全部场景：选中满档 / 斜坡中段 / reduceMotion / 默认帧 / 飞行珠（未削弱零图集扩张、base 色集、S4/S5/S6 既有断言）
- [ ] `selection-anchor.test.ts` / `idle-hint.test.ts` / `blit-carrier-reuse.test.ts` / `canvas2d-renderer-tint.test.ts` **零改动恒绿**
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 vitest 全绿（无跳过/假绿）
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像
- [ ] `pnpm run framework:sync` 已执行且 `framework:sync:check` 通过；重写面仅 beads 侧 play-page / motion 两件镜像
- [ ] 默认帧金样 / 封箱夹具**零重抓零漂移**（若变红已停下回报，未擅自重抓）
- [ ] ux-spec 划线注记 + CHANGELOG 追加一条完成；QA 历史基线报告未改写

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1176` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1176` 已执行并记录沉淀统计（新增/修改/激活/归档）
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 变异自证 / 盲审记录（执行端与盲审端填写）

- 变异自证（T1 先红后绿，旧实现 = 变异体）：
  - 红证据（Task 1，改判后未断流）：`<待填：S1 失败例数与摘要>`
  - 绿证据（Task 2 断流后）：`<待填：定向全绿摘要>`
- 盲审记录：`<待填：轮次 / 结论 PASS·CONCERNS·FAIL / P0–P2 清单 / commit range>`