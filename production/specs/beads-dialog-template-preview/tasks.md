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

- [x] `T-Fix-01` **[P0 · 用户已拍板方案 A]** `production/specs/beads-dialog-template-preview/spec.md`、`production/specs/beads-dialog-template-kit/spec.md`、`production/specs/beads-dialog-template-preview/checklist.md:6`、`games/beads/tests/dialog-template.test.ts:93` — 保留 `e3abdb8c` 定稿成果，补齐三方契约/白名单与 `checklist.md §1` 失同步
  - **目标文件**：`production/specs/beads-dialog-template-preview/{spec,tasks,checklist}.md`、`production/specs/beads-dialog-template-kit/spec.md`、`games/beads/tests/dialog-template.test.ts`
  - **修改要求**：按用户 2026-12-09 拍板**方案 A**（保留短模版 404 定稿与通用木面按钮对齐 Figma `434:45`）：① 同步修订 `beads-dialog-template-preview/spec.md`（§2/§3/§4/§5：9 预设 → 7 预设、明确废除 `short-380`/`short-440-framed`、补录经用户拍板合并进本单的 `games/beads/**` / 按钮 / 短模版 404 变更范围与白名单依据）；② 同步修订 `beads-dialog-template-kit/spec.md`（§3.1：`medium`/`short` 内距 `140/90/46`、`DIALOG_SHORT_TEXTURE`、`short.nineSlice = null`、`DIALOG_SHORT_HEIGHT_CANDIDATES = [404]`）；③ 修正 `games/beads/tests/dialog-template.test.ts:93` 过时的「Figma 434:126 逐像素」出处说明；④ 如实更新 `checklist.md §1` 文案（不得保留「零触碰 `games/beads/**`」的虚假表述）。
  - **验证命令**：`pnpm run check:tasks && pnpm run check:links && pnpm run ctx:build && pnpm run ctx:check`

- [x] `T-Fix-02` **[P0 · 用户已拍板方案 B]** `games/beads/src/config/tuning/dialog.ts:137,162`、`games/beads/cocos/assets/textures/detail/ui_dialog_bg_short_compact.png`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts:240` — 补齐 `DIALOG_SHORT_TEXTURE` 的 Cocos 生产资产量化投放与宿主登记（防 K-108 / K-110 真机静默降级）
  - **目标文件**：`games/beads/cocos/assets/textures/detail/ui_dialog_bg_short_compact.png`（+ 编辑器签发的 `.meta`）、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`、`games/beads/design/art/specs/assets-spec.md`（如适用）
  - **修改要求**：按用户 2026-12-09 拍板**方案 B**：① 将 `games/beads/design/art/final/assets/detail/ui_dialog_bg_short_compact@2x.png`（1098×808 RGBA, 725 KiB）按同族 `ui_dialog_bg_short.png` 口径（1098×808 保持 @2x 尺寸、8-bit colormap 调色板量化至约 60–80 KiB）投放至 `games/beads/cocos/assets/textures/detail/ui_dialog_bg_short_compact.png`；② **严守 L1**：⛔ 禁止手造 `.meta`，由 Cocos Creator 编辑器打开/导入自动签发 `ui_dialog_bg_short_compact.png.meta`（若执行端无编辑器环境，先产出量化 PNG 并暂停提示用户用 Cocos 编辑器签发 `.meta`）；③ `.meta` 就绪后在 `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts` 的 `BITMAP_ASSETS` 补 `[DIALOG_SHORT_TEXTURE]: { path: 'detail/ui_dialog_bg_short_compact' }` 并过产物与入包资产门禁。
  - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run check:assets && pnpm run check:cocos-mask && pnpm run check:size`

- [x] `T-Fix-03` **[P0]** `tools/scripts/capture-dialog-template-preview.mjs:7,34-53`、`production/specs/beads-dialog-template-preview/checklist.md:31` — Playwright 解析路径不完整、头部注释滞后且 `temp/dialog-template-preview/` 实图产物缺失无法核验
  - **目标文件**：`tools/scripts/capture-dialog-template-preview.mjs`、`production/specs/beads-dialog-template-preview/checklist.md`
  - **修改要求**：① 补齐 Playwright 解析回退（对齐 `tools/scripts/cocos-vision-shot.mjs`：加入 `~/.codebuddy/binaries/node/workspace` 候选与 bare `await import('playwright')` 回退）；② 将头部注释「导出 9 张审图 PNG」同步为当前定稿 7 张（或随方案 B 还原 9 张）；③ 在已配置 Playwright（或设置 `WXG_PLAYWRIGHT_MODULES`）的环境中实际执行脚本产出全部 750×1334 非空 PNG 至 `temp/dialog-template-preview/`（确认 gitignored 未暂存），核验每张图使用真实木牌位图后方可在 `checklist.md §4` 勾选并附实测字节数。
  - **验证命令**：`node tools/scripts/capture-dialog-template-preview.mjs && ls -lh temp/dialog-template-preview/ && git status -s`

- [x] `T-Fix-04` **[P1]** `dev/harness/main.ts:588,796-899`、`dev/harness/dialog-template-preview.ts:208-230,303-311,505-519,657-725` — 预览模式事件与调试钩子隔离不全、状态栏冻结、关闭态误触与 60fps 热路径每帧分配
  - **目标文件**：`dev/harness/main.ts`、`dev/harness/dialog-template-preview.ts`
  - **修改要求**：① `dev/harness/main.ts:588` 的 `keydown` 监听头部加 `if (isDialogPreview) return;`，并将 `main.ts:796-899` 的 `?zoom=` / `?lift=1` / `?cue=` / `?gldbg=1` 收拢至 `if (!isDialogPreview)` 分支，禁止操作未 `app.start()` 的 `beads` 实例；② `dialog-template-preview.ts:505-519` 在 `lifecycle.phase === 'closed'` 时跳过画布指针命中，防止弹窗关闭后点原叉位误触重播；③ 在 `renderLoop` 中监测 `lifecycle.phase` 变更（及 `replayEnter`/`replayExit` 调用时）刷新 `statusLine.textContent`，使状态条实时反映 `opening`/`open`/`closing`/`closed`；④ 缓存 `buildButtonsForCount` 结果（仅在预设/钮数/按压态变更时更新），消除 60fps `renderLoop` 内每帧 `new` 数组与 `.map` 分配；顺手收口 P2（修正文件头注释、缺图背景改用 `DEFAULT_PALETTE.background`、预览页默认隐藏无关的原玩法 `#hud`/`#controls`）。
  - **验证命令**：`node tools/scripts/serve-harness.mjs --build-only && pnpm run typecheck && pnpm run harness:smoke`

- [x] `T-Fix-05` **[P1 · 方案 A 必修]** `games/beads/tests/sprint-settle.test.ts:321`、`games/beads/src/view/wood-controls.ts:17,19,22,85` — 放宽既有精确断言与共享常量/魔法数字/注释漂移
  - **目标文件**：`games/beads/tests/sprint-settle.test.ts`、`games/beads/src/view/wood-controls.ts`（+ `pnpm run framework:sync` 同步 Cocos 镜像）
  - **修改要求**：① `sprint-settle.test.ts:321` 恢复精确几何断言（不得用 `yMin <= r.y <= yMin + 5` 宽容范围凑绿，应精确断言中段 `r.y === again.rect.yMin + 5` 或按钮底座 `r.y === again.rect.yMin`）；② 评估并拆分 `wood-controls.ts:22` 的共享导出 `TEXT_SHADOW_DARK`（避免修改确认按钮字影时连带改变全部内容框文字投影），将硬编码 `BTN_RADIUS = 18` 等常量收口至 `tuning`，并同步更新第 17、85 行已过时的注释。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/sprint-settle.test.ts tests/dialog-template.test.ts tests/ui-golden.test.ts && pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`
