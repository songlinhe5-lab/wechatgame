# Tasks: 对话框统一样式模版 · 包 1B（Figma 模版页与 Harness 效果预览）

> 关联 Spec：`production/specs/beads-dialog-template-preview/spec.md` ｜ Task ID：`WXG-T-1218` ｜ 平行落码包：`WXG-T-1217`（`beads-dialog-template-kit`，文件白名单零交集）

## 执行端启动指令（Track 2：复制到 Trae / Qoder / Cursor / CodeBuddy · 效果预览端）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-dialog-template-preview/` 的 **Track 2（Harness 实时预览与实图截图）**：
1. 完整阅读 `production/specs/beads-dialog-template-preview/spec.md`、`tasks.md`、`checklist.md` 及平行包 `production/specs/beads-dialog-template-kit/spec.md §3` 契约。
2. 先核验前置门：`games/beads/src/view/dialog-template.ts` 已存在（即包 1A `WXG-T-1217` 已合入或同分支就绪）；若尚未就绪，立即停下回报等待 1A，⛔ 严禁在 `dev/harness` 里抄写第二套假模版渲染器。
3. 严守 `spec.md §4` 文件变更白名单（只允许动 `dev/harness/dialog-template-preview.ts`、`dev/harness/main.ts`、`tools/scripts/capture-dialog-template-preview.mjs` 及本包 `tasks.md`/`checklist.md`）；⛔ 严禁触碰 `games/beads/**`、`packages/framework/**` 及工作树 3 个预存脏件；Track 1（Figma 画布写入）归 Antigravity Figma MCP 轨，本端不碰 Figma。
4. 按序完成 Track 2 全部任务，运行 `node tools/scripts/serve-harness.mjs --build-only`、`node tools/scripts/capture-dialog-template-preview.mjs`、`pnpm run typecheck`、`pnpm run verify`，勾选 `checklist.md` 并回传 9 张截图路径（`temp/dialog-template-preview/*.png`，⛔ 不入库）与浏览器预览 URL。
```

> **Track 1（Figma 模版页）执行说明**：在当前已挂载 `figma_figma` MCP 的 Antigravity 会话中直接下令「执行 `WXG-T-1218` Track 1，画 Figma `对话框统一模版` 页」即可，**无需等包 1A 合入，可与包 1A 同步并行**。

## Tasks

### Track 1：Figma 模版页（Antigravity · Figma MCP `use_figma` · 可与包 1A 并行）

- [x] Task 1: 在 Figma `PBIK3RbfGlfzFsAnd97ZsP` 创建 `对话框统一模版` 页
  - [x] SubTask 1.1: 加载 `figma-use` skill，查勘 `装扮馆`（`429:36`）既有组件与木牌图引用，新建独立页面 `对话框统一模版`
    - **目标对象**：Figma `PBIK3RbfGlfzFsAnd97ZsP` 新页 `对话框统一模版`（⛔ 不改现有页面）
    - **具体改法**：复用 `通用按钮 · 9s`（`434:45`）、`内容背景框 · 9s`（`448:52`）及 `ui_dialog_bg_tall` / `ui_dialog_bg_short` 图像填充；搭建长（581×1044，0 钮 + 2 钮）、中（549×586，内容框 456×256 + 2 钮/3 钮）、短（549×380 / 404 无框 / 404 带框 / 440 带框）对照帧与公共规范板（右上叉 44² + 56²/88² 热区、64px `#F9D8A7` 标题、0/1/2/3 钮、深蓝灰遮罩 0.5/0.3）。
    - **验证方式**：调用 `get_screenshot` 核验全部帧视觉无裁切/无重叠，将新建 `node-id` 列表回填 `checklist.md §4`。

### Track 2：Harness 实时预览页与 9 张 750×1334 实图截图（执行端 IDE · 依赖包 1A `dialog-template.ts`）

- [x] Task 2: 搭建 `?game=beads&dialogPreview=<preset>` 实时交互预览页
  - [x] SubTask 2.1: 新建 `dev/harness/dialog-template-preview.ts` 并接入 `dev/harness/main.ts`
    - **目标文件**：`dev/harness/dialog-template-preview.ts`、`dev/harness/main.ts`
    - **具体改法**：
      - 先确认 `games/beads/src/view/dialog-template.ts` 存在并直接导入 `computeDialogLayout`、`drawDialogTemplate`、`hitTestDialogTemplate`、`sampleDialogMotion`、`dialogRouteScrim`、`DIALOG_PRESETS`、`DIALOG_SHORT_HEIGHT_CANDIDATES` 与 `@wxgame/framework` 的 `ModalLifecycle`；
      - 复用 `dev/harness/main.ts` 既有真实 `Canvas2DRenderer`、`menuRegistry`（加载真实 `ui_dialog_bg_tall@2x.png` / `ui_dialog_bg_short@2x.png`）与背景图；
      - 实现 `spec.md §3.2` 全部 9 组预设（未知预设安全回退 `medium-2`）+ 右上角悬浮交互调参条（`chrome=0` 隐藏）+ `window.__beads.dialogPreview` 句柄；
      - `main.ts` 无 `dialogPreview` 参数时执行路径 100% 不变。
    - **验证命令**：`node tools/scripts/serve-harness.mjs --build-only && pnpm run typecheck`

- [x] Task 3: 编写 Playwright 截图脚本并产出 9 张审阅 PNG
  - [x] SubTask 3.1: 新建 `tools/scripts/capture-dialog-template-preview.mjs` 并导出 9 张 750×1334 实图
    - **目标文件**：`tools/scripts/capture-dialog-template-preview.mjs`
    - **具体改法**：复用 `tools/scripts/carrier-bench.mjs` 的 Playwright 解析模式与本地 harness 静态服务，视口 `750×1334`（`deviceScaleFactor: 1`），访问 `?game=beads&dialogPreview=<preset>&chrome=0`，等待 `window.__beads.dialogPreview.ready === true` 后逐张截图落至 gitignored `temp/dialog-template-preview/<preset>.png`（共 9 张）。
    - **验证命令**：`node tools/scripts/capture-dialog-template-preview.mjs && ls -lh temp/dialog-template-preview/`

- [x] Task 4: 门禁校验与审图回报
  - [x] SubTask 4.1: 跑门禁并回填 `checklist.md`
    - **目标文件**：`production/specs/beads-dialog-template-preview/{tasks,checklist}.md`
    - **具体改法**：运行 `pnpm run typecheck && pnpm run verify`，核对工作树仅含本包白名单文件（未触碰 `games/beads/**` 及 3 个预存脏件，`temp/` 未暂存），勾选 `checklist.md` 并回传 9 张 PNG 路径与本地 Harness 交互预览 URL 供用户定稿短模版高度。
    - **验证命令**：`pnpm run typecheck && pnpm run verify`

## Task Dependencies

- Track 1（Task 1）完全独立，可与包 1A（`WXG-T-1217`）同步并行
- Track 2（Task 2 → Task 3 → Task 4）依赖包 1A（`WXG-T-1217`）合入 `dialog-template.ts` 后执行

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
