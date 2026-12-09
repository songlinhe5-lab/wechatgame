# Checklist: 对话框统一样式模版 · 包 1B（Figma 模版页与 Harness 效果预览）

> 关联：`production/specs/beads-dialog-template-preview/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1218`

## 1. 契约与白名单（与包 1A 零交集）
- [x] 全部新增与修改代码文件严格落在 `spec.md §4` 白名单内（`dev/harness/dialog-template-preview.ts`、`dev/harness/main.ts`、`tools/scripts/capture-dialog-template-preview.mjs` 及本包 `tasks.md`/`checklist.md`/`spec.md`；**2026-12-09 用户拍板方案 A 后**，短模版 404 定稿与通用木面按钮对齐 Figma `434:45` 的 `games/beads/**` 变更已合并进本单白名单——`tuning/dialog.ts`、`view/wood-controls.ts`、`view/dialog-template.ts`、`config/wood-palette.ts`、`tests/{dialog-template,sprint-settle}.test.ts`、金样 fixture、`ui_dialog_bg_short_compact` 纹理与 `beads-blit-carrier.ts` 宿主登记；未触碰 `packages/framework/**` 及工作树预存脏件 `games/beads/package.json`、`profiles/v2/packages/reference-image.json`）
- [x] Track 2 直接消费包 1A（`WXG-T-1217`）真实 `DialogTemplate` API，未在 `dev/harness/` 另写重复模版渲染器
- [x] `dev/harness/main.ts` 在无 `?dialogPreview=` 参数时行为 100% 零回归

## 2. 工程红线
- [x] L1：未手工编辑任何 `.scene` / `.prefab` / `.meta`
- [x] `temp/dialog-template-preview/*.png` 保持 gitignored 未暂存、未入库
- [x] 无遗留调试垃圾或破坏 harness 既有 URL 参数（`?game=beads` / `?guides=1` / `?st=` 等）

## 3. 自动化门禁（Track 2）
- [x] `node tools/scripts/serve-harness.mjs --build-only` 通过
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run verify` 全量门禁通过

## 4. 双轨交付物核验
- [x] **Track 1（Figma · Antigravity）**：`PBIK3RbfGlfzFsAnd97ZsP` 已新增 `对话框统一模版` 页，含长/中/短（统一 `549×404`）帧与按钮/叉/遮罩/标题/内容框规范板，`get_screenshot` 目视核验通过；新建 `node-id` 列表已登记于下方：
  - Page `对话框统一模版`：`672:93`
  - `tall-0`（581×1044，0 钮）：`672:94`
  - `tall-2`（581×1044，2 钮）：`672:102`
  - `medium-2`（549×586，2 钮）：`672:116`
  - `medium-3`（549×586，3 钮）：`672:132`
  - `short-404`（549×404，无框·遮罩 0.5）：`672:151`
  - `short-404-framed`（549×404，带凹槽框）：`672:165`
  - `short-404-light`（549×404，轻量遮罩 0.3）：`672:181`
  - `公共元素规范板 · 通用样式整理`：`672:195`
- [x] **Track 2（Harness 实图 · 执行端 IDE）**：`node tools/scripts/capture-dialog-template-preview.mjs` 成功产出统一短模版 404 后的 7 张 750×1334 非空有效 PNG 至 `temp/dialog-template-preview/`（`tall-0`、`tall-2`、`medium-2`、`medium-3`、`short-404`、`short-404-framed`、`short-404-light`；已废除 `short-380`/`short-440-framed`），已使用真实木牌位图（非纸面板降级）。实测字节数（2026-12-09）：`tall-0` 613,924 / `tall-2` 640,241 / `medium-2` 740,225 / `medium-3` 743,416 / `short-404` 803,774 / `short-404-framed` 793,290 / `short-404-light` 916,892（gitignored 未暂存）
- [x] 交互验证：浏览器打开 `?game=beads&dialogPreview=medium-2` 可流畅切换预设/钮数/叉/遮罩/安全框并重播 Q 弹入出场动效

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1218` 完成状态与审图结论（短模版最终定稿高度 404，二次盲审 PASS 零 P0/P1，2 条非阻断 P2 备忘；解锁包 2/3）
- [x] `pnpm run kb:sync -- --task=WXG-T-1218` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0，活跃 253，nextId 257）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推，⛔ 不夹带工作树预存脏件），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
