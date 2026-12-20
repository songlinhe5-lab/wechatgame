# 独立 Figma 切图轨 · 2A「定格沙漏」道具图标与 3 期装扮参考板 Spec

- **Feature**: `beads-hourglass-and-tray-figma-assets`
- **Task ID**: `WXG-T-1354`
- **Target**: `beads`
- **Orchestration Mode**: `独立美术资产轨（Figma AI 生图 + 抠图量化，零业务代码改动，与 1349/1352/1355 并行）`
- **Base Commit**: `4b93577fa6f79da10c937e15992c029f75b9d8c8`
- **Authoritative Sources**:
  - `my-skills/wxgame-image-gen/SKILL.md`（Figma AI 三模型生图修图与 `pngquant` 量化规范）
  - `my-skills/wxgame-figma/SKILL.md`（Figma 画板规范与导出回仓流程）
  - `games/beads/design/worldview-bible.md`（v1.1：林荫暖木工坊材质宪法，禁冷冰蓝/科幻发光）
  - `games/beads/design/art/art-bible.md`（描边、色温、无字高精切图标准）
  - `knowledge/lessons/` 命中条目：`K-255`（Cocos `sprite-frame` 子资源签发规范）

## 1. Why

按用户要求将所有 Figma 生图任务独立拆出。本单提前为 Wave 3（`WXG-T-1356` 2A 期）产出一枚**风格完全一致的「定格沙漏」暖木手作透明底图标切图**，并在同一 Figma 画板输出 Wave 4（`WXG-T-1357` 3 期）4 套托盘皮肤/光效主题配色参考板，**零改动业务代码、零提前制造 `check:assets` 孤儿资产**。

## 2. What Changes

- **Figma 画板**（设计稿 `PBIK3RbfGlfzFsAnd97ZsP` 独立页/画板 `v4-定格沙漏与托盘皮肤参考`）：
  1. 使用 Figma AI（`gpt-image-2.6-sunburst` / `nano-banana-3`）生成「定格沙漏」无字高精图标（对齐现有三道具 `windowRestore / randomRestore / trayRestore` 视角、描边与光向）。
  2. 生成 4 套 3 期程序化 `VfxTheme` / 托盘皮肤配色参考卡（暖木原韵 / 晴窗樱落 / 青瓷水韵 / 金箔星尘，严守「外框出彩、内槽哑光素底、16 色珠对比度 `>= 4.5:1`」）。
- **切图落盘与量化（不提前进 `cocos/assets/`）**：
  - `games/beads/design/art/proposals/v4-hourglass-icon-20261220/**`（候选稿、去背中间图、预览合成图）；
  - `games/beads/design/art/final/assets/play/ui_powerup_hourglass.png`（真透明 RGBA 正本）；
  - `games/beads/design/art/cocos-ready/ui_powerup_hourglass.png`（`pngquant` 量化投放件，保留真 alpha 通道，严防 `WXG-T-1299` 失透明缺陷）；
  - `games/beads/design/art/final/assets/play/provenance.json`（登记来源模型、画板 node-id、尺寸与量化后体积）。

## 3. 视觉与资产硬规格

- **「定格沙漏」图标规格（对齐现有三道具）**：
  - **世界观材质**：暖胡桃木上下底座 + 淡青瓷柔光玻璃壁 + 暖金细沙缓落；**严禁冷冰蓝结界、严禁科幻霓虹发光、严禁带文字或外投影**。
  - **构图**：单件居中、四周留透明安全边距、左上顶光（同 `art-bible §6`）、可可深墨圆润描边。
  - **尺寸与体积**：`@2x` 与既有三道具投放尺寸对齐（目标正方形，建议 `136×136` 或与 `POWERUP_TILE_TEXTURES` 正本同尺），`pngquant --quality=65-95` 量化后单张 **`<= 25 KB`**，四边角实测 `alpha === 0`（无白边/黑底）。
- **上架边界（防孤儿 & L1/K-255）**：
  - 本单**不**把 `ui_powerup_hourglass.png` 提前拷入 `games/beads/cocos/assets/**`，也**不**改 `POWERUP_TILE_TEXTURES` / `POWERUP_TYPES`，避免提前触发 `check:assets` 孤儿告警。
  - 交接备注须写明：待 `WXG-T-1356` 2A 期接入时，随 `POWERUP_TYPES` 同批放入 `subpackages/textures` 并通过 Cocos 编辑器 `asset-db` 签发 `type: "sprite-frame"` `.meta`（严守 L1 与 `K-255`）。
- **3 期参考板（默认 0 PNG 省包体）**：仅留存于 Figma 与 `proposals/` 供 `WXG-T-1357` 采色，不做切图投放。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/design/art/proposals/v4-hourglass-icon-20261220/**`
- `games/beads/design/art/final/assets/play/ui_powerup_hourglass.png`
- `games/beads/design/art/cocos-ready/ui_powerup_hourglass.png`

### 允许修改
- `games/beads/design/art/final/assets/play/provenance.json`（若不存在则允许新建并登记本次条目）
- `production/specs/beads-hourglass-and-tray-figma-assets/tasks.md`
- `production/specs/beads-hourglass-and-tray-figma-assets/checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/src/**`（含 `POWERUP_TYPES`、`POWERUP_TILE_TEXTURES`、`play-page.ts`）
- ⛔ `games/beads/cocos/assets/**`（防止提前触发 `check:assets` 孤儿）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/design/levels/**`、`games/beads/design/audio/**`、`games/beads/package.json`、`detail-tips.ts.meta`

## 5. Out of Scope（明确不做）

- ❌ 将图标接入运行时道具栏或修改道具逻辑（归 `WXG-T-1356`）
- ❌ 关卡珠面重出图（归 `WXG-T-1352`）
- ❌ 音效生成（归 `WXG-T-1355`）
- ❌ 3 期托盘皮肤 9-slice 切图投放（默认程序化 0 PNG，仅出参考板）

## 6. 验收场景（WHEN / THEN）

### Scenario: 定格沙漏透明底、体积与材质合规
- **WHEN** 检查 `final/assets/play/ui_powerup_hourglass.png` 与 `cocos-ready/ui_powerup_hourglass.png` 的像素通道与字节数
- **THEN** 两者均为真 RGBA（四角 `alpha === 0`、无白边/黑块），`cocos-ready` 单张 `<= 25 KB`，暖木+淡青瓷+暖金配色无冷冰蓝，且与三枚现役道具图标同帧预览协调一致。

### Scenario: 零孤儿、零代码越界
- **WHEN** 执行 `pnpm run check:assets` 与 `git status -s`
- **THEN** `check:assets` 维持零新增孤儿/断链/死登记；`games/beads/src/**` 与 `games/beads/cocos/assets/**` 零改动。
