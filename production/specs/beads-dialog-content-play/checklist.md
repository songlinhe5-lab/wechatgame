# Checklist: 对话框中间内容区重设计 · 包 2（对局侧 4 弹窗内容样式升级与真机验证）

> 关联：`production/specs/beads-dialog-content-play/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1247`
> 执行端 2026-12-11 施工（`e935c24d` / `af34e579` / `373c7c44`）+ 一轮返工（`79c3c5b8`，T-Fix-01..04）；盲审端（Antigravity · wxgame-handoff-review）2026-12-11 **二轮盲审 PASS（零 P0 / 零 P1）**并完成 §6 收尾闭环（§5 真机 `[R]` 项待物理机与 Cocos Creator 执行）。

## 1. 契约与白名单
- [x] 强前置 `WXG-T-1246` 已合入；全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增生产 `.ts` 文件、未触碰任何工作树预存脏件；§4 已按用户 2026-12-11 裁定扩登 `tuning/menu.ts` 三 BAND 常量）
- [x] **通用外壳零改动硬约束**：`dialog-template.ts` / `dialog-shell.ts` / `wood-controls.ts` / `DIALOG_PRESETS` / `DIALOG_BUTTON_ROW` / 所有底部按钮热区零改动
- [x] `DIALOG_CONTENT_TEXTURES`（7 键全齐，另含包 1 `adIcon` 共 8 键，`dialog-content-play.test.ts` Scenario 1 逐键守）与 `spec.md §3` 完全一致；`view/palette.ts` 零改动
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改 P01–P04 与菜单侧弹窗）

## 2. 工程红线（L1–L6、§20 与性能）
- [x] L1：未手工编辑或创建任何 `.scene` / `.prefab` / `.meta`（3 枚投放 PNG 留待 Cocos Creator 自动导入并核 `type: "sprite-frame"`，K-255）
- [x] L2/L3：`packages/framework/src/core/**` 未改动，`games/beads/src` 无 `import 'cc'`
- [x] L4/L5/L6：未使用 `Math.random()`；视图只读无游戏状态；零循环依赖
- [x] §20 UI 架构守则：`view/` 零裸 hex/`rgba()`；绘制与命中热区同源；`clip`/`unclip` 零叠套
- [x] 热路径零分配：内容腿复用模块级槽位、零帧内 `new`/`.map`/`.filter`/闭包；全部坐标/圆角/线宽/字号经 `frameX/frameY/frameLen/frameFont` 换算（K-186）；3 枚切图均经 `menuBitmapReady` 门控并带程序化降级腿（K-253）

## 3. 测试覆盖与自动化门禁
- [x] `tests/dialog-content-play.test.ts` 真实断言 3 枚切图真/假双腿、P05 拱形三星、P06 双列子卡、P07 零白纸行与零三色横杠、P08a 提示文案与框、缩放帧不越界（17/17 绿）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread` 通过
- [x] `pnpm run check:assets` 通过（全部上线，报 `孤儿 0 | 断链 0 | 死登记 0`）
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）—— 实测 **25 PASS / 1 FAIL**：唯一红 `test` = beads 8 例预存红（并行使已提交批引入，干净 `5f12d946` 复跑同红，K-243 只报不修；`typecheck` 已回绿）

## 4. 视觉登记、金样官采与镜像同步
- [x] `docs/architecture/ui-architecture-beads.md §12` 已登记 `WXG-T-1247` 对局 4 弹窗内容区视觉升级
- [x] 已在干净隔离 worktree 使用官方 `ui-golden-capture.ts` 重抓金样（禁止手改夹具），两遍确定性一致，仅 `clear` / `sprint-settle` / `finish` 三态更新，其余 **8 态** `sha` 逐字节零漂移（锚 `5f12d946`，白名单 patch 打入，预存脏件未裹挟）
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 真机验证收口 `[R]`（包 1 + 包 2 均盲审 PASS 后由用户/本地真机链路执行）
- [ ] `[R]` 打开 Cocos Creator 3.8 LTS，让编辑器自动扫描 `games/beads/cocos/assets/textures/detail/` 下新增 7 枚 PNG 并自动生成 `.meta`（⛔ 禁手写，L1）
- [ ] `[R]` 逐件核验 7 枚 `.png.meta` 内 `userData.type === "sprite-frame"`（**K-255**：确保不是 `texture`，否则 `SpriteFrame` 运行期加载返回 null 导致真机回退程序化腿）
- [ ] `[R]` 运行 `pnpm run build:cocos`（release 基线档）与 `pnpm run check:size`（确认 beads 主包 ≤ **4096 KB** 红线，7 枚量化件理论增量 +112.7 KB）
- [ ] `[R]` 运行 `pnpm run check:cocos-mask` 确认构建产物全绿
- [ ] `[R]` 微信开发者工具真机预览扫码，在物理机上逐屏目检全部 10 个升级弹窗（M08/M09/M10/M06/M11a/M11b/P05/P06/P07/P08a）：确认 7 枚透明切图无白/绿边、无裁切溢出、木牌底板/标题/底钮 100% 保持原样、热区点击灵敏

## 6. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1247` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1247` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0，活跃 255，nextId 259）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证（施工 `e935c24d..373c7c44` + 返工 `79c3c5b8` + 收尾闭环批）
