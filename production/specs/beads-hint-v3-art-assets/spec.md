# 《拼豆》提示与动效 v3 美术生图交接包 Spec

- **Feature**: `beads-hint-v3-art-assets`
- **Task ID**: `WXG-T-1427`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（美术生图与规格端 · Figma AI gpt-image-2.5-flare 生图 / 精裁 / 9-slice 切图与美术规格回写；业务代码施工另立下游包 WXG-T-1428）`
- **Base Commit**: `a72efe7c98a8f6a79680b307b164848b1dcc5013`
- **Authoritative Sources**:
  - 用户 2026-12-25 v3 确认定稿与交互预览基准（`beads-hint-review-v3.html`）
  - `games/beads/design/art/specs/hint-feedback-art-spec.md`（Wave 2 提示美术规格基线）
  - `games/beads/design/art/specs/assets-spec.md §4`（命名规范、@2x 倍率与包体预算）
  - `games/beads/design/art/specs/art-bible.md §3.1`、`accessibility.md`（暖木作坊色调、≥4.5:1 对比度、E1 字号地板）
  - `games/beads/src/config/wood-palette.ts`（色值单源参考，只读不改）
  - `my-skills/wxgame-image-gen/SKILL.md §2.5`（Figma AI `gpt-image-2.5-flare` 生图、紧裁、去噪归整与溯源记录）
  - `my-skills/wxgame-art-review/SKILL.md`（收尾只读美术还原自审）
  - `knowledge/lessons/`：`K-208` / `K-231`（抠图 alpha 归整）、`K-051` / `K-053`、`K-046`
- **上下文读取预算声明**：本包三件套（spec≈2.5k / tasks≈2.0k / checklist≈1.0k，合计≈5.5k）+ `hint-feedback-art-spec.md`（≈2.5k）+ `assets-spec.md §4` 局部（≈2.0k）+ `wood-palette.ts`（≈1.5k）+ `wxgame-image-gen/SKILL.md §2.5`（≈2.5k）≈ **总 14k tok**（远低于 60k，大文件按章节局部读）。

## 1. Why

用户对 `games/beads` 提示与动效完成三轮交互预览 review 并确认 v3 定稿后，仍有两组核心视觉载体需要真贴图提升手作暖木质感，避免纯矢量过平或层级难辨：
1. **连击 4 档牌面**（解决旧版 Lv1 无牌、铜牌与金牌难区分、金牌与熔金区分度不够问题）：须产出 4 档明显分层的 9-slice 牌面切图；
2. **猫爪通知泡外框**（用户拍板：撤除文案行内猫爪图标，改为外框角缘点缀雕刻猫爪浮雕 + 纯净文案内区，支持四向箭头组合）。

本包**只负责 Figma 设计板、Figma AI 生图转正切图与美术/来源账文档回写**，⛔ 不改任何业务代码与 `.meta`。

## 2. What Changes

- **Figma 画布**（文件 `PBIK3RbfGlfzFsAnd97ZsP`，新建页 `hint-v3-assets-20261225`）：搭建 4 档连击牌面视觉对照板 + 外框猫爪气泡四向组合示范板，并通过 Figma AI（`gpt-image-2.5-flare`）产出 5 张原始候选图。
- **中间归档与溯源**：`games/beads/design/art/proposals/hint-v3-20261225/` 存原始未裁图、对照板导出图与 `generation-record.txt`（含 Prompt、节点 ID、计费说明、裁剪与 alpha 参数）。
- **转正 5 张 `@2x` 9-slice 切图**：紧裁（`alpha>=8` + `8px` pad）、低 α 去噪（`<=6→0`, `>=250→255`）、`Image.LANCZOS` 缩放到目标 `@2x` 像素，落位 `games/beads/design/art/final/assets/`。
- **规格与来源账回写**：更新 `hint-feedback-art-spec.md`、`assets-spec.md` 与 `production/qa/asset-provenance.md`，给下游代码包 `WXG-T-1428` 提供精确像素、9-slice inset（设计 px / 源 px）与文字安全框。

## 3. 接口、数据与数值契约（美术与切图端）

### 3.1 5 枚切图资产契约（Hard Locked）

| 序号 | 最终落盘路径（相对 `games/beads/design/art/final/assets/`） | 对应下游纹理键（供 `WXG-T-1428` 消费） | 目标 `@2x` 像素 | 9-slice inset（设计 px；源 px=×2） | 视觉造型与层级差异硬要求 |
|---|---|---|---|---|---|
| 1 | `play/ui_combo_plaque_lv1_wood_9s@2x.png` | `DIALOG_CONTENT_TEXTURES.comboPlaqueLv1Wood` | `320×112` | `L/R=28, T/B=20` | **Lv1 暖橡木牌**：温润浅中调橡木纹、奶油细边、无金属浮雕，配 `#FFF6E8` 深底浅字（对比 ≥7:1） |
| 2 | `play/ui_combo_plaque_lv2_bronze_9s@2x.png` | `DIALOG_CONTENT_TEXTURES.comboPlaqueLv2Bronze` | `360×120` | `L/R=32, T/B=22` | **Lv2 古铜锈棕牌**：深褐古铜拉丝底 + **四角青绿铜锈铆钉**（`#6FB5A0` 辨识锚点）+ 哑铜边框，与 Lv3 金牌色相/明度强区隔 |
| 3 | `play/ui_combo_plaque_lv3_gold_9s@2x.png` | `DIALOG_CONTENT_TEXTURES.comboPlaqueLv3Gold` | `420×132` | `L/R=36, T/B=24` | **Lv3 纯净耀金牌**：高明度香槟亮金拉丝浮雕 + 象牙白高光内细边，配 `#4A2606` 深胡桃字（对比 ≥8:1） |
| 4 | `play/ui_combo_plaque_lv4_molten_9s@2x.png` | `DIALOG_CONTENT_TEXTURES.comboPlaqueLv4Molten` | `496×168` | `L/R=44, T/B=32` | **Lv4 熔金炽焰皇冠宽匾**：**赤金/朱砂熔核渐变底** + 耀白金边 + 顶缘中轴小皇冠轮廓（须确保中心横向拉伸带避开皇冠，或配单独皇冠顶饰避免 9-slice 横向拉扁），与 Lv3 耀金在色相（红炽 vs 亮黄）与剪影上强区分 |
| 5 | `menu/ui_cat_paw_bubble_9s@2x.png` | `MENU_TEXTURES.catPawBubble9s` | `380×128` | `L/R=40, T/B=24` | **外框猫爪雕花通知泡**：深胡桃暖木内底（`#4B2810` 族）+ 暖金外框（`#FFD65A` 族），**左上角与右下角外框边缘点缀雕刻暖金猫爪浮雕**；中央文案区保持绝对纯净无图标（配 `#FFFAED` 字对比 ≥11:1）；**本体不自带方向箭头**（箭头由代码层按四向动态绘制） |

### 3.2 质量红线（K-208 / K-231 / 包体预算）
- **真 RGBA 透明背景**：禁止棋盘格/实色白底；`alpha === 0` 背景占比合理且外缘无 1–6 半透脏边（`<=6→0`，`>=250→255`）。
- **无内嵌文字**：5 张切图一律**不得烘焙任何中英文字符或数字**（所有文案由代码层系统字体实时叠绘）。
- **单件体积**：单张 `@2x` PNG 经无损/安全压缩后目标 **≤ 65 KiB**（5 张合计 ≤ 300 KiB），须在 `assets-spec.md` 实测登记。
- **Figma AI 计费与溯源**：须遵守 `wxgame-image-gen §2.5`，把每张图的最终 Prompt、Figma 节点 ID、原始 `1536×864` 备份路径记录到 `proposals/hint-v3-20261225/generation-record.txt` 与 `production/qa/asset-provenance.md`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/design/art/proposals/hint-v3-20261225/**`
- `games/beads/design/art/final/assets/play/ui_combo_plaque_lv1_wood_9s@2x.png`
- `games/beads/design/art/final/assets/play/ui_combo_plaque_lv2_bronze_9s@2x.png`
- `games/beads/design/art/final/assets/play/ui_combo_plaque_lv3_gold_9s@2x.png`
- `games/beads/design/art/final/assets/play/ui_combo_plaque_lv4_molten_9s@2x.png`
- `games/beads/design/art/final/assets/menu/ui_cat_paw_bubble_9s@2x.png`

### 允许修改
- `games/beads/design/art/specs/hint-feedback-art-spec.md`
- `games/beads/design/art/specs/assets-spec.md`
- `production/qa/asset-provenance.md`
- `production/specs/beads-hint-v3-art-assets/tasks.md`
- `production/specs/beads-hint-v3-art-assets/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `games/beads/src/**`、`games/beads/tests/**`、`dev/harness/**` 代码文件
- ⛔ 任何 `games/beads/cocos/**` 资源复制与 `.scene` / `.prefab` / `.meta` 文件（L1；运行时镜像与编辑器 `.meta` 签发归下游或编辑器步骤）
- ⛔ `games/beads/design/gdd/systems-index.md §3` 冻结常量

## 5. Out of Scope（明确不做）

- ❌ 不改任何 TypeScript 逻辑、渲染代码、纹理注册表或单元测试（归 `WXG-T-1428`）
- ❌ 不生成粒子纹理或烟花贴图（v3 烟花与火星粒子确定走纯 2D 零依赖预分配粒子池）
- ❌ 不重做 Wave 2 已转正的 4 枚 9-slice 切图（`play_hint_bubble_9s` / `play_opening_tag_9s` / `play_assist_badge_9s` / `ui_locked_capsule_9s`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 5 张 @2x 切图完整产出且通过 alpha 归整
- **WHEN** 对 `final/assets/` 下 5 张新 PNG 运行像素尺寸、通道、alpha 分布与体积检查脚本
- **THEN** 5 张均为真 RGBA PNG、像素与 §3.1 精确一致、`alpha==0` 与 `alpha==255` 分布干净无脏边、无内嵌文字、单张 ≤65 KiB。

### Scenario: Lv2 铜牌 / Lv3 耀金 / Lv4 熔金三档同屏一眼区分
- **WHEN** 在 Figma 对照板与导出的组合对比图中将 Lv1–Lv4 四枚牌面并排叠加示例文字目视复核
- **THEN** Lv2（深古铜+绿铜钉）、Lv3（亮香槟金+深字）、Lv4（赤金熔核+皇冠剪影+亮字）在色相、明度与轮廓三维度均有显著区隔，且文字对比度全部 ≥4.5:1。

### Scenario: 猫爪气泡外框适配四方向箭头与动态宽拉伸
- **WHEN** 将 `ui_cat_paw_bubble_9s@2x.png` 按 9-slice（`L/R=40, T/B=24`）拉宽至 200px / 320px / 480px 并叠加上/下/左/右四向箭头
- **THEN** 左上与右下角缘猫爪浮雕不变形，中央深胡桃文案区平滑无拉伸伪影，四向箭头衔接自然无遮挡猫爪。
