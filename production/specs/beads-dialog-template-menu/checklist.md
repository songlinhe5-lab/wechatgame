# Checklist: 对话框统一样式模版 · 包 2（菜单侧 11 弹窗全量迁移）

> 关联：`production/specs/beads-dialog-template-menu/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1220`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增生产 `.ts` 文件、未夹带任何工作树预存脏件）
  <!-- 执行端回传（`9c6ee8fb` 时点）：`git diff --name-status 9685948a..HEAD` 共 44 件 = 15 个 `src/` + 15 个 `cocos/` 镜像（全由 `framework:sync` 产出）+ 7 个 `*.test.ts` + `ui-golden-scenes.ts` + 夹具 JSON + `docs/architecture/ui-architecture-beads.md` + 本 `tasks.md`，全部在册。另 3 件 `ctx/{BUDGET.md,index.json,budget-exempt.json}` 为 `ctx:check` pre-commit 钩子自动回写的协议产物（含本单 `tasks.md` tok 豁免登记），⛔ 非手改。暂存面逐次 grep 核 `wood-controls|package.json|breakout|profiles/|settings/|cocos.config.json` = 0 命中 ⇒ 零脏件夹带。 -->
- [x] 导出类、函数签名、枚举、常量与 `spec.md §3` 完全一致（`computeDialogLayout` 下沉 `config/tuning/dialog.ts` 且 `view/dialog-template.ts` 原样 re-export）
  <!-- T-Fix-01 把 `sampleDialogMotion` 及其纯数学类型一并下沉 tuning，`view/dialog-template.ts` 原样 re-export（`beads-shell.ts` 改从 `../config/tuning/dialog.js` 取），⛔ 未在 `check-architecture.mjs` 开任何例外。 -->
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改对局侧 7 弹窗、回放卡与 `check-architecture.mjs`）

## 2. 工程红线（L1–L6、§20 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
  <!-- 本单 range 内零 `.scene/.prefab/.meta` 改动；`check:arch` 唯一 WARN = 623 件存量编辑器产物（非本批）。 -->
- [x] L2/L3：`packages/framework/src/core/**` 未改动，`games/beads/src` 无 `import 'cc'`
- [x] L4/L5/L6：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态；`systems/` 无反向 import `view/`、零循环依赖
  <!-- L6 由 T-Fix-01 复位（`beads-shell → view` 运行时依赖消除）；`rank-view.ts` 新增的 `modalState` 是入参而非持有态（`view()` 每帧从 `_clock.phase` 填）。 -->
- [x] §20 UI 架构守则：零新增裸 hex/`rgba()`；`view/` 零 `phase`/`screen`/`overlay ===` 比较（`ModalPhase` 变量恒名 `modalState`）；全部 11 弹窗绘制与命中同源（§20-4）
- [x] 热路径零分配：复用模块级按钮缓冲与布局缓存，无每帧 `new`/`.map`/`.filter`；全部子件经 `frameX/frameY/frameLen/frameFont` 换算（K-186）；`clip`/`unclip` 零叠套（`checkUiContainerOrder` 零报错）
  <!-- T-Fix-02 消除 `level-select-view` 动效帧临时 `cells = []`；SubTask 5.2 的镜像格仍为模块级预分配 9 格（只改「写哪两只字段」为「整只搬运 + 写自有盒」），`scale === 1` 直传原格。 -->

## 3. 测试覆盖与自动化门禁
- [x] 11 个菜单弹窗源码内零残留直接调用 `drawDialogPlate`/`drawDialogTitle`/`drawDialogClose`（全部经 `drawDialogTemplate`）
  <!-- 静态门 = `dialog-template-menu.test.ts` 逐文件去注释后断言含 `drawDialogTemplate(` 且四件套直调零残留（含 `drawDialogActionButton`）。 -->
- [x] `dialog-template-menu.test.ts` 与关联测试真实断言正常路径、高屏居中、边界/空态、叠层、Q 弹动效、深蓝灰渐变遮罩与好友榜前置 `rank:scrim` 容器（未削弱既有断言）
  <!-- 36 例 / 5 describe（本批新增「选关补间帧 ⇒ 九格整只搬运不截断」回归腿 + 变异自证：删 `Object.assign` ⇒ 40 vs 3305 咬红）。 -->
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
  <!-- `check:arch` OK（1 WARN = L1 存量编辑器件，非本批）；`check:es5spread` OK — 314 shipped source file(s)。 -->
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
  <!-- `check:frozen-values` STATUS OK（三方零不一致，SKIP 项见其输出，未当 PASS）；`check:links` / `check:tasks` 在 `verify` 内各自 PASS。 -->
- [x] 定向 `vitest` 用例全绿（无跳过/假绿）
  <!-- 本批定向（主树）：`dialog-template-menu` 36/36 + `arc-level-select{,-page}`/`level-select-view-model`/`meta-menu-wall`/`dialog-center`/`modal-scrim-layer` 93/93；⚠ `ui-golden` 主树 3 红见下一项归因，同一件在干净隔离树 13/13 绿。 -->
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）
  <!-- ⚠ 本项未勾 = 唯一阻塞点，需用户拍板：主树 `verify` 26 项 = **25 PASS + 1 FAIL(`test` exit 1)**，4 红 = `sprint-settle.test.ts:322`（断言中段渐变在 `yMin+5`）与 `ui-golden` signin/sprint-settle/finish。取证：差分全为用户 2026-12-09 未提交脏件 `games/beads/src/view/wood-controls.ts`（渐变上下颠倒）的 `topGrad/midGrad/botGrad` rect y/h，与本包代码零交集 ⇒ 白名单外只报不修（K-243）。**已提交态实质全绿**：同一代码 + 同一夹具在 `.worktrees/t1220-golden` @`2844d7a8` 跑 beads 全量 = 175 files / 2586 passed / 7 skipped，零红。解除条件 = 用户提交或回退该脏件后主树重跑 `pnpm run verify`。 -->
  <!-- **验收口径拍板（2026-12-10 · 用户选口径 1）**：脏件 `wood-controls.ts` 继续留在工作树不动（⛔ 不代提 / 不代回退 / 不代 stash）；本项按「已提交态」口径验收 = 二轮盲审以干净隔离树 beads 全量 175 / 2586 / 7 skipped 零红为门禁结论，主树 4 红单列为**外部预存项**（与本包代码零交集），不作为本包返工依据；待用户自行处置该脏件后补跑主树 `verify` 再回勾本项。 -->
  <!-- **二轮盲审独立复验（2026-12-10 · Neon）**：已自建临时干净隔离 worktree `/tmp/t1220-blind-review` @`f97de2e4` 复验 `beads` 全量 = **175 passed (175) / 2586 passed | 7 skipped (2593)**（含 `ui-golden` 13/13、`sprint-settle` 12/12、`dialog-template-menu` 36/36），验证后已删除临时 worktree；主树复跑 `verify` + 单独复跑 `selftest:fast`（19/19 PASS）= **25/26 PASS**，唯一 `test` 4 红实核全为预存脏件 `wood-controls.ts`；结论 = **PASS**（零 P0/P1，仅 2 条非阻断 P2 记注）。 -->

## 4. 视觉 / 金样本 / 框架镜像
- [x] `docs/architecture/ui-architecture-beads.md §12` 已登记本包全部预期视觉统一项（标题暖杏金 / 居中 / 底部按钮行 / 选关撤底钮 / 签到加叉与格高调整 / 深蓝灰动态遮罩）
  <!-- 「UI-30 补登（包 2）」行 G1–G10（G10 = 补间帧九格截断真缺陷账，⛔ 非可接受漂移）+ 段首「2026-12-10 · WXG-T-1220 · 金样本官采锚号」段落（`9c6ee8fb`）。 -->
- [x] 已使用官方 `ui-golden-capture.ts --dump` 重抓金样本（禁止手改夹具），且确认 `main-menu` 与对局 6 态 `sha` 逐字节零漂移
  <!-- 在干净隔离 worktree @`2844d7a8` 重抓（`capturedFrom` 同字），两遍确定性逐态全等 PASS；`main-menu`/`play`/`pause`/`clear`/`fail`/`sprint-settle`/`finish` sha + total 全等；仅 `level-select`/`level-select-mid`/`settings`/`signin` 四帧变（已逐条登记）；K-248 基线可复现自证 = `.worktrees/t1218-base` @`b84d4f9c` 对旧夹具亦 13/13 绿。 -->
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
  <!-- 同步写入 1 件（`cocos/.../view/level-select-view.ts`）；`framework:sync:check` = 拷贝件与源码一致（beads framework 128 + game 171；breakout 128 + 16）。 -->

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1220` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1220` 已执行并记录沉淀统计（活跃 253，新增 0 / 修改 0 / 激活 0 / 归档 0，nextId 257）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
