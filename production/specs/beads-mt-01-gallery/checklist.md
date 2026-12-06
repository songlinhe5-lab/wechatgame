# Checklist: TODO-MT-01 我的拼豆展厅（Gallery）主菜单子页

> 关联：`production/specs/beads-mt-01-gallery/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1186`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未夹带工作树并发脏文件 `games/beads/package.json`）
- [x] 导出类型、函数签名、枚举、常量与 `spec.md §3` 完全一致（含 `FirstClearRecord`、`SAVE_VERSION = 7`、`migrateV6ToV7`、`drawBeadFace(..., ironed)`、`GALLERY_GEO`、`MetaOverlay` / `MetaAction` 增项）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（无海报分享/禅意重拼/每日挑战/IAA/新发奖/新切图）

## 2. 工程红线（L1–L5、§20 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src/**` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；墙钟经 `clock` 注入；`buildRenderModel()` 只读、视图层不持有游戏状态且 `gallery-view.ts` 仅 `import type` 依赖 `save-schema.ts`
- [x] UI 架构 §20：`view/` 内零 `overlay ===` / `phase ===` 判断（均走 `META_PAGES` / `BASE_PAGE` / `LAYOUT_BUILDERS` 表查）；绘制与命中同源；路由全走 `PhaseRouteBinder`（`Navigator`）
- [x] 性能与数据驱动：热路径零不必要对象分配（`_gallerySlots` / `_galleryLevels` / `_galleryOwnedStyles` 预分配复用）；零新增裸 `#rrggbb` 与 `rgba(...)`；`palette.ts` 59 键锁未改动；`systems-index.md §3` 零改动；全部展厅交互热区 ≥ `TOUCH_MIN`（88）且两两零重叠

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/gallery.test.ts` 真实断言了 `spec.md §6` 全部 6 组功能场景（主路径、边界/空态、越界章节、未通格拦截、未拥有材质锁态不改全局设置、首通记录不可变、老档 v6→v7 优雅降级、云合并可交换/幂等、热区几何、零玩法事件与零扣心）
- [x] 既有测试锁适配（`save-schema` / `cloud-sync` / `meta-menu-wall` / `beads-shell` / `save-pointer-identity` / `smart-cadence` / `bead-style-settings` / `skin-system`）均未削弱原语义
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过（frozen-values 的 SKIP 为门自身列出的非原子值 / 不可解析文档等式，非本单引入）
- [x] 定向 `vitest` 通过 —— 11 文件 248 通过 / 1 既有跳过（T-267 未落码探针，非本单新增）；金样本 + 展厅 22/22 通过
- [x] `pnpm run verify` 全量门禁通过 —— 26 步全执行，PASS 26 / WARN 0 / SKIP 0 / FAIL 0

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已运行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（所有新增/改动 `games/beads/src/**` 均已镜像至 `games/beads/cocos/assets/scripts/game/**`）
- [x] 已在干净提交锚 `58c14c05` 的 detached worktree 运行官方 `ui-golden-capture.ts` 重抓金样本（两遍逐态自证 PASS）：2026-12-06 用户裁定改口径为 5 态漂移（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin`，各 +1 rect +1 text），其余 6 态 sha 逐字节不变；盘面封箱 `wxg-t-211-s3-seal.json` 零漂移
- [x] 已在 `docs/architecture/ui-architecture-beads.md §12` 登记 5 态金样本漂移归因，并与夹具同笔提交；`spec.md §4/§6` 已按用户裁定破例外同步改口径

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1186` 完成状态与实测摘要；`production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` 已勾选 `TODO-MT-01`
- [x] `pnpm run kb:sync -- --task=WXG-T-1186` 已执行并记录沉淀统计（活跃 249 / 归档 0；新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推，未夹带并发脏文件 `games/beads/package.json`），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 独立盲审记录（Neon）
- **一轮盲审（2026-12-06，range `a182113e..4def5d6d`）**：裁定 **FAIL**，挂接返工提交 `f86c6a94`（共 5 项：`T-Fix-01` 章内收藏比缺失、`T-Fix-02` tasks.md L12 残留 1 态口径、`T-Fix-03 [P0]` `_refreshGallery` 误按槽下标读区间数组 `arc.levelRefs` 致每章 8/9 关丢失、`T-Fix-04` `galleryCardSeq`/`OPEN_ARCS`/`_cancelPageFx` 三项契约偏离、`T-Fix-05` 红字压作品与 `clearedAtMs===0` 孤立分隔符 + 副标题作品名）。
- **二轮盲审（2026-12-06，range `f86c6a94..7b378792`）**：裁定 **PASS（零缺陷）**——返工提交 `7b378792`（7 文件全落白名单，零触碰并发脏文件）完整清零 `T-Fix-01..05`；独立复跑定向 vitest 12 文件 **264 passed ｜ 1 skipped**（含 `gallery.test.ts` 12/12 与 `ui-golden.test.ts` 13/13）、`verify-all.mjs` **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**、`kb:sync` 活跃 249（新增 0 / 修改 0 / 激活 0 / 归档 0）。
