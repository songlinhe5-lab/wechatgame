# Checklist — `WXG-T-1470`（`beads-vfx-v11-lifecycle-and-dedupe` · Wave 2）

## 1. 契约与白名单自检
- [x] 所有改动严格落在 `spec.md §4` 白名单内，零新增 `src/` 或 `scripts/` `.ts` 文件
- [x] 未手改任何 `.scene` / `.prefab` / `.meta` / `.plist` / `.effect` / `.png`
- [x] 未触碰、未暂存、未还原仓内既有无关脏文件（尤其 `BeadsBootstrap.ts` 非 VFX 改动，守 K-045 / K-243）
- [x] `vfx-event-coords.ts` 实现 `clipGameplayVfxToViewport`、`isPlayModalOpen`、`createVfxLifecycleState`、`evaluateVfxLifecycle`，且 `resolveGameplayVfxDesignCoords` 保持向后兼容
- [x] `vfx-pool-runner.ts` 实现 `fadeOutActive(fadeMs, includeAllModal)`，相机模式严格仅淡出 `!isFlight && durationMs >= 300` 槽且重复触发不重置 `fadeLeftMs`，弹窗模式覆盖全池并停粒子；`clearActiveSlots` 与 `_activateQuad` 全字段复位（K-258）
- [x] `vfx-director.ts` 暴露 `fadeOutBoardMediumFx` 与 `fadeOutForModal`
- [x] `BeadsBootstrap.ts` 接入 `onAfterRender()` 逐帧同步、弹窗发射阻断与 `clipGameplayVfxToViewport` 屏外过滤
- [x] `draw-combo-vfx.ts` / `play-page.ts` / `draw-grid.ts` / `overlays-locate.ts` 完成 GPU 激活态 2D `combo` Lv3+ 爆发盘缘/斜扫与 `colorCompleteRing` 退让，同时保留木牌、星芒与 5 级常驻状态盘缘

## 2. 工程铁律与静态红线
- [x] L1–L5 零违例；Cocos 脚本零 `Math.random()`、零裸 `wx.`/`tt.`、零 `.js` 相对后缀
- [x] `vfx-event-coords.ts` 零 `screen`/`overlay`/`phase` 的 `===`/`!==` 判断（`check:arch §20-3` 清零）
- [x] 行数达标：`vfx-pool-runner.ts ≤ 320L`、`vfx-director.ts ≤ 260L`、`draw-grid.ts ≤ 241L`、新测试文件 `≤ 400L`

## 3. 自动化门禁（执行端实跑并贴真实退出码）
- [x] `pnpm run framework:sync && pnpm run framework:sync:check`（退出码 0）
- [x] `pnpm run check:es5spread`（退出码 0）
- [x] `pnpm run check:tasks`（退出码 0）
- [x] `pnpm run check:arch`（本单白名单全部文件 0 新增违例）
- [x] `pnpm run typecheck`（本单全部文件 0 报错；披露既有无关 TS6133）
- [x] 13 套定向 Vitest（含新建 `vfx-v11-lifecycle-and-dedupe.test.ts`）全绿

## 4. 真机人工目检 `[R]`（真机录屏 `163905`/`191228`/`201923` 已核验）
- [x] `[R]` 对局触发 Lv3+ 连击 / 单色齐备 / 烫熨道具后立即双指缩放或拖动盘面：盘面中长光框/扫光在 `60–80ms` 内顺滑淡出不悬空穿帮，短飞豆与落点环仍流畅播完（`191228`/`201923` 实拍已验）
- [x] `[R]` 飞豆/连击/道具演出中途点开暂停、设置、买道具确认或进入结算弹窗：GPU 特效在 `70ms` 内收起，绝不压过弹窗文字（`201923` 实拍已验）
- [x] `[R]` 演出中途点重开或退出回主菜单：新局与主菜单画面零跨关残影（`191228`/`201923` 实拍已验）
- [x] `[R]` 放大棋盘后触发屏外格飞豆/移豆：不拉出异常跨屏长拖尾；Lv3+ 连击与单色齐备画面清爽无 2D/GPU 重叠双环（`201923` 实拍已验）
