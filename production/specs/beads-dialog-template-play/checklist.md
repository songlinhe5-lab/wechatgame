# Checklist: 对话框统一样式模版 · 包 3（对局侧 7 弹窗 + 回放结束卡 + §20-1 收紧）

> 关联：`production/specs/beads-dialog-template-play/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1222`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增生产 `.ts` 文件、未夹带任何工作树预存脏件）
- [x] 导出类、函数签名、枚举、常量与 `spec.md §3` 完全一致（含 `DialogTitleKey` 新增 `replayEnd`/`demoEnd`、`rank-view.ts` 撤 `inlineScrim`、`PhaseModal` 增 `'rank'`；T-Fix-01 已修：`drawSprintSettle` `contentFrame/clipContent` 置真 + 统计行奶油白、`FINISH_BTN_BUF[1]` variant `'confirm'`，四处深木底字色统一 `WOOD_CONTENT_TEXT`+`TEXT_SHADOW_DARK`，`fda917ac`）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未删旧底板资产/未碰已闭环菜单 10 弹窗/未改 `§3` 冻结值/未代处 `wood-controls.ts` 脏件）

## 2. 工程红线（L1–L6、§20 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 未改动，`games/beads/src` 无 `import 'cc'`
- [x] L4/L5/L6：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态；`game/`/`systems/` 无反向 import `view/`、零循环依赖
- [x] §20 UI 架构守则：零新增裸 hex/`rgba()`；`view/` 零 `phase`/`screen`/`overlay ===` 比较（`ModalPhase` 变量恒名 `modalState`）；全部 8 弹窗绘制与命中同源（§20-4）
- [x] §20-1 机械锁死：`tools/scripts/check-architecture.mjs` 禁止非 `UI_KIT_FILES` 直调 `DialogShell` 四件套，且 `check:arch:selftest` 正反用例全绿
- [x] 热路径零分配：复用模块级按钮缓冲与布局缓存，无每帧 `new`/`.map`/`.filter`；全部子件经 `frameX/frameY/frameLen/frameFont` 换算（K-186，含 `rank-view.ts` P2 补齐）；`clip`/`unclip` 零叠套（`checkUiContainerOrder` 零报错；T-Fix-02/03 已修：8 处内容回调具名函数化 + 同帧槽位、finish 色带三段直绘、replay-page 撤双重换算、pause 圆角与字影 `frameLen` 同比，`fda917ac`）

## 3. 测试覆盖与自动化门禁
- [x] 全仓非 `UI_KIT_FILES` 源码内零残留 `drawDialogPlate`/`drawDialogTitle`/`drawDialogClose`/`drawDialogActionButton` 直调
- [x] `dialog-template-play.test.ts` 与关联测试真实断言 8 弹窗模版渲染、高屏 `750×1625` 居中与命中、3 处新增右上叉、8 组平级前置 `{name}:scrim` 容器、Q 弹动效、`reduceMotion` 与边界态（未削弱既有断言；T-Fix-04 已补 4 条真帧断言 = buyConfirm / replay-end bot-demo / rank 压顶回弹 / pause 入场中途帧，21/21 绿，`fda917ac`）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run selftest:fast` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `pnpm run cocos:check` 通过
- [x] 干净隔离树全量 `beads` `vitest` 全绿（含 `dialog-template-play` 与 `ui-golden` 13/13，零跳过/假绿）
- [x] `pnpm run verify` 全量门禁通过（若主树仍留用户预存 `wood-controls.ts` 脏件，按已提交态在干净隔离树复验 `verify` 并显式披露主树外部预存项）

## 4. 视觉 / 金样本 / 框架镜像
- [x] `docs/architecture/ui-architecture-beads.md §12` 已登记包 3 全部预期视觉变更（`pause`/`clear`/`fail`/`sprint-settle`/`finish` 5 态 + 官采锚号，零改标题行）
- [x] 已在干净隔离 worktree 用官方 `ui-golden-capture.ts --dump` 重抓金样本（禁止手改夹具、禁止带入 `wood-controls.ts` 脏件），且确认 `main-menu`/`play` 与菜单 4 态 `sha` 逐字节零漂移
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1222` 完成状态与实测摘要（二轮盲审 `2cb065aa..349003f1` **PASS · 零 P0/P1/P2**，主理人 Neon 2026-12-10 收口）
- [x] `pnpm run kb:sync -- --task=WXG-T-1222` 已执行并记录沉淀统计（活跃 255，新增 0 / 修改 0 / 激活 0 / 归档 0，nextId 259）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
