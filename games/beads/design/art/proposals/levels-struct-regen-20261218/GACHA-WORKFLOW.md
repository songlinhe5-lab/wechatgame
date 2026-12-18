# Stage D Flare 三槽抽卡 · 工作流（Figma 先行）

## 原则

1. **生图** → Figma 文件 `PBIK3RbfGlfzFsAnd97ZsP`，页面 **`821:71` AI拼豆图库**（MCP `generate_image`，**`model=gpt-image-2.5-flare` 锁定**，见 `memory/MEMORY.md`「拼豆 Stage D Figma 抽卡模型」；⛔ 勿用 sunburst/矢量混跑同批抽卡）。
2. **排版** → 每关 **一行 3 张**（A/B/C），行距 1100px、列距 1100px；行首加 `L00xxx · 主题` 文本标签。
3. **⛔ 确认前不下载** → 不在仓内存 `gacha/raw/*.png`（除历史误下的 L00001 三张可删或忽略）；量化等后续流程在你 **Figma 目视拍板** 后，按选定 `nodeId` 用 `get_screenshot` / REST `img` 再下载。
4. **拍板后** → 填 `gacha-selection.json`（`chosenSlot` + `nodeId`）→ `node gacha-run-pipeline.mjs`（REST 导出至 `gacha/exported/` → `figma-to-bead.py` → `enrich-stats.mjs` → `stage-d-assert.mjs`）→ 替换 `D*-lock.json`。

## 布局参数（Stage D 区）

机械参数见 **`gacha-layout.json`**（标题 `891:72` @ y=126040；首行 frame y=126080；**行距 1120**；列 x=5792/6936/8080；标签 x=5372、frame.y+460）。

| 参数 | 值 |
|---|---|
| 槽位顺序 | 列1=A，列2=B，列3=C |
| 续跑 session | 复用 `gacha-progress.json` 的 `sessionId`，或新建 `create_session` 后写回 |

## 进度台账

- `gacha-prompts.json` — 75 jobs
- `gacha-progress.json` — `figmaNodeId` / `status: figma_only|downloaded|quantized`
- `gacha-selection.json` — 用户拍板后每关 `slot` + `nodeId`