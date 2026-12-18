# Tasks: Beads Phase 3 Midou 4-Scene, Craft Stamps & Daily Prep UI (`P3-B2`)

> 关联 Spec：`production/specs/beads-phase3-cat-stamps-prep-ui/spec.md` ｜ Task ID：`WXG-T-1334`（收编 `WXG-T-1226` / `1236` / `1237` UI 段）

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-phase3-cat-stamps-prep-ui/`：
1. 完整阅读 `production/specs/beads-phase3-cat-stamps-prep-ui/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-045` / `K-051` / `K-186` / `K-208` / `K-253` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁止在 `games/beads/src/` 新建 `.ts`、严禁触碰 `beads-shell.ts` / `meta-save-schema.ts` / `meta-state.ts` / `cloud-sync.ts` / `ad-placements.ts` / `tuning/daily-challenge.ts` / `systems/daily-challenge.ts` / `analytics-feature.ts`、既有测试文件与 `ui-golden` 夹具）；注意工作树若存在并发 `P3-C3` 文件修改须严守 K-045 隔离（若必须改动白名单外文件，立即停下回报）。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、定向 vitest（含 `cat-stamps-prep-ui`、`signin-content`、`gallery`、`poster-share`、`dialog-content-menu`、`meta-menu-wall`、`beads-shell`、`ui-golden`）与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 登记咪豆 6 键纹理常量、4 场景几何与宿主/Harness 映射
  - [ ] SubTask 1.1: 在 `games/beads/src/config/tuning/menu.ts` 导出 `SHOP_CAT_TEXTURES`（6 键）与 `SHOP_CAT_SCENE_BOXES`
    - **目标文件**：`games/beads/src/config/tuning/menu.ts`
    - **具体改法**：按 `spec.md §3.1` 导出 `SHOP_CAT_TEXTURES` 与 `SHOP_CAT_SCENE_BOXES`（⛔ 不写入 `MENU_TEXTURES`，避免 `check:cocos-mask` 误扫未打包测试项）
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.2: 在 `beads-blit-carrier.ts`、`serve-harness.mjs` 与 `dev/harness/main.ts` 完成 6 键纹理映射
    - **目标文件**：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`、`tools/scripts/serve-harness.mjs`、`dev/harness/main.ts`
    - **具体改法**：按 `spec.md §3.1` 在 `BITMAP_ASSETS` 登记 6 条 `cat/style{2,5}/cat_midou_*`；在 `serve-harness.mjs` 新增 `/cat-assets/` 映射并在 `dev/harness/main.ts` 登记 6 条路径
    - **验证命令**：`pnpm run typecheck`

- [ ] Task 2: 扩展 ViewModel 类型契约并实现咪豆纯绘制原语 `drawShopCat`
  - [ ] SubTask 2.1: 扩展 `meta-types.ts` 可选投影、`ShopCatViewData.styleSet?` 与 10 个 `MetaAction`
    - **目标文件**：`games/beads/src/view/meta-types.ts`
    - **具体改法**：按 `spec.md §3.2` 仅追加可选字段与新动作枚举，确保所有既有字面量零报错、行为零变化
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 2.2: 在 `wood-controls.ts` 实现 `shopCatTextureId` 与 `drawShopCat`
    - **目标文件**：`games/beads/src/view/wood-controls.ts`
    - **具体改法**：按 `spec.md §3.3` 实现 6 姿态↔双套纹理映射、1:1 底居中绘制、程序化呼吸/挤压微动效（`reduceMotion` 静止）、气泡渲染（零裸 hex、走 `frame*`、零分配）以及未就绪/不可见时返回 `false` 零绘制命令
    - **验证命令**：`pnpm run typecheck`

- [ ] Task 3: 接入咪豆场景 1（主菜单）与场景 4（成品明信片）
  - [ ] SubTask 3.1: 扩展 `meta-layout.ts` `AnchoredMenuGeo`（`catBox` / `catBubbleBox`）与 `shopCatMenuHitBox`
    - **目标文件**：`games/beads/src/view/meta-layout.ts`
    - **具体改法**：按 `spec.md §3.7` 从 `SHOP_CAT_SCENE_BOXES` 计算 `catBox` 与 `catBubbleBox`，导出 `shopCatMenuHitBox(a)`；不改动 `menuLayoutAnchored.buttons` 既有 12 钮列表
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-menu-wall.test.ts tests/beads-shell.test.ts`
  - [ ] SubTask 3.2: 在 `meta-menu.ts` 与 `poster-view.ts` 接入场景 1 与场景 4 绘制
    - **目标文件**：`games/beads/src/view/meta-menu.ts`、`games/beads/src/view/poster-view.ts`
    - **具体改法**：按 `spec.md §3.4` 在 `drawMenuAnchored` 与 `buildPosterRenderModel` 接入可选 `shopCat` 绘制；`shopCat` 缺省或不可见时零新增命令
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/poster-share.test.ts tests/ui-golden.test.ts`

- [ ] Task 4: 实现「工坊日历｜每日备料单」双页签只读视图与同源布局
  - [ ] SubTask 4.1: 在 `signin-content.ts` 实现 `dailyPrepCardBoxes`、`dailyPrepChestBox` 与双页签绘制（含场景 2 咪豆）
    - **目标文件**：`games/beads/src/view/signin-content.ts`
    - **具体改法**：按 `spec.md §3.5` 保留 `signinTab === undefined && dailyPrep === undefined` 原 `medium` 兼容性分支；双页签态统一切 `tall` 模版，绘制顶部「工坊日历｜每日备料单」双页签、日历页（7 格 + 咪豆）与备料页（3 任务卡 + 仅 `canSwapTaskAd` 显「换」钮 + 7 格周宝箱 + 咪豆）；全坐标走 `frame*`、零裸 hex
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/signin-content.test.ts`
  - [ ] SubTask 4.2: 在 `meta-layout.ts` 与 `meta-view.ts` 升级 `signinLayout` 与透传参数
    - **目标文件**：`games/beads/src/view/meta-layout.ts`、`games/beads/src/view/meta-view.ts`
    - **具体改法**：按 `spec.md §3.5/§3.7` 扩展 `signinLayout(tab, canSwap)` 与 `metaLayout`/`hitTestMeta` 末参，做好数值缓存键隔离与 `meta-view.ts` 透传
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/signin-content.test.ts tests/ui-golden.test.ts`

- [ ] Task 5: 实现「作品墙｜手艺印章」双页签只读视图与同源布局
  - [ ] SubTask 5.1: 在 `gallery-view.ts` 实现 `STAMPS_PAGE_SIZE`、`stampsTotalPages`、`stampsCardBoxes`、`stampsPagerBoxes` 与双页签绘制（含场景 3 空态咪豆）
    - **目标文件**：`games/beads/src/view/gallery-view.ts`
    - **具体改法**：按 `spec.md §3.6` 保留 `galleryTab === undefined && stamps === undefined` 原兼容性分支；双页签态绘制顶部「作品墙｜手艺印章」页签（`hasUnread` 亮红点）、作品墙（整体下移 `GALLERY_TAB_OFFSET = 68` + 空态咪豆）与印章册（2×4 8 枚/页分页、汇总条、未读红点、`drawWoodPager`）
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts tests/dialog-content-menu.test.ts`
  - [ ] SubTask 5.2: 在 `meta-layout.ts` 与 `meta-view.ts` 升级 `galleryLayout` 与透传参数
    - **目标文件**：`games/beads/src/view/meta-layout.ts`、`games/beads/src/view/meta-view.ts`
    - **具体改法**：按 `spec.md §3.6/§3.7` 扩展 `galleryLayout(tab, page, totalCount)`，注册页签、`stamps-page-prev`/`next` 与作品墙偏移热区，与 `drawGalleryPage` 同源消费
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts tests/dialog-content-menu.test.ts tests/ui-golden.test.ts`

- [ ] Task 6: 编写全链路回归单测、同步镜像并完成仓内门禁自验
  - [ ] SubTask 6.1: 新增 `games/beads/tests/cat-stamps-prep-ui.test.ts`
    - **目标文件**：`games/beads/tests/cat-stamps-prep-ui.test.ts`
    - **具体改法**：按 `spec.md §6` 覆盖咪豆 4 场景（双套、气泡、对局 0 节点、未就绪 0 指令、`reduceMotion`、12 钮零重叠）、工坊日历/备料单双页签（含 `canSwapTaskAd` 零幽灵热区）、展厅/16 枚印章分页与红点、K-186 补间缩放、零裸 hex 及 6 键纹理文件存在性断言
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/cat-stamps-prep-ui.test.ts tests/signin-content.test.ts tests/gallery.test.ts tests/poster-share.test.ts tests/dialog-content-menu.test.ts tests/meta-menu-wall.test.ts tests/beads-shell.test.ts tests/ui-golden.test.ts`
  - [ ] SubTask 6.2: 同步 Cocos 镜像、跑全量门禁与更新 `checklist.md`
    - **目标文件**：`production/specs/beads-phase3-cat-stamps-prep-ui/checklist.md`
    - **具体改法**：运行 `pnpm run framework:sync`、`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run framework:sync:check && pnpm run check:assets && pnpm run check:links && pnpm run check:tasks` 与 `pnpm run test` / `pnpm run verify`，确认咪豆 6 孤儿清零且零死登记（当前 8 项匠艺珠面孤儿留归 `P3-C4` 属预期），勾选 `checklist.md` §1–§4
    - **验证命令**：`pnpm run framework:sync:check && pnpm run check:arch && pnpm run typecheck`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 2
- Task 5 depends on Task 2
- Task 6 depends on Task 3, Task 4, Task 5

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
