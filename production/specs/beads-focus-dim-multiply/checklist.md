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
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1172` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1172` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0，写入无）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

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

### 第 2 轮复审（2026-12-05，Qoder，零信任）

- **范围**：`ce04cb12..1c11ad0b`（T-Fix-01 返工，4 文件：静态门 +48 行纯追加 / spec §4 补列 1 行（T-Fix-01 授权）/ tasks 勾选 / ctx 钩子产物）；零业务代码改动，既有断言零修改，1174 脏文件零混入。
- **结论**：**PASS** —— P1×1 已清零；遗留 P2×3 不阻断（① spec 执行期自补镜像 motion.ts 白名单待用户追认；② resolver dim 键双构造；③ scaleStraightRgb NaN 防御缺口）。
- **门禁（主树 HEAD `1c11ad0b`）**：定向 3 文件 **59/59**（blit-carrier-reuse 10 + flow-audit 27 + ux03 22）；`typecheck`/`check:links`/`check:tasks` 绿；`verify` **26 PASS / 0 WARN / 0 SKIP / 0 FAIL**。
- **变异自证（复审独立重做，隔离 worktree `temp/review-1172` @`1c11ad0b`，非采信提交信息）**：基线 10/10 绿；变异① 白回位 255→128 ⇒ 「无 dim 白回位」例必红（1 failed/9 passed）；变异② UIOpacity 钉 255→(1−dim)·255 ⇒ 「opacity 三元」例必红（1 failed/9 passed）；均还原，隔离树已删。accept 段两锚点（L575/L751）实存，切片边界有效。
- **收尾**：`kb:sync --task=WXG-T-1172` 新增 0/修改 0/激活 0/归档 0；台账回填；沉淀候选 1 条（host/carrier 热路径新增行为腿必须随单配静态门，规划白名单须含守卫测试文件；K-110/K-242 族延伸，待治理批正式入库）。

### P2 收尾批（2026-12-05，WXG-T-1175，用户双裁定 + Qoder 落码）

- **① 追认保留**：spec.md §4 执行期自补的镜像 `motion.ts` 白名单一行由用户 2026-12-05 追认（仿 1173 先例），行不回改——该行为 §4 已授权的注释改动的 sync 必然产物，`framework:sync:check` 已实证非手改。
- **② 已修**：`tint-blit-resolver.ts` dim 腿 miss 路径模板串双构造 ⇒ `const key` 单构造（与 `bakeGray`/`bakeFrost` 惯用法对齐）。
- **③ 已修**：`scaleStraightRgb` 守卫 `kk === 1` ⇒ `!(kk < 1)`——NaN 过不了两侧钳位三元、漏进循环乘后 coerced 成 0（整张压黑）；修后非有限 ⇒ 无操作，与 `tintFxDimRead`「非有限即无 dim」同口径；生产行为零变（dimStop 已过有限数校验）。tint 用例追加 NaN 例。
- **变异自证**：守卫回退旧式 ⇒ NaN 例必红（1 failed / 13 passed），还原后 14/14。
- **门禁**：`framework:sync` 重写 2×2 镜像件 + `framework:sync:check` 绿；`verify` **26 PASS / 0 WARN / 0 SKIP / 0 FAIL**（HEAD `aed96b18` + 工作树）；脏文件（`package.json`、breakout `information.json`、未跟踪 `.meta`）零夹带。遗留 P2×3 清零。
