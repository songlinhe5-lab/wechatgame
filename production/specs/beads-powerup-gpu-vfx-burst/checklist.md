# Checklist: 四道具 GPU 原生粒子与 Shader 爆发特效及 VfxLab 接入

> 关联：`production/specs/beads-powerup-gpu-vfx-burst/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1455`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [x] `spec.md` 文首含「上下文读取预算声明」（≈ 22.9k tok < 60k）
- [x] `VfxPowerupKind`、`PowerupGpuPalette`、`resolvePowerupGpuPalette`、`fillPowerupVfxEvent` 与 `spec.md §3` 完全一致
- [x] 方案 1 配色锁定：三道具随 `classic` / `window-sakura` 切换，`hourglass` 恒锁 `#6CC6B5`（`semanticLocked: true`）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与 Cocos 3.8.8 壳层规范）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（新增 `powerup-gpu-fx.ts.meta` 已标注 `[R]` 留待 Cocos 编辑器签发）
- [x] L2/L3：`games/beads/src/**` 无 `cc`/DOM/`wx`/`window`/`document`；`cocos/assets/scripts/vfx/**` 相对导入无 `.js` 后缀、无裸 `wx.`/`tt.`
- [x] L4/L5：未使用 `Math.random()`（使用确定性 LCG）；玩法层单向发射事件，零视图状态反写
- [x] Shader 安全：未出现 `cc_spriteTexture`，复用 `vfx-common` 4 个既有 `.effect`
- [x] 性能与零分配：复用预分配 `VfxEmitEvent` 槽与定长对象池，局内 0 `instantiate`

## 3. 测试覆盖与自动化门禁
- [x] `powerup-gpu-vfx-events.test.ts`（≤ 400L，实测 263L）覆盖 `spec.md §6` 全部 5 场景与壳层静态规范断言（已补齐 `trayRestore` 真链与 `renderPlayPage` 退让真链）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run cocos:check` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:arch` 本单白名单文件 **0 条新增违例**
- [x] `pnpm run check:tasks` 与 `pnpm run check:links` 通过
- [x] 定向 `vitest`（`powerup-gpu-vfx-events`、`vfx-quality-governor`、`vfx-gpu-foundation-static`、`powerup-v2-aiming-and-smart-vfx`）全绿（4 文件 / 32 用例）

## 4. 框架镜像与人工验收 `[R]`
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [ ] `[R]` Cocos 编辑器签发 `powerup-gpu-fx.ts.meta`（注：工作树已检出后台 Cocos 编辑器于 `11:03:59` 自动导入签发的 `ver 4.0.24` `.meta`）并在 `VfxLab.scene` 点按 4 个道具按钮 + 双主题 + T3–T0 实拍确认

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1455` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1455` 已执行并记录沉淀统计（269/0/0/273）

## 8. 规划端白名单追认与盲审裁决（2026-12-28）
- **盲审结论**：**`FAIL（需返工）`** —— 已在 `tasks.md ## Review Fix Queue` 登记 `T-Fix-01 [P0]`、`T-Fix-02 [P1]`、`T-Fix-03 [P1]`、`T-Fix-04 [P2]`。
- **白名单追认**：规划端已正式批准在 `spec.md §4` 追认扩白名单以下 3 个最小透传文件（盲审额外查出 `view-model.ts:70` 会丢弃非 `replayMode` 的 `options`）：
  1. `games/beads/src/ui/play-binding.ts`
  2. `games/beads/src/view/view-model.ts`
  3. `games/beads/src/game/beads-shell.ts`（硬约束：严格 ≤ 895L 且 ≤ 15,031 tok，保 `check:arch` 棘轮不反弹）
- **保留 `[R]`**：`powerup-gpu-fx.ts.meta`（后台 Cocos 编辑器已自动导入 `ver 4.0.24`）及 `VfxLab.scene` 四道具 + 双主题 + T3–T0 实拍验收维持 `[R]` 未勾选，待人工确认。
- **行数观察备注**：`vfx-director.ts` 实测 488L（≤ 500L 硬限 / 较 `spec.md §2` 备注 `≤ 480L` 多 8 行），已纳入 `T-Fix-04 [P2]` 精简。
- **二次盲审裁决（2026-12-28）**：**`PASS（零缺陷，留 [R] 人工验收）`** —— `T-Fix-01..04` 全清，4 套件 **32/32** 全绿，`typecheck` / `cocos:check` / `framework:sync:check` / `check:es5spread` / `check:tasks` / `check:links` 全绿，`beads-shell.ts` **889L**（棘轮 -6L），`vfx-director.ts` **469L**（≤ 480L），`powerup-gpu-vfx-events.test.ts` **263L**，`check:arch` 本单白名单 **0 新增违例**，`kb:sync` 统计 **269/0/0/273**（活跃 269 / 新补号 0 / 归档 0 / nextId 273）。
