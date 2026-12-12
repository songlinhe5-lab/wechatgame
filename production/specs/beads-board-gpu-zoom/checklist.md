# Checklist: 棋盘 GPU 节点级缩放与稳态槽位池优化（方案 A）

> 关联：`production/specs/beads-board-gpu-zoom/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1257`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未夹带并发工作树既有未提交改动）
- [x] 导出符号、函数签名与常量（`setWorldTransform`、`mapWorldBlitToLocal`、`quantizeWorldSlotKey`、`WorldKeyedSlotPool`、`WORLD_COORD_EPS`、`WORLD_POOL_KEY_CAP`、`WORLD_TILE_LOCAL_SIZE`）与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项，未改动 `packages/framework/src/contracts/**`（ADR-0040）与 `games/beads/src/view/play-page.ts`

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`，且未在 `src/` 下新增 `.ts` 文件（零新增 `.ts.meta` 需求）
- [x] L2/L3：`packages/framework/src/core/**` 与 `games/beads/src/view/bead-tint-mask.ts` 无 `cc`/DOM/`wx`/`window`/`document`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 性能与热路径：`setWorldTransform` / `mapWorldBlitToLocal` / `WorldKeyedSlotPool` / `_acceptWorld` 热路径零临时对象/数组分配，无无闸门 `console.log`，无 ES5 spread 违例

## 3. 测试覆盖与自动化门禁
- [x] `cocos-renderer.test.ts` 与 `board-world-gpu-zoom.test.ts` 真实断言正常主路径、视口裁剪稳槽、同帧撞键、键表高水位重置、切页清零、作用域隔离与非法 scale 降级（未削弱既有断言）
- [x] `pnpm run typecheck` 通过（framework / beads / breakout 三包全绿）
- [x] `pnpm run check:es5spread`、`pnpm run check:contracts`、`pnpm run cocos:check` 通过
- [x] `pnpm run check:arch` 已跑——**11 项违例全部为 HEAD 预存红**（`play-page.ts:567-578/731` 硬编码色，`git diff HEAD` 该文件零改动；K-243 只报不修，不属本单）
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest` 用例全绿（`cocos-renderer.test.ts` 44/44、`board-world-gpu-zoom.test.ts` 10/10、`blit-carrier-reuse.test.ts` 12/12、`blitdbg-switch.test.ts` 4/4）
- [x] `T-Fix-01..03` 返工项全部落地并验证：T-Fix-01 `useOverlay` 判据改 `containerDepth === 0`（生产恒注入 scopeHost ⇒ `scope === null` 恒假）+ 测试 ③ 升级带栈语义 scopeHost 双臂断言；T-Fix-02 `_firstDeadSlot(frame)` 两段扫描（死槽 → 本帧未占用）+ 复用前清旧键映射 + 清零首帧 500 键互异断言；T-Fix-03 框架与宿主双侧补 `panX/panY` 有限性守卫（非法压 `0,0,1,false`）+ 降级单测与静态门 + P2 收口（`_acceptWorld` 补 `_setterHits.setParent` 与 `_blitDbgRecs` 采样）
- [x] `pnpm run verify` 已跑并核实全部结果——**T-Fix 返工后复跑：24/26 PASS（0 SKIP），FAIL 2 项均预存归 K-243**：① `check:arch` 11 违例 = `play-page.ts:567-578/731` 硬编码色（HEAD 既有，`git diff HEAD` 该文件零改动）；② `test` 项 9 文件 18 红（`ux03-render-baseline` / `bead-style-seal` ×3 / `feedback-vfx` ×5 / `dialog-content-play` ×3 / `selection-anchor` / `bead-style-settings` / `view-model` BD-46 / `ui-warm-paper-tokens` ×2 / `debug-flags` `[WXG-T-1121]` ×1）经 `git stash` 基线复跑证实**与 HEAD 失败集合完全一致**（本批零新增；首轮记录 17 红系漏计 debug-flags 1 红，返工复跑补正）；非本单白名单，只报不修

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（3 处镜像同步到位）
- [x] `play-page.ts` 命令流未改，UI 金样零漂移（无需重抓金样）
- [ ] 真机/模拟器复验 `[R]`：开启 `__BLITDBG(true)` / `__BLITSTAT()` 确认缩放拖拽期 `size=` / `pos=` / `frame=` / `type=` 趋近 `0`，帧率恢复接近 60fps 且切回主菜单无残珠

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1257` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1257` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
