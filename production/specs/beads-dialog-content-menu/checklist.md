# Checklist: 对话框中间内容区重设计 · 包 1（菜单侧 6 弹窗内容样式升级）

> 关联：`production/specs/beads-dialog-content-menu/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1246`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增生产 `.ts` 文件、未触碰任何工作树预存脏件）
- [ ] **通用外壳零改动硬约束**：`dialog-template.ts` / `dialog-shell.ts` / `wood-controls.ts` / `DIALOG_PRESETS` / `DIALOG_BUTTON_ROW` / 所有热区布局文件零改动
- [ ] `WOOD_CONTROL_INK` 新增色 token 与 `DIALOG_CONTENT_TEXTURES`（4 菜单键）与 `spec.md §3` 完全一致；`view/palette.ts` 零改动
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改对局侧弹窗、未改金样夹具）

## 2. 工程红线（L1–L6、§20 与性能）
- [ ] L1：未手工编辑或创建任何 `.scene` / `.prefab` / `.meta`（4 枚投放 PNG 留待 Cocos Creator 自动导入并核 `type: "sprite-frame"`，K-255）
- [ ] L2/L3：`packages/framework/src/core/**` 未改动，`games/beads/src` 无 `import 'cc'`
- [ ] L4/L5/L6：未使用 `Math.random()`；视图只读无游戏状态；零循环依赖
- [ ] §20 UI 架构守则：`view/` 零裸 hex/`rgba()`；绘制与命中热区同源；`clip`/`unclip` 零叠套
- [ ] 热路径零分配：内容腿复用模块级槽位、零帧内 `new`/`.map`/`.filter`/闭包；全部坐标/圆角/线宽/字号经 `frameX/frameY/frameLen/frameFont` 换算（K-186）；4 枚切图均经 `menuBitmapReady` 门控并带程序化降级腿（K-253）

## 3. 测试覆盖与自动化门禁
- [ ] `tests/dialog-content-menu.test.ts` 真实断言 4 枚切图真/假双腿、M11a/b 无白底、缩放帧不越 `content` 盒
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:assets` 通过（`孤儿 0 | 断链 0 | 死登记 0`）
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest` 用例全绿且 `tests/ui-golden.test.ts` **13/13 零漂移 PASS**
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉登记与镜像同步
- [ ] `docs/architecture/ui-architecture-beads.md §12` 已登记 `WXG-T-1246` 菜单 6 弹窗内容区视觉升级（注明 11 态金样零漂移）
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1246` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1246` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
