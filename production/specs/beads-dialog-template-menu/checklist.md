# Checklist: 对话框统一样式模版 · 包 2（菜单侧 11 弹窗全量迁移）

> 关联：`production/specs/beads-dialog-template-menu/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1220`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增生产 `.ts` 文件、未夹带任何工作树预存脏件）
- [ ] 导出类、函数签名、枚举、常量与 `spec.md §3` 完全一致（`computeDialogLayout` 下沉 `config/tuning/dialog.ts` 且 `view/dialog-template.ts` 原样 re-export）
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改对局侧 7 弹窗、回放卡与 `check-architecture.mjs`）

## 2. 工程红线（L1–L6、§20 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 未改动，`games/beads/src` 无 `import 'cc'`
- [ ] L4/L5/L6：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态；`systems/` 无反向 import `view/`、零循环依赖
- [ ] §20 UI 架构守则：零新增裸 hex/`rgba()`；`view/` 零 `phase`/`screen`/`overlay ===` 比较（`ModalPhase` 变量恒名 `modalState`）；全部 11 弹窗绘制与命中同源（§20-4）
- [ ] 热路径零分配：复用模块级按钮缓冲与布局缓存，无每帧 `new`/`.map`/`.filter`；全部子件经 `frameX/frameY/frameLen/frameFont` 换算（K-186）；`clip`/`unclip` 零叠套（`checkUiContainerOrder` 零报错）

## 3. 测试覆盖与自动化门禁
- [ ] 11 个菜单弹窗源码内零残留直接调用 `drawDialogPlate`/`drawDialogTitle`/`drawDialogClose`（全部经 `drawDialogTemplate`）
- [ ] `dialog-template-menu.test.ts` 与关联测试真实断言正常路径、高屏居中、边界/空态、叠层、Q 弹动效、深蓝灰渐变遮罩与好友榜前置 `rank:scrim` 容器（未削弱既有断言）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest` 用例全绿（无跳过/假绿）
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像
- [ ] `docs/architecture/ui-architecture-beads.md §12` 已登记本包全部预期视觉统一项（标题暖杏金 / 居中 / 底部按钮行 / 选关撤底钮 / 签到加叉与格高调整 / 深蓝灰动态遮罩）
- [ ] 已使用官方 `ui-golden-capture.ts --dump` 重抓金样本（禁止手改夹具），且确认 `main-menu` 与对局 6 态 `sha` 逐字节零漂移
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1220` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1220` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
