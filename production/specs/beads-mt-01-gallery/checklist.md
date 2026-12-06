# Checklist: TODO-MT-01 我的拼豆展厅（Gallery）主菜单子页

> 关联：`production/specs/beads-mt-01-gallery/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1186`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未夹带工作树并发脏文件 `games/beads/package.json`）
- [ ] 导出类型、函数签名、枚举、常量与 `spec.md §3` 完全一致（含 `FirstClearRecord`、`SAVE_VERSION = 7`、`migrateV6ToV7`、`drawBeadFace(..., ironed)`、`GALLERY_GEO`、`MetaOverlay` / `MetaAction` 增项）
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（无海报分享/禅意重拼/每日挑战/IAA/新发奖/新切图）

## 2. 工程红线（L1–L5、§20 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src/**` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；墙钟经 `clock` 注入；`buildRenderModel()` 只读、视图层不持有游戏状态且 `gallery-view.ts` 仅 `import type` 依赖 `save-schema.ts`
- [ ] UI 架构 §20：`view/` 内零 `overlay ===` / `phase ===` 判断（均走 `META_PAGES` / `BASE_PAGE` / `LAYOUT_BUILDERS` 表查）；绘制与命中同源；路由全走 `PhaseRouteBinder`（`Navigator`）
- [ ] 性能与数据驱动：热路径零不必要对象分配（`_gallerySlots` / `_galleryLevels` / `_galleryOwnedStyles` 预分配复用）；零新增裸 `#rrggbb` 与 `rgba(...)`；`palette.ts` 59 键锁未改动；`systems-index.md §3` 零改动；全部展厅交互热区 ≥ `TOUCH_MIN`（88）且两两零重叠

## 3. 测试覆盖与自动化门禁
- [ ] `games/beads/tests/gallery.test.ts` 真实断言了 `spec.md §6` 全部 6 组功能场景（主路径、边界/空态、越界章节、未通格拦截、未拥有材质锁态不改全局设置、首通记录不可变、老档 v6→v7 优雅降级、云合并可交换/幂等、热区几何、零玩法事件与零扣心）
- [ ] 既有测试锁适配（`save-schema` / `cloud-sync` / `meta-menu-wall` / `beads-shell` / `save-pointer-identity` / `smart-cadence` / `bead-style-settings` / `skin-system`）均未削弱原语义
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest` 用例全绿（无跳过/假绿）
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像
- [ ] 已运行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（所有新增/改动 `games/beads/src/**` 均已镜像至 `games/beads/cocos/assets/scripts/game/**`）
- [ ] 已在干净提交锚运行官方 `ui-golden-capture.ts` 重抓金样本：确认仅 `main-menu` 1 态变化、其余 10 态 sha 逐字节不变、盘面封箱 `wxg-t-211-s3-seal.json` 零漂移
- [ ] 已在 `docs/architecture/ui-architecture-beads.md §12` 登记 `main-menu` 金样本漂移归因

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1186` 完成状态与实测摘要；`production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` 已勾选 `TODO-MT-01`
- [ ] `pnpm run kb:sync -- --task=WXG-T-1186` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推，未夹带并发脏文件），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
