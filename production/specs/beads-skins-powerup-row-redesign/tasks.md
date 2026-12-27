# Tasks: Beads 装扮馆道具页横向工坊卡重设计、双独立按钮与极简升阶弹窗

> 关联 Spec：`production/specs/beads-skins-powerup-row-redesign/spec.md` ｜ Task ID：`WXG-T-1451`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-skins-powerup-row-redesign/`（Task ID: WXG-T-1451，基于 HEAD e8b6aa93c，方案 A + 1 + 甲）：
1. 完整阅读 `production/specs/beads-skins-powerup-row-redesign/spec.md`、`tasks.md`、`checklist.md` 及 Spec 列出的权威来源与 `K-186`、`K-045` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、零裸 hex、禁止触碰并发脏件特别是 `skins-geometry.ts`）；硬守 `skins-content.ts` ≤ 289 行 / ≤ 2979 tok、`secondary-overlays.ts` ≤ 500L、`powerup-cards.ts` ≤ 500L、`confirm-page.ts` ≤ 500L；严格保持 `SKIN_CONFIRM_MODE['upgrade-powerup']` 与 `confirm-page.ts` 同源为 2 钮。
4. 按依赖顺序完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run typecheck`、`node tools/scripts/check-architecture.mjs`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 动作枚举、横向 4 行双钮热区与 2 钮确认档位对齐
  - [x] SubTask 1.1: 在 `meta-types.ts` 扩展卡片双独立动作
    - **目标文件**：`games/beads/src/view/meta-types.ts`
    - **具体改法**：`MetaAction` 联合新增 `| 'skin-powerup-buy' | 'skin-powerup-upgrade'`（保留 `'skin-confirm-buy-powerup'` 兼容不删）。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 在 `secondary-overlays.ts` 升级道具页为 4 行横向双钮热区并回归 2 钮确认档
    - **目标文件**：`games/beads/src/view/meta-layout/secondary-overlays.ts`
    - **具体改法**：将 `SKIN_CONFIRM_MODE['upgrade-powerup']` 改为 `{ count: 2, ids: ['skin-confirm-cancel', 'skin-confirm-ok'] }`；在 `skinsLayout` 中当 `effectiveTab === 'powerup-upgrade'` 时按 `spec.md §3.1` 精确尺寸（`ROW_H=166 / GAP=14 / BTN=158×58`）为 4 型道具生成 `skin-powerup-buy` 与 `skin-powerup-upgrade` 独立热区（不输出 `skin-tap`，门关回落 `bead-style` 不变，严守文件 `≤ 500L`）。
    - **验证命令**：`pnpm run typecheck`

- [x] Task 2: 铆钉木框图标、横向工坊卡绘制、极简 2 钮确认窗与直购闭环
  - [x] SubTask 2.1: 升级 `powerup-cards.ts` 铆钉画框图标与横向 4 行工坊卡并接入 `skins-content.ts`
    - **目标文件**：`games/beads/src/view/skins-content/powerup-cards.ts`、`games/beads/src/view/skins-content.ts`
    - **具体改法**：`drawPowerupIcon` 统一套用 `MENU_TEXTURES.powerupCard9s`（`POWERUP_CARD_SLICE = nineSliceFx(56, 56)`，缺图暖木+亚麻矢量兜底）+ 内嵌 `0.70` 道具大图；新增零分配 `drawPowerupRowCards` 绘制 4 行横向工坊卡（左 `116×116` 铆钉框、中 3 行大字 `bold 28px / bold 20px / bold 22px / 22px`、右双独立按钮 `bold 22px` 复用 `buyBtn.box`/`upBtn.box` 同源坐标）；`skins-content.ts` 接入调用并严守 `≤ 289L / ≤ 2979 tok`。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.2: 精简 `confirm-page.ts` 道具升阶弹窗为 2 钮 3 重点
    - **目标文件**：`games/beads/src/view/skins-content/confirm-page.ts`
    - **具体改法**：`drawSkinConfirmPage` 中 `isUpgrade` 回归 `buttonCount = 2`（`取消 / 确认升级`，`UI_FONT.label`），标题 `'道具升级'`；`drawPowerupConfirmBody` 精简为 3 重点（`96×96` 铆钉框大图、名称 `LvX → LvY`、单行核心增益 `当前 → 下阶`、单行 `消耗 Z 豆` 或余额不足标红 `消耗 Z 豆（还差 D 豆）`），删除库存/满阶/冗余余额行。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.3: 在 `meta-action-coordinator.ts` 接入卡片直购免弹窗与升阶开窗
    - **目标文件**：`games/beads/src/game/beads-shell/meta-action-coordinator.ts`
    - **具体改法**：新增 `case 'skin-powerup-buy':` 直接调 `m.buyPowerupToInventory(type)`（不弹窗；成功播奖励音+Toast；满仓/余额不足播拒绝音+精确警告 Toast）；新增 `case 'skin-powerup-upgrade':`（满阶播拒绝音+info Toast 不弹窗；未满阶开 2 钮 `upgrade-powerup` 弹窗）；清理旧 `skin-confirm-buy-powerup` 与 `skin-tap` 道具冗余分支。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/skins-powerup-dual-shop.test.ts`

- [x] Task 3: 测试随迁与全量镜像门禁自验
  - [x] SubTask 3.1: 随迁 `skins-powerup-dual-shop.test.ts` 与 `powerup-upgrade-ui-and-aura-shell.test.ts`
    - **目标文件**：`games/beads/tests/skins-powerup-dual-shop.test.ts`、`games/beads/tests/powerup-upgrade-ui-and-aura-shell.test.ts`
    - **具体改法**：更新热区与交互断言覆盖横向 4 行卡（`skin-powerup-buy` 直购免弹窗 + `skin-powerup-upgrade` 开 2 钮极简窗）、字号升级断言（道具名 `bold 28px` / `Lv` `bold 20px` / 库存 `bold 22px` / 双钮 `bold 22px`）、满阶/满仓/余额不足差额与兼容门关闭零漂移（`skins-powerup-dual-shop.test.ts` 守 ≤ 400L）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/skins-powerup-dual-shop.test.ts tests/powerup-upgrade-ui-and-aura-shell.test.ts tests/skins-dual-tab.test.ts`
  - [x] SubTask 3.2: 同步 Cocos 镜像并复验门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（自动同步）
    - **具体改法**：执行 `pnpm run framework:sync` 并核验 `framework:sync:check`、`typecheck`、`check-es5-spread`、`check-architecture`（确认 `skins-content.ts` 与 `secondary-overlays.ts` 均 0 新增违例）。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && node tools/scripts/check-architecture.mjs && pnpm run check:es5spread`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] `T-Fix-01` **[P1]** `games/beads/src/view/skins-content.ts:161` — K-186 二次缩放缺陷：`drawDialogTemplate` 传入 `drawSkinsContentLeg(builder, content, geo)` 的 `content` 是已按 `geo` 换算过的 `_contentGeoBuf`（见 `dialog-template.ts:226,234`），而 `drawPowerupRowCards` 内部又对 `rowX` / `rowW` / `infoX` 二次调用 `frameX(geo, ...)` / `frameLen(geo, ...)`，导致 Q 弹开合动效中途帧（`geo.scale !== 1`）横向卡框/图标/文案与右侧双钮发生二次缩放错位。
  - **目标文件**：`games/beads/src/view/skins-content.ts`、`games/beads/cocos/assets/scripts/game/view/skins-content.ts`、`games/beads/tests/skins-powerup-dual-shop.test.ts`
  - **修改要求**：
    1. `skins-content.ts` 恢复 `_content: DialogBox`，在 `tab === 'powerup-upgrade' && tabBead !== undefined && tabPowerup !== undefined` 时传入未缩放设计态横框参数：`drawPowerupRowCards(builder, layout, data, geo, tabBead.box.x, tabPowerup.box.x + tabPowerup.box.w - tabBead.box.x)`（保持 `skins-content.ts` 严格 `≤ 289L / ≤ 2979 tok`，`check-architecture.mjs` 0 新增违例）；
    2. 在 `skins-powerup-dual-shop.test.ts` 补一条 Q 弹入场中途帧（`geo.scale !== 1`）K-186 断言：验证行卡底框宽与 `buyBtn` 按钮宽之比恒等于设计态比例 `509 / 158`（证明 `rowW` 与 `buyBtn.box.w` 同经单次 `frameLen(geo, ...)` 换算、零二次缩放）；
    3. 同步 Cocos 镜像并复跑门禁。
  - **验证命令**：`node tools/scripts/sync-framework-to-cocos.mjs && node tools/scripts/sync-framework-to-cocos.mjs --check && ./node_modules/.bin/tsc --noEmit -p games/beads/tsconfig.json && cd games/beads && ../../node_modules/.bin/vitest run tests/skins-powerup-dual-shop.test.ts tests/skins-dual-tab.test.ts tests/powerup-upgrade-ui-and-aura-shell.test.ts`
