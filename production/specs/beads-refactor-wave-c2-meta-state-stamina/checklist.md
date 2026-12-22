# 自检清单：Wave C2 · `meta-state.ts` 剥离体力与结算发豆经济域（`WXG-T-1381`）

- **Base Commit**：`145a3134730c7b53b1a292f134f7ba6eb0bc9767`
- **类型**：`pure-refactor`

## 白名单与范围
- [ ] 仅新增 `game/meta-state/stamina-economy.ts`（+ 镜像）及修改 `game/meta-state.ts`（+ 镜像）、`tests/meta-state.test.ts` 与本包 `tasks.md`/`checklist.md`。
- [ ] 未拆分 `ShopCatController`、印章/备料单、道具库存/升级或装扮买断（一单仅 1 域）。
- [ ] 未修改 `meta-save-schema.ts`、`games/beads/package.json` 及既有未跟踪 `.meta`（`K-045` / `K-224`）。
- [ ] 未手工创建/编辑任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）。

## 契约与铁律
- [ ] `stamina-economy.ts` 行数 `<= 350`，零 import `../meta-state.js`，零直引 `SaveManager`。
- [ ] `MetaState` 原有导出（含 `ClearCoinGrant`、`dateKey`）与全部方法签名 100% 兼容。
- [ ] `grantAdHearts` 破上限、`addStamina` 不砍溢出、`buyHeart`/`grantClearCoins` 原子写档与事件顺序完全等价。
- [ ] L2–L5 守住（无 `cc` / DOM / `wx` / `Math.random()` / UI 持态）。

## 验证与证据
- [ ] `analyze-beads-arch.mjs --json`：`cycles.length === 0` 且零 `R-1-child-to-host`
- [ ] `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` PASS
- [ ] 定向 4 套件（`meta-state`、`beads-shell`、`apprentice-track`、`vfx-theme-and-tray-skins`）全绿
- [ ] `pnpm run verify` 27/27 PASS
- [ ] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/meta-state.meta`（`K-255`）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/meta-state/stamina-economy.ts.meta`（`K-255`）
