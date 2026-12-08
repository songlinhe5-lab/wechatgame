# Checklist: 对话框外壳统一 · 包 B（菜单侧 11 弹窗迁移）

> 关联：`production/specs/beads-dialog-menu-migrate/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1208`

## 0. 开工前置（⛔ 未满足不得开工）

- [x] `git log --grep="WXG-T-1207" --oneline -3` 可见 `WXG-T-1207`（包 A）施工 `ee3a9107` / 盲审收口 `7d95bdbc` 提交（当前刷新基线 `Base Commit = b67fa727`）
- [x] `games/beads/src/view/dialog-shell.ts` 与 `games/beads/src/config/tuning/dialog.ts` 已存在且导出与包 A `spec.md §3` 一致
- [x] 工作树除 `games/beads/package.json` 及存量 `.meta` 脏项（`D games/beads/cocos/assets/themes.meta`、`?? games/beads/cocos/assets/scripts/game/{config/tuning/dialog,view/dialog-shell}.ts.meta`，⛔ 均只报不碰，K-243 + L1）外干净；建议在隔离工作树执行以保金样本重抓干净锚

## 1. 契约与白名单

- [x] 全部修改文件严格落在 `spec.md §4` 白名单内（无越界、无夹带并发未提交改动）
- [x] 迁移映射与 `spec.md §3.1` 逐行一致（11 弹窗 × 底板 / 叉 / 标题 / 按钮），**22 个 `titleKey` 中菜单侧 12 个全部正确**（`skinConfirmBuy` / `skinConfirmEquip` 按 `isBuy` 分流；`staminaEmpty` = `'体力不足'`），`fill` 全部为原值
- [x] **两处共用函数已加 `titleKey` 形参且未改 exported 签名**：`skins-content.ts::drawWoodConfirmShell`（装扮确认 + 体力不足）、`gallery-view.ts::title`（展厅 + 纪念卡）
- [x] 未触碰 `spec.md §5` 任何 Out of Scope 事项（尤其：**未做进出场统一**、**未迁签到底板**、**未迁装扮确认/体力不足的九宫格位图腿**、**未加叉给签到**、**未迁任何内容区文字 / 内容区按钮**）
- [x] 8 个迁移文件内 `drawCloseInset` / `drawModalPlate` / **弹窗级** `drawWoodActionButton` 与**弹窗标题** `builder.text` **零残留**（`grep` 可证；内容区 `builder.text` / 翻页钮 / 装扮馆卡片钮 / `drawSettingsWoodButton` **不算残留**）
- [x] `dialog-shell.ts` / `tuning/dialog.ts` / `palette.ts` / `meta-layout.ts` / `skins-geometry.ts` / `rank-panel.ts` / 任何 `hit*` / `phase-route-binder.ts` / `meta-view.ts` **零改动**（`git diff` 可证）

## 2. 工程红线（L1–L5 与微信小游戏性能）

- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 性能与数据驱动：热路径零不必要对象分配（⛔ 无 `new` / `map` / `filter`）；无遗留无闸门 `console.log`；**零新增裸 hex**；**零未登记魔法数字**（标题字体 / 投影 / 叉几何全部来自包 A 单源）
- [x] 命中与绘制同源（`§20-4`）：**未改任何热区数值**；好友榜命中框**保持静态**（未随 `frame*` 换算）；关闭叉热区仍 ≥ 56²
- [x] 蒙版：**本包未发任何蒙版**；菜单侧 10 条 modal 路由仍由 `phase-route-binder.ts` 声明 `scrimAlpha`（T-1029）；好友榜**保留**既有 `drawModalScrim` 内联调用（未删）
- [x] 容器内通道序恒为 `blit < graphics < labels`；弹窗叠加（`skins → skin-confirm` / `levels → level-detail` / `level-detail → stamina-empty`）仍只画栈顶一张

## 3. 测试覆盖与自动化门禁

- [x] 受影响守卫测试全绿且**未削弱既有断言**：`meta-level-detail` / `level-detail-showcase` / `arc-level-select-page` / `level-select-view-model` / `settings-content` / `skin-system` / `signin-content` / `gallery` / `daily-challenge` / `rank-panel` / `meta-menu-wall` / `menu-plate-title` / `positive-iaa` / `dialog-center` / `modal-scrim-layer` / `ui-warm-paper-tokens`
- [x] 零漂移点（**7 处标题** + 全部弹窗级按钮 + 2 处未迁的九宫格位图腿）迁移前后命令流**逐字节相同**已自证
- [x] 变异自证 M1–M4 各自至少让 1 条定向用例转红，还原后全绿（K-144）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks`、`pnpm run check:golden-reg` 通过
- [x] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像

- [x] **D1–D4 全部已在 `docs/architecture/ui-architecture-beads.md §12` 登记**（位置 / 变更 / 归因 / Task ID / 日期；D1 须注明覆盖**展厅 + 纪念卡**两个弹窗；D4 标 `[R]`）；⛔ 无任何未登记差异；⛔ 未改任何 `##` / `###` 标题行
- [x] 金样本由**官方 `tests/ui-golden-capture.ts` 在干净锚重抓**（⛔ 非手改）；菜单侧 5 态（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin`）差异逐条已登记（实测仅 `level-select` / `level-select-mid` / `settings` 三态 `total +1`，`main-menu` / `signin` 零漂移）
- [x] 对局侧 6 态（`play` / `pause` / `clear` / `fail` / `sprint-settle` / `finish`）**sha 逐字节未漂移**（若漂移 ⇒ 说明误触对局侧，须停下回报）
- [x] 11 态与 `TEN_UNITS`（10 个界面单元）数量与清单**未变**
- [x] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过；`games/beads/cocos/assets/scripts/**` 仅为镜像产物（⛔ 无手改）
- [x] 同步后已检查测试文件无残留 import（已移除音频剪辑 / `.meta` 引用）以防 typecheck 假红
- [x] 真机项 `[R]`：① 位图未注册宿主下 9 处 `drawModalPlate` 缺图腿由纯色 rect 变纸面板（D4）；② 好友榜「有位图腿却内联蒙版」的 T-1029 判例偏离（**只登记不改**）

## 5. 收尾闭环（盲审 PASS 后执行）

> 2026-12-08 `wxgame-handoff-review`（Neon）已对 `be8cdb20`（施工）+ `02d49895`（干净锚官采重抓）完成一轮独立零信任盲审，结论 **PASS（零 P0/P1，3 条非阻断 P2 记注，已随本笔修正 checklist:43 误敲 `^` 并对齐台账）**，正式转正并解锁包 C 串行重抓。

- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1208` 完成状态与实测摘要（✅ 完成：盲审复测定向 18 文件 293/293 + 1 存量 skip、`verify` 26/26 PASS 零 SKIP、金样本仅 3 态 `total +1` 其余 8 态 sha 逐字节零漂移、L1–L5 与白名单全绿）
- [x] `pnpm run kb:sync -- --task=WXG-T-1208` 已执行并记录沉淀统计：**新增 0 / 修改 0 / 激活 0 / 归档 0**（活跃 249，nextId = K-253，未改写文件）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推）：施工 `be8cdb20`、官采重抓 `02d49895`、盲审转正随本笔；取证 `git ls-remote` + `git reflog show origin/develop`
- [x] 已向包 C（`WXG-T-1209`）交付：菜单侧迁移后的金样本基线锚点（已刷新 `beads-dialog-play-migrate/spec.md` `Base Commit = 02d49895`）+ 「好友榜蒙版判例偏离」与「菜单侧进出场未统一」两条待拍板/另开单登记（见 `spec.md §5` 与 `TASKS-DETAIL.md §WXG-T-1208`）
- [x] 已向包 D（`WXG-T-1210`）交付：① 菜单侧 12 个 `titleKey` 已全部接入 `drawDialogTitle`；② 签到 + 装扮确认 / 体力不足的**九宫格短板底板**材质统一待裁定项；③ 标题填充色 2 族（`plateSubInk` / `woodText`）统一待裁定项
