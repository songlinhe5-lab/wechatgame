# Tasks: beads-table-mat-phase1-abc-comparison (`WXG-T-1465` 规划稿)

- **关联规格**：`production/specs/beads-table-mat-phase1-abc-comparison/spec.md`
- **设计图档**：`games/beads/design/art/proposals/table-mat-20261228/p1-light-{cool-violet,sakura-linen,celadon-cloth}-3options.jpg`
- **状态**：`Stage 2 + Stage 3 落码与验证已完成 · 待 Cocos 打开自动签发 .meta 后进入 Stage 4 真机比选`

---

## Stage 1 · 美术资产生产与进包（A/B/C 共 9 套）
- [x] **T1.1** 生成并裁切 3 款主题无缝平铺底纹贴图（`128×128` 无缝 PNG：绒纸 `0.39 KB` / 细密亚麻 `1.92 KB` / 素布 `1.35 KB`，合计 `3.7 KB`）。
- [x] **T1.2** 按 3 份落档概念稿生产 9 套透明底水彩边角贴花（每套对角 2 张 `256×256` RGBA PNG，共 18 张，实测合计 `242.2 KB`；最终 3 套保留版约 `80 KB`），并完成合成质检总览图校验。
- [ ] **T1.3** 21 张贴图已放入 `games/beads/cocos/assets/resources/textures/table-mats/{tiles,corners}/`，待打开 Cocos Creator 编辑器自动签发 `.meta`（⛔ 严禁手改 `.meta`），并核对主包体量仍 `< 4096 KB`。

## Stage 2 · 渲染通道与设置切换底座
- [x] **T2.1** 扩展框架 `BlitCommand` / `BlitOptions` / `RenderModelBuilder.blit` 增加可选 `back?: boolean`，并在 Canvas2D（Harness）与 Cocos 渲染宿主实现 `back: true` 底层贴图通道（严格置于珠面层之下）。
- [x] **T2.2** 新增 `games/beads/src/config/skins/mat-variants.ts`：定义 `TableMatVariant = 'a' | 'b' | 'c'` 及 9 套方案的贴图键名、透明度和中文显示名。
- [x] **T2.3** 在 `save-schema.ts`、`game-settings.ts`、`pause-panel.ts`、`settings-content.ts`、`settings-content-text.ts` 接入 `matVariant` 字段与 `'cycle-mat-variant'` 设置行（置于 `'cycle-cat-style'` 之后，确保初始视窗金样零漂移）。

## Stage 3 · 一期两层无框台面垫落码与双端同步
- [x] **T3.1** 改造 `games/beads/src/view/table-mat-surface.ts`：
  - `warm-paper` 保持纯色零装饰；
  - 3 款付费垫移除旧矢量边框线，改为按 `matVariant` 绘制「第一层无缝纹理通铺（铺满真实可视视口）+ 第二层对角透明贴花（锚定真实视口外角 + 多屏尺寸与盘面防侵入守卫）」（全部 `back: true`，无图环境安全降级）。
- [x] **T3.2** 在 `play-page.ts`、`poster-view.ts`、`skins-content/theme-cards.ts` 透传当前 `matVariant` 与真实可视视口边界，实现局内/商店/双端海报三面同步切换与多屏适配。
- [x] **T3.3** 运行 `pnpm run framework:sync` 同步 Cocos 镜像，补充 `games/beads/tests/table-mat-abc-variants.test.ts`（含 `16:9` / `19.5:9` / `4:3` 三种视口比例断言），跑通全套自动化门禁。

## Stage 4 · 真机 A/B/C 对比与定稿收尾
- [ ] **T4.1 `[R]`** 真机 / 微信开发者工具在标准屏（16:9）、全面长屏（19.5:9/20:9）与宽屏/平板（4:3）三种模拟器/真机下依次切换 3 主题 × A/B/C 共 9 套效果，确认无接缝、无裁切、无遮挡盘面、HUD 改色协调。
- [ ] **T4.2** 用户敲定每款最终保留的 1 套方案后，另立收尾小单删除落选 6 套贴花资源与设置页临时 A/B/C 开关，回收约 `150 KB` 包体。
