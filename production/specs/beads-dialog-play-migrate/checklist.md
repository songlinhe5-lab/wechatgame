# Checklist: 对话框外壳统一 · 包 C（对局侧 6 弹窗迁移）

> 关联：`production/specs/beads-dialog-play-migrate/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1209`

## 0. 开工前置（⛔ 未满足不得开工）

- [x] `git log --grep="WXG-T-1207" --oneline -3` 可见 `WXG-T-1207`（包 A）施工 `ee3a9107` / 盲审收口 `7d95bdbc` 提交（当前刷新基线 `Base Commit = 02d49895`，包 B `WXG-T-1208` 已一轮盲审 PASS）
- [x] `games/beads/src/view/dialog-shell.ts` 与 `games/beads/src/config/tuning/dialog.ts` 已存在，导出与包 A `spec.md §3.2` 一致（`drawDialogPlate` 为**数参几何** `(builder, palette, x, y, w, h, textureId?)`）
- [x] 工作树除 `games/beads/package.json` 及存量 `.meta` 脏项（`D games/beads/cocos/assets/themes.meta`、`?? games/beads/cocos/assets/scripts/game/{config/tuning/dialog,view/dialog-shell}.ts.meta`，⛔ 均只报不碰，K-243 + L1）外干净；建议在隔离工作树执行以保金样本重抓干净锚
- [x] 已确认与包 B（`WXG-T-1208`）的施工顺序：**金样本重抓必须串行**（两边写同一夹具，⛔ 不得并发）

## 1. 契约与白名单

- [x] 全部修改文件严格落在 `spec.md §4` 白名单内（无越界、无夹带并发未提交改动）※ 两处扩单经用户 2026-12-08 拍板并登记进 §4：`bead-style-settings.test.ts`（静态台账门随迁）与 `copy-tokens.ts`（E4 文案定稿）
- [x] 迁移映射与 `spec.md §3.1` 逐行一致（7 行：暂停 / 失败·倒计时 / 放弃确认 / 过关 / 全通关 / 冲刺结算 / 购买确认），`titleKey` 与 `fill` 全部正确，**有 `geo` 的传 `geo`、无 `geo` 的不传**
- [x] **多档文案的 `titleKey` 与文案同源**：过关用 `snap.mode` 三元（`'clearZen'` / `'clearDaily'` / `'clear'`）、全通关用 `snap.finishAllClear` 二元（`'finishAll'` / `'finishChapter'`）—— ⛔ 未写死单一 key
- [x] **未迁**三类底板：过关（恒 `builder.blit` 保留）、全通关（本就无面板底板，陈列条 `drawPaperPanel` 属内容区保留）、倒计时（九宫格 `PLAQUE_FX` 保留）
- [x] 未触碰 `spec.md §5` 任何 Out of Scope 事项（尤其：**未给静态卡加进出场**、**未收口购买确认内联蒙版**、**未动暂停三钮 / 倒计时按钮 / 过关位图双钮**）
- [x] `view-model.ts` / `timeout-view.ts` 内 `drawCloseInset` / `drawModalPlate` / **弹窗底板用途**的 `drawPaperPanel` / 弹窗标题 `builder.text` **零残留**（`grep` 可证）
- [x] `dialog-shell.ts` / `tuning/dialog.ts` / `palette.ts` / `systems/{pause,fail,clear,finish,sprint-settle,buy-confirm}-panel.ts` / 任何 `hit*` / `phase-route-binder.ts` / `ui-root.ts` **零改动**（`git diff` 可证）
- [x] `timeout-view-model.ts` 改动**仅限**新增「放弃确认双钮按下态」与 `reduceMotion` 字段（+ `createTimeoutViewModel` 初值 / `updateTimeoutViewModel` 赋值），既有字段语义 / 几何 / 热区 / 文案零改动

## 2. 工程红线（L1–L5 与微信小游戏性能）

- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态（`TIMEOUT_VM` 仍为模块级单张逐帧覆写，⛔ 未改成每帧新建）
- [x] 性能与数据驱动：热路径零不必要对象分配（⛔ 无 `new` / `map` / `filter` / 为凑 `Box` 构造临时对象）；无遗留无闸门 `console.log`；**零新增裸 hex**；**零未登记魔法数字**（标题字体 / 投影 / 叉几何 / 底板圆角全部来自包 A 单源）
- [x] 命中与绘制同源（`§20-4`）：**未改任何热区数值**；关闭叉热区 `dismissHitRect` 仍 56²；购买确认 / 冲刺结算 / 全通关命中与绘制仍同源
- [x] 蒙版：**本包未新增任何蒙版**；`pause` / `clear` / `fail` 仍由 `phase-route-binder.ts` 的 `bitmapPhaseRoute` 声明 `scrimAlpha` + `scrimRgb`（T-1097 / T-1170）；冲刺结算 / 全通关 / 购买确认**保留**既有 `drawModalScrim` 内联调用（⛔ 未删）
- [x] 容器内通道序恒为 `blit < graphics < labels`；放弃确认子框叠在倒计时弹窗之上的层序未变
- [x] **按下位移无双重叠加**：冲刺结算 / 全通关已删外层 `pressDy`（改由 `drawWoodActionButton` 内部 `pressOffset` 处理）；购买确认已核实 `drawButton` 原是否自带位移

## 3. 测试覆盖与自动化门禁

- [x] 受影响守卫测试全绿且**未削弱既有断言**：`pause-modal` / `pause-settings` / `clear-panel` / `finish-panel` / `fail-confirm` / `revive` / `timeout-view` / `powerup-buy-confirm` / `sprint` / `sprint-settle` / `confetti` / `arc-chapter-finish` / `result-panel` / `ui-input-timing` / `dialog-center` / `modal-scrim-layer` / `ui-warm-paper-tokens`
- [x] 零漂移点（暂停底板两腿 + 位图就绪时的暂停标题、倒计时标题 E8、倒计时叉 E9、过关底板与标题几何、全部位图按钮）迁移前后命令流**逐字节相同**已自证
- [x] 已自证 `geo.x / geo.y / geo.w / geo.h` ≡ `frameX / frameY / frameLen` 换算值（暂停零漂移前提）
- [x] 变异自证 M1–M4 各自至少让 1 条定向用例转红，还原后全绿（K-144）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks`、`pnpm run check:golden-reg` 通过
- [x] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像

- [x] **E1–E14 全部已在 `docs/architecture/ui-architecture-beads.md §12` 登记**（位置 / 变更 / 归因 / Task ID / 日期；E14 标 `[R]`；E8 / E9 登记「已自证零漂移」）；⛔ 无任何未登记差异；⛔ 未改任何 `##` / `###` 标题行
- [x] **版式风险闸已过**：E4（购买确认 28px ⇒ 64px，面板 560×300）、E2 / E3（冲刺结算 / 全通关 40px ⇒ 64px）已做 harness 截图对拍（`?hud=off`），**标题未压住正文 / 按钮、未溢出面板**（若压住 ⇒ 已停下回报，⛔ 未静默缩字号 / 改面板尺寸 / 改 `§3` 常量）※ E4 原文案实证溢出 ⇒ 停下回报，用户拍板改短「花 {n} 豆再用？」后复拍 PASS（measureText 实测 930px < 板宽 1120px@2x）
- [x] E12 / E13（放弃确认 / 冲刺结算 / 全通关双钮换木面族）已逐钮对拍并登记
- [x] 金样本由**官方 `tests/ui-golden-capture.ts` 在干净锚重抓**（⛔ 非手改；K-246 / K-248 口径，比较基线取批首父提交的夹具态）；对局侧 6 态（`play` / `pause` / `clear` / `fail` / `sprint-settle` / `finish`）差异逐条已登记
- [x] 菜单侧 5 态（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin`）**sha 逐字节未漂移**（若包 B 已先行重抓，则以包 B 合入后的夹具为基线）
- [x] 11 态与 `TEN_UNITS`（10 个界面单元）数量与清单**未变**（购买确认不在金样本覆盖内 ⇒ 靠 `powerup-buy-confirm.test.ts` 定向守）
- [x] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过；`games/beads/cocos/assets/scripts/**` 仅为镜像产物（⛔ 无手改）
- [x] 同步后已检查测试文件无残留 import（已移除音频剪辑 / `.meta` 引用）以防 typecheck 假红
- [x] 真机项 `[R]`：① 暂停标题在位图未注册宿主下新增投影（E14）；② 购买确认「有位图腿却内联蒙版」的 T-1029 判例偏离（**只登记不改**）

## 5. 收尾闭环（盲审 PASS 后执行）

> 2026-12-08 `wxgame-handoff-review`（Neon）已对 `3790099d`（施工）+ `7c6948ca`（干净锚官采重抓）+ `2aa1adcf`（静态门与交接单收尾）完成一轮独立零信任盲审，结论 **PASS（零 P0/P1，3 条非阻断 P2 记注；两项用户拍板扩单 `copy-tokens.ts` E4 改短与 `bead-style-settings.test.ts` 台账随迁已核实合规）**，正式转正并解锁包 D。

- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1209` 完成状态与实测摘要（✅ 完成：盲审复测定向 20 文件 252/252 零 skip、`verify` 26/26 PASS 零 SKIP、金样本仅 `pause`/`clear`/`sprint-settle`/`finish` 四态变更其余七态逐字节零漂移、L1–L5 与白名单全绿）
- [x] `pnpm run kb:sync -- --task=WXG-T-1209` 已执行并记录沉淀统计：**新增 0 / 修改 0 / 激活 0 / 归档 0**（活跃 249，nextId = K-253，未改写文件）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推）：施工 `3790099d`、官采重抓 `7c6948ca`、收尾 `2aa1adcf`、盲审转正随本笔；取证 `git ls-remote` + `git reflog show origin/develop`
- [x] 已向包 D（`WXG-T-1210`）交付：① 对局侧 10 个 `titleKey` 已全部接入 `drawDialogTitle`（并同步包 D `spec.md` `Base Commit = 2aa1adcf` 与 E4 改短后的 `buyConfirm` 文案「花 {n} 豆再用？」）；② 倒计时九宫格底板 / 过关恒 blit 底板的材质统一待裁定项；③ 标题填充色统一待裁定项
