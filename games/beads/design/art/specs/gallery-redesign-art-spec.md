# 拼豆展厅对话框重设计 · 美术与拆件切图规格（`WXG-T-1442` · 版式 D Sunburst 终稿）

> 定型版式：**版式 D · 现役木牌原生风**（沿用平顶直边、四角圆木铆钉、横条钉牌标题、`ui_dialog_bg_tall` 轮廓）
> Figma 文件：`PBIK3RbfGlfzFsAnd97ZsP` · 专题页：`展厅重设计抽卡 · 3版×4页 (Flare)`（pageId `990:71`）
> Sunburst 终稿节点：`DS_G01` (`992:72`) · `DS_G02` (`992:73`) · `DS_G03` (`992:74`) · `DS_G04` (`992:75`)
> 留档路径：`games/beads/design/art/proposals/gallery-redesign-20261226/sunburst/`

## 1. 已复用既有资产清单（Batch 1 已落地 · 0 KB 增量）

| 用途 | 纹理键 | 现状 |
|---|---|---|
| 弹窗外木牌壳 | `LEVEL_DETAIL_TEXTURES.dialogBg` (`ui_dialog_bg_tall`) | **已接线** |
| 作品墙大木托盘 | `LEVEL_SELECT_TEXTURES.tray` (`ui_level_select_tray`) | **已接线**（Batch 1 9-slice） |
| 实心/空心立体星 | `LEVEL_SELECT_TEXTURES.starFilled` / `starEmpty` | **已接线**（Batch 1） |
| 图形锁图标 | `MENU_TEXTURES.lock` (`ui_level_select_lock` / 拼豆锁) | **已接线**（Batch 1，印章册 & 2×2 皮肤钮） |
| 猫爪火漆章 | `DIALOG_CONTENT_TEXTURES.memorialSeal` (`ui_memorial_seal`) | **已接线** |
| 未拥有材质胶囊 | `MENU_TEXTURES.lockedCapsule9s` | **已接线** |

## 2. Sunburst 终稿拆件与新增切图清单（Batch 2 推荐）

> 遵循 **尽量减少矢量图、同时控制包体 ≤70KB 增量** 原则；全部新增切图均须导出 `@2x` RGBA PNG 并由 Cocos Creator 编辑器自动签发 `.meta`（L1 铁律：⛔ 禁手写 `.meta`）。

| # | 切片文件名（`@2x`） | 源归属 | 目标像素 (`@2x`) | 9-slice cap | 预计体积 | 对应渲染位 |
|---|---|---|---|---|---|---|
| 1 | `ui_gallery_frame_card@2x.png` | `DS_G01` 已藏画框 | `316×360` | `(32, 32)` | `~20 KB` | G01 已收藏双层橡木框（含亚麻内衬）& G03 大装裱框 |
| 2 | `ui_gallery_slot_empty@2x.png` | `DS_G01` 未藏凹槽 | `316×360` | `(28, 28)` | `~10 KB` | G01 未收藏暗胡桃木虚线凹槽 |
| 3 | `ui_stamp_card_unlocked_9s@2x.png` | `DS_G02` 已解锁印章卡 | `256×160` | `(28, 28)` | `~14 KB` | G02 暖橡木横纹+四角铜钉卡底 |
| 4 | `ui_stamp_card_locked_9s@2x.png` | `DS_G02` 未解锁印章卡 | `256×160` | `(28, 28)` | `~10 KB` | G02 烟熏胡桃木横纹+铜钉卡底 |
| 5 | `ui_stamp_seal_unlocked@2x.png` | `DS_G02` 红金火漆章 | `124×124` | 无 | `~12 KB` | G02 已解锁印章立体红金火漆章（底图，可复用或叠符号） |

- **Batch 2 预估总增量**：**`~66 KB`**（pal-256 量化后通常可压至 `~42–55 KB`，远低于 120 KB 内部预算）。
- **G04 分享海报**：运行期由 Canvas2D / `RenderModelBuilder` 合成（动态绘制真实关卡豆画、实际用豆色板统计、首通时间与小程序码），背景复用 `ui_dialog_bg_tall` + `ui_level_select_tray` + `ui_memorial_seal` + 程序化洞洞板圆点纹理，**0 KB 新增主包体积**。

## 3. 双宿主接线与降级约定

- **正本目录**：`games/beads/design/art/final/assets/gallery/`
- **投放目录**：`games/beads/cocos/assets/textures/gallery/`（需编辑器生成 `.meta`）
- **注册点**：`beads-blit-carrier.ts`（Cocos）+ `dev/harness/main.ts`（Harness）双端齐平（过 `check:texture-parity`）
- **降级腿**：每枚新增位图经 `menuBitmapReady(...)` 门控并保留现有轻量化程序化回退腿，确保纯 Node 无图单测全绿。
