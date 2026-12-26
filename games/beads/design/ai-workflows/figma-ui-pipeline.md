# Figma 抽卡生成 UI → 游戏落地标准流水线

> 本文是从 `games/beads` 展厅四页（G01 作品墙 / G02 手艺印章与工坊研习 / G03 完成纪念卡 / G04 全屏竖版分享海报，**WXG-T-1446**）实操与返工中复盘沉淀的标准方法论。  
> 与同目录 `figma-bead-pipeline.md`（拼豆关卡生豆）并列；与 `my-skills/wxgame-image-gen/SKILL.md` §2.5 配合使用。

## 核心心法

> **抽卡只定审美，拆件才定工程；能烤纹理不凑矢量，动态数据全归代码；量准比例再接线，守死层序和裁切。**

Figma AI 抽卡稿是一张**像素效果图**，严禁整张图直接贴进游戏，也严禁拿程序矢量硬凑高频材质。进工程前必须先按三层拆解：

| 层级 | 归属内容 | 实现方式 |
|---|---|---|
| **位图纹理层** | 木纹、胡桃木框、铆钉、金属光晕、火漆章、洞洞板、折带飘带、竹镊子、折角阴影 | `_9s` 九宫格 / 独立去底 PNG / 满版空白底板 |
| **程序化几何层** | 细金分隔线、外描边光晕、进度条、滚动指示条 | `builder.rect/circle`（**叠加层只描边 `stroke`，不填 `fill`**） |
| **运行时数据层** | 所有文字、数字、星级、难度、颜色配方、二维码、锁态/选中态、按钮文案 | 运行时渲染，**原图严禁烧字 / 烧数据 / 烧二维码** |

---

## 七步标准流水线（含门禁）

### 第 1 步：抽卡选型（`Flare` → 定型）
- 一律先用 **GPT Image 2.6 Flare**（MCP 实参 `gpt-image-2.5-flare`，严禁传 `2.6`）多候选发散（前端 `Images: 4/6`，MCP 多次单调），定**版式骨架、信息层级、色温与材质方向**。
- **门禁 1**：用户拍板定型前，**禁上 `Sunburst`**，也**不开始切图和写业务代码**。

### 第 2 步：列「拆件表」（编码前先拍板）
定型后先填这张表，再动图和代码：

| 画面元素 | 类别（`_9s` / 独立图 / 满版底板 / 纯代码 / 运行时） | 尺寸与留白要求 | 透明底方案 | 所在 Bundle |
|---|---|---|---|---|
| 例：弹窗/面板/按钮/胶囊 | `_9s` 九宫格 | 四边等厚、中心纯纹 | 无需透明 / 纯色去底 | `textures`（分包） |
| 例：火漆章/金锁/飘带/星星 | 独立等比 PNG | 按原图宽高比不拉伸 | 纯平高对比色底 + 本地 floodfill | `textures` |
| 例：海报洞洞板背景 | 满版静态底板 | 明确 `zero text, zero QR, blank oak plaques` | 不透明 / 四角圆角 | `textures` |
| 例：分隔线/进度条/光晕 | 纯代码 | 几何标量收进 `*GEO` | — | — |
| 例：标题/数字/配方/二维码 | 运行时 | 字体/颜色走 `UI_FONT` 与 `palette.ts` | — | — |

### 第 3 步：精修与抠图（`Sunburst` / `Nano Banana 3` + 本地脚本）
- **终稿质感精修**：定型后用 **GPT Image 2.6 Sunburst**（MCP `gpt-image-2.5-sunburst`，`x1`）出材质光影参考或底板。
- **单件去背抠图**：
  - **前端画布**：可用 **Gemini Nano Banana 3** 做局部抽件，提示词显式要求 `NO drop shadow, NO glow, NO checkerboard, true alpha=0`。
  - **MCP / 兜底（最稳）**：用 `gemini-3.1-flash-image` 明确指定**高对比纯平色底**（金色/暖木/米色用 `#2A180B` 或 `#FF00FF`；深色木纹用 `#DCDCDC` 或 `#FF00FF`），**禁渐变/禁阴影/禁文字**，下载后走本地四角 `floodfill` 去底。
- **门禁 2（入库前像素检查）**：
  1. **不信模型自称透明底**：必查 `alpha == 0` 占比（严防画进 RGB 的假棋盘格与 `alpha=255` 的伪 RGBA）。
  2. **无白/黑光晕边**：深浅双底拼 `check_sheet.png` 目测边缘干净。
  3. **体积控制**：跑 `pngquant --strip` 压缩；注意平台红线（主包 ≤ 4MB、总包 ≤ 20MB），非首屏二级弹窗图一律进 `textures` 分包。
  4. **来源留档**：记录模型名、Figma `fileKey / nodeId`、提示词；调用过 Figma AI 须向用户披露一次 **Figma AI credits 已消耗**。

### 第 4 步：坐标标定（实测比例，不靠目测）
- 对新底板/九宫格图直接**按像素量出**关键槽位比例（`y / H`、内框 `inset`、安全留白），写入 `*GEO` 常量表（如 `GALLERY_GEO`）。
- 确保：
  1. 同一页的顶栏 / 页签 / 托盘 / 面板共用同一基准线（如 `content.x / content.w`）。
  2. 相邻视觉元素留足 **≥ 8–12px** 呼吸感，不贴撞铆钉/边框。
  3. **渲染盒与点击热区同源**（触控热区 ≥ `88×88`）。

### 第 5 步：双端注册与镜像同步
每个新纹理同时落地：
1. `@2x` 母版：`games/<game>/design/art/final/assets/<dir>/<name>@2x.png`
2. Cocos 投放件：`games/<game>/cocos/assets/textures/<dir>/<name>.png`
3. 逻辑键登记：`games/<game>/src/config/tuning/dialog.ts`
4. Harness 注册：`dev/harness/main.ts`（`BITMAP_ASSETS`）
5. Cocos 注册：`games/<game>/cocos/assets/scripts/host/beads-blit-carrier.ts`（`BITMAP_ASSETS`）
6. **必须保留程序化回退腿**：`if (menuBitmapReady(tex)) builder.blit(...) else { ... }`，确保纯 Node 单测零报错。
7. 跑通同步与校验：
   ```bash
   node tools/scripts/sync-framework-to-cocos.mjs && node tools/scripts/sync-framework-to-cocos.mjs --check
   node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/check-texture-parity.mjs
   ```
8. **L1 铁律**：禁止手写 `.meta`！通知用户在 Cocos Creator 刷新资源自动签发 `.meta` 后再做最终对称性复验。

### 第 6 步：避开 Cocos 四大高频渲染坑（实踩必查）

> **重要**：`harness`（Canvas2D）绿灯 **≠** `Cocos` / 微信真机绿灯！以下 4 条在 `harness` 里常看不出来，在 `Cocos` 里必现：

1. **层序陷阱 `BlitLayerUI < Graphics < Labels`**：
   - 同容器内任何带 `fill` 的 `rect/circle` 都会**直接盖死**下面的位图纹理。
   - **规避**：位图上方叠加光晕/高亮框只能用 `stroke`（不填 `fill`）；通用半透遮罩必须拆成目标矩形**外部四条**（如 G04 海报）或放到独立下层；通用按钮若要显示木质底图，传 `highlighted: false` 防黄色实底覆盖。
2. **嵌套裁切陷阱（`UiScopeTree` 同容器每帧只认 1 次 `clip`）**：
   - `drawDialogTemplate(..., { clipContent: true })` 内**禁止**再嵌套 `builder.clip / builder.unclip`。
   - 后果：内层 `enterClip` 失败回落全局 `clipHost`（位于弹窗背景之下），且内层 `unclip()` 因 `_scopedClip` 仍为 `true` 提前错杀外层裁切而未弹出 `clipHost`，导致**后续所有位图与矢量静默沉底消失，只剩 Labels 文字**（G03 实踩）。
   - **规避**：外层已有 `clipContent: true` 时，内部横滑条只需做 X 轴可见范围 `continue` 跳过即可，不重复发 `clip`。
3. **圆角胶囊尖角**：
   - 较薄胶囊直接用 `rect(..., { radius: h/2, stroke })` 时，描边线宽可能把左右端压成菱形尖角。
   - **规避**：描边矩形内缩 `0.5px`、`radius = (h - 1) / 2`（或 `h/2 - lineWidth/2`）。
4. **迭代兼容性**：
   - Cocos 构建未开启 `downlevelIteration`，禁止 `[...map.entries()]`（实测解构出 `undefined` 导致 G04 配方显示 `×undefined`）。
   - **规避**：一律使用 `map.forEach((v, k) => ...)`。

### 第 7 步：双端对照像素验收（定稿 vs Cocos 真机/开发者工具）
每次改动必须拿 **定稿图** 与 **Cocos / 微信开发者工具截图** 并排逐项核对 5 点：
1. **对齐**：Header / Tab / 内容框 / 托盘左右边缘是否同轴齐平。
2. **可读性**：字号、对比度、阴影、是否居中且不溢出木牌/胶囊。
3. **比例**：图标 / 火漆章 / 星星 / 飘带是否按原图宽高比渲染，无拉扁/截断。
4. **留白**：元素之间、元素与边框/铆钉之间是否有清晰呼吸感（≥ 8–12px）。
5. **全状态**：选中态、已拥有态、未解锁态（锁图标清晰）、空态、滑动边缘态是否完整。
