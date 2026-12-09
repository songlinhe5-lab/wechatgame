# 对话框统一样式模版 · 包 1B：Figma 模版页与 Harness 效果预览 Spec

- **Feature**: `beads-dialog-template-preview`
- **Task ID**: `WXG-T-1218`
- **Target**: `beads`（设计资产 Figma + dev-only Harness 预览与截图工具）
- **Orchestration Mode**: `跨域编排子包（包 1B：专门负责「制作 Figma 三档模版页」+「Harness 模版实时预览与 750×1334 实图截图」；与包 1A WXG-T-1217 beads-dialog-template-kit 工程落码文件白名单零交集；双轨执行：Track 1 Figma 轨由带 Figma MCP 的 Antigravity 执行，可与包 1A 同步并行；Track 2 Harness 预览轨由执行端 IDE 执行，待包 1A 落地 DialogTemplate 后直接挂载真实模版渲染，零重复造假渲染器）`
- **Base Commit**: `c6d99f05`（`c6d99f05bbcaff7fbb21e5aaf0cd9784e1edc24f`；⚠ 工作树预存 3 个脏件 `themes.meta`、`information.json`、`games/beads/package.json`，⛔ 严禁触碰或暂存，K-045/K-137/K-243）
- **Authoritative Sources**:
  - 平行契约真源：`production/specs/beads-dialog-template-kit/spec.md`（`WXG-T-1217` §3 `DIALOG_PRESETS` / `DIALOG_BUTTON_ROW` / `DIALOG_SCRIM` / `DIALOG_MOTION` / `DIALOG_SHORT_HEIGHT_CANDIDATES` / `drawDialogTemplate`）
  - Figma 母文件：`PBIK3RbfGlfzFsAnd97ZsP`（参考页 `装扮馆` `429:36`：长板主弹窗 `434:46`、中板确认解锁 `434:123`、通用按钮 9s `434:45`、内容背景框 9s `448:52`）
  - 用户 2026-12-09 拍板：长模版 = 装扮馆（581×1044）；中模版 = 确认解锁（549×586，内容框 456×256 + 双钮 216×76 距 24）；短模版 = 同张短木牌九宫格压缩（2 行文字 + 底部双钮，出 380/404/440 无框&带框对比截图由用户定稿）；右上叉 44² 默认显示；标题 64px 暖杏金 `#F9D8A7`；遮罩统一深蓝灰 `rgb(42,46,67)` 常规 0.5 / 轻量 0.3；动效轻弹 Q 弹（`easeOutBack` 0.86→1 / `easeInQuad` 1→0.92）
  - 用户 2026-12-09 定稿拍板（盲审返工 T-Fix-01..05，方案 A + 方案 B）：**短模版统一 404**（废除 `short-380` / `short-440-framed`，`DIALOG_SHORT_HEIGHT_CANDIDATES = [404]`）；**方案 A**：保留定稿成果并同步三方契约——经用户拍板把「通用木面按钮对齐 Figma `434:45`（`wood-controls.ts`、`wood-palette.ts`）+ 短模版 404 定稿（`tuning/dialog.ts`、`view/dialog-template.ts`、金样 fixture）」变更范围**合并进本单白名单**，中/短模版内距微调为 `140/90/46`（非 Figma `434:126` 逐像素）；**方案 B**：短模版专用纹理 `ui_dialog_bg_short_compact`（1098×808 量化 PNG）投放 Cocos 生产资产并经 `beads-blit-carrier.ts` 宿主登记，配套 Playwright 截图脚本产出 7 张实图
  - `my-skills/wxgame-figma/SKILL.md`（REST PAT 只读说明）与 Antigravity `figma-use` skill（`use_figma` 写画布前置规范）
  - `dev/harness/main.ts`、`tools/scripts/carrier-bench.mjs`（Playwright 解析范式）、`tools/scripts/serve-harness.mjs`
  - 命中教训：`K-045`/`K-137`/`K-243`（不碰预存脏件）、`K-253`（真位图渲染由 Harness + Playwright 实图兜底）

## 1. Why

将「制作 Figma 模版设计稿 + 看浏览器 Harness 对话框模版实机效果与截图」从工程落码包（`WXG-T-1217`）中独立拆出，使**设计与视觉验收**与**核心代码落码**各司其职、文件零冲突，并解决只读 PAT 执行端 IDE 无法写 Figma 的环境边界问题（Figma 写入由带 Figma MCP 的 Antigravity 承接，Harness 预览与截图由执行端 IDE 承接）。

## 2. What Changes（双轨分工）

### Track 1：Figma 三档模版页（执行环境：Antigravity · Figma MCP `use_figma`）
- 在 Figma 文件 `PBIK3RbfGlfzFsAnd97ZsP` 中新建独立页面 `对话框统一模版`（不破坏既有 `装扮馆` `429:36` 等页面），复用既有组件 `通用按钮 · 9s`（`434:45`）、`内容背景框 · 9s`（`448:52`）与既有木牌图像资源，产出可复用组件/规范帧：
  1. **长模版（`tall` · 581×1044）**：750×1334 帧，含遮罩 `rgb(42,46,67) @ 0.5`、长木牌居中 `(84.5, 145)`、64px 暖杏金 `#F9D8A7` 标题（距顶 110）、右上叉 44²（距右 40/顶 59）、内容安全区标注（宽 509、0 钮高 794 / 有钮高 694）及 0 钮 / 2 钮两态示例；
  2. **中模版（`medium` · 549×586）**：750×1334 帧，基于确认解锁布局，含木纹内容凹槽框 `456×256`（顶距 158）、简单内容示例、底部 2 钮 `216×76` 距 24（离底 72）+ 3 钮 `146×76` 距 14 变体；
  3. **短模版（`short` · 统一 549×404）**：3 组 750×1334 帧（404 无框 / 404 带凹槽框 / 404 轻量遮罩 0.3），供用户直接目视拍板（2026-12-09 已定稿 404，废除 380 / 440 候选）；
  4. **公共元素规范板**：0/1/2/3 底部按钮行组件集、右上叉 44²（含 56²/88² 热区示意）、遮罩 0.5 常规 vs 0.3 轻量色板卡、标题 64px `#F9D8A7` + 暖棕投影样式卡。
- 完成后将新建 Page/Frame 的 `node-id` 列表与 `get_screenshot` 核验结果回填至 `checklist.md §4`。

### Track 2：Harness 交互预览页与 7 张实图截图（执行环境：执行端 IDE）
- `dev/harness/dialog-template-preview.ts`（新增）：URL 含 `?game=beads&dialogPreview=<preset>` 时挂载的 dev-only 模版实时预览器，**直接调用包 1A（`WXG-T-1217`）真实 `DialogTemplate` API** + 真实 `Canvas2DRenderer` + 真实木牌位图（`ui_dialog_bg_tall@2x.png` / `ui_dialog_bg_short@2x.png`）+ `ModalLifecycle` 60fps 驱动 Q 弹动效。
- `dev/harness/main.ts`（修改）：仅在 URL 含 `?dialogPreview=` 且 `game=beads` 时把渲染/输入路由到 `dialog-template-preview.ts`；无此参数时既有行为 100% 不变。
- `tools/scripts/capture-dialog-template-preview.mjs`（新增）：Playwright 750×1334 无头截图脚本，自动启动本地 harness、等待真实木牌位图加载完毕（`window.__beads.dialogPreview.ready === true`），导出 7 张 PNG 至 gitignored `temp/dialog-template-preview/`。

## 3. 接口与预览预设契约

### 3.1 URL 查询参数与全局句柄（`dev/harness/dialog-template-preview.ts`）
- `?game=beads&dialogPreview=<preset>[&chrome=0|1]`
  - `chrome=1`（默认）：显示右上角悬浮交互调参条（切换 7 预设、0/1/2/3 钮、右上叉开关、内容凹槽框开关、遮罩 0.5/0.3、内容区红虚线安全框开关、`reduceMotion` 开关、「重播弹入」「重播弹出」按钮；短模版高度已定稿 404，不再提供高度切换）。
  - `chrome=0`：隐藏所有 DOM HUD 与悬浮调参条，输出纯净 750×1334 画布供 Playwright 截图。
- 挂载 `window.__beads.dialogPreview`：
  ```ts
  export interface DialogPreviewHandle {
    readonly ready: boolean;
    readonly presets: readonly string[];
    setPreset(name: string): void;
    replayEnter(): void;
    replayExit(): void;
  }
  ```

### 3.2 必出 7 组预览预设（同时作为截图文件名 `<preset>.png`；短模版已定稿 404，废除 `short-380` / `short-440-framed`）

| 预设名 | 模版 | 尺寸 | 钮数 | 内容框 | 遮罩 α | 预览内容 |
|---|---|---|---:|---|---:|---|
| `tall-0` | `tall` | 581×1044 | 0 | 无 | 0.5 | 模拟装扮馆 2×2 卡片（验内容宽 509、高 794） |
| `tall-2` | `tall` | 581×1044 | 2 | 无 | 0.5 | 列表占位 + 底部取消/确认双钮（验内容自动缩至 694） |
| `medium-2` | `medium` | 549×586 | 2 | 有 | 0.5 | 模拟确认解锁：4 颗珠子 + 名称 + 提示 + 取消/确认购买 |
| `medium-3` | `medium` | 549×586 | 3 | 有 | 0.5 | 简单内容 + 三钮（取消/试用1局/确认购买，宽 146 距 14） |
| `short-404` | `short` | 549×404 | 2 | 无 | 0.5 | 2 行文字提示 + 左右双钮（定稿档） |
| `short-404-framed` | `short` | 549×404 | 2 | 有 | 0.5 | 定稿档套木纹凹槽框对照 |
| `short-404-light` | `short` | 549×404 | 2 | 无 | 0.3 | 轻量遮罩 0.3（对比常规 0.5） |

## 4. 文件变更白名单（Hard Whitelist · 2026-12-09 拍板后并入 `games/beads` 定稿范围）

> **白名单扩单依据**：用户 2026-12-09 拍板方案 A——短模版 404 定稿与通用木面按钮对齐 Figma `434:45` 的落码成果（原属包 1A/定稿微调）经拍板合并进本单统一收口；下方 `games/beads` 各文件即合并范围，盲审 T-Fix-01..05 仅在此范围内施工。

### 允许新增
- `dev/harness/dialog-template-preview.ts`
- `tools/scripts/capture-dialog-template-preview.mjs`
- `games/beads/cocos/assets/textures/detail/ui_dialog_bg_short_compact.png`（由 `design/art/final/assets/detail/ui_dialog_bg_short_compact@2x.png` 量化投放；其 `.meta` 仅由 Cocos Creator 编辑器导入自动签发，⛔ 禁止手造）
- `games/beads/design/art/final/assets/detail/ui_dialog_bg_short_compact@2x.png`（设计资产，已入库）

### 允许修改
- `dev/harness/main.ts`
- `production/specs/beads-dialog-template-preview/{tasks,checklist,spec}.md`
- `production/specs/beads-dialog-template-kit/spec.md`（§3.1 契约同步）
- `games/beads/src/config/tuning/dialog.ts`（`DIALOG_SHORT_TEXTURE`、`DIALOG_SHORT_HEIGHT_CANDIDATES = [404]`、内距 `140/90/46`）
- `games/beads/src/view/wood-controls.ts`（木面按钮对齐 Figma `434:45`；`TEXT_SHADOW_DARK` 拆分与 `BTN_RADIUS` 收口进 tuning）
- `games/beads/src/view/dialog-template.ts`（短模版 404 定稿适配）
- `games/beads/src/config/wood-palette.ts`（按钮木面配色对齐）
- `games/beads/tests/{dialog-template,sprint-settle}.test.ts`（定稿数值断言与精确几何断言）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（定稿后金样重抓）
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（`BITMAP_ASSETS` 登记 `DIALOG_SHORT_TEXTURE`）
- `games/beads/cocos/assets/scripts/game/**`（仅 `pnpm run framework:sync` 自动镜像）
- `games/beads/design/art/specs/assets-spec.md`（如适用，登记新纹理）

### 明确禁止触碰
- ⛔ 上述并入文件之外的 `games/beads/**`（既有 17 个弹窗视图、路由与布局等仍归包 2/3；`games/beads/package.json` 属工作树预存脏件）
- ⛔ 手工编辑任何 `.scene` / `.prefab` / `.meta`（L1）；工作树预存脏件（`games/beads/package.json`、`profiles/v2/packages/reference-image.json` 等，K-045/K-137/K-243）
- ⛔ `packages/framework/src/**`、`games/breakout/**`、`systems-index.md §3`
- ⛔ 将 `temp/dialog-template-preview/*.png` 加入 git 暂存区（属 gitignored 临时审图产物）

## 5. Out of Scope（明确不做）

- ❌ 迁移任何现有 17 个游戏弹窗（归包 2/3）；白名单并入文件之外的任何 `games/beads` 重构
- ❌ 除 `ui_dialog_bg_short_compact` 外新增或修改任何生产图片资产
- ❌ 手工编辑 `.meta`（`ui_dialog_bg_short_compact.png.meta` 只能由 Cocos Creator 编辑器导入签发）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: Track 1 Figma 模版页落地（Antigravity Figma MCP）
- **WHEN** 在 `PBIK3RbfGlfzFsAnd97ZsP` 完成 `对话框统一模版` 页创建并拉取 `get_screenshot`
- **THEN** 含长（581×1044）、中（549×586）、短（统一 404：无框 / 带框 / 轻量遮罩）三档完整帧与按钮/叉/遮罩/标题规范板，复用既有 9s 组件，既有 `装扮馆` 等页面零破坏。

### Scenario 2: Track 2 Harness 实时预览与 Q 弹交互（执行端 IDE）
- **WHEN** 打开 `?game=beads&dialogPreview=medium-2` 并点击切换预设、按钮数、叉开关、遮罩档位、内容安全框与「重播弹入 / 弹出」
- **THEN** 真实木牌位图（非纸面板降级）清晰渲染，60fps 下可直观观察 `easeOutBack` 轻弹过冲回弹与 `easeInQuad` 快速缩淡及遮罩同步渐变；不带 `dialogPreview` 参数访问 `?game=beads` 时主菜单/玩法 100% 零回归。

### Scenario 3: Playwright 7 张 750×1334 实图截图产出
- **WHEN** 执行 `node tools/scripts/capture-dialog-template-preview.mjs`
- **THEN** `temp/dialog-template-preview/` 产出全部 7 张 750×1334 非空有效 PNG，真实呈现长/中/短三档木牌、九宫格压缩效果、2 行提示排版与 0.5/0.3 遮罩差异。

### Scenario 4: 前置未就绪保护与边界输入
- **WHEN** URL 传入未知 `?dialogPreview=unknown` 或 `chrome=0`
- **THEN** 未知预设安全回退到 `medium-2` 不抛错；`chrome=0` 彻底隐藏调试条与 HUD；若在包 1A 未合入前尝试构建，前置检查明确报错提示先合入 `WXG-T-1217` 而非静默失败。
