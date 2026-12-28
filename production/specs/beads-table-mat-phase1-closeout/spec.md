# Feature Spec: beads-table-mat-phase1-closeout

- **Feature**: `beads-table-mat-phase1-closeout`
- **Task ID**: `WXG-T-1463`
- **Target**: `beads`（`games/beads` · 《千面拼豆》）
- **Orchestration Mode**: `轻量单域`（纯视图渲染接线修复 + 预览同源重构 + 定向闭环测试；零框架、零 `systems-index.md §3`、零玩法数值改动）
- **Base Commit**: `b0d16d983`（`WXG-T-1458`）
- **Authoritative Sources**:
  - `games/beads/design/2026-12-27-table-mat-upgrade-design.md`（台面垫一期视觉规格与安全区约束）
  - `games/beads/src/view/table-mat-surface.ts`（台面垫程序化绘制与边缘轻装饰单一事实源）
  - `games/beads/src/config/skins/registry.ts`（一期 4 款注册池与二期 3 款爷爷条款）
  - 用户确认口径（2026-12-28）：A1 一期 4 款整体验收收口不扩池；A2 合并修复 P0（局内接线）+ P1（装扮馆预览卡同源且保 S6 零 `clip`/`unclip`/`blit`）；A3 纯视觉/展示标杆先落地，不做玩法微增益。
- **上下文读取预算声明**: 执行端总读取 ≤ 8 文件（仅限本 spec 包、白名单源文件与直接依赖 `registry.ts` / `play-page.ts` / `table-mat-phase1-upgrade.test.ts`），禁止扫读无关模块与 `games/beads/src/config/levels.ts` 等大数据载荷。

---

## 1. Why

在 `WXG-T-1453` 复盘审计中发现两处直接影响一期 4 款台面垫（`warm-paper` / `cool-violet` / `sakura-linen` / `celadon-cloth`）落地品质的缺陷：

1. **P0（局内边缘轻装饰未生效 · K-155 漏检）**：`games/beads/src/view/play-page.ts:28` 仍从 `./wood-controls.js` 导入 `drawTableMatSurface`，而 `games/beads/src/view/wood-controls.ts:753–934`（及其 Cocos 镜像）仍残留 `WXG-T-1446` 旧实现，不含 `WXG-T-1453` 新增的 `drawStudioGridEdgeMarks`、`drawMiniSakura`、`drawCeladonCornerHuiwen`。由于既有单测仅直接调用 `table-mat-surface.ts`，未穿透 `drawPlayPage`，导致三款一期付费垫的对局桌面外缘装饰在真实对局中完全没有渲染。
2. **P1（装扮馆预览卡与局内/海报视觉语言分叉）**：`games/beads/src/view/skins-content/theme-cards.ts` 的 `drawTableMatTrayRaw`（本地 WIP 已完成 S6 零 `clip`/`unclip`/`blit` 改造）独立维护了一套花纹绘制逻辑，与 `table-mat-surface.ts` 存在明显视觉偏差：`warm-paper` 多出书角折线与纸纤维、`cool-violet` 多出中心圆环与底边刻度、`sakura-linen` 用虚线车缝和散落花瓣替代双层实线框、`celadon-cloth` 多出中央菱形暗纹。装扮馆样本与局内/海报未能做到「所见即所得」。

本任务在不扩充皮肤池、不改动任何玩法/得分数值的前提下，一次性修复 P0 + P1，实现一期 4 款台面垫在 **对局桌面、装扮馆预览卡、双端分享海报** 三面的视觉同源与端到端测试闭环。

---

## 2. What Changes

### 2.1 修复 P0：打通局内 `drawTableMatSurface` 唯一实现源
- **删除重复旧体**：在 `games/beads/src/view/wood-controls.ts` 中删除 L753–934 的旧版 `drawTableMatSurface` 函数体，改为从 `./table-mat-surface.js` 重导出：`export { drawTableMatSurface } from './table-mat-surface.js';`（既保持既有外部导入兼容，又使 `wood-controls.ts` 瘦身约 180 行、扩大棘轮余量）。
- **主链路直连**：将 `games/beads/src/view/play-page.ts:28` 的 `drawTableMatSurface` 导入源由 `./wood-controls.js` 改为 `./table-mat-surface.js`。

### 2.2 修复 P1：抽离零 `clip` 同源预览原语，统一三面视觉语言
- 在 `games/beads/src/view/table-mat-surface.ts` 中新增导出纯矢量样本绘制函数 `drawTableMatPreviewSwatch`（零 `clip`/`unclip`/`blit`、零裸 hex、零 `Math.random()`、热路径零临时对象/数组分配、固定循环次数满足 K-186 同比缩放），并复用 `table-mat-surface.ts` 内部同一套边缘纹样原语：
  - **`warm-paper` (`pattern === 'none'`)**：柔和底影 + 暖纸实体底 + 顶缘微光边 + 内缩安全区极简双细内框（去除 `theme-cards.ts` 独创的书角 L 折线与纸纤维短纹，与局内“纯净素雅暖纸”保持同源，同时保持 ≥ 8 条有效图元满足 S6 卡片视觉质感断言）。
  - **`cool-violet` (`pattern === 'studio-grid'`)**：内缩安全区 6×4 工作室细网格（主轴/次线）+ 实线内框 + **复用 `drawStudioGridEdgeMarks`**（四角 L 型裁切准星 + 左右外缘细刻度），去除独创中心圆环与底边刻度。
  - **`sakura-linen` (`pattern === 'sakura-linen'`)**：内缩安全区经纬亚麻织纹 + 双层实线细框（与局内一致，替代虚线车缝）+ **复用 `drawMiniSakura`** 在左上/右下绘制 2 朵 4 瓣几何小樱花，去除散落花瓣。
  - **`celadon-cloth` (`pattern === 'celadon-weave'`)**：内缩安全区交替青瓷素色横带与细横线 + 实线内框 + **复用 `drawCeladonCornerHuiwen`** 绘制四角中式直角回纹，去除中央菱形暗纹。
  - **二期预留 3 款（`walnut-plank` / `winter-fleece` / `gingham`）**：保留纯矢量无 `clip` 样本分支在 `drawTableMatPreviewSwatch` 内，确保 `allKnownSkins()` 回归全绿，但不改变一期 4 款注册池。
- 在 `games/beads/src/view/skins-content/theme-cards.ts` 中：
  - 将 `drawTableMatTrayRaw` 改为计算 `cardRadius` / `borderW` / `thinLw` / `medLw` / `shadowOff` / `innerRadius`（经 `frameLen(geo, ...)` 换算，严守 K-186），直接委托 `drawTableMatPreviewSwatch(...)`。
  - 清理 `theme-cards.ts` 中因迁出而不再使用的 `drawStitchedRect`、`drawSwatchSakura`、`MAT_DIAMOND_POINTS` 死代码（严守 `skins-content` 切片依赖红线：零同级 runtime 互引、禁反引 `../skins-content.js`、禁 barrel）。

### 2.3 Cocos 镜像同步与端到端闭环测试
- 执行 `pnpm run framework:sync` 将 `games/beads/src/view/{table-mat-surface,wood-controls,play-page}.ts` 与 `games/beads/src/view/skins-content/theme-cards.ts` 同步到 `games/beads/cocos/assets/scripts/game/view/` 对应镜像，并运行 `pnpm run framework:sync:check` 验证零漂移。
- 新增聚焦单测 `games/beads/tests/table-mat-phase1-closeout.test.ts`（≤ 400 行，1 域 ↔ 1 聚焦测试），补充 `drawPlayPage` 真实对局路径断言与三面同源断言；保留 `games/beads/tests/table-mat-phase1-upgrade.test.ts` 既有 S1–S6 全绿不削弱。

---

## 3. 接口、数据与数值契约

1. **导出签名契约**：
   - `games/beads/src/view/table-mat-surface.ts`：
     - 保持 `drawTableMatSurface(builder, skin, x, y, w, h, back = false, fillBase = false, scale = 1, radius?: number): void` 签名与默认参数不变。
     - 保持 `drawTableMatPosterStamp`、`drawTableMatPosterMat` 签名不变。
     - 新增导出（扁平数值参数，彻底保证热路径零临时对象分配）：
       ```ts
       export function drawTableMatPreviewSwatch(
           builder: RenderModelBuilder,
           skin: BeadsSkin,
           x: number, y: number, w: number, h: number,
           cardRadius: number, borderW: number,
           thinLw: number, medLw: number,
           shadowOff: number, innerRadius: number,
       ): void
       ```
   - `games/beads/src/view/wood-controls.ts`：保持导出名 `drawTableMatSurface`（改为 re-export）。
   - `games/beads/src/view/skins-content/theme-cards.ts`：保持 `drawTableMatTrayRaw`、`drawTableMatCard` 签名与行为契约不变。
2. **数据与视觉不变量**：
   - 一期注册池 `registeredSkins()` 严格保持 4 款：`['warm-paper', 'cool-violet', 'sakura-linen', 'celadon-cloth']`。
   - 零新增色板 hex（仅读 `skin.tokens` / `skin.uiTint` + `withAlpha`，不引入裸 `#RRGGBB`），HSV 约束（`TABLE_MAT_MAX_HSV_SATURATION = 0.12`、`TABLE_MAT_MIN_HSV_VALUE = 0.78`）零变动。
   - 默认暖纸 `warm-paper`：`drawTableMatSurface(..., back=true, fillBase=false)` 与 `drawTableMatPosterMat` 仍严格产出 **0 条图元**，确保默认金样（`ui-golden`）零漂移。
   - `drawTableMatTrayRaw` / `drawTableMatPreviewSwatch` 严禁调用 `builder.clip`、`builder.unclip`、`builder.blit`（S6 硬不变量）。
   - 严禁新增 `config/tuning.js` barrel 引入（须直连 `config/tuning/<subfile>.js`）、严禁 `Math.random()`、严禁 `import 'cc'`。
   - **体量护栏**：`table-mat-surface.ts` 行数保持 ≤ 480L（当前 312L），`theme-cards.ts` 行数只减不增，`wood-controls.ts` 净减约 180L；新增测试文件 ≤ 400L。

---

## 4. 文件变更白名单（Hard Whitelist）

### 允许修改的业务与测试文件
- `games/beads/src/view/table-mat-surface.ts`（新增 `drawTableMatPreviewSwatch` 同源样本原语，复用内部边缘装饰 helper）
- `games/beads/src/view/wood-controls.ts`（删旧 `drawTableMatSurface` 实现，改为 re-export）
- `games/beads/src/view/play-page.ts`（`drawTableMatSurface` 改从 `./table-mat-surface.js` 直引）
- `games/beads/src/view/skins-content/theme-cards.ts`（**基于工作树现有 S6 WIP 增量收口**：委托 `drawTableMatPreviewSwatch` 并清死代码，⛔ 不可回退 S6 零 `clip`/`unclip`/`blit` 改写）
- `games/beads/tests/table-mat-phase1-upgrade.test.ts`（**保留工作树现有 S6 用例**，仅在必要时微调，禁止削弱任何 S1–S6 断言）

### 允许新增的测试文件
- `games/beads/tests/table-mat-phase1-closeout.test.ts`（≤ 400L，覆盖 `drawPlayPage` 真实路径 + 三面同源 + 边界/回落）

### 允许同步的 Cocos 镜像文件（仅由 `pnpm run framework:sync` 自动生成，⛔ 禁手改）
- `games/beads/cocos/assets/scripts/game/view/table-mat-surface.ts`
- `games/beads/cocos/assets/scripts/game/view/wood-controls.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page.ts`
- `games/beads/cocos/assets/scripts/game/view/skins-content/theme-cards.ts`

### 允许回填的流程文档
- `production/specs/beads-table-mat-phase1-closeout/tasks.md`
- `production/specs/beads-table-mat-phase1-closeout/checklist.md`
- `production/TASKS.md` / `production/TASKS-DETAIL.md`（仅在验收后按流程回填 `WXG-T-1463` 状态）

### ⛔ 工作树存量无关脏文件 — 严格只读隔离（K-045 / K-243）
以下文件在规划时已存在于本地工作树脏区，与本任务完全无关，执行端 **严禁修改、严禁 `git add` 暂存、严禁 `git checkout`/`restore` 还原**：
- `games/beads/src/view/play-page/draw-powerup-band.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page/draw-powerup-band.ts`
- `games/beads/src/view/play-page/shared.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page/shared.ts`
- `games/beads/package.json`

---

## 5. Out of Scope

- 不扩充台面垫池：不把二期预留 3 款（`walnut-light` / `winter-fleece` / `gingham-linen`）或季节款提入一期注册池。
- 不实现任何台面垫玩法微增益（`TableMatPerk` / 连击分 / 结算加成），保持纯视觉/展示零数值变更。
- 不修改 `draw-tray.ts` 的 `vfxTheme` 优先级逻辑，不重构 `game-settings.ts` 的 `_cycleSkin`。
- 不修改 `systems-index.md §3` 冻结常量、不修改 `packages/framework/src/core/**`、不触碰 `.scene` / `.prefab` / `.meta` 文件（严守 L1）。
- 不重抓既有金样（默认 `warm-paper` 零漂移，若 `ui-golden` 出现任何偏移视为回归，须立即排查而非重抓）。

---

## 6. 验收场景（WHEN / THEN）

### S1 · 正常主路径：对局真路径（`drawPlayPage`）渲染一期三款付费垫外缘装饰
- **WHEN** 通过 `drawPlayPage`（而非直接调 `drawTableMatSurface`）分别以 `skinId = 'cool-violet' | 'sakura-linen' | 'celadon-cloth'` 构建 750×1334 对局帧；
- **THEN** 命令流中均包含对应外缘装饰图元且全部带 `back: true`：
  - `cool-violet`：含 16 条 `alpha ≈ 0.22` 的四角 L 型裁切准星 + 左右外缘刻度短线；
  - `sakura-linen`：含双层实线细框 + 10 个 `alpha ≈ 0.20` 的圆盘 `rect`（左上/右下两朵 4 瓣小樱花）；
  - `celadon-cloth`：含 16 条 `alpha ≈ 0.24` 的四角中式直角回纹正交线段。

### S2 · 正常主路径：装扮馆预览卡与局内/海报三面同源
- **WHEN** 通过 `drawTableMatTrayRaw` 绘制一期 4 款台面垫预览样本（含 `geo.scale = 1` 与弹窗动画中态 `geo.scale = 0.5`）；
- **THEN**：
  - `cool-violet` 样本含网格、内框、四角裁切准星与左右刻度，不含额外中心 `circle`；
  - `sakura-linen` 样本含经纬织纹、双层实线细框与 2 朵 4 瓣小樱花（10 个圆盘 `rect`），不含虚线车缝与多余散落花瓣；
  - `celadon-cloth` 样本含交替素色横带、内框与 16 条四角回纹线段，不含中央 `polygon` 菱形；
  - `warm-paper` 样本含底影、实体暖纸底与极简双细内框，不含多余书角折线与纸纤维，且总图元数 ≥ 8；
  - `geo.scale = 0.5` 与 `geo.scale = 1` 命令条数完全一致（K-186 固定循环次数、坐标/线宽同比缩放）。

### S3 · 正常主路径：双端海报画芯与印章保持完好
- **WHEN** 对一期 4 款分别运行 `buildPosterRenderModel`（5:4 分享卡）与 `drawPosterPreviewPage`（竖版预览弹窗）；
- **THEN** `warm-paper` 与 `skinId = undefined` 输出逐条相等（零漂移）；三款付费垫均带 `clip` 画芯与左下角 4 字印章（`静心手作` / `樱窗小记` / `青瓷雅集`），且位于右下角火漆章左侧不重叠。

### S4 · 边界/空态：未知 `skinId` 回落与零尺寸安全保护
- **WHEN** `drawPlayPage` 传入未知/越界 `skinId`（如 `'non-existent-mat'`），或 `drawTableMatSurface` / `drawTableMatPreviewSwatch` 传入 `w <= 0` 或 `h <= 0`；
- **THEN** 未知 `skinId` 安全回落到 `warm-paper`（零报错、对局桌面零付费垫装饰）；`w <= 0 || h <= 0` 安全早退不抛出异常、不产出 NaN 坐标。

### S5 · 异常/不变量：S6 零嵌套裁切与工程红线
- **WHEN** 对 `allKnownSkins()` 全量 7 款调用 `drawTableMatTrayRaw`，并执行仓库门禁脚本；
- **THEN**：
  - 7 款预览均满足 `clip === 0`、`unclip === 0`、`blit === 0`（S6 硬不变量）；
  - `wood-controls.ts` 仅保留 re-export 且行数净减 ≥ 150 行，`table-mat-surface.ts` 行数 ≤ 480L，新测试文件 ≤ 400L；
  - `pnpm run typecheck`、`pnpm run check:es5spread`、`pnpm run framework:sync:check`、定向 vitest（`table-mat-phase1-upgrade.test.ts` + `table-mat-phase1-closeout.test.ts` + `ui-golden`）全绿。
