# Checklist: Focus Dim 改乘暗、不透格底

> 关联：`production/specs/beads-focus-dim-multiply/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1172`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带 `package.json` 与 5 个未跟踪 `.meta`）
  - ✔ `game/config/tuning/motion.ts` 镜像缺口已经用户裁定于 2026-12-05 补列入 §4（仅 `framework:sync` 产物）。
- [x] `tintFxDim` / `tintFxDimRead` / `tintFxDimStop` / `scaleStraightRgb` 与 `spec.md §3` 一致；`FOCUS_DIM_MIX` 仍为 0.26、`FOCUS_DIM_MS` 仍为 120
- [x] 未触碰 `spec.md §5`：未改着色器、未把乘暗色写入 `fx.base`、未重抓金样

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta` / `tint-mask.effect`
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读
- [x] 载体热路径无每条 blit 的 `new Color`；浏览器不对斜坡逐帧重烘；图集键不含 `dim`

## 3. 测试覆盖与自动化门禁
- [x] 框架测试覆盖满档缓存命中、RGB 乘后 A 不动、与「先乘基色再合成」不等
- [x] 珠测试覆盖满档、斜坡中段、默认帧无 `dim`、目标色不退让、矢量臂与飞行珠
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest` 全绿
- [x] `pnpm run verify` 全绿（`SKIP` 不当作 `PASS`）——26 PASS / 0 WARN / 0 SKIP / 0 FAIL

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [x] `pnpm run framework:sync` 已跑，`framework:sync:check` 通过；镜像未手改
- [x] `ui-golden` 与 `bead-style-seal` 夹具零修改。未选中态若变红，已停下回报而不是重抓

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1172` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1172` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 盲审记录

> 由 `wxgame-handoff-review` 填写。规划阶段留空。

### 第 1 轮（2026-12-05，Qoder，零信任独立盲审）

- **范围**：`b6fffd3c..b499ca51`（规划 `64b9d700` + 执行 `b499ca51`，24 文件）；门禁在 HEAD `54cb52fa` + 工作树实测（含 WXG-T-1174 并发脏文件，已单列隔离警示）。
- **结论**：**FAIL（需返工）** —— P0×0 / P1×1 / P2×3。
- **门禁**：定向 framework tint 14/14、beads flow-audit+ux03 49/49、ui-golden+bead-style-seal 25/25；`typecheck`/`check:arch`/`check:es5spread`/`check:frozen-values`/`framework:sync:check`/`check:links`/`check:tasks` 全绿；`verify` **26 PASS / 0 WARN / 0 SKIP / 0 FAIL**。
- **P1-1**：spec §6 场景 4「真机池位不串味」零机械覆盖（载体 dim 腿无静态门，`blit-carrier-reuse.test.ts` 未入白名单）⇒ 已追加 `tasks.md` Review Fix Queue `T-Fix-01`。
- **P2**：① spec.md 执行期自补白名单（镜像 motion.ts，已披露，待用户裁定追认）；② resolver dim 键模板串每 blit 构造两次（既有惯用法为 `const key` 一次）；③ `scaleStraightRgb` 对 NaN k 未显式钳位（生产路径经 dimStop 校验保证有限，防御性缺口）。均不阻断。
- **白名单**：执行提交 20 文件，除 spec.md 自补列（P2-①）外 100% 落 §4；`.meta`/`.scene`/`package.json`/金样夹具零触碰；镜像经 `framework:sync:check` 实证非手改。
- **并发隔离警示（K-045）**：工作树存在 WXG-T-1174 未提交批（`games/beads/package.json`、`tests/{idle-hint,onboarding,flow-audit-regressions}.test.ts`、`production/specs/beads-idle-hint/spec.md`、breakout `information.json` 及多件未跟踪 `.meta`），T-Fix 提交不得混入。
