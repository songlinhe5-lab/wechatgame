# Checklist: 对话框中间内容区重设计 · 包 1（菜单侧 6 弹窗内容样式升级）

> 关联：`production/specs/beads-dialog-content-menu/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1246`
> 执行端（CodeBuddy · wxgame-handoff-exec）2026-12-11 施工（`3aea656d`）+ 一轮返工（`45cce1a8`，T-Fix-01..04）；盲审端（Antigravity · wxgame-handoff-review）2026-12-11 **二轮盲审 PASS（零 P0 / 零 P1）**并完成 §5 收尾闭环。

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增生产 `.ts` 文件、未触碰任何工作树预存脏件：`arcs.ts` / `levels-data.ts` / `tuning/level-detail.ts` / `games/beads/package.json` 全程未动）
- [x] **通用外壳零改动硬约束**：`DIALOG_PRESETS` / `DIALOG_BUTTON_ROW` / 所有热区布局文件零改动；`dialog-template.ts` / `dialog-shell.ts` / `wood-controls.ts` 仅增可选 `leadingIcon` / `leadingIconSize` 纯增量透传（缺省 `undefined` 时既有调用逐字节等价，`tests/dialog-template-menu.test.ts` + `tests/ui-golden.test.ts` 13/13 实证）
- [x] `WOOD_CONTROL_INK` 新增色 token 与 `DIALOG_CONTENT_TEXTURES` 与 `spec.md §3` 完全一致；`view/palette.ts` 零改动。⚠ Spec 文首「10 个键值」为陈旧措辞，以 `§3.1` 表 **13 token** 为准；`BITMAP_ASSETS` / `MENU_FILE` 按 `§3.2` / Task 1.2 登记 **5 键**（4 菜单键 + `adIcon`；§4「4 条」措辞同理以 5 键为准）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改对局侧弹窗、未改金样夹具）

## 2. 工程红线（L1–L6、§20 与性能）
- [x] L1：未手工编辑或创建任何 `.scene` / `.prefab` / `.meta`（5 枚投放 PNG 留待 Cocos Creator 自动导入并核 `type: "sprite-frame"`，K-255）
- [x] L2/L3：`packages/framework/src/core/**` 未改动，`games/beads/src` 无 `import 'cc'`
- [x] L4/L5/L6：未使用 `Math.random()`；视图只读无游戏状态；零循环依赖
- [x] §20 UI 架构守则：`view/` 零裸 hex/`rgba()`（色单源 = `config/wood-palette.ts` + `withAlpha` 预派生）；绘制与命中热区同源；`clip`/`unclip` 零叠套
- [x] 热路径零分配：内容腿复用模块级槽位与模块级预派生色、零帧内 `new`/`.map`/`.filter`/闭包；全部坐标/圆角/线宽/字号经 `frameX/frameY/frameLen/frameFont` 换算（K-186，含 `tests/dialog-content-menu.test.ts` 补间帧同轴断言实证）；5 枚切图均经 `menuBitmapReady` 门控并带程序化降级腿（K-253）

## 3. 测试覆盖与自动化门禁
- [x] `tests/dialog-content-menu.test.ts`（9 例）真实断言 5 键资产一致性、切图真/假双腿、M11a/b 无白底 `pal.panel`、补间缩放帧不越牌框、外壳冻结零 diff
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:assets` 通过（`孤儿 0 | 断链 0 | 死登记 0`）
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest` 用例全绿且 `tests/ui-golden.test.ts` **13/13 零漂移 PASS**（含 dialog-content-menu 9 例 / dialog-template-menu / gallery 12 / poster-share+zen-mode 30 / daily-challenge 27 / arc-stamina-refill+skin-system 25+1 skip / rank-panel+dialog-center 31）
- [x] `pnpm run verify` **PASS 25 / WARN 0 / SKIP 0 / FAIL 1** —— 唯一 FAIL = `test` 聚合内 **8 个存量红**（`dialog-template` ×2 / `dialog-btn-variant` / `fail-confirm` / `p3-pressed-shelf` ×2 / `powerup-buy-confirm` / `sprint-settle`），已用 stash 在 HEAD `b77cbdd2`（未含本包改动）复证**完全同名单**；上述测试文件均不在本包 §4 白名单内，按 K-243「存量红只报不修」移交规划端/盲审端裁决

## 4. 视觉登记与镜像同步
- [x] `docs/architecture/ui-architecture-beads.md §12` 已登记 `WXG-T-1246` 菜单 6 弹窗内容区视觉升级（注明 11 态金样零漂移）
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1246` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1246` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0，活跃 255，nextId 259）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证（施工 `3aea656d` + 返工 `45cce1a8` + 收尾闭环批）
