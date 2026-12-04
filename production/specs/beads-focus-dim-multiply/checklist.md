# Checklist: Focus Dim 改乘暗、不透格底

> 关联：`production/specs/beads-focus-dim-multiply/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1172`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带 `package.json` 与 5 个未跟踪 `.meta`）
- [ ] `tintFxDim` / `tintFxDimRead` / `tintFxDimStop` / `scaleStraightRgb` 与 `spec.md §3` 一致；`FOCUS_DIM_MIX` 仍为 0.26、`FOCUS_DIM_MS` 仍为 120
- [ ] 未触碰 `spec.md §5`：未改着色器、未把乘暗色写入 `fx.base`、未重抓金样

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta` / `tint-mask.effect`
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读
- [ ] 载体热路径无每条 blit 的 `new Color`；浏览器不对斜坡逐帧重烘；图集键不含 `dim`

## 3. 测试覆盖与自动化门禁
- [ ] 框架测试覆盖满档缓存命中、RGB 乘后 A 不动、与「先乘基色再合成」不等
- [ ] 珠测试覆盖满档、斜坡中段、默认帧无 `dim`、目标色不退让、矢量臂与飞行珠
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest` 全绿
- [ ] `pnpm run verify` 全绿（`SKIP` 不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [ ] `pnpm run framework:sync` 已跑，`framework:sync:check` 通过；镜像未手改
- [ ] `ui-golden` 与 `bead-style-seal` 夹具零修改。未选中态若变红，已停下回报而不是重抓

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1172` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1172` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 盲审记录

> 由 `wxgame-handoff-review` 填写。规划阶段留空。
