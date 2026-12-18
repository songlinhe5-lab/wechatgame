# Checklist: Beads Phase 3 Midou 4-Scene, Craft Stamps & Daily Prep UI (`P3-B2`)

> 关联：`production/specs/beads-phase3-cat-stamps-prep-ui/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1334`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零触碰 `beads-shell.ts`、`meta-save-schema.ts`、`meta-state.ts`、`cloud-sync.ts`、`ad-placements.ts`、`tuning/daily-challenge.ts`、`systems/daily-challenge.ts`、`analytics-feature.ts` 与并发 `P3-C3` 文件）
- [x] 未在 `games/beads/src/` 下新建任何 `.ts` 文件（避免 `.ts.meta` 债）
- [x] `SHOP_CAT_TEXTURES`（6 键）已在 `tuning/menu.ts`、`beads-blit-carrier.ts`、`serve-harness.mjs` 与 `dev/harness/main.ts` 对齐登记，且未污染 `MENU_TEXTURES`
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；全部视图模块保持只读，热路径零临时对象分配与零裸 hex，缩放均过 `frame*`（K-186）
- [x] 对局 `visible=false` / 分包纹理未就绪时 4 场景均返回 0 绘制命令与 0 空框；`shopCatMenuHitBox` 与主菜单 12 按钮零重叠

## 3. 测试覆盖与自动化门禁
- [x] `tests/cat-stamps-prep-ui.test.ts` 真实断言 `spec.md §6` 正常、边界、异常三段场景（未改动既有测试与断言）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`cat-stamps-prep-ui` / `signin-content` / `gallery` / `poster-share` / `dialog-content-menu` / `meta-menu-wall` / `beads-shell` / `ui-golden`）全绿
- [x] `pnpm run test` 全仓全绿；`pnpm run check:assets` 中咪豆 6 项孤儿已清零且 0 死登记（仅余 8 项 `P3-C4` 待接线珠面掩码）

## 4. 视觉 / 金样本 / 框架镜像
- [x] `ui-golden` 13/13 零漂移（缺省投影兼容性门未破坏任何既有金样本状态）
- [x] `pnpm run framework:sync` 与 `pnpm run framework:sync:check` 通过（无 `.meta` 改动）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1334` 完成状态与实测摘要（并解锁 `P3-C4`）
- [x] `pnpm run kb:sync -- --task=WXG-T-1334` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
