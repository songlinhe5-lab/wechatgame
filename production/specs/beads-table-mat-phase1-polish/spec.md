# Spec: beads-table-mat-phase1-polish (`WXG-T-1464`)

- **Task ID**：`WXG-T-1464`
- **Base Commit**：`05c846629`
- **域别**：轻量单域（`games/beads` 表现层收口，零玩法/数值/存档/引擎框架改动）
- **设计依据**：
  - `games/beads/design/proposals/2026-12-27-table-mat-upgrade-design.md`（v1.1 §2.2.2、§2.3）
  - `production/plans/2026-12-27-beads-ui-quality-upgrade-plan.md`（v2.0 §1.2、§3 Phase 3）

## 1. 背景与目标
`WXG-T-1463` 已完成台面垫一期 4 款（`warm-paper` / `cool-violet` / `sakura-linen` / `celadon-cloth`）的局内接线修复与装扮馆预览三面同源。对照 2026-12-27 最新设计稿，仍存在 3 处可立即落地的 P0+P1 视觉质感缺口：
1. **P0-A 局内边缘装饰辨识度与布艺细节不足**：3 款付费垫外缘装饰线采用极淡 `slotDashed`/`slotBorder` 叠 0.20–0.24 透明度，在浅底上层次偏弱；`sakura-linen` 尚未补回设计稿 §2.2.2 规定的亚麻虚线压边，且角落小樱花半径 `3.2px` 在 750 宽画布上偏小。
2. **P0-B 装扮馆预览样本同步提质**：`drawTableMatPreviewSwatch` 同步使用主题 `uiTint.woodFrameTint` 装饰色源与 `sakura-linen` 虚线压边，保持与局内/海报三面同源并继续严守 S6（零 `clip`/`unclip`/`blit`）与 K-186（缩放命令数一致）。
3. **P1 海报画框外衬联动 + 主题色双线方印**：`drawTableMatPosterStamp` 升级为工坊双线方印且边框/文字改取 `skin.uiTint.woodFrameTint`（冷紫 / 樱红 / 青瓷各有专属印泥色）；`poster-view.ts` 在 5:4 分享卡与竖版预览弹窗两处画框外衬中同步响应 `matSkin.tokens.panel`（`warm-paper` 保持原样零漂移）。

> **范围说明**：`128×128` 灰度位图微肌理贴图因需 `BlitCommand` 扩展 `back` 通道及 Cocos 编辑器签发 `.meta`（L1 禁手改 `.meta`），本单不强行引入位图资源，改以纯矢量确定性布艺细节补足触感；若后续仍需叠加位图噪声贴图，另立独立小单推进。

## 2. 精确改造清单（白名单）
1. `games/beads/src/view/table-mat-surface.ts`（+ Cocos 镜像，≤ 480L）：
   - 新增零分配 `drawDashedRect` 原语（固定步长短线段，支持 `back: true`）；
   - `drawTableMatSurface`：
     - `studio-grid`：四角 L 型准星与左右细刻度色源改为 `withAlpha(skin.uiTint.woodFrameTint, 0.22)`；
     - `sakura-linen`：外缘装饰内框升级为 `drawDashedRect` 亚麻虚线车缝边，角落小樱花 `petalR` 从 `3.2 * s` 放大至 `5.8 * s`（仍严守外缘 ≤ 10% 安全区，绝不侵入 `PUZZLE_BAND`），色源取 `withAlpha(skin.uiTint.woodFrameTint, 0.20)` 与 `withAlpha(skin.uiTint.woodWellTint, 0.22)`；
     - `celadon-weave`：四角中式直角回纹色源改为 `withAlpha(skin.uiTint.woodFrameTint, 0.24)`，线宽略提至 `Math.max(0.9, 1.5 * s)`；
     - `warm-paper`（`pattern === 'none'`）：`fillBase !== true` 时严格保持零图元（金样零漂移）。
   - `drawTableMatPosterStamp`：
     - 升级为双线工坊方印（外框 + 内缩 `2.5px` 细框），底色 `withAlpha(skin.tokens.panel, 0.92)`，边框与 4 字印文均取 `skin.uiTint.woodFrameTint`（边框 `alpha 0.78`，内框 `alpha 0.36`，字色 `alpha 0.94`）。
   - `drawTableMatPreviewSwatch`：
     - 同步使用 `skin.uiTint.woodFrameTint` 绘制 `studio-grid` 准星、`sakura-linen` 虚线内框与小樱花、`celadon-weave` 回纹；严守零 `clip`/`unclip`/`blit` 与 K-186 固定循环次数。
2. `games/beads/src/view/poster-view.ts`（+ Cocos 镜像，行数只减不增 ≤ 680L）：
   - `buildPosterRenderModel`（L193）与 `drawPosterPreviewPage`（L435）画框外衬底色：`matSkin && matSkin.pattern !== 'none' ? matSkin.tokens.panel : WOOD_CONTROL_INK.linenBg`（默认暖纸逐字节零漂移）。
3. `games/beads/tests/table-mat-phase1-closeout.test.ts`（≤ 400L）：
   - 同步断言升级后的主题色源、`sakura-linen` 虚线车缝边（线段数量 > 0）、双线主题方印及 `poster-view.ts` 外衬主题联动，同时保留 S1–S5 全部不变量。

## 3. 红线与验收标准
- **零裸 hex / 零 `Math.random()` / 零 `import 'cc'` / 零 `.meta` 手改 / 零热路径分配**。
- **默认暖纸零漂移**：`warm-paper` 在 `drawPlayPage`、`buildPosterRenderModel`、`drawPosterPreviewPage` 输出与改前逐字节一致。
- **S6 与 K-186**：`allKnownSkins()` 全量 7 款在 `drawTableMatTrayRaw` 中零 `clip`/`unclip`/`blit`，且 `scale = 0.5 / 1` 命令数一致。
- **工作树隔离（K-045 / K-243）**：严禁触碰、暂存或还原仓内 16 份无关既有脏文件。
