# Checklist: 《千面拼豆》GPU 原生光效底座、四档防卡顿导演与 VfxLab 工坊（M1）

> 关联：`production/specs/beads-vfx-gpu-foundation-and-lab/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1452`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带工作树并发未提交脏文件 `K-045`）
- [x] `spec.md` 文首含「上下文读取预算声明」（≈ 6.2k tok ≤ 60k）
- [x] 导出类型、函数签名、枚举、四档预算常量与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（无 M2 主题图集、无 M3 玩法接线、无 Spine 引入）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑任何 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/beads/src/config/vfx-events.ts` 与 `games/beads/src/systems/vfx-quality-governor.ts` 零 `cc`/DOM/`wx`/`window`/`document` 依赖；`games/beads/cocos/assets/scripts/vfx/*.ts` 零裸 `wx.`/`tt.` 且相对导入无 `.js` 后缀
- [x] L4/L5：全包零 `Math.random()`（含 `gen-vfx-noise.mjs`）；`VfxQualityGovernor.decideEmit` / `recordFrameMs` / `getMetrics` 热路径零对象分配
- [x] Cocos 3.8.8 Shader 规避：4 个 `.effect` 零 `cc_spriteTexture`，显式声明 `uniform sampler2D`；`vfx-ring-lite.effect` 零 `texture(` 调用
- [x] 单文件体量控制：每个新增 `.ts` 文件 ≤ 500L / ≤ 7,500 tok；每个新增单测文件 ≤ 400L

## 3. 测试覆盖与自动化门禁
- [x] `vfx-quality-governor.test.ts` 完整覆盖 Scenario 1–3（正常主路径、iOS `-1`/WebGL1/高分屏/历史降级、内环四防线、外环 P90 迟滞与单局只降不升）
- [x] `vfx-gpu-foundation-static.test.ts` 完整覆盖 Scenario 4（`engine.json`、4 Shader、128×128 噪点图、L2/L3 静态门）
- [x] `pnpm run framework:sync` 已执行且 `pnpm run framework:sync:check` 通过
- [x] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过（`check:es5spread` 通过；`check:arch` 对本单全部新增文件 **0 违规**，剩余 23 条均为工作树存量/并发脏件基线违规，按 `K-243` 只报不修）
- [x] `pnpm run check:links` 与 `pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`vfx-quality-governor.test.ts`、`vfx-gpu-foundation-static.test.ts`）全绿

## 4. Cocos Creator 编辑器手工装配与真机预演（`[R]` 人工门，禁止执行端代勾）
- [ ] `[R]` 打开 Cocos Creator 3.8.8 刷新资源库，由编辑器自动签发新脚本、4 个 `.effect` 与 `noise_perlin_128.png` 的真 `.meta`
- [ ] `[R]` 在编辑器选中 `assets/bundles/vfx-common` 文件夹 → 勾选 **Is Bundle**（Bundle Name：`vfx-common`，配置为小游戏分包/默认压缩）
- [ ] `[R]` 新建并保存调试场景 `games/beads/cocos/assets/probe/VfxLab.scene`（Canvas `750×1334` 下挂载 `BeadsVfxDirector` 与 `VfxLabController`），并确认正式构建清单中**未勾选** `VfxLab.scene`（0 正式包体增量）
- [ ] `[R]` 运行 `VfxLab.scene` 预览：确认双主题切换、8 类事件一键触发、`0.1x–1.0x` 慢放、`T3/T2/T1/T0` 四档切换及 12 次/秒雪崩压测 HUD 读数正常、无 WebGL Shader 编译报错

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1452` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1452` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
