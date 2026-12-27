# Tasks: Beads 装扮馆道具页整合囤货购买与永久升阶双通道 UI

> 关联 Spec：`production/specs/beads-skins-powerup-dual-shop-ui/spec.md` ｜ Task ID：`WXG-T-1450`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-skins-powerup-dual-shop-ui/`（Task ID: WXG-T-1450，Wave 3 / 3，须在 WXG-T-1448 与 WXG-T-1449 合并后开工）：
1. 完整阅读 `production/specs/beads-skins-powerup-dual-shop-ui/spec.md`、`tasks.md`、`checklist.md` 及 Spec 列出的权威来源与 `K-186`、`K-174` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、零裸 hex 复用 `WOOD_CONTROL_INK`、禁止触碰并发脏件）；严格保持 `secondary-overlays.ts` 与 `confirm-page.ts` 的 `upgrade-powerup` 按钮数同源为 3，且 `LvX` 徽章不压位图区。
4. 按依赖顺序完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run typecheck`、`node tools/scripts/check-architecture.mjs`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 只读投影字段与 3 钮布局契约接线
  - [x] SubTask 1.1: 扩展 `MetaViewData`、`MetaAction` 与壳层零分配投影
    - **目标文件**：`games/beads/src/view/meta-types.ts`、`games/beads/src/game/beads-shell/view-data.ts`、`games/beads/src/game/beads-shell/menu-input-view-coordinator.ts`
    - **具体改法**：`MetaViewData` 增 `powerupInventory?: PowerupInventory`，`MetaAction` 增 `'skin-confirm-buy-powerup'`，`view-data.ts` 预分配槽位，`menu-input-view-coordinator.ts` 门控投影只读引用。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 升级 `SKIN_CONFIRM_MODE['upgrade-powerup']` 为 3 钮槽
    - **目标文件**：`games/beads/src/view/meta-layout/secondary-overlays.ts`
    - **具体改法**：将 `'upgrade-powerup'` 改为 `{ count: 3, ids: ['skin-confirm-cancel', 'skin-confirm-buy-powerup', 'skin-confirm-ok'] }`（守 `≤ 500L`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-template-menu.test.ts`

- [x] Task 2: 卡片库存/效果更新、双通道弹窗渲染与壳层交易闭环
  - [x] SubTask 2.1: 更新道具卡面（库存轻标 / v2.38 效果短句 / 按型升阶价 / 满阶可点）
    - **目标文件**：`games/beads/src/view/skins-content/powerup-cards.ts`、`games/beads/src/view/skins-content.ts`
    - **具体改法**：更新 `POWERUP_EFFECT_SHORT` 对齐 v2.38；`drawPowerupUpgradeCard` 增加可选末参 `inventory` 绘库存轻标 `库 N/3`、查 `powerupUpgradeCost(level, type)`、底钮文案在满阶显示 `买1件 X豆` 不置灰；`skins-content.ts` 传入 `data.powerupInventory`。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.2: 升级 `confirm-page.ts` 为 3 钮双通道弹窗
    - **目标文件**：`games/beads/src/view/skins-content/confirm-page.ts`
    - **具体改法**：`drawPowerupConfirmBody` 展示等级迁移/满阶态、效果对比、库存 `N/3（总 M/8）` 与实时余额；`drawSkinConfirmPage` 在 `isUpgrade` 时写入 3 钮（`取消 / 买1件 X豆或背包已满 / 升LvY Z豆或已满阶`），`buttonCount` 同步为 3（守 `≤ 500L`、零裸 hex、K-186 缩放换算）。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.3: 壳层解除 Lv3 拒弹并接入 `skin-confirm-buy-powerup` 与差额反馈
    - **目标文件**：`games/beads/src/game/beads-shell/meta-action-coordinator.ts`
    - **具体改法**：移除 `skin-tap` 道具卡 Lv3 拦截；新增 `skin-confirm-buy-powerup` 调 `m.buyPowerupToInventory(type)`（成功播奖励音留窗刷新+Toast；满仓/余额不足播拒绝音+精确 Toast 不关窗）；`skin-confirm-ok` 补满阶静默保护、余额不足拒绝音与精确差额 Toast、成功播奖励音。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-ui-and-aura-shell.test.ts`

- [x] Task 3: 聚焦测试、旧测随迁与镜像门禁自验
  - [x] SubTask 3.1: 随迁既有升级 UI 测试并新增 `skins-powerup-dual-shop.test.ts`（≤400L）
    - **目标文件**：`games/beads/tests/skins-powerup-dual-shop.test.ts`、`games/beads/tests/powerup-upgrade-ui-and-aura-shell.test.ts`
    - **具体改法**：随迁旧测中 2钮→3钮及 Lv3 点卡开窗预期；新测完整覆盖 `spec.md §6` 正常、边界（Lv3 可买 / 3/3 满仓 / 8/8 总满）、异常（余额不足差额提示 / 兼容门关闭零漂移）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/skins-powerup-dual-shop.test.ts tests/powerup-upgrade-ui-and-aura-shell.test.ts tests/skins-dual-tab.test.ts tests/dialog-template-menu.test.ts`
  - [x] SubTask 3.2: 同步 Cocos 镜像并跑全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（自动同步）
    - **具体改法**：运行 `pnpm run framework:sync` 并核验 `framework:sync:check` 与 `verify`。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && node tools/scripts/check-architecture.mjs && pnpm run check:es5spread && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] `T-Fix-01` **[P1]** `games/beads/src/view/skins-content.ts:1` — 本单追加 `data.powerupInventory` 入参导致该文件体量达 `290 行 / 2986 tok`，突破 `tools/scripts/arch-baseline.json` 棘轮上限（`289 行 / 2979 tok`），在 `check-architecture.mjs` 中新增 1 条 `R-7-size-ratchet` 违例（全仓由基线 23 增至 24；原 `checklist.md` 将其归因并发 WIP 不实）。
  - **目标文件**：`games/beads/src/view/skins-content.ts`、`games/beads/cocos/assets/scripts/game/view/skins-content.ts`、`production/specs/beads-skins-powerup-dual-shop-ui/checklist.md`
  - **修改要求**：收紧 `drawSkinsContentLeg` 内 `drawPowerupUpgradeCard(...)` 调用排版（或删减 2 行冗余注释），使 `skins-content.ts` 严格满足 **≤ 289 行且 ≤ 2979 tok**，清零本单新增棘轮违例；修正 `checklist.md` 对应条目并同步 Cocos 镜像。
  - **验证命令**：`node tools/scripts/sync-framework-to-cocos.mjs && node tools/scripts/sync-framework-to-cocos.mjs --check && node tools/scripts/check-architecture.mjs | grep skins-content`（应无输出）

- [x] `T-Fix-02` **[P1]** `games/beads/src/view/skins-content/confirm-page.ts:344-360` — `upgrade-powerup` 3 钮槽单钮宽仅 `146px`（`DIALOG_BUTTON_ROW.three.w`），槽 1/槽 2 沿用 `UI_FONT.label`（`28px`）导致 `'买1件 150豆'`（≈159px）与 `'升Lv3 700豆'`（≈164px）超框溢出。
  - **目标文件**：`games/beads/src/view/skins-content/confirm-page.ts`、`games/beads/cocos/assets/scripts/game/view/skins-content/confirm-page.ts`、`games/beads/tests/skins-powerup-dual-shop.test.ts`
  - **修改要求**：在 `drawSkinConfirmPage` 写钮前将 `_confirmBtns[1]!.font` 与 `_confirmBtns[2]!.font` 复位为 `UI_FONT.label`（确保非 upgrade 档零漂移），并在 `isUpgrade` 分支设为 `UI_FONT.cell`（`22px`，≈126–128px < 146px 留足边距）；在 `skins-powerup-dual-shop.test.ts` 补断言验证双通道弹窗槽 1/槽 2 文本使用 `UI_FONT.cell`；同步 Cocos 镜像。
  - **验证命令**：`cd games/beads && ../../node_modules/.bin/vitest run tests/skins-powerup-dual-shop.test.ts tests/powerup-upgrade-ui-and-aura-shell.test.ts tests/skins-dual-tab.test.ts`
