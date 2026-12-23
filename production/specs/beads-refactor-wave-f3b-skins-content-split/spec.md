# Wave F3b · `view/skins-content.ts` 按装扮馆卡片与确认弹窗切片 Spec

- **Feature**: `beads-refactor-wave-f3b-skins-content-split`
- **Task ID**: `WXG-T-1403`
- **Target**: `beads`
- **Task Type**: `pure-refactor`（结构搬迁，零行为/几何/色值变化，零改测试）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 2 · 与 `F4a`/`F4b` 并行，零白名单交集）
- **Base Commit**: `db469e3ef598792c3217a4d5504a1d512b8fc283`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v3.0 §2.2 支柱 B、§5.5 Wave F）
  - `tools/scripts/arch-baseline.json`（`newFileLimits: 500L / 7,500 tok`）
  - 命中教训：`K-045`、`K-051`
- **上下文读取预算声明**：`games/beads/src/view/skins-content.ts`（1,372L / 14.7k tok）≈ **14.7k tok**（远低于 60k）。

## 1. Why

`view/skins-content.ts`（1,372L / 14,684 tok，`check:split-candidates` ×25 次改动）混居道具升级卡、珠面/台面垫/光效主题三类卡片、装扮确认页与体力耗尽弹窗。本单将其拆为 Thin Orchestrator + 4 个正交子模块，使宿主降破 320L 退出 `check:split-candidates`，且守住零改测试。

## 2. What Changes

- `games/beads/src/view/skins-content.ts`: 保留 `SKINS_TITLE`、`drawSkinsContentLeg`、`drawSkinsPage`、模块级静态 `CONFIRM_DEPS` 注入表（零每帧分配）与全部既有导出显式重导出，瘦身至 **≤ 320L / ≤ 4,000 tok**（退出 `check:split-candidates`）。
- 新增 4 个正交子模块（各 ≤ 450L 且 ≤ 6,000 tok）：
  - `games/beads/src/view/skins-content/powerup-cards.ts`
  - `games/beads/src/view/skins-content/theme-cards.ts`
  - `games/beads/src/view/skins-content/confirm-page.ts`
  - `games/beads/src/view/skins-content/stamina-page.ts`

## 3. 接口、数据与守卫契约

### 3.1 4 个正交子模块分工（严格满足 `R-7`、`R-1` 与去 barrel 纪律）

| 子模块 | 上限（行 / tok） | 迁出内容 |
|---|---|---|
| `skins-content/powerup-cards.ts` | ≤ 200L / ≤ 2,500 tok | `POWERUP_EFFECT_SHORT`、`powerupEffectShort`、`drawPowerupIcon`、`drawPowerupUpgradeCard` |
| `skins-content/theme-cards.ts` | ≤ 420L / ≤ 4,800 tok | 三个 `set*OwnedResolver` 及 `_skinOwned`/`_tableMatOwned`/`_vfxThemeOwned` 状态、`drawTableMatTrayRaw`/`drawTableMatTray`/`drawTableMatCard`、`drawVfxThemeTrayRaw`/`drawVfxThemeTray`/`drawVfxThemeCard`、`drawFourPreviewBeads`、`drawSkinCard` |
| `skins-content/confirm-page.ts` | ≤ 440L / ≤ 6,000 tok | `drawPowerupConfirmBody`、`drawSkinConfirmContentLeg`、`drawSkinConfirmPage`（预览绘制函数 `drawPowerupIcon` / `powerupEffectShort` / `drawTableMatTray` / `drawVfxThemeTray` / `drawFourPreviewBeads` 由宿主经只读 `ConfirmPageDeps` 参数注入，零同级 runtime 互引） |
| `skins-content/stamina-page.ts` | ≤ 220L / ≤ 3,200 tok | `drawStaminaContentLeg`、`drawStaminaEmptyPage`（内置局部 `setBtnSpec` 零跨片依赖） |

### 3.2 硬约束
- **导出 100% 向后兼容**：保留 `skins-content.ts` 全部 11 项既有导出（`SKINS_TITLE`、`drawPowerupUpgradeCard`、`setSkinOwnedResolver`、`setTableMatOwnedResolver`、`setVfxThemeOwnedResolver`、`drawTableMatCard`、`drawVfxThemeCard`、`drawSkinCard`、`drawSkinsPage`、`drawSkinConfirmPage`、`drawStaminaEmptyPage`）及已有 re-export（如 `SKIN_CARD_GRID`）。
- **零同级 runtime 互引 & 零 barrel**：4 个子片之间**彼此零同级 runtime 互引**（仅允许 `import type`）、**严禁反引 `../skins-content.js`**；所有新增文件直连 `../../config/tuning/<subfile>.js`，**严禁**导入 `../../config/tuning.js` barrel。
- **静态红线**：全文件严守零裸 hex / L3 / L4（守 `skins-dual-tab.test.ts` 与 `vfx-theme-and-tray-skins.test.ts` 静态门）；`drawStaminaEmptyPage` 按钮变体守 `dialog-btn-variant.test.ts`；同步 Cocos 镜像后过 `framework:sync:check` 与 `cocos:check`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/view/skins-content/powerup-cards.ts`
- `games/beads/src/view/skins-content/theme-cards.ts`
- `games/beads/src/view/skins-content/confirm-page.ts`
- `games/beads/src/view/skins-content/stamina-page.ts`

### 允许修改
- `games/beads/src/view/skins-content.ts`
- `production/specs/beads-refactor-wave-f3b-skins-content-split/tasks.md`
- `production/specs/beads-refactor-wave-f3b-skins-content-split/checklist.md`

### 明确禁止触碰
- ⛔ **所有 `games/beads/tests/**`（零改测试）**
- ⛔ 其他 `games/beads/src/**`、`packages/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1，禁止手造或暂存工作树既有 `.meta`）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（盲审 PASS 后由盲审端闭合，执行端留空 `checklist §5`）

## 5. Out of Scope（明确不做）

- ❌ 不改任何装扮馆布局坐标、色值、文案或按钮变体
- ❌ 不改 `skins-geometry.ts`、`ui/meta-binding.ts` 或任何调用方 import 路径

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（零改测试 + 退出拆分候选）
- **WHEN** 运行 `pnpm run check:arch` 与定向 6 套件（`skins-dual-tab`、`vfx-theme-and-tray-skins`、`dialog-btn-variant`、`beads-shell`、`powerup-upgrade-ui-and-aura-shell`、`ui-golden`）
- **THEN** `skins-content.ts` ≤ 320L / ≤ 4,000 tok，4 子片均 ≤ 450L / ≤ 6,000 tok 且零 barrel/零同级 runtime 互引/零反引宿主；6 套件全绿且 `ui-golden` 15/15 零漂移。

### Scenario: 静态约束与全仓门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run framework:sync:check && pnpm run verify`
- **THEN** 0 类型错误、`verify` **27 PASS / 1 WARN（`check:split-candidates`）/ 0 SKIP / 0 FAIL**，且 `skins-content.ts` 不再出现在 `check:split-candidates` 列表中。
