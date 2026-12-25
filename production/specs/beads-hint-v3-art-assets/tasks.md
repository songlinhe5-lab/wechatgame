# Tasks: 《拼豆》提示与动效 v3 美术生图交接包

> 关联 Spec：`production/specs/beads-hint-v3-art-assets/spec.md` ｜ Task ID：`WXG-T-1427`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy 或本端执行）

```text
请先读取 `my-skills/wxgame-image-gen/SKILL.md`、`my-skills/wxgame-figma/SKILL.md`、`my-skills/wxgame-art-review/SKILL.md` 与 `my-skills/wxgame-handoff-exec/SKILL.md`，严格按 `production/specs/beads-hint-v3-art-assets/` 执行：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 Spec 列出的权威来源与 `K-208` / `K-231` 教训。
2. 优先检查文末 `## Review Fix Queue`：存在未勾选 `T-Fix-*` 时先修复。
3. 严守 `spec.md §4` 白名单：本包只做 Figma 设计板、Figma AI（`gpt-image-2.5-flare`）生图转正 5 张 `@2x` 9-slice 切图与美术/来源账规格回写，⛔ 不改 `games/beads/src/**`、测试或 `.meta`。
4. 每完成一项跑通对应检查并勾选 `[x]`；收尾用 `wxgame-art-review` 自审一次，运行 `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check`，更新 `checklist.md` 并汇报 Figma 链接、5 张切图实测像素/体积与来源账变更。
```

## Tasks

- [x] Task 1: Figma 规划页与 5 枚原始候选图生成（`gpt-image-2.5-flare`）
  - [x] SubTask 1.1: 在 Figma 文件 `PBIK3RbfGlfzFsAnd97ZsP` 新建页 `hint-v3-assets-20261225`，按 `wxgame-image-gen §2.5` 使用 `gpt-image-2.5-flare` 生成 4 档连击牌面（Lv1 暖橡木 / Lv2 古铜锈棕+绿铜铆钉 / Lv3 纯净耀金 / Lv4 熔金炽焰皇冠）与 1 枚外框猫爪雕花通知泡底框（全透明底、零内嵌文字）
    - **目标文件**：`games/beads/design/art/proposals/hint-v3-20261225/*-flare.png`、`games/beads/design/art/proposals/hint-v3-20261225/generation-record.txt`
    - **具体改法**：导存原始全分辨率备份图，完整登记每张图的 Prompt、Figma 节点 ID、模型名与计费说明
    - **验证命令**：`ls -lh games/beads/design/art/proposals/hint-v3-20261225/`

- [x] Task 2: 5 张切图紧裁、alpha 归整与 `@2x` 转正落盘
  - [x] SubTask 2.1: 按 `K-208 / K-231` 对 5 张候选图执行紧裁（`alpha>=8` + `8px` pad）、低 α 去噪（`<=6→0`, `>=250→255`）与 `Image.LANCZOS` 缩放到 `spec.md §3.1` 精确 `@2x` 像素并落盘至 `final/assets/`
    - **目标文件**：
      - `games/beads/design/art/final/assets/play/ui_combo_plaque_lv1_wood_9s@2x.png`
      - `games/beads/design/art/final/assets/play/ui_combo_plaque_lv2_bronze_9s@2x.png`
      - `games/beads/design/art/final/assets/play/ui_combo_plaque_lv3_gold_9s@2x.png`
      - `games/beads/design/art/final/assets/play/ui_combo_plaque_lv4_molten_9s@2x.png`
      - `games/beads/design/art/final/assets/menu/ui_cat_paw_bubble_9s@2x.png`
    - **具体改法**：核验每张图 RGBA 通道、无内嵌文字、9-slice 中段拉伸平滑、单张 ≤65 KiB；在 Figma 同页排布 4 档并排对照板与猫爪泡四向拉伸示范板并导出 `v3-comparison-board.png` 目视复核
    - **验证命令**：`python3 -c "from PIL import Image; import glob, os; [print(os.path.basename(p), Image.open(p).mode, Image.open(p).size, f'{os.path.getsize(p)/1024:.1f}KiB') for p in sorted(glob.glob('games/beads/design/art/final/assets/*/ui_combo_plaque_lv*_9s@2x.png') + ['games/beads/design/art/final/assets/menu/ui_cat_paw_bubble_9s@2x.png'])]"`

- [x] Task 3: 美术规格与来源账回写 + 门禁自验
  - [x] SubTask 3.1: 回写 5 枚新切图的像素、9-slice inset（设计 px/源 px）、文字对比度与下游纹理键映射到美术规格与来源账
    - **目标文件**：`games/beads/design/art/specs/hint-feedback-art-spec.md`、`games/beads/design/art/specs/assets-spec.md`、`production/qa/asset-provenance.md`
    - **具体改法**：增补 v3 节（含单色圆弧挡路框 / 全圆形定位环 / 同频告急闹钟 / 空中烟花美术口径 + 5 枚 9-slice 资产登记与包体合计）
    - **验证命令**：`pnpm run ctx:build && pnpm run check:links && pnpm run check:tasks && pnpm run ctx:check`
  - [x] SubTask 3.2: 按 `wxgame-art-review` 执行一次只读自审并勾选 `checklist.md`
    - **目标文件**：`production/specs/beads-hint-v3-art-assets/checklist.md`
    - **具体改法**：核对 5 张切图实测、对照板目视结果与白名单零越界
    - **验证命令**：`git status --short`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] T-Fix-01 [P0]: 剥离/还原 `cf0d567dd` 越界夹带的 Cocos 配置与 `.meta` 文件
  - **级别**：P0（越界修改，违反 `spec.md §4` 明确禁止触碰 `games/beads/cocos/**` 与 `.meta`）
  - **目标文件**：
    - `games/beads/cocos/settings/v2/packages/information.json`
    - `games/beads/cocos/assets/textures/play_assist_badge_9s.png.meta`
    - `games/beads/cocos/assets/textures/play_hint_bubble_9s.png.meta`
    - `games/beads/cocos/assets/textures/play_opening_tag_9s.png.meta`
    - `games/beads/cocos/assets/textures/ui_locked_capsule_9s.png.meta`
    - `production/specs/beads-hint-v3-art-assets/checklist.md`
  - **具体修改要求**：
    1. 将 `games/beads/cocos/settings/v2/packages/information.json` 还原至 `d49916b54` 基线（移除个人会话 `sid=1401049e5d73878a92e7c477baa1cc5f` 与 `customSplash`/`removeSplash` 的 `enable: true` 脏改）。
    2. 核实 4 份 Wave 2 `.png.meta`（`texture` → `sprite-frame`）是否为 Cocos 编辑器有意签发：若非本单范围，先还原或拆入独立编辑器批次提交，不得留在 `WXG-T-1427` 账下；同步修正 `checklist.md §1` 核对说明。
    3. （跨轨协同项）如需闭合 `WXG-T-1428` 的 `check:assets` / `check:texture-parity` / `check:cocos-mask` 5 项断链，另行按 `quantize-cocos-textures.py` 投放 5 枚 v3 切图至 `games/beads/cocos/assets/textures/` + Cocos 编辑器 reimport 签发 `.meta`（严禁手写 `.meta`）+ `pnpm run build:cocos`。
  - **验证命令**：`git diff d49916b54..HEAD -- games/beads/cocos/settings/v2/packages/information.json && pnpm run check:links && pnpm run check:tasks`
  - **修复结果（2026-12-25）**：① `information.json` 已还原至 `d49916b54`（`git diff d49916b54` 为空）；② 4 份 Wave 2 `.png.meta` 经核验为编辑器合法 `sprite-frame` 重导（`textures/` 现 26/26 全为 `sprite-frame`、0 为 `texture`），保留不退回避免破坏 Wave 2 资源加载；因 `cf0d567dd` 已推送远端不强推改史，已在 `checklist.md §1` 如实更正归属说明；③ 跨轨项（5 枚 v3 纹理投放 + reimport + `build:cocos`）未在本返工单越界施工。
