# 《千面拼豆》UI 清晰化、核心元素统一与程序化补全规划（v2.0）

> 日期：2026-12-27  
> 适用项目：`games/beads`（`@wxgame/beads` · Cocos Creator 3.8 + TypeScript 微信小游戏）  
> 核心原则：**不改风格**，以**现有主界面 UI 为唯一视觉参考基准**，围绕「清晰化提质」「核心元素风格统一」「按现有风格补全程序化 UI」「纹理体积严控」四条主线分期落地。

---

## 1. 现状诊断与边界锁定

全量盘点 `games/beads/cocos/assets/`（117 张图片，总计 **2.02 MB**）及 `games/beads/src/view/`（55 个渲染脚本）后，确认以下核心约束与待解问题：

### 1.1 视觉基准锁定（不改风格）
- **参考标杆**：保持现有**暖木作坊 / 焦糖实木雕刻风**不变，直接以当前主界面（`ui_menu_backdrop_expanded.jpg`、`ui_menu_signboard.png`、`ui_menu_cta.png`）以及高质实木件（`ui_hud_timer_wood.png`、`ui_poster_bg_pegboard.png`、`ui_gallery_frame_card.png`）作为全游唯一统一标准。
- **不做跨风格改版**：不改主界面墙面色调、不改主按钮配色体系、不改弹窗深暖木板语言，所有改动均在**保留既有辨识度与布局锚点**的前提下提升清晰度、修掉瑕疵并拉齐风格一致性。

### 1.2 四类核心问题清单
1. **主界面参考图清晰度不足与瑕疵**：
   - `mainres/ui_menu_backdrop_expanded.jpg`（1050×1750 / 188.4 KB）：整体木纹与细节偏软偏糊，右墙像素挂画存在 AI 糊块，前景右下虚化边缘偏脏。
   - `mainres/ui_menu_cta.png`（378×179 / 12.7 KB）：分辨率偏低（不足设计宽 @2x），高屏缩放发虚，且左上角边缘存在**白边抠图侵蚀缺口**。
   - `mainres/ui_menu_arc_ring.png`（518×518 / 53.5 KB）：外缘残留明显**荧光绿幕抠图脏边**，内角有白底碎屑。
   - `mainres/ui_btn_circle_normal.png`（160×160 / 6.9 KB）：边缘锯齿明显，写实木纹偏噪，与主界面手绘木感不协调。
   - `mainres/ui_menu_seal.png`（90×90 / 5.6 KB）：尺寸过小，放大后模糊。
2. **核心 UI 控件风格不统一（扁平脚本风混入实木风）**：
   - **按钮不统一**：`ui_btn_confirm_9s`、`ui_btn_cancel_9s` 为扁平渐变 + 4px 死黑描边；`ui_btn_clear_next_9s` 偏塑料金属高光；而 `ui_menu_cta` 与 `ui_hud_timer_wood` 是细腻手绘木纹。
   - **容器与托盘不统一**：`ui_tray_outer_9s`、`ui_powerup_card_9s`、`ui_content_box_9s`（520×520 仅 1.2 KB 纯色块）完全没有木纹肌理，与精绘的 `ui_hud_timer_wood` 同屏割裂感强。
   - **对话框体积虚高且三档重复**：`ui_dialog_bg_short`（137.6 KB）、`ui_dialog_bg_tall`（122.6 KB）、`ui_dialog_bg_short_compact`（91.3 KB）合计占 **351.5 KB**，均非 9-slice 复用，挤压了其它高清纹理的包体预算；`ui_detail_showcase.png`（938×1276）存在量化色带断层与顶边裁剪脏痕。
3. **程序化 UI 缺失材质与细节（半成品感）**：
   - `wood-controls.ts`：页签、内容框回退腿与 `drawSmoothVerticalGradient`（12 段横条拼渐变）呈现硬边纯色感。
   - `play-page/draw-tray.ts`：非经典主题托盘（`!theme.isClassic`）退化为纯色圆角矩形；预览行用 4 条横带硬拼渐变罩。
   - `play-page/draw-hud.ts`：`drawHollowOutlinedText` 用四向偏移叠字模拟描边导致毛边；寻珠指路胶囊、道具库存角标与 `Lv2/Lv3` 徽标为纯色硬块。
   - `table-mat-surface.ts`：台面垫纯靠几何直线/圆点绘制，缺少真实材质微肌理。
   - `meta-menu.ts` / `gallery-view.ts` / `signin-content.ts` / `poster-view.ts`：存在硬边矩形叠层暗角（`drawShowcaseMount`）、七圆拼灰花（`drawComingSoonMark`）及零散纯色胶囊。

---

## 2. 资产清晰化与体积控制预算表

所有纹理严守微信小游戏 **4 MB 主包上限**，通过「整图弹窗转 9-slice + 精准尺寸/压缩」实现**高清化但总包体不增反降**（目标总图片体积 **≤ 1.85 MB**，较现网 2.02 MB 净省 ≥ 150 KB）：

| 资产 / 模块 | 现状（尺寸 / 体积） | 优化动作（保持现有风格） | 目标尺寸 / 体积上限 |
|---|---|---|---|
| `mainres/ui_menu_backdrop_expanded.jpg` | 1050×1750 / 188.4 KB | **原图基准高清重绘/锐化**：保留原构图、暖木色调、橱窗/铭牌锚点（`MENU_V2_BG_EXPAND=208` 零偏移），修复右墙糊画与右下脏糊区 | 1050×1750 / **≤ 190 KB**（高质量 MozJPEG/WebP） |
| `mainres/ui_menu_signboard.png` | 549×361 / 36.1 KB | 保持原造型与绳高（`boardOff=118`），提升木纹与文字边缘锐度 | 824×542 (@1.5x) / **≤ 45 KB** |
| `mainres/ui_menu_cta.png` | 378×179 / 12.7 KB | 保持原圆润实木“开始”按钮造型，提清至 @2x，彻底修掉左上角白边缺口 | 756×358 (@2x) / **≤ 28 KB** |
| `mainres/ui_menu_arc_ring.png` | 518×518 / 53.5 KB | 彻底清除荧光绿幕脏边与内角白屑，清晰化并微调色温贴合暖木橱窗 | 518×518 / **≤ 40 KB** |
| `mainres/ui_btn_circle_normal.png` | 160×160 / 6.9 KB | 保持暖木圆钮基调，去锯齿黑边，木纹改为与主界面一致的细腻手绘木纹 | 160×160 / **≤ 8 KB** |
| `mainres/ui_menu_seal.png` | 90×90 / 5.6 KB | 保持原印章风格高清化 | 180×180 (@2x) / **≤ 12 KB** |
| **对话框底板 3 件套**（`dialog_bg_short` / `tall` / `short_compact`） | 3 张整图合计 **351.5 KB** | 保持现有实木板 + 顶部独立木铭牌样式，重构为 **1 套高清 9-slice 实木底板 + 独立标题木牌贴图**（接入 `dialog-shell.ts`） | 9-slice 256² + 标题牌 / **合计 ≤ 65 KB（净省 ~285 KB）** |
| **统一实木按钮 9-slice 族**（`btn_confirm_9s` / `cancel_9s` / `clear_next_9s` / `clear_menu_9s`） | 4 张合计 49.7 KB（画风分裂） | 全部统一为与主界面/计时器同源的细腻手绘木纹 + 柔和倒角（去 4px 硬黑边与塑料高光） | 保持原 9-slice 端帽 / **合计 ≤ 50 KB** |
| **对局木框与内容框 9-slice 族**（`tray_outer_9s` / `tray_inner_9s` / `powerup_card_9s` / `content_box_9s`） | 4 张合计 16.8 KB（纯扁平脚本风） | 全部升级为细腻实木纹 + 立体铜钉 + 柔和内凹槽质感（对齐 `ui_hud_timer_wood`） | 256²~320² / **合计 ≤ 45 KB** |
| `detail/ui_detail_showcase.png` | 938×1276 / 57.8 KB | 消除色带断层与顶边裁剪脏痕，清晰化木纹与玻璃高光 | 750×1020 / **≤ 65 KB** |
| 台面垫轻量无缝微肌理（新增） | 无（纯程序化线条） | 新增 1~2 张灰度无缝平铺肌理（纸纹/细亚麻），供 `table-mat-surface.ts` 轻量叠加 | 128×128 / **合计 ≤ 12 KB** |

---

## 3. 分期落地计划

### Phase 1（P0）：主界面 UI 清晰化与瑕疵修复（零锚点漂移）
1. **主界面背景大图清晰化**：基于现有 `ui_menu_backdrop_expanded.jpg` 原图做高清修复与去糊（严格锁定橱窗、顶楣、底铭牌像素坐标，确保 `menu-showcase.ts` 的 `MENU_V2_BG_EXPAND`、`clipBox`、`barBox`、`plateCx` 零漂移）。
2. **主界面核心门面元件清晰化与去瑕疵**：
   - 修复并高清化 `ui_menu_cta.png`（去左上白边、提至 @2x）、`ui_menu_signboard.png`、`ui_menu_seal.png`；
   - 清理 `ui_menu_arc_ring.png` 荧光绿幕脏边与内角残渣；
   - 重绘去锯齿的 `ui_btn_circle_normal.png`，同步将 6 枚顶栏图标微调厚度与暖木阴影，提升精致度。
3. **补全主界面程序化细节**：优化 `meta-menu.ts` 中的 `drawShowcaseMount`（消除硬边矩形叠层暗角）与 `drawComingSoonMark`（替换生硬七圆灰花）。

### Phase 2（P1）：核心元素统一（按钮、标题面板、对话框、托盘与道具卡）
1. **统一实木按钮族**：按同一套细腻暖木纹与倒角规范重出 `ui_btn_confirm_9s`、`ui_btn_cancel_9s`、`ui_btn_clear_next_9s`、`ui_btn_clear_menu_9s`，保持 `WOOD_BTN_NINE_SLICE = nineSliceFx(48, 36)` 端帽兼容。
2. **统一对话框与标题面板**：
   - 保留现有深暖木板 + 顶部独立铆钉木牌的外观语言，在 `dialog-shell.ts` 与 `config/tuning/dialog.ts` 将 `tall / medium / short` 三档统一切换至**高清 9-slice 实木底板 + 独立标题木牌**，释放约 **285 KB** 包体；
   - 同步收口 `drawDialogSubtitlePill` 副标题胶囊样式，使其与主界面木牌胶囊质感完全统一。
3. **统一对局容器 9-slice**：升级 `ui_tray_outer_9s`、`ui_tray_inner_9s`、`ui_powerup_card_9s`、`ui_content_box_9s` 为细腻手绘实木质感。

### Phase 3（P2）：按现有风格补全程序化 UI 与次级页面收口
1. **对局 HUD 与托盘程序化补全**：
   - `play-page/draw-tray.ts`：非经典主题托盘框改为复用灰度实木 9-slice 染色，去掉纯色塑料圆角框回退；预览行遮罩平滑化；
   - `play-page/draw-hud.ts`：优化 `drawHollowOutlinedText` 观感，按现有暖木风格统一寻珠指路胶囊、道具库存角标与 `Lv2/Lv3` 徽标；
   - `table-mat-surface.ts`：叠加轻量无缝微肌理（128×128），保留原有各台面垫配色与几何纹样，只提升材质触感。
2. **次级页面统一收口**：
   - 修复 `ui_detail_showcase.png` 色带与顶边脏痕；
   - 将 `wood-controls.ts`、`gallery-view.ts`、`signin-content.ts`、`poster-view.ts` 中残留的纯色硬边几何块与 12 段渐变回退统一收口到新版实木 9-slice 原语。

---

## 4. 回归与验收门禁
- **风格一致性**：全屏及弹窗对照现有主界面截图并排目检，确保色温、木纹笔触、倒角高光、铜钉细节完全一致。
- **清晰度与瑕疵扫描**：自动化检测全量替换 PNG/JPG，确认零绿边、零白边侵蚀、零低 bit 色带断层。
- **包体与性能**：总图片体积 ≤ 1.85 MB；热路径零新增临时对象分配；`pnpm run test` / `check:tasks` 全绿，真机/模拟器 DrawCall 不劣化。
