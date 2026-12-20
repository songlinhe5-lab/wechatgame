# Tasks: 独立 Figma 切图轨 · 2A「定格沙漏」图标与 3 期装扮参考板

> 关联 Spec：`production/specs/beads-hourglass-and-tray-figma-assets/spec.md` ｜ Task ID：`WXG-T-1354` ｜ **独立并行轨**

## 执行端启动指令（复制到支持 Figma MCP 的 IDE）

```text
请先读取 `my-skills/wxgame-image-gen/SKILL.md`、`my-skills/wxgame-figma/SKILL.md` 与 `my-skills/wxgame-handoff-exec/SKILL.md`，按 `production/specs/beads-hourglass-and-tray-figma-assets/` 执行：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 `worldview-bible.md` v1.1（禁冷冰蓝/科幻发光）。
2. 仅产出设计稿画板、正本 PNG、`cocos-ready` 量化 PNG 与 provenance 记录；严禁触碰 `games/beads/src/**`、`games/beads/cocos/assets/**`（防止 `check:assets` 孤儿）、任何 `.meta`、`games/beads/package.json` 及 `detail-tips.ts.meta`。
3. 量化必须使用 `pngquant` 保留真 RGBA 透明通道（严防 `WXG-T-1299` 失透明缺陷），验证四角 `alpha === 0` 且单张 `<= 25 KB`。
```

## Tasks

- [x] Task 1: Figma 画板创建与 AI 生成
  - [x] SubTask 1.1: 在 Figma `PBIK3RbfGlfzFsAnd97ZsP` 独立页生成「定格沙漏」图标（暖胡桃木+淡青瓷玻璃+暖金细沙，真透明无字无投影），留档候选与预览图
    - **目标文件**：`games/beads/design/art/proposals/v4-hourglass-icon-20261220/**`
    - **验证命令**：人工目检与现有三道具并排对比截图（`preview_powerup_lineup.png`）
  - [x] SubTask 1.2: 在同画板产出 3 期 4 套托盘皮肤/光效主题配色参考卡（暖木原韵 / 晴窗樱落 / 青瓷水韵 / 金箔星尘，留档参考图供 `WXG-T-1357` 采色）
    - **目标文件**：`games/beads/design/art/proposals/v4-hourglass-icon-20261220/**`
    - **验证命令**：目检 16 色珠对比度 `>= 4.5:1`（`tray_themes_reference_board.png`）

- [x] Task 2: 抠图量化、正本/投放件落盘与 `provenance` 登记
  - [x] SubTask 2.1: 去白边抠图落正本 `final/assets/play/ui_powerup_hourglass.png`，量化落 `cocos-ready/ui_powerup_hourglass.png`（验证 RGBA 透明通道、无黑底白边、`<= 25 KB`；注：本机未装 `pngquant`，已用 PIL `FASTOCTREE` 256 色量化 + 精确保留原始 RGBA alpha 通道）
    - **目标文件**：`games/beads/design/art/final/assets/play/ui_powerup_hourglass.png`、`games/beads/design/art/cocos-ready/ui_powerup_hourglass.png`
    - **验证命令**：`python3` 或 `file` / PNG 像素检查脚本确认四角 `alpha == 0` 与体积 `<= 25 KB`
  - [x] SubTask 2.2: 登记 `provenance.json` 并跑仓内资产与台账检查（零新增孤儿）
    - **目标文件**：`games/beads/design/art/final/assets/play/provenance.json`
    - **验证命令**：`pnpm run check:assets && pnpm run check:links && pnpm run check:tasks`

## Task Dependencies

- Task 2 depends on Task 1.1

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
