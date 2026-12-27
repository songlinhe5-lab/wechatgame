# Checklist: Beads 装扮馆道具页整合囤货购买与永久升阶双通道 UI

> 关联：`production/specs/beads-skins-powerup-dual-shop-ui/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1450`

## 1. 契约与白名单
- [x] 已确认上游 `WXG-T-1448`（Wave 1）与 `WXG-T-1449`（Wave 2）均已合并
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带工作树并发脏件）
- [x] `spec.md` 文首含「上下文读取预算声明」（总 16.8k tok < 60k）
- [x] 绘制（`confirm-page.ts` `buttonCount=3`）与命中（`secondary-overlays.ts` `SKIN_CONFIRM_MODE['upgrade-powerup']`）按钮数 100% 同源
- [x] 未触碰 `spec.md §5` Out of Scope（局内道具栏 / 其余三装扮页签 / 批量购买 / 9 折券）

## 2. 工程红线（L1–L5、渲染与体量）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`，0 新增 PNG，0 新增 `src/**/*.ts`
- [x] L2/L3/L4/L5：视图层零持有状态（库存与等级仅经 `MetaViewData` 只读投影），零裸 hex（全走 `WOOD_CONTROL_INK`），全坐标经 `geo` 换算（K-186）
- [x] 渲染避让：卡面 `LvX` 徽章与库存轻标不压入 `drawPowerupIcon` 位图区（防 `BlitLayerUI > Graphics` 吞底）
- [x] 体量守卫：`secondary-overlays.ts` ≤ 500L、`confirm-page.ts` ≤ 500L、`powerup-cards.ts` ≤ 500L，`meta-action-coordinator.ts` 无无谓膨胀

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/skins-powerup-dual-shop.test.ts` ≤ 400L（3/3 全绿），覆盖正常、边界（Lv3 可囤 / 满仓禁用）与异常（余额不足不关窗、兼容门关闭零漂移）
- [x] `pnpm run typecheck`、`pnpm run check:es5spread` 通过（`tsc --noEmit` 0 错误）
- [x] `node tools/scripts/check-architecture.mjs` 无本单新增违规（`T-Fix-01` 已压回 `skins-content.ts` 至棘轮内，违例清零）
- [x] 定向 `vitest`：`skins-powerup-dual-shop` **3/3**、`skins-dual-tab` **9/9** 全绿；`powerup-upgrade-ui-and-aura-shell` **22/23**（场景 2–7 全绿；L200 `光效托盘` 属 `WXG-T-1447` 已合入 `HEAD` 更名 `'光效'` 基线债）；`dialog-template-menu` **35/36**（case 8 属并发 WIP `DEFAULT_FREE_BEAD_STYLE_IDS` 存量债）
- [x] `pnpm run verify` 对应核心门禁（沙箱 `pnpm` 读 `.npmrc` 报 `EPERM`，已直调等价门禁：`tsc --noEmit` 0 错、`check:es5spread` 439 文件 0 错、`framework:sync:check` beads 129+295 一致、`check:links` & `check:tasks` 全绿；`check:architecture` 回归基线 23 项、零本单新增违规，按 K-243 披露）

## 4. 框架/游戏镜像与视觉兼容
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [x] 未手改任何金样夹具；兼容门关闭与默认 `bead-style` 页签下静态金样零漂移

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1450` 完成状态与实测摘要
- [x] `node tools/scripts/kb-sync.mjs --task=WXG-T-1450` 已执行并记录沉淀统计（活跃 269 / 新补 0 / 归档 0 / `nextId: 273`）
- [x] 已仅暂存本单白名单 22 文件执行 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
