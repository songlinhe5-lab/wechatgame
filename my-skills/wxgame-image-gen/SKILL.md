---
name: wxgame-image-gen
description: 生成或修改小游戏图像（原型、二级页、切图、局部微调、抠图、Figma AI 生图修图）时使用。触发：出图、生图、抠图、去背、inpaint、model-matrix、Figma生图、Figma修图、GPT Image 2.6、Flare、Sunburst、Nano Banana 3。美术规格走 wxgame-art-spec-programmatic，音频走 wxgame-audio-gen。
---

# wxgame AI 生图执行路由（四能力 · 云/本地 · 判据）

本 skill 属 wxgame 家族（管线顺序与冲突裁决见 `my-skills/INDEX.md`）。**它是执行层**：
选型结论的正本永远是 `games/beads/design/ai-workflows/model-matrix.md`，本文件只把
"用哪个模型 + 敲什么命令 + 怎么验收"排好；两者冲突**以矩阵为准**并回头改本文件。

## 0. 开工前置（三件事，缺一走歪）

| 项 | 内容 |
|---|---|
| 真源 | `games/beads/design/ai-workflows/model-matrix.md`（§1 首选、§2.1 Token Plan 通道、§3 排除、§4 判据、§5 本地能力边界、§6.1 待授权下载）；**云端端点/参数实测值** → `backend-token-plan.md`（同目录） |
| 脚本 | 云 `games/beads/design/ai-workflows/dashscope-generate.py`（`--profile maas｜token-plan`，两通道 key/base_url 完全隔离）；本地 `submit-comfyui.py`（服务 `192.168.1.16:8188`，ComfyUI 0.39.0、显存 11.8GB）；局部重绘 `ai-workflows/inpaint-add.py`；本地指令/masked 编辑 `ai-workflows/local-qwen-masked.py`；程序化擦除 `remove-box-fill.py`（同目录，见 §3.1） |
| 铁规 | ① 改判门槛＝同一判据 **≥2 个 seed 复测且结论一致**，单 seed 不得翻案；② 本端**无 SSH/无写接口**，要权重只能出清单让用户在服务端下（`/upload/image` 只进 `input/`） |

## 1. 四条能力 → 用哪个模型（top2）

| 能力 | 首选 | 第二（及限制） | 关键参数 | 单价 |
|---|---|---|---|---|
| **① 原型设计**（新页面首稿、版面探索） | 云 **qwen-image-2.1-turbo** | 云 **qwen-image-3.0**（要更贴成品平涂时；RPM 20 需串行） | `--size 1152*2048 --seed`；版面三轮 6/6 全绿 | 0.10 / 0.18 元/张 |
| **② 固定风格二级页**（延续首页身份） | 云 **qwen-image-3.0**（`--ref` 首页基线） | 云 **qwen-image-2.1-turbo**（版面稳、平涂度稍逊） | 平涂度两轮唯一最贴基线（26.66/27.03 vs 27.10），**须配目测** | 同上 |
| **③ 单元素切图** | **本地 qwen-image-2.1 t2i** | 云 **qwen-image-3.0**（要背景最纯时，环 std 0.1–0.3） | `--ratio "1:1 (Square)" --mp 1`，25 步；出图**一律 bbox 自动裁** | 本地 0 元 / 云 0.18 |
| **④ 定稿局部微调**（擦/换，别处不许动） | **本地 qwen-image-2.1 + mask inpaint** | 本地 **SDXL inpaint**（`sdxl-inpaint.api.json`，steps 32；像素锁同样 0，但 mask 内平涂填充不稳、会刷渐变纹理，写中文必乱 → 只在非平涂素材上兜底）；⚠ 千问线 **无此腿**，云 wan2.7 只有 **bbox 半条腿**（见下注） | `backend=qwen shape=point feather=0` | 0 元 |

> **千问线没有「只改框内」的能力**（`qwen-image-3.0-pro`，Token Plan，2026-11-01 两 seed 实测）：
> `parameters.mask_image_url` **不报错也不生效**（`input_image_count` 仍为 1）⇒ 只能指令编辑，
> 整图重绘：锁死区 MAE **13.26 / 13.64**、整体 **dx +8 px**。要拿它交付必须接**程序化回贴**
> （对齐后锁死区 **maxΔ = 0**）。价值位 = **背景有结构**的剔除（`remove-box-fill` 不适用、
> 而本地 inpaint 效果不够时）；否则不花这张。证据 `production/qa/pro30-edit-cut-20261101.md`。
>
> ✅ **但云上有半条腿**：`wan2.7-image` 认 `parameters.bbox_list`（框选坐标，单图最多 2 框）——
> 同一条指令同一张底图实测：框外漂移 **meanΔ 7.57（比千问降 43%）且 dx+0 dy+0 零平移**、框内 99.99% 重绘。
> ⚠ **bbox 是指引不是像素锁**（框外 maxΔ 仍 165）⇒ ④ 的硬判据「mask 外 maxdiff=0」**单发仍不达标**，
> 回贴必需、但**可省掉对齐那一步**。证据 `production/qa/wan27-token-plan-20261101.md`。

⚠ 本表价目与首选**均指按量付费（maas）通道**。Token Plan 订阅通道（`--profile token-plan`，Credits
计量）**无 qwen-image-2.1 系、无非 pro 3.0**，只有 `qwen-image-3.0-pro` / `wan2.7-image[-pro]`；
是否因此改判「pro 排除」属矩阵 §2.1 的**待裁事项**，未裁前首选表不变。
⇒ 2026-11-01 已把 ①②③④ 四个方向拿 pro 与现首选各跑两 seed **全量对照**，**无一方向构成改判依据**
（② pro 机检反向且目测持平；① pro 仅赢在「两张已拥有」这类数量词，输在「无实物道具」）。
证据 `production/qa/pro30-proto-bench-20261101.md`。⛔ 别再为「要不要解禁」重跑这一轮。

## 2. 命令模板（照抄可用）

**云 · 文生图**（`--ref` 才是图生图；`--seed` 会自动关掉 `prompt_extend`，否则云侧改写你的提示词）

```bash
python3 games/beads/design/ai-workflows/dashscope-generate.py \
  --model qwen-image-2.1-turbo --size 1152*2048 --seed 42 --text "<正向提示词>"
```

**云 · 色彩锁定（仅 wan2.7 线）**——本仓首个可脚本化的风格色彩开关，实测跨 seed 整幅平均色 ΔE 10.6 → 0.6/1.1，**跨页面 × 跨 seed ≤ 3.5（同色温 + 不同版面可批量出稿）**：

```bash
python3 games/beads/design/ai-workflows/dashscope-generate.py --check   # 改过 --palette 解析腿必跑
python3 games/beads/design/ai-workflows/dashscope-generate.py \
  --profile token-plan --model wan2.7-image --size "752*1344" --seed 7 \
  --palette "#F1E8D8:36.00,#F7CD9D:16.00,…（3–10 色，ratio 总和恰 100.00）" --text "<正向提示词>"
```

四条实测边界（正本 `model-matrix.md` §2 注 + `production/qa/wan27-token-plan-20261101.md` §9/§10）：**色板必须按设计意图手挑**（喂自动中位切分板会把底色一起拖深）；**≤ 4% 的高饱和 accent 会归零或乱长成边缘大色块** ⇒ **推荐只喂 6 枚大面积色**（底色/面板/木色/字墨，小面积强调色留给运行时程序化上色）；**不排他**——剔掉蓝紫仍能长出深蓝边与绿开关，⛔ 当禁色闸门（硬禁色只能事后走 `palette.ts` 换色）；**只锁色彩不锁版面**。

**云 · Token Plan 通道**（图与**图像编辑**同一端点；编辑＝`--ref <底图>` + 指令，实测 10.8s）

```bash
python3 games/beads/design/ai-workflows/dashscope-generate.py \
  --profile token-plan --model qwen-image-3.0-pro --ref <底图.png> --text "<编辑指令>" --size '768*1024'
```

⛔ 两通道**不能混**：Token Plan 的 key 打专属实例 → `401 InvalidApiKey`；反向会**走按量通道意外扣费**。
⚠ `--size` 不加引号会被 zsh 当 glob 吃掉（`no matches found`，本仓反复踩过）。

**本地 · t2i**（描述体，**不能吃编辑指令**；提交器只认 `--host/--workflow/--prompt/--seed/--ratio/--mp/--out/--image/--override`，**没有 `--local` / `-p` / `--prefix`**——那是云脚本的参数）

```bash
python3 games/beads/design/ai-workflows/submit-comfyui.py \
  --host http://192.168.1.16:8188 \
  --workflow games/beads/design/ai-workflows/workflows/qwen-image-2.1-t2i.api.json \
  --prompt "<描述体提示词>" --ratio "1:1 (Square)" --mp 1 --seed 42 --out <产物目录>
```

**局部重绘**（shape=point 时**坐标换义**：`(x0,y0)`＝元素内一个种子点，`(x1,y1)`＝搜索半径，传 0 → 默认 320；半径只需大到包住元素，**不必贴合**）

```bash
python3 games/beads/design/ai-workflows/inpaint-add.py <tag> <seed_x> <seed_y> <半径> <半径> \
  <prompt-file> 6.0 qwen point 0 1.0
```

脚本尾行自带判据，必须看到 **`硬区外 maxdiff = 0  外溢像素 = 0`**；不等于 0 就是 mask 漏了或羽化没设 0。

⚠ 入口脚本已于 2026-11-01 由 `temp/` 转正入 `ai-workflows/`（连同 `gen-settle-9slice.py` / `bake-env.py` / `param-env.py` / `quantize-kmeans-weighted.py`）；它的 qwen 后端工作流
（`temp/menu-states/qwen-turbo-inpaint.api.json`）**仍无版本兜底** ⇒ 丢了按矩阵 §6「局部重绘入口」行的节点清单重建（骨架用已入库的 `workflows/sdxl-inpaint.api.json`）。
**一次性批跑/判据脚本仍住 `temp/`**，但凡有产物要进 `final/`，产出脚本得按 §6.5 同批归档。

> **i2i denoise 分档（2026-10-17 用户令）**：参考风格 → 高 denoise（0.9 起）；局部修改 → 低 denoise（0.3–0.5）；默认 0.65 只作兜底。正本见 `model-matrix.md §5.x`。

## 2.5 Figma AI 生图与修图工作流（三模型协同）

当使用 **Figma 画布内最新 AI 图像能力** 进行生图、局部精修、去背或终稿渲染时，按以下三模型分工与三段式工作流执行（与上文脚本批跑通道互补：脚本通道管 CLI 批量/固定 seed 回归，Figma 通道管交互式探索、像素级局部改图、原生透明底/矢量拆件与高定终稿）。

### 模型分工与选型路由

| 模型（前端显示名） | MCP `generate_image` 实参 | 定位与核心特点 | 适用场景（对应小游戏需求） | 前端底部张数 |
|---|---|---|---|---|
| **GPT Image 2.6 Flare**（极速探索版） | `gpt-image-2.5-flare`（**默认**） | 低延迟高吞吐（数秒~十几秒出图）；保留优秀多层级英文与基础中文排版渲染；简化复杂光影/微纹理推理，输出干净视觉结构 | ① **早期脑暴与方案发散**（验证构图/配色/版式）；② **带文字的草图/线框可视化**（手绘草图或批注原型转带文案视觉稿/信息图） | `Images: 4` 或 `6` |
| **Gemini Nano Banana 3**（日常创作与像素级局部精修） | `gemini-3.1-flash-image`（另暴露轻量档 `gemini-3.1-flash-lite-image`） | 前端专为 Step-by-step Editing 打造，**改图不重画**（局部修改保持其余 **98%+** 区域纹丝不动）；前端原生支持透明背景、精准 Hex 色码/字体控制、图层拆解与矢量输出（PNG/SVG） | ① **UI/游戏素材局部微调**（圈选按钮/图标/局部材质换色、替换、去背，不破坏周围对齐结构）；② **多尺寸延展与品牌规范落地**（严格按 `palette.ts` Hex 色值生成透明底贴纸/图标 PNG/SVG，或延展多比例 Banner） | `Images: 1` 或 `2` |
| **GPT Image 2.6 Sunburst**（深度推理与高定终稿版） | `gpt-image-2.5-sunburst` | 更多前置推理（More thinking）与计算预算，耗时最长；最高细节密度、物理光影质感（微纹理/复杂反射/体积光）、**密集简体中文笔画稳定性**；多轮编辑中主体/包装/人物一致性锁定最强 | ① **最终交付级主视觉（Hero Image）**（高精细度插画、游戏立绘、写实渲染）；② **复杂中文排版与严苛质感**（密集简体中文文案，木纹/金属/玻璃折射等逼真物理材质） | `Images: 1` |

> **Figma 前端画布 vs MCP 工具能力边界（必读）**：
> - **枚举名不同步**：Figma 前端已显示 `GPT Image 2.6 Flare / Sunburst`，但当前 `figma_figma` MCP `generate_image` 的 enum 仍为 `gpt-image-2.5-flare`、`gpt-image-2.5-sunburst`、`gemini-3.1-flash-image`、`gemini-3.1-flash-lite-image`；**调用 MCP 时严禁传 `2.6`**（会触发参数校验报错）。
> - **MCP `generate_image` 是精简子集**：仅支持文生图与 `width`/`height` 尺寸引导（`nodeId` 仅原地替换 image fill，**不读原图**），**不支持** `Images: 4/6` 批量出图、局部圈选重绘、参考图或原生透明底/图层拆解。批量抽卡需多次调用；透明底需下载后走本地 floodfill/抠图；需要局部重绘或原生拆层时，优先在 Figma 前端画布操作。
> - **矢量生图工具 `generate_vector_illustration`**：不暴露 `model` 参数（服务端自动选策略），仅支持 `kind: "icon" | "illustration"`，适合小图标/矢量插画，不用于写实位图。
> - **Credits 告知义务**：`generate_image` 与 `generate_vector_illustration` 每次调用均消耗 **Figma AI credits**；任一任务成功调用后，**必须在最终回复中告知用户一次消耗了 Figma AI credits**。

### 三段式实战工作流（Flare → Nano Banana 3 → Sunburst）

> **硬规 · 抽卡必用 Flare，严禁首抽直接上 Sunburst（2026-12-21 用户令）**：
> - 凡处于**抽卡、选型、多候选对比、首稿探索**阶段，**一律用 `Flare`**（Figma MCP `generate_image` 实参 `gpt-image-2.5-flare`）；哪怕只有 1–2 个候选，只要构图/风格尚未由用户拍板定型，都属抽卡阶段，**⛔ 禁直接上 `Sunburst` 烧额度**。
> - **只有方向已定型**（用户已选定候选或明确要求「出终稿」），才切 **`Sunburst`**（实参 `gpt-image-2.5-sunburst`，`x1`）做材质与光影终稿渲染；若交接单 `spec.md` 直接写了 `sunburst` 但无定型参考图，执行端仍须先走 `flare` 抽卡。
> - **Figma MCP `generate_image` 实测枚举对照**（2026-12-26 复核）：`gpt-image-2.5-flare`（默认值，抽卡/探索首选）｜`gemini-3.1-flash-image` / `gemini-3.1-flash-lite-image`（日常出图/轻量对比，对应 Nano Banana 3 线）｜`gpt-image-2.5-sunburst`（定型终稿 `x1`）。

1. **阶段 1 · 概念发散 / 抽卡（`GPT Image 2.6 Flare` / MCP `gpt-image-2.5-flare`，`x4` / `x6`）**
   - 用低成本时间快速试错，验证多种构图、大块面配色与版式方向，挑出最对的 1 张作为基线。
   - *Prompt 要点*：聚焦版式结构、主体占位、大色块与文案位置，避免堆砌复杂微纹理描述。
2. **阶段 2 · 局部精修与拆件（`Gemini Nano Banana 3`，`x1` / `x2`）**
   - 在 Figma 画布中针对选中区域做**局部替换、精准 Hex 改色、原生去背或前景/背景/文字拆解**，避免全图重绘“抽卡”。
   - *Prompt 要点*：写明「仅修改 `<具体区域/元素>`，保持其余画面完全不变」+ 显式给出游戏 `palette.ts` 的 Hex 色码 + 需要切图时明确要求「透明背景 / 图层分离 / SVG 矢量」。
3. **阶段 3 · 终稿渲染（`GPT Image 2.6 Sunburst`，`x1`）**
   - 锁定最终 Prompt 或参考图，输出光影、物理材质细节与密集简体中文拉满的成品图（若成品仍需局部微调或拆透明贴纸，可再切回 Nano Banana 3 处理）。
   - *Prompt 要点*：写清物理材质（木纹、金属、玻璃折射）、光源与体积光、用引号逐字锁定的简体中文文案，以及参考图主体一致性要求。

### Figma ↔ 本仓工程闭环（导出 · 验收 · 留档）

- **导出回仓**：Figma 画布完成后，用 `wxgame-figma` 的只读 REST 脚本把目标节点导出到 `temp/figma/`（已 gitignore）：
  ```bash
  node my-skills/wxgame-figma/scripts/figma.mjs img "<figma-url-with-node-id>" --out temp/figma --format png --scale 2
  # 矢量图标/贴纸导出 SVG：
  node my-skills/wxgame-figma/scripts/figma.mjs img "<figma-url-with-node-id>" --out temp/figma --format svg
  ```
  （若当前 IDE 已挂载 Figma 插件/MCP 如 `use_figma` / `get_screenshot`，可直接配合读写画布与截图；`figma.mjs` 本身仅作 REST 只读导出，不直接调用画布 AI 模型。）
- **入仓验收**：导出图仍须过 §4 判据——透明底 PNG 必查 `alpha == 0` 占比；色值须核对各游戏 `palette.ts` / `systems-index.md` §3；入库 `final/` 时按 §6.5 在 `generation-record.txt` 登记模型（`Figma AI · Flare / Nano Banana 3 / Sunburst`）、Figma 节点链接、Prompt 与导出命令。
- **UI 抽卡到游戏落地完整流水线**：按 `games/beads/design/ai-workflows/figma-ui-pipeline.md` 七步执行（Flare 选型 → 拆件表 → 精修抠图与 `alpha==0` 验收 → 实测 `*GEO` 坐标 → 双端注册与 `.meta` 签发 → 守死 Cocos 四大渲染坑：层序 `BlitLayerUI < Graphics < Labels`、禁嵌套 `clip`、胶囊描边防尖角、禁 `[...map.entries()]` → 对照定稿与 Cocos 截图五项验收）。

## 3. 抠图：默认本地代码，**默认不上大模型**

- **平色 UI 走 `shape=point`**（纯 PIL/numpy，零 GPU、零下载、确定性）：种子点
  `ImageDraw.floodfill(thresh=24)` → 品红哨兵 `(255,0,255)` 反解布尔图 → **在二值图上**从四角灌
  `128` 找"灌不到的洞"（自动填文字/图标）→ `MaxFilter(7)`＝半径 3 膨胀吃抗锯齿边。
  实测：轮廓＝手输矩形面积的 **56.8%（CTA 胶囊）/ 38.2%（箭头钮）**，重绘时少刷 43%/62% 无关背景。
- 批量切图走连通域（`cut-sprites-local` / `badge-contour.py`），缩放靠 40px 标准口径。
- **从整屏设计稿抠件：两道墙**（2026-11-01 实测，`production/qa/menu-small-parts-cut-20261101.md`）：① **`回贴 maxdiff = 0` 必要非充分**——对**任意区域恒成立**，只证「⛔ 未重绘」、**不证抠的是目标件** ⇒ 必配目测 + 内容尺寸（本轮四枚顶栏钮全 PASS 却全是树叶/珠子罐）；② **@2x 分辨率墙**：稿宽 ≈ @1x 基准 ⇒ 抠出的件一律要 **2.0× 上采样**，顶穿 1.36× 判废线 ⇒ 切图器 `FAIL 内容宽达标（未放大）`。
- **为什么不用模型抠**：① 本地 2.1 输出**确为 RGBA 但 alpha 无语义**（`alpha=0` 占 0.00%、`alpha>128` 占 100%）；② SAM2 auto 在扁平 UI 只出**合并单 mask**、点提示 `coordinates_positive` 不可脚本化；③ 只要让模型重绘边界，它就刷一圈更亮的奶油色（接触阴影外环亮度 **+18.4** vs 程序化叠放 **−10.8**）→ **加法贴章一律不走 AI**；④ **云端也不行**，且假透明有**三种形态**：`qwen-image-3.0-pro` 要「背景完全透明」⇒ 回图 `mode=RGB` 并把**透明棋盘格直接画进 RGB**；`wan2.7-image` ⇒ 回图 **`mode=RGBA` 但 `alpha=0` 占 0.00%、min 253**（通道存在但无语义）。⚠ **只查 `Image.mode` 不够**（RGBA 会骗过它）——验收必须查 **alpha 分布**。
- **何时才值得上分割模型**：照片级/渐变背景。此时唯一建议下载的权重＝ **SAM3.1 fp16（<2GB）**，用通用 `CheckpointLoaderSimple` 驱动 `SAM3_Detect`（提示词 `button:4` 可出多个**独立** mask）。GroundingDINO / ControlNet / 超分 / Layered 均判为不下（依据矩阵 §6.1）。
- 两个必踩过的坑：`Image.fromarray()` 返回的图 `readonly=1`，`floodfill` 写入**静默落到副本**（必须 `.convert("L")`）；numpy 索引是 `[y, x]` 与 PIL 的 `(x, y)` 相反。

### 3.1 程序化擦除元素（remove-box-fill，零模型）

平涂 UI 背景带上的矩形元素（如橱窗里的木牌）不走 AI inpaint，直接逐行中位数回填：

```bash
python3 games/beads/design/ai-workflows/remove-box-fill.py <in.png> <out.png> \
  --box x0,y0,x1,y1 [--left lx0,lx1] [--right rx0,rx1]
python3 games/beads/design/ai-workflows/remove-box-fill.py --check   # 内置合成自检，改过算法必跑
```

算法：对擦除域逐行取干净采样带（缺省＝缘外 30..200px）的**中位数色**回填（中位数抗采样带内高光/纹理离群；逐行保纵向渐变），alpha 随行复制；背景横向不均（如有斜向玻璃高光）时给 `--right` 走左右缘中位数插值。⚠ **禁用平移贴补**——会把玻璃高光整块复制进擦除区（橱窗 mock 首版实错）。适用前提：牌框先实测（色相剖面 `r−b` 判据）且背后带横向近均匀；背景有结构（非单调带）时不适用，回到 §2 局部重绘。实证：橱窗高清正本去牌（`final/assets/menu/ui_showcase_frame.png`，复现 maxΔ 0）。

## 4. 出图后必跑判据（能排序的只有这些）

| 判据 | 口径 | 用在哪 |
|---|---|---|
| mask 外 maxdiff | 遮罩外逐通道差最大值，**必须 0** | 局部编辑④；⚠ **回贴 maxdiff=0 必要非充分**（两道墙见 §3） |
| 平涂度 | `\|梯度\| ∈ (2,25)` 中调像素占比，对首页基线比贴近度 | 风格延续②；⚠ 过曝图与**背景被刷平**都能刷出漂亮假指标，**必须配目测** |
| 背景环 std | 四边 4% 环的中位色标准差 | 资产可切性③ |
| 版面正确率 / 语义正确率 | 全屏 UI・无手机壳・无实物道具 n/n；指定文案逐字对 | 原型①、小字裁定 |

- **禁用 md5 当像素判据**：ComfyUI 把 prompt 元数据写进 PNG，改 `filename_prefix` 必改 md5。要比像素用 `ImageChops.difference().getbbox() is None`。
- **已作废**（换 seed 后排序洗牌，不得用于选型）：像素漂移均值、色板 Lab 距离、bbox 占比/画布利用率。
- 同 seed 重跑只验证**流水线确定性**，测不出抽样运气 → 反漂移复测**必须换 seed**。

## 5. 硬禁忌（均已实测确诊，勿重走）

本地 i2i 做单元素资产（构图污染，bbox 77%）｜本地 i2i 做固定风格（锚不动版式）｜整图 `denoise=0.85` 当局部编辑（只会贴字）｜SDXL 写中文（必乱）｜矩形/椭圆 mask 做贴章（背景被一起重绘出白边接缝）｜**本地 8 步档做 t2i**（欠采样，高光 >250 占比 73–80%；8 步只在有底图约束的 inpaint/i2i 合法）｜小字：整屏多标签一律运行时程序化绘制（2.1 系出伪汉字、3.0 写拉丁、wan 留空），**单元素短文案可烧进图**（本地 25 步 4/4 全对；云 **wan2.7-image 3/3**，招牌「拼豆小铺」×2 seed + CTA「开始游戏」，8 汉字逐字无错、**12s**，代价＝改文案要重出）。

## 6. 交付纪律

1. 每轮报数：**本地 N 张 / 云 M 次调用、出图 K 张（其中浪费 W 次）几元**（云最差价已由用户指示封顶 0.25 元/张）；
   **Token Plan 生图每一批追加一行到 `production/qa/token-plan-usage-ledger.md`**（调用 / 出图 / 留档 三口径分列，
   与按量通道**分开报**，⛔ 不混加；对照价按模型逐行取，⛔ 不互套）。
2. 判据证据**不得只存 `temp/`**（`temp/` 被 gitignore，本仓已因此丢过整个对比图目录）→ 需长期复核的产物落 `production/qa/**` 或至少在文档写死可复现配方（脚本 + workflow + seed + 尺寸参数）。
   ⚠ 入库的 `webp` 有损，⛔ 不能拿来复算像素判据。
3. **不擅自 `git commit`**；需要新权重先给清单（体积/放置目录/解锁能力/验收命令）让用户拍板。
4. 本地队列是单卡：一轮 20–30 张 ≈ 10–75min，批量迭代走本地，"版面/文案语义必须正确"的定稿张走云。
5. **归档资源必须有生成史（用户 2026-11-01 令，统一口径正本 = `production/qa/asset-provenance.md`）**：
   ① 每批出图在该批目录（`design/art/proposals/<批>/`）落一份 `generation-record.txt`（基准图 → 逐步模型/通道/mask/seed/steps/denoise → 产出路径 → 合成脚本）；
   ② 图入 `final/` 的**同一批内**，产出脚本提副本入 `ai-workflows/`、原图提副本入 `proposals/<批>/`（指不到原图就写复现配方 + 标 ⚠ 不可得，⛔ 留空）；
   ③ 入库件在 provenance 占一行。事后考古已三次把来源挖丢（`lock-s88.png` / 三张背板母版 / 517 整版稿）。
