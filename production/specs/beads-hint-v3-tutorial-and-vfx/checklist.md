# Checklist: 《拼豆》提示与动效 v3 与双层引导框架落码

> 关联：`production/specs/beads-hint-v3-tutorial-and-vfx/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1428`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [ ] `spec.md` 文首含「上下文读取预算声明」
- [ ] `TutorialDirector`、4 新存档布尔字段、5 个新纹理键与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`（含烟花与火星粒子池）；`buildRenderModel()` 只读、视图层不持有游戏状态
- [ ] 热路径零分配：`Float32Array` 粒子池模块级预分配、4 矩形遮罩零堆分配、色值进 `palette`/`wood-palette`、魔法数字进 `tuning`

## 3. 测试覆盖与自动化门禁
- [ ] `tutorial-director.test.ts` 与 `hint-v3-vfx.test.ts` 各 ≤400L，覆盖正常/边界/异常及 `LEVELS[0]` 连片簇不变式
- [ ] 新增切片文件直连 `config/tuning/<subfile>.js`，无新增 `config/tuning.js` barrel 导入
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch`（含全部 `R-7-size-ratchet`）与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest` 用例全绿（无跳过/假绿）
- [ ] `pnpm run verify` 全量门禁通过

## 4. 视觉 / 金样本 / 框架镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过
- [ ] 若 UI 帧发生变化：已使用官方 `tests/ui-golden-capture.ts` 重抓金样本并登记 `docs/architecture/ui-architecture-beads.md §12`（未手改夹具）
- [ ] 5 枚新 9-slice 缺图态均走高保真程序化降级腿且零报错

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1428` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1428` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
