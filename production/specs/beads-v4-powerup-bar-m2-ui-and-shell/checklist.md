# Checklist — beads-v4-powerup-bar-m2-ui-and-shell (`WXG-T-1361`)

## 1. 范围与工程铁律
- [ ] 仅改动 `spec.md §3` 硬白名单文件；零触碰 `systems-index.md`、`view/palette.ts`、`serve-harness.mjs`、golden/seal 夹具及存量单测。
- [ ] 零手造 `.meta` 或改动任何 `.scene` / `.prefab` / `.meta`（L1 / K-255）；`ui_powerup_hourglass.png` 已登记 `[R]` 待 Cocos GUI 签发 `sprite-frame` `.meta`。
- [ ] 零触碰 / 零暂存并发脏件：`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`（K-045）。
- [ ] `L2/L3` 无 `cc`/DOM/`wx`；`L4` 零 `Math.random()`；`L5` 快照只读、热路径零分配。

## 2. 拍板契约与兼容防线（B1/B2/B3=A）
- [ ] **B1=A**：`ui_powerup_hourglass.png` 入 `cocos/assets/textures/` 并登记 `beads-blit-carrier.ts`，Harness 经 `/play-assets/` 读取，`drawPowerupGlyph` 补第 4 型暖木沙漏矢量兜底。
- [ ] **B2=A**：HUD 点击 0 库存沙漏走统一 `100 豆` 购买确认弹窗且 `buyConfirmAdUsable === false`；`useHourglass()` 既有 API 行为零改动。
- [ ] **B3=A**：`BeadsShellOptions.hourglassSlotEnabled?: boolean` 默认 `false`；仅 `BeadsBootstrap.ts` 与 `dev/harness/main.ts` 显式传 `true`。
- [ ] `POWERUP_TILE_TEXTURES`（3 键）与 `POWERUP_CARD_W = 176` / `POWERUP_CARD_GAP = 60` 保持不动；M2 色 token 落 `config/wood-palette.ts` 不碰 `view/palette.ts`。

## 3. 验收场景（spec §5）
- [ ] 场景 1：4 槽 `148/24`（总宽 `664px`）与 3 槽兼容门、绘制/命中同源、禅意隐全栏。
- [ ] 场景 2：库存角标读数、沙漏 0 库存红 `0` 无广告角标、缺图矢量沙漏兜底。
- [ ] 场景 3：0 库存沙漏 `100 豆` 确认窗（无广告、取消零扣豆、余额不足不关窗、确认扣豆发 `purchase`）及 `useHourglass()` 零回归。
- [ ] 场景 4：M2 暖木青瓷冻结态居盘缘栈顶压制 U1/Fever、顶栏静光 + 3 粒细沙、解冻前 2s 轻闪 2 下、D1 静态退化、放大态三边青瓷框、非冻结态 0 额外命令。
- [ ] 场景 5：`check:assets` **95/95 零孤儿/0 断链/0 死登记**，Harness `/play-assets/ui_powerup_hourglass.png` 接线完成。
- [ ] 场景 6：`BeadsShell` `false` 零变化；`true` 时幂等老档迁移、L04/L09/L18/L27 首赠 Soft Cap、A03+ Boss 首通赠 1 沙漏不双发、局内消耗扣 `meta.powerupInventory`。
- [ ] 场景 7：`BeadsBootstrap.ts` 与 `dev/harness/main.ts` 均显式传 `hourglassSlotEnabled: true`。
- [ ] 场景 8：`powerup-inventory-and-hourglass` 40/40、`powerups` 32/32、`ui-golden` 15/15、`bead-style-seal` 12/12 及关联套件全绿。

## 4. 门禁与收尾
- [ ] 定向 Vitest 全绿（贴出套件数与用例数）。
- [ ] `node tools/scripts/check-assets.mjs` 退出码 `0`（贴出 `95 件` / `孤儿 0 | 断链 0 | 死登记 0`）。
- [ ] `node tools/scripts/sync-framework-to-cocos.mjs --check` PASS。
- [ ] `pnpm run verify` 结果如实披露（若仅 `check:cocos-mask` 因主仓陈旧 `build/wechatgame` FAIL，按 K-243 如实记为 `26/27 PASS`）。
- [ ] `node tools/scripts/check-tasks.mjs` 与 `node tools/scripts/check-ide-links.mjs` PASS。
- [ ] `[R]` 登记：待用户在 Cocos Creator 3.8.8 GUI 打开工程将 `textures/ui_powerup_hourglass.png` 设为 `Sprite Frame` 保存签发 `.meta`（L1 / K-255）。
