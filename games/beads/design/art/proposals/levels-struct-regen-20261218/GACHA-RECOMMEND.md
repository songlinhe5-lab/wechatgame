# Stage D 三槽抽卡 · 推荐意见

## 已裁定（2026-12-18）

- **正本**：`memory/MEMORY.md` →「拼豆 Stage D Figma 三槽抽卡模型锁定」
- **执行**：`generate_image` + **`gpt-image-2.5-flare`**（MCP 内便宜档；对齐网页 GPT Image 2.6 Flare）
- **⛔** 同批勿混 `gpt-image-2.5-sunburst` / 矢量槽

## 模型说明（网页 vs MCP vs PAT，2026-12-18 实测）

| 网页端下拉（你截图） | MCP 可执行路径 | 说明 |
|---|---|---|
| **GPT Image 2.6 Flare** | ① `weave_run_model` id `96f53e1c-465d-44d6-90fd-38bcb9fada66`（~2 Weave credits/张）<br>② **无** `generate_image` 的 `gpt-image-2.6-flare` 枚举 | ① 本环境实测：**「GPT Image auto quality is only available on paid plans」**（与网页能选 2.6 可并存：UI 走 Figma AI 积分，Weave 走另套计划门）<br>② MCP `generate_image` 的 `model` **硬枚举只有 2.5**，传 `2.6` 会直接校验失败 |
| **GPT Image 2.6 Sunburst** | 同上用 Weave 搜到的 **GPT Image 2.6** 族（非 Sunburst 独立 id 暴露） | 网页「高质量」档；MCP **无** `gpt-image-2.6-sunburst`；`generate_image` 仅有 **`gpt-image-2.5-sunburst`** |
| **Gemini Nano Banana 3** | `weave_run_model` id `a7ef3e0f-1d9f-413f-b814-314d295b5fbd`（**~7 Weave credits/张**，报价需 `acknowledgedCost`） | **不在** `generate_image` 四项枚举内 |
| （仓内珠面批量先例） | `generate_image` + **`gpt-image-2.5-flare`** 或 **`gpt-image-2.5-sunburst`** | 自动进 `PBIK3Rbf…` 画布、返回 nodeId + 7 天下载 URL；`production/qa/token-plan-usage-ledger.md` 上百关记录 |
| **`FIGMA_API_KEY`（`.env.local`）** | `wxgame-figma` REST：`me`/`tree`/`node`/`img` | **只读/导出**，**不能**选模型生图 |

**为何两边不一致**：Figma **产品 UI** 已上架 2.6 / Nano Banana 3；**官方 MCP 插件**的 `generate_image` OpenAPI **尚未扩枚举**（仍 2.5 + Gemini 3.1）；更新的 2.6 / Banana 系列走 **Weave 直连模型**（积分体系、计划门与画布写入流程都与 `generate_image` 不同）。`.env.local` 的 PAT **不参与** AI 生图路由。

**试跑基准**：L00001 已用 **`gpt-image-2.5-flare`**（节点 `887:71–887:73`）；续抽同模型，在 `821:71` 排版后 **确认前不下载**。

## 抽卡规则（按你的指令落地）

| 分组 | 关数 | 槽位 | 待生成 Flare 张数 |
|---|---:|---|---:|
| **已生成 10 关**（D1+D2 定稿） | 10 | **A** = 现有 `candidates/*-v*.png`（矢量管线）<br>**B/C** = 新开 Flare | **20** |
| **未生成 15 关**（D3–D5） | 15 | **A/B/C** 全开 Flare | **45** |
| **合计** | 25 | 每关 3 张可选 | **65** |

生图后统一：`figma-to-bead.py` → `stage-d-assert.mjs`（A1–A4）→ `pattern-legibility`；再出 **抽卡预审页**（三列对照 + 断言读数），你点选后再替换 `D*-lock.json`。

## 对已完成的 10 关 — 我的推荐（默认真源）

> 这 10 关矢量候选 **已全部 A1–A4 PASS + legibility OK**（见 `D1-lock.json` / `D2-lock.json`）。Flare 用于 **目视对比与备选**，不是必须推翻。

| uid | 名称 | 推荐默认槽 | 理由 |
|---|---|---|---|
| L00001 | 爱心 | **保持 A（v1 矢量）** | Flare 新图仅当 B/C 量化后 share/独豆更优再换 |
| L00002 | 小花 | **保持 A** | adj≈94%，已是 D1 最稳 |
| L00004 | 太阳帽 | **保持 A** | 首轮即过四断言 |
| L00022 | 棕熊 | **保持 A（v2 矢量）** | v1 已弃，现 v2 稳 |
| L00024 | 兔子 | **保持 A（v2 矢量）** | 同左 |
| L00035 | 海龟 | **保持 A（v2）** | 9 色 / N≈560，重出成本高 |
| L00042 | 孔雀 | **保持 A** | 专治非全错（原 share 0.68），现 maxShare 已压线内 |
| L00051 | 蜻蜓 | **保持 A** | 四断言全过 |
| L00058 | 甜甜圈 | **保持 A（v2）** | v1 已败 A4 |
| L00064 | 曲奇 | **保持 A（v3）** | v1/v2 已证伪，**除非** Flare 三张均能 C9 且 N≈499 |

**抽卡策略**：10 关的 B/C 用同一套 §3.2 Prompt + `prompts/L00xxx.md` 色板，变体句仅改构图（与 Stage A `v1/v2/v3` 写法一致）。15 关未生成关同理，三变体一行排列进 Figma `821:71` 子区。

## 费用粗算（2.5-flare / 按历史 ~1 次 1 图 1 调用）

- **65 次** `generate_image` ≈ **65 Figma AI 积分档**（以你账号当月套餐为准；矢量 `generate_vector_illustration` 已另计）

## 请你确认后我才批量调用

见对话内表单：**模型回退**、**是否按 65 张一次跑完**、**10 关默认槽是否采纳上表**。