# Checklist — beads-v4-powerup-bar-m2-ui-and-shell (`WXG-T-1361`)

## 1. 范围与工程铁律
- [x] 仅改动 `spec.md §3` 硬白名单文件；零触碰 `systems-index.md`、`view/palette.ts`、`serve-harness.mjs`、golden/seal 夹具及存量单测。
- [x] 零手造 `.meta` 或改动任何 `.scene` / `.prefab` / `.meta`（L1 / K-255）；`ui_powerup_hourglass.png` 已登记 `[R]` 待 Cocos GUI 签发 `sprite-frame` `.meta`。
- [x] 零触碰 / 零暂存并发脏件：`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`（K-045）。
- [x] `L2/L3` 无 `cc`/DOM/`wx`；`L4` 零 `Math.random()`；`L5` 快照只读、热路径零分配。

## 2. 拍板契约与兼容防线（B1/B2/B3=A）
- [x] **B1=A**：`ui_powerup_hourglass.png` 入 `cocos/assets/textures/` 并登记 `beads-blit-carrier.ts`，Harness 经 `/play-assets/` 读取，`drawPowerupGlyph` 补第 4 型暖木沙漏矢量兜底。
- [x] **B2=A**：HUD 点击 0 库存沙漏走统一 `100 豆` 购买确认弹窗且 `buyConfirmAdUsable === false`；`useHourglass()` 既有 API 行为零改动。
- [x] **B3=A**：`BeadsShellOptions.hourglassSlotEnabled?: boolean` 默认 `false`；仅 `BeadsBootstrap.ts` 与 `dev/harness/main.ts` 显式传 `true`。
- [x] `POWERUP_TILE_TEXTURES`（3 键）与 `POWERUP_CARD_W = 176` / `POWERUP_CARD_GAP = 60` 保持不动；M2 色 token 落 `config/wood-palette.ts` 不碰 `view/palette.ts`。

## 3. 验收场景（spec §5）
- [x] 场景 1：4 槽 `148/24`（总宽 `664px`）与 3 槽兼容门、绘制/命中同源、禅意隐全栏。
- [x] 场景 2：库存角标读数、沙漏 0 库存红 `0` 无广告角标、缺图矢量沙漏兜底。
- [x] 场景 3：0 库存沙漏 `100 豆` 确认窗（无广告、取消零扣豆、余额不足不关窗、确认扣豆发 `purchase`）及 `useHourglass()` 零回归。
- [x] 场景 4：M2 暖木青瓷冻结态居盘缘栈顶压制 U1/Fever、顶栏静光 + 3 粒细沙、解冻前 2s 轻闪 2 下、D1 静态退化、放大态三边青瓷框、非冻结态 0 额外命令。
- [x] 场景 5：`check:assets` **95/95 零孤儿/0 断链/0 死登记**，Harness `/play-assets/ui_powerup_hourglass.png` 接线完成。
- [x] 场景 6：`BeadsShell` `false` 零变化；`true` 时幂等老档迁移、L04/L09/L18/L27 首赠 Soft Cap、A03+ Boss 首通赠 1 沙漏不双发、局内消耗扣 `meta.powerupInventory`。
- [x] 场景 7：`BeadsBootstrap.ts` 与 `dev/harness/main.ts` 均显式传 `hourglassSlotEnabled: true`。
- [x] 场景 8：`powerup-inventory-and-hourglass` 40/40、`powerups` 32/32、`ui-golden` 15/15、`bead-style-seal` 12/12 及关联套件全绿。

## 4. 门禁与收尾
- [x] 定向 Vitest 全绿：**9/9 套件、220/220 用例 PASS**（`powerup-bar-m2-ui-and-shell` 8 / `powerup-inventory-and-hourglass` 40 / `powerups` 32 / `ui-golden` 15 / `bead-style-seal` 12 / `play-page` 16 / `beads-shell` 32 / `progressive-ui-and-shell` 26 / `bead-render` 39）。
- [x] `node tools/scripts/check-assets.mjs` 退出码 `0`（**95 件 / 2060.8 KB ｜ 装载路径 95 条 ｜ 孤儿 0 ｜ 断链 0 ｜ 死登记 0**）。
- [x] `node tools/scripts/sync-framework-to-cocos.mjs --check` PASS（`beads 128+178 / breakout 128+16`）。
- [x] `pnpm run verify` **26/27 PASS / 0 WARN / 0 SKIP / 1 FAIL**（唯一 FAIL 为主仓本地既有陈旧构建产物 `games/beads/cocos/build/wechatgame` 的 `check:cocos-mask` exit 1，按 K-243 如实披露）。_二轮盲审结案（主仓 2026-12-22 · PASS）：定向 9 套件 220/220、`check:assets` 95/95、跨 UTC 日界刷新 `memory/INDEX.md` 后 `selftest:fast` 19/19 PASS；`verify` 有效 **26/27 PASS**（仅主仓陈旧 `build/wechatgame` 的 `check:cocos-mask` 按 K-243 披露）。_ `[WXG-T-1363]` 2026-12-22 追记：该红项已按用户令非沙箱重构建（产物 `v1.0.308`）修复，`verify` 现 **27/27**（`check:cocos-mask` OK）。
- [x] `node tools/scripts/check-tasks.mjs` 与 `node tools/scripts/check-ide-links.mjs` PASS。
- [x] `[R]` 登记：待用户在 Cocos Creator 3.8.8 GUI 打开工程将 `textures/ui_powerup_hourglass.png` 设为 `Sprite Frame` 保存签发 `.meta`（L1 / K-255）。（本地工作树已检出 Cocos GUI 签发的 `ui_powerup_hourglass.png.meta` [`sprite-frame`/`f9941`]，按 L1/K-045 留待用户确认入库）`[WXG-T-1363]` 2026-12-22 已确认入库并核：`importer: image` · `ver: 1.0.27` · `userData.type = sprite-frame`（`redirect …@6c48a`、`hasAlpha: true`），无手造 `.meta`。
