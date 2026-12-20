# Checklist: Beads Phase 0B — Hint Clarity & Urgent Visual UI/UE

> 关联：`production/specs/beads-phase0-hint-urgent-ui/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1347`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界触碰 `systems/**`、`game/**`、`systems-index.md` 或预存未提交件 `package.json`/`detail-tips.ts.meta`）
- [ ] 导出常量、函数签名与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5、§3.8 与性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`games/beads/src/**` 无 `cc`/DOM/`wx`/`window`/`document`
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、不持有游戏状态
- [ ] `§3.8` 与 D1：零真位移震屏（闹钟仅局部圆心缩放/旋转），全部呼吸/闪烁 ≤ 3Hz（告急 1Hz）；`reduceMotion` 全量退化为高对比静态且 `angleRad === 0`
- [ ] 性能与色板：`update`/`buildRenderModel` 热路径零分配；零新增裸 hex（全复用 `palette.panel`/`palette.danger`/`palette.hintBlue`/`focusInk`）

## 3. 测试覆盖、目测对比与自动化门禁
- [ ] `phase0-hint-urgent-ui.test.ts` 完整断言了 `spec.md §6` 场景 1–6
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `ui-golden.test.ts` **13/13 零漂移**
- [ ] `pnpm run verify` 全量门禁通过
- [ ] 视觉自检（对照计划 `§6 A`）：V1 定位脉冲白衬、V2 挡路豆白衬、V3 盘面红边轮廓/放大态边晕/闹钟轻摆、V7 D1 静退

## 4. 框架镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1347` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1347` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
