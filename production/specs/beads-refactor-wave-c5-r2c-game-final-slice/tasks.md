# 任务清单：Wave C5-R2c · `beads-game.ts` 终拆状态机与启动装配域（`WXG-T-1393`）

> **执行端启动指令（直接复制给 Trae / Qoder / Cursor / CodeBuddy）**：
> 请按 `wxgame-handoff-exec` 执行 `production/specs/beads-refactor-wave-c5-r2c-game-final-slice/`（`WXG-T-1393`，Base Commit `a938037837304f0a6a905458e714c7a69f03339c`）。严格遵守 `spec.md` §4 文件白名单与 §2 静态门/白盒红线，顺收 `step-hint-coordinator.ts` 的 `WXG-T-1390` P2-1；严禁触碰任何测试文件、`.meta` 或其他协调器（`K-255`）。施工完跑全量门禁，回传工具调用报告表与 `git diff --stat`，`[R]` `.meta` 项保持 `- [ ]` 未勾选。

- **Base Commit**：`a938037837304f0a6a905458e714c7a69f03339c`
- **并行性**：与 `C6-R2`（`WXG-T-1394`）及 `C3-R2`（`WXG-T-1395`）零文件重叠，可立即并行施工。
- **红线**：`beads-game.ts <= 2,600L`；保留 2 处 `levelIdentityKeys(`、2 处 `lastPlayedKey:`、`_persistProgress()` + `hit testing` 注释锚、`applySettingsAction`、`_applyPanelAction` 及白盒权威字段；4 新文件零反引宿主、零同级互引、零运行时 `view/*`、零禁词；禁改任何测试文件与 `.meta`。

## 执行步骤

- [ ] **T1**：新增 4 个单向协调模块（零反引、零同级互引、零运行时 `view/*`、零禁词、热路径零新增分配）
  - `games/beads/src/game/beads-game/state-machine-builder.ts`（`<= 420` 行）
  - `games/beads/src/game/beads-game/boot-setup-coordinator.ts`（`<= 560` 行）
  - `games/beads/src/game/beads-game/lifecycle-debug-coordinator.ts`（`<= 420` 行，不含 `levelIdentityKeys(`）
  - `games/beads/src/game/beads-game/progression-guide-coordinator.ts`（`<= 380` 行）
- [ ] **T2**：顺收 `WXG-T-1390` P2-1
  - 修改 `games/beads/src/game/beads-game/step-hint-coordinator.ts`：移除 `import type { PowerupCoordinator }` 及 `powerupCoord` 字段，改 `buyConfirmAdUsable(): boolean` Host 回调。
- [ ] **T3**：瘦身接线 `games/beads/src/game/beads-game.ts`（目标 `<= 2,600L`）
  - 模块地图登记 4 新文件；构造期一次性装配 4 个新协调器与状态机；对应方法改为 1 行委派；`stepHintHost` 补 `buyConfirmAdUsable`。
  - 保留 `levelIdentityKeys(` 2 处（含 `init` 内）、`lastPlayedKey:` 2 处、`_persistProgress()` + `hit testing` 注释锚、`applySettingsAction`、`_applyPanelAction` 与全部白盒字段；可精简 `#region class-fields` 纯冗余注释（零非注释代码改动）。
- [ ] **T4**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、行数达标）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/save-identity-boot.test.ts tests/save-schema.test.ts tests/skin-system.test.ts tests/bead-style-settings.test.ts tests/game-view-decoupling.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/powerup-upgrade-and-flow-aura.test.ts tests/progressive-unlock.test.ts tests/flow-modifiers.test.ts tests/in-level-snapshot.test.ts tests/camera-phase-gate.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`
- [ ] **T5**：核对 `git diff --name-only` 100% 落在白名单内，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。

## Review Fix Queue

> 占位节：供盲审端 `wxgame-handoff-review` 按需追加 `T-Fix-01..N`。
