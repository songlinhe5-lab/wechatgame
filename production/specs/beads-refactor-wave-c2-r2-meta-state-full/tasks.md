# 任务清单：Wave C2-R2 · `meta-state.ts` 全量深拆四业务域（`WXG-T-1392`）

> **执行端启动指令（直接复制给 Trae / Qoder / Cursor / CodeBuddy）**：
> 请按 `wxgame-handoff-exec` 执行 `production/specs/beads-refactor-wave-c2-r2-meta-state-full/`（`WXG-T-1392`，Base Commit `6ea7e53f1477f966033876396db647010ac6a223`）。严格遵守 `spec.md` §4 文件白名单与 §2 架构/白盒红线，严禁改 `stamina-economy.ts`、`meta-save-schema.ts`、任何测试文件、`.meta` 或工作区既有脏文件（`K-045` / `K-255`）。施工完跑全量门禁，回传工具调用报告表与 `git diff --stat`，`[R]` `.meta` 项保持 `- [ ]` 未勾选。

- **Base Commit**：`6ea7e53f1477f966033876396db647010ac6a223`
- **并行性**：与 `C5-R2b`（`WXG-T-1390`）及 `C4-R2b`（`WXG-T-1391`）零文件重叠，可立即并行施工。
- **红线**：`meta-state.ts <= 650L`；5 子模块（含 `stamina-economy.ts`）零反引宿主、零引 `SaveManager`、彼此零同级互引（当日键统一经 `Host.todayKey()` 注入）；保留全部原公开导出与 `get _anchor()` 兼容探针；禁改任何测试文件与 `.meta`。

## 执行步骤

- [x] **T1**：新增 4 个单向业务子模块（零反引、零 `SaveManager`、零同级互引、零裸 hex、L2–L5）
  - `games/beads/src/game/meta-state/shop-cat.ts`（`<= 290` 行）
  - `games/beads/src/game/meta-state/stamps-daily-prep.ts`（`<= 360` 行）
  - `games/beads/src/game/meta-state/daily-ads.ts`（`<= 210` 行）
  - `games/beads/src/game/meta-state/shop-inventory.ts`（`<= 450` 行，不含 `buyHeart()`）
- [x] **T2**：瘦身接线 `games/beads/src/game/meta-state.ts`（目标 `<= 650L`）
  - 保留 `SaveManager` 唯一落盘出口与钱包余额；`reloadFromStorage()` / `applyMergedMeta()` 统一水合 5 个控制器。
  - 保留 `ShopCatController` / `dateKey` / `ClearCoinGrant` 等全部 re-export 与 `get _anchor()` 白盒兼容探针；`buyHeart()` 委派 `_stamina.buyHeart()`；清理迁出字段与未用 import。
- [x] **T3**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`meta-state.ts <= 650L`）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts tests/shop-cat-core.test.ts tests/stamps-and-daily-prep.test.ts tests/table-mats.test.ts tests/apprentice-track.test.ts tests/progressive-unlock.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/powerup-upgrade-and-flow-aura.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/beads-shell.test.ts`
  - `pnpm run verify`
- [x] **T4**：核对 `git diff --name-only` 100% 落在白名单内、排除工作区既有脏文件，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。

## Review Fix Queue

> 占位节：供盲审端 `wxgame-handoff-review` 按需追加 `T-Fix-01..N`。
