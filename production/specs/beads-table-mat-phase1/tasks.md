# WXG-T-1453 · 台面垫一期可感升级与海报双端差异化（执行任务清单）

> **跨 IDE 执行提示词（可直接复制发给 Trae / Qoder / Cursor / CodeBuddy）**：
> ```text
> 请按 `my-skills/wxgame-handoff-exec/SKILL.md` 执行任务 `WXG-T-1453`（`beads-table-mat-phase1`）。
> 唯一施工契约：`production/specs/beads-table-mat-phase1/spec.md`、`tasks.md`、`checklist.md`。
> 严格遵守 §4 硬白名单与并发脏文件隔离（K-045/K-243，严禁触碰 `skins-geometry.ts`、`skins-dual-tab.test.ts` 等并发 WIP 文件）。
> 完成后提交全部定向测试、静态检查、`framework:sync:check` 与 `git diff --stat` 实证。
> ```

---

## 拓扑执行清单（严格按序施工）

### T1 · 扩展 `BeadsSkin` 纯表现字段并收敛一期 4 款活跃注册池
- **目标文件**：
  - `games/beads/src/config/skins/registry.ts`
  - `games/beads/src/config/skins/warm-paper.ts`
  - `games/beads/src/config/skins/cool-violet.ts`
- **具体改动**：
  1. 在 `BeadsSkin` 接口新增 `readonly tagline: string;` 与 `readonly posterStamp: string;`（禁预留任何二期加成字段）。
  2. 为 `warm-paper`、`cool-violet`、`sakura-linen`、`celadon-cloth` 及二期预留 3 款（`walnut-light` / `winter-fleece` / `gingham-linen`）补齐 `spec.md §3.1` 指定的 `tagline` 与 `posterStamp`。
  3. `REGISTRY` 收敛为 4 款：`Object.freeze([WARM_PAPER_SKIN, COOL_VIOLET_SKIN, SAKURA_LINEN_SKIN, CELADON_CLOTH_SKIN])`；新增 `ALL_SKINS`（7 款冻结数组）并导出 `export function allKnownSkins(): readonly BeadsSkin[]`；`BY_ID` 由 `ALL_SKINS` 构建以保障 3 款预留垫爷爷条款兼容。
- **自验命令**：`pnpm run typecheck`

### T2 · 新建 `view/table-mat-surface.ts`（抽离 + 边缘轻装饰 + 海报画芯/印章）并瘦身 `wood-controls.ts`
- **目标文件**：
  - `games/beads/src/view/table-mat-surface.ts`（新建，≤320L）
  - `games/beads/src/view/wood-controls.ts`（删除原 `drawTableMatSurface` 体，保留 `export { drawTableMatSurface } from './table-mat-surface.js';`）
- **具体改动**：
  1. 将 `drawTableMatSurface` 完整迁入 `table-mat-surface.ts`，保持既有签名与默认暖纸（`pattern === 'none'`）零新增图元不变。
  2. 按 `spec.md §3.2` 为 `'studio-grid'`（四角 L 型准星 + 左右外缘细刻度短线）、`'sakura-linen'`（双细边线 + 左上/右下极简 4 瓣几何小樱花）、`'celadon-weave'`（四角极简中式直角回纹）补齐程序化边缘轻装饰（外缘 ≤10%、alpha 0.10–0.24、透传 `back`、零裸 hex、零热路径分配、零 `Math.random()`）。
  3. 导出 `drawTableMatPosterMat` 与 `drawTableMatPosterStamp`：默认暖纸直接返回；付费垫裁切绘制画芯底纹 + 左下角轻量印章（避开右下角 `memorialSeal` 火漆章）。
  4. 在 `wood-controls.ts` 清理因迁出而不再使用的本地 import（如 `BeadsSkin` 若无其他引用则移除），确保净减 ~155 行且零 lint/ts 报错。
- **自验命令**：`pnpm run typecheck && pnpm run check:es5spread`

### T3 · 修复 `view/poster-view.ts` 双端海报同步与专属印章
- **目标文件**：`games/beads/src/view/poster-view.ts`
- **具体改动**：
  1. 从 `./table-mat-surface.js` 导入 `drawTableMatPosterMat`（从 `./wood-controls.js` 导入列表移除不再直接使用的 `drawTableMatSurface`）。
  2. `buildPosterRenderModel`：用 `drawTableMatPosterMat(builder, matSkin, af.x + 14, af.y + 14, Math.max(1, af.w - 28), Math.max(1, af.h - 28), 0.45, 8);` 替换原有内联 `clip + drawTableMatSurface + unclip` 块。
  3. `drawPosterPreviewPage`：在 `galleryFrameCard` 之后、`drawBeadFace` 之前接入 `const previewMatSkin = skinById(data.skinId ?? DEFAULT_SKIN_ID); drawTableMatPosterMat(builder, previewMatSkin, fx + 14, fy + 14, frameSize - 28, frameSize - 28, 0.52, 8);`。
- **自验命令**：`npx vitest run games/beads/tests/poster-share.test.ts`

### T4 · 在 `view/skins-content/confirm-page.ts` 渲染 `matSkin.tagline`
- **目标文件**：`games/beads/src/view/skins-content/confirm-page.ts`
- **具体改动**：
  1. 在 `drawSkinConfirmContentLeg` 中紧接 `if (vfxTheme !== null)` 分支增加 `else if (matSkin !== null && matSkin.tagline !== '')`，在 `cx, content.y + h * 0.30` 使用 `GOLD_ACCENT` 与 `frameFont(geo, UI_FONT.cell)`（K-186）绘制 `matSkin.tagline`。
- **自验命令**：`pnpm run typecheck`

### T5 · 随迁 `table-mats.test.ts` 并新增聚焦单测 `table-mat-phase1-upgrade.test.ts`
- **目标文件**：
  - `games/beads/tests/table-mats.test.ts`（随迁 4 款注册表与 7 款 `allKnownSkins()` HSV/爷爷条款断言）
  - `games/beads/tests/table-mat-phase1-upgrade.test.ts`（新建，≤380L）
- **具体改动**：
  1. 更新 `table-mats.test.ts` 中对 `registeredSkins()` 长度/全量遍历的断言：`registeredSkins()` 断言一期 4 款，HSV 门禁与爷爷条款存档遍历改用 `allKnownSkins()` / `skinById()`。
  2. 在 `table-mat-phase1-upgrade.test.ts` 覆盖 `spec.md §6` 全部 5 个验收场景（S1 一期 4 款 + 爷爷条款、S2 默认暖纸零漂移、S3 三款付费垫边缘轻装饰与安全区/back 断言、S4 双端海报画芯同步 + 左下角 `posterStamp` 避让火漆章、S5 确认页 `tagline` 与 `modalProgress=0.5` K-186 缩放）。
- **自验命令**：
  ```bash
  npx vitest run games/beads/tests/table-mat-phase1-upgrade.test.ts games/beads/tests/table-mats.test.ts games/beads/tests/poster-share.test.ts games/beads/tests/skin-system.test.ts
  ```

### T6 · Cocos 镜像同步与全量静态门禁收口
- **执行命令**：
  ```bash
  node tools/scripts/sync-framework-to-cocos.mjs
  pnpm run framework:sync:check
  pnpm run typecheck
  pnpm run check:es5spread
  pnpm run check:architecture
  git status -s
  ```
- **检查要点**：
  - `git status -s` 核对无越界修改、无手改 `.meta`/`.scene`/`.prefab`、未触碰并发脏文件。
  - `wood-controls.ts` 行数净减、`poster-view.ts` 行数不增、`table-mat-surface.ts` ≤320L、`table-mat-phase1-upgrade.test.ts` ≤380L。
  - 严禁修改 `production/TASKS.md` 与 `production/TASKS-DETAIL.md`（由规划/盲审端收口）。

---

## Review Fix Queue

### T-Fix-01（P1 · 一审盲审退回 · 海报印章字号与框体溢出修复）
- **级别**：`P1`（视觉溢出缺陷）
- **目标文件**：
  - `games/beads/src/view/table-mat-surface.ts`（L281–301 `drawTableMatPosterStamp`）
  - `games/beads/tests/table-mat-phase1-upgrade.test.ts`（S4 补充印章字号与盒宽断言）
  - 同步镜像：`node tools/scripts/sync-framework-to-cocos.mjs`
- **问题描述**：`drawTableMatPosterStamp` 在双端海报实参（5:4 `scale = 0.45`、竖版预览 `scale = 0.52`）下计算得印章框 `68×20px`，但文本使用 `UI_FONT.cell`（`22px sans-serif`），4 个中文字符宽 `~88px`、高 `22px`，横纵双向溢出印章框。
- **修改要求**：
  1. 将 `drawTableMatPosterStamp` 文本字号改为 `UI_FONT.badge`（`bold 14px sans-serif`，4 汉字宽 `~56px`、高 `14px`）。
  2. 将印章框下限调整为 `stampW = Math.round(Math.max(76, 136 * scale))`、`stampH = Math.round(Math.max(24, 42 * scale))`（确保左右各留 ≥10px、上下各留 ≥5px 内边距，且右缘仍距右下角火漆章 `memorialSeal` >120px 零重叠）。
  3. 在 `table-mat-phase1-upgrade.test.ts` S4 断言印章文本 `font === UI_FONT.badge`，且对应印章 `rect` 满足 `w >= 76 && h >= 24`。
- **验证命令**：
  ```bash
  node tools/scripts/sync-framework-to-cocos.mjs && pnpm run framework:sync:check && pnpm run typecheck && npx vitest run games/beads/tests/table-mat-phase1-upgrade.test.ts games/beads/tests/table-mats.test.ts
  ```
