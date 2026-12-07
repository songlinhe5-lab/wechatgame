# Checklist: 拼豆心流视觉微态与免费寻珠钮（WXG-T-1206）

> 关联：`production/specs/beads-flow-hint-ui/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1206`
> 执行端开工基线 Commit（合入 WXG-T-1205 后实填）：`de07a9477fba4c9eefe22977c735437056d10e65`（`develop`，2026-12-08 实测 `git rev-parse HEAD`）

## 1. 契约与白名单
- [ ] 已确认前置依赖 `WXG-T-1205` 已合入当前分支
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未触碰存量 `themes.meta` / `package.json`）
- [ ] 导出符号、布局几何、常量与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（`dimMix` 仍恒 0、`palette.ts` 零裸 hex、`systems-index.md` 零改动）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 无改动，`games/beads/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [ ] 性能与视觉红线：热路径零对象分配；0 新增文字气泡；常态托盘微标零闪烁；无 `fx.dim` 键回归

## 3. 测试覆盖与自动化门禁
- [ ] `flow-hint-ui.test.ts` 覆盖 `spec.md §6` Scenario 1–6（含禅意可用、冷却吞点击、热区零重叠、箭头避让、`reduceMotion`）
- [ ] `tests/snapshot-shards.test.ts` 通过
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像
- [ ] 已使用官方脚本 `ui-golden-capture.ts` 重抓 `wxg-t-298-ui-golden.json`（禁止手改），且菜单/非对局态帧 SHA 逐字节未漂移
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（K-110 Canvas2D 与 Cocos 双端齐步）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1206` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1206` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
