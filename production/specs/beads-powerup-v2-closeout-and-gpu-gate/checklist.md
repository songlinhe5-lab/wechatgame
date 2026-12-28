# Checklist: 道具心智重构 2D 收口、棘轮清零与 GPU 退让门

> 关联：`production/specs/beads-powerup-v2-closeout-and-gpu-gate/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1454`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [x] `spec.md` 文首含「上下文读取预算声明」（≈ 34.1k tok < 60k）
- [x] `feedback-fx.ts`（≤ 848L / ≤ 12,550 tok）与 `powerup-coordinator.ts`（≤ 693L / ≤ 10,452 tok）双维棘轮归零
- [x] `gpuPowerupVfxActive` 与方案 1（语义+主题混合，沙漏恒锁青瓷）签名与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/beads/src/**` 无 `cc`/DOM/`wx`/`window`/`document`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 性能与数据驱动：热路径零不必要对象分配，无新增裸 `#rrggbb`，无新增 `console.log`

## 3. 测试覆盖与自动化门禁
- [x] 测试真实断言了主题分色、沙漏锁色、GPU 退让双态、闲置零漂移与越界降级（未削弱既有断言）
- [x] `powerup-v2-aiming-and-smart-vfx.test.ts` 总长 ≤ 400L（实测 397L）
- [x] `vfx-burst.ts` 与 `aim-overlay.ts` 零 `config/tuning.js` barrel 导入
- [x] `pnpm run typecheck` 通过（framework / beads / breakout 全绿 0 错）
- [x] `pnpm run cocos:check` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:arch` 本单白名单文件 **0 条违例**（`feedback-fx.ts`、`powerup-coordinator.ts`、`draw-powerup-band.ts` 均清零；既有脏树违例单独披露）
- [x] `pnpm run check:tasks` 与 `pnpm run check:links` 通过
- [x] 定向 `vitest`（`powerup-v2-aiming-and-smart-vfx`、`snapshot-shards`、`powerup-buy-confirm`）全绿（3 文件 / 36 用例）

## 4. 框架镜像
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1454` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1454` 已执行并记录沉淀统计（活跃 269 / 新补号 0 / 归档 0 / nextId 273）
- [x] 正式解锁 `WXG-T-1455` 开工
