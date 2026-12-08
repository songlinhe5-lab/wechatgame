# Checklist: 对话框外壳统一 · 包 D（标题纹理字体资产与接线）

> 关联：`production/specs/beads-dialog-title-texture/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1210`

## 0. 开工前置（⛔ 未满足不得开工）

> **阶段 1 已完成（2026-12-08，执行端 Trae）**：Task 1 三个 SubTask 全绿并回填 `tasks.md`「阶段 1 回报摘要」；**§7 八条待拍板项已逐条回报，等用户裁定 + 美术轨交付 ⇒ 停下，阶段 2 未开工**。以下勾选 = 阶段 1 可证项；阶段 2 项保持未勾。

- [x] `git log --grep="WXG-T-120[789]" --oneline -8` 可见 `WXG-T-1207`（包 A）/ `WXG-T-1208`（包 B）/ `WXG-T-1209`（包 C）三包合入提交（当前基线 `Base Commit = 2aa1adcf`，三包均已一轮盲审 PASS）
- [x] `games/beads/src/view/dialog-shell.ts` 与 `games/beads/src/config/tuning/dialog.ts` 已存在，导出与包 A `spec.md §3.2` 一致（`DialogTitleKey` **22 键** / `DIALOG_TITLE_TEXTURES` **22 键全空串** / `DIALOG_TITLE_BOX` per-key **全 `{w:0,h:0}`**）
- [x] 工作树除 `games/beads/package.json` 及存量 `.meta` 脏项（`D games/beads/cocos/assets/themes.meta`、`?? games/beads/cocos/assets/scripts/game/{config/tuning/dialog,view/dialog-shell}.ts.meta`，⛔ 均只报不碰，K-243 + L1）外干净 —— 实测本工作树仅 `M games/beads/package.json` 一项，checklist 所列 `.meta` 脏项**不存在**（只报）
- [x] 已确认与包 B / C 的施工顺序：**金样本重抓必须串行**（同一夹具，⛔ 不得并发）—— 包 B/C 均已合入，本包阶段 1 未触夹具（`ui-golden.test.ts` 13/13 零漂移）
- [x] **阶段 2 入口门（硬阻断）——✅ 已全开（2026-12-08）**：`spec.md §7` **八条待拍板项**已获用户逐条拍板，**且**美术轨已交付 21 张正本 + 21 张量化投放件 —— ⛔ 未满足时**只做阶段 1（Task 1）后停下回报**（**拍板半门**：八条逐条裁定 = ①分族 ②去emoji ③静态化⇒**22 张** ④待命 ⑤⑥另开单 ⑦解除 ⑧Δ≤4；**交付半门**：美术轨 `WXG-T-1213` 2026-12-08 交付 22+22（见台账）；**文案半门**：`WXG-T-1214` 已合入 `1da5adc9`（去🎊 + buyConfirm 静态「再用一次？」+ 价格行「花 {n} 豆」，代码文案与资产一字不差；金样官采锚 `1da5adc9`）；⚠ 三处口径仍需规划端随迁 spec.md：出图数 21→22、§3.2 对齐行改「选项 A 墨迹补偿（换图视觉差≈0）」、投放合计 201.6 KB 超 §3.4 估算上界 ⇒ **包 D 阶段 2 可开工**）
- [x] 已确认**本包不得自造资产**：⛔ 不用系统字截图 / 程序化出图冒充纹理字体；⛔ 不自行用 sharp 量化生成投放件；⛔ 不填假 textureId 或假 `DIALOG_TITLE_BOX` 宽高 —— 阶段 1 探针页（`temp/title-anchor-probe.html`）仅测系统字锚点偏移、非资产冒充，零资产落库

## 1. 契约与白名单

- [x] 全部修改文件严格落在 `spec.md §4` 白名单内（无越界、无夹带并发未提交改动）—— 阶段 1 实改 = `tasks.md` + 本 `checklist.md` 两件（均白名单内）；零代码 / 零资产改动
- [ ] **五处接线全部完成且逐条可验**：① `config/tuning/dialog.ts`（21 条 id + 21 条实测宽高）② 视图**零改动**（`git diff --stat games/beads/src/view/` 为空）③ `dev/harness/main.ts::MENU_FILE`（21 条）④ `beads-blit-carrier.ts::BITMAP_ASSETS`（21 条**字面**条）⑤ `beads-blit-carrier.ts::NO_TRIM_TEXTURE_IDS`（21 条）
- [ ] `buyConfirm` **五处零登记**（`TEXTURES` 空串 / `BOX` `{0,0}` / `MENU_FILE` 无 / `BITMAP_ASSETS` 无 / `NO_TRIM` 无）—— 动态 `{n}` 文案（`spec.md §7-③`）
- [ ] 21 键 ↔ 21 图 ↔ 21 登记 **三方一致**（`spec.md §6 Scenario 1`）：`textureId` 命名 / 投放路径 / 正本文件名两两对应；`DIALOG_TITLE_BOX` 21 条全部 `w > 0 && h > 0`
- [ ] `DIALOG_TITLE_BOX[key]` 填的是 **1x 设计尺度**（非像素）；投放件 / 正本像素 = 该值 × 2 且两者**完全相同**
- [ ] `BITMAP_ASSETS` **逐 key 字面登记**（⛔ 未用 `Object.fromEntries` 计算展开 ⇒ 否则 `check:assets` 的 `refs` 取不到字面 ⇒ 判孤儿）
- [ ] 未触碰 `spec.md §5` 任何 Out of Scope 事项（尤其：**未改任何弹窗的绘制调用点**、**未统一底板材质**、**未自行定标题填充色**、**未给 `buyConfirm` 出图**、**未改 `control-manifest §20` / `§3` 冻结常量**、**未新增金样本态**）
- [ ] `tuning/dialog.ts` **仅填值**（⛔ 未改结构 / 未扩 `DialogTitleKey` / 未改 `DIALOG_CLOSE`）；`dialog-shell.ts` / `view/**` / `palette.ts` / `copy-tokens.ts` / 门禁脚本 / `systems-index.md` **零改动**（`git diff` 可证）
- [ ] 新增文件仅限白名单：21 张正本 + 21 张投放件 + `.meta`（编辑器签发）+ `games/beads/tests/dialog-title-texture.test.ts`

## 2. 工程红线（L1–L5 与微信小游戏性能）

- [ ] **L1：未手工编辑 `.scene` / `.prefab` / `.meta`** —— 21 件 `.meta` **全部**由 `pnpm run cocos:import-metas`（编辑器签发）产出；⛔ 未手写、未猜 uuid、未从别处 `--from` 拷非签发件
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；视图层不持有游戏状态；`buildRenderModel()` 只读
- [ ] 性能与数据驱动：**热路径零新增分配**（本包不改绘制代码 ⇒ 天然满足，⛔ 但不得为接线在 `update` / `step` / `buildRenderModel` 内新增 `new` / `map` / `filter`）；**零新增裸 hex**（颜色烘在 PNG 内，代码侧不新增色值）；**零未登记魔法数字**（`DIALOG_TITLE_BOX` 宽高为实测资产尺寸，须在 spec / §12 可查）
- [ ] 蒙版与通道序：本包**未新增任何蒙版**；容器内通道序恒为 `blit < graphics < labels`（标题位图走 `blit` 通道 ⇒ 与原 `labels` 通道不同层，⛔ 须实测确认标题未被内容区 `graphics` 盖住）
- [ ] **命中与绘制同源（`§20-4`）**：本包不改任何热区；⛔ 未因换标题图改动任何 `hit*` / layout 几何

## 3. 测试覆盖与自动化门禁

- [ ] **新增守卫用例 `tests/dialog-title-texture.test.ts`** 已落盘且全绿（22 键一致 / 21 条非空 / `buyConfirm` 五处零登记 / `MENU_FILE`·`BITMAP_ASSETS`·`NO_TRIM` 各 21 条齐全 / 21 张投放件存在）；断言读取**真实源文件 / carrier 文本**，⛔ 无自证式硬编码断言
- [ ] 受影响守卫测试全绿且**未削弱既有断言**：`dialog-shell` / `ui-golden` / `dialog-center` / `modal-scrim-layer` / `ui-warm-paper-tokens` / `ui-input-timing`
- [ ] **变异自证 M1–M4 各自至少让 1 条判据转红**，还原后全绿（K-144）：M1 删 `BITMAP_ASSETS` 登记 ⇒ `check:assets` 报孤儿；**M2 删 `NO_TRIM` 登记 ⇒ 守卫用例转红**（⛔ 未新增守卫用例前 M2 不可能转红 = 假绿陷阱）；M3 宽高写反 ⇒ 金样本 / 定向用例转红；M4 `buyConfirm` 填非空串 ⇒ 定向用例转红
- [ ] 边界 / 空状态 / 异常已验（`spec.md §6 Scenario 7`）：① resolver 全未就绪 ⇒ 全走缺图腿不抛错；② 单张 404 ⇒ 该 key 落缺图腿、其余正常；③ `BOX` 为 `{0,0}` 而 `TEXTURES` 非空 ⇒ 落缺图腿（⛔ 不发零尺寸 blit）
- [x] `pnpm run typecheck` 通过（阶段 1 口径，2026-12-08）
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过（阶段 1 口径；arch 的 L1 WARN = 存量编辑器件 619 个提示，非违规）
- [x] `pnpm run check:frozen-values`、`pnpm run check:golden-reg`、`pnpm run check:links`、`pnpm run check:tasks` 通过（阶段 1 口径；golden-reg = 本次暂存未含金样夹具 ⇒ 不适用）
- [ ] **`pnpm run check:assets` 三硬判据全绿**（零孤儿 / 零断链 / 零死登记）；报告项（trim / 透明边 / 超大图 / 总体积）已逐条看过并记录（透明边**不判 FAIL**，K-118）
- [ ] **`pnpm run cocos:import-metas:check` 通过**（21 件 `.meta` 全部落盘）
- [ ] **`pnpm run check:size` 差分复算已登记**（K-051）：投放前基线 + 投放后复算；beads 主包仍 ≤ **4096 KB**（无 WARN 缓冲）；⛔ 未把 `STATUS: SKIP` 当 PASS
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因）

## 4. 视觉 / 金样本 / 框架镜像

- [ ] **21 条视觉变更已在 `docs/architecture/ui-architecture-beads.md §12` 登记**（key / 弹窗 / 变更 / 归因 / Task ID / 日期；含「投影由运行时 `shadow` ⇒ 烘进 PNG」）；⛔ 无任何未登记差异；⛔ 未改任何 `##` / `###` 标题行
- [ ] **锚点等价性硬验收已过**（`spec.md §6 Scenario 2`）：21 key 的 `(Δx, Δy)` **全部实测登记**（⛔ 未假定为 0 / 未假定 ≤ 1px）；差值已报 §7-⑧ 裁定；**标题未压住正文 / 按钮、未溢出面板**（无阈值豁免）；投影方向 / 模糊度 / α 视觉等价
- [ ] **资产规格 8 项逐张核过**（`spec.md §3.2`）：命名 / 一律 PNG（⛔ 无 WebP，K-139）/ 像素 = 1x × 2 且正本与投放相同 / 投影已烘进 / **画布中心 = em-box 中线 + advance 中线**（⛔ 非墨迹 bbox 居中）/ 四周留白 ≥ 15 设计 px / 恰 21 张 / 投放件为 pal-256 量化
- [ ] **`NO_TRIM` 判据已逐张核**（`spec.md §6 Scenario 3`）：遍历 `.meta` 的 `subMetas` 取**含 `rawWidth`** 的那一枚（⛔ 未误取无尺寸字段的 texture 子资源）比对 `width/height` vs `rawWidth/rawHeight`；有透明边者**全部**已进 `NO_TRIM_TEXTURE_IDS`；若某件**无透明边**（全等）⇒ 已停下回报（资产与对齐契约矛盾）
- [ ] 金样本由**官方 `tests/ui-golden-capture.ts` 在干净锚重抓**（⛔ 非手改；K-246 / K-248 口径，比较基线取包 C 合入后的夹具态）；**11 态全部**允许变更且**每态差异已登记**（与包 B / C 的部分态重抓不同）
- [ ] 11 态与 `TEN_UNITS`（10 个界面单元）数量与清单**未变**
- [ ] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过；`games/beads/cocos/assets/scripts/**` 仅为镜像产物（⛔ 无手改）
- [ ] **同步后已复核 `host/beads-blit-carrier.ts` 的 21 + 21 条登记未被 sync 覆盖丢失**（该件是宿主手写件，不受镜像约束）
- [ ] 同步后已检查测试文件无残留 import（已移除音频剪辑 / `.meta` 引用）以防 typecheck 假红
- [ ] 真机项 `[R]`（本机无真机）：① `NO_TRIM` 生效（漏登记 ⇒ `Sprite.trim = true` 用 trimmed rect 铺满 contentSize ⇒ 真机标题被拉伸变形）；② 纹理腿在真机系统字环境下的锚点偏移（harness 测的是 Chrome canvas2d，真机走 Cocos `_anchorForText`）；③ 投放件量化后的色带 / 投影渐变观感

### 阶段 1 锚点实测登记（SubTask 1.2，2026-12-08，供 §7-⑧ 裁定）

测法：探针页 `temp/title-anchor-probe.html`（Chrome `bold 64px sans-serif`，`center/middle` 落笔后像素扫墨迹 bbox 中心 − 锚点；x 右正、y 上正，设计 px）。偏移仅取决于（文案, 字体），与逐弹窗 `(cx,cy)` 无关 ⇒ 与 harness 逐弹窗截图对拍同值。

| key | Δx | Δy | | key | Δx | Δy |
|---|---|---|---|---|---|---|
| levelDetail | −0.5 | +4 | | rank | −0.5 | +3.5 |
| levelSelect | −0.5 | +4 | | pause | −0.5 | +4 |
| settings | −0.5 | +3 | | failTimeout | −0.5 | +4 |
| skins | −1.5 | +4 | | giveUpConfirm | **−16.5** | +4 |
| skinConfirmBuy | −0.5 | +3.5 | | clear | −0.5 | +3.5 |
| skinConfirmEquip | −0.5 | +4 | | clearZen | −1 | +3.5 |
| staminaEmpty | −1 | +3.5 | | clearDaily | −0.5 | +4 |
| signin | −1.5 | +4 | | finishAll | −1 | **+5** |
| gallery | −1.5 | +3.5 | | finishChapter | −1 | **+5** |
| memorialCard | −1 | +3.5 | | sprintSettle | 0 | +4 |
| dailyChallenge | −0.5 | +3.5 | | buyConfirm@n=20 | **−15.5** | +4 |

### 阶段 1 回报明细（SubTask 1.3，§7 八条逐条待用户拍板，执行端不代裁）

1. 填充色统一（现状 6 族）：建议按底板分族 —— 木牌 16 件暖奶油 / 纸面板 3 件深墨 / 无底板 2 件奶油白，投影色同定版。⚠ 色烘进 PNG ⇒ 拍板后改色 = 21 张全部重出。
2. `finishAll`/`finishChapter` 的 🎊：① 资产含彩色 emoji ② 去 emoji 改纯文字（须同批改 `systems/finish-panel.ts`，越本包白名单）③ 单色烘 emoji。两键实测 Δy=+5。
3. `buyConfirm` 动态 `{n}`：改静态标题则可出第 22 张；不改则纹理腿恒不可达（五处恒零登记维持）。
4. 包体降级：仅 Scenario 5 逼近 4096 KB 时启用（① @1x 省 ≈75% ② 高频弹窗优先 ③ 量化档位），登记待命。
5. 纸面板换木牌底板是否同批：需新增小号木牌件 ⇒ 另开单（本包 Out of Scope）。
6. 九宫格短板 / 过关恒 blit 中板材质统一：与 ① 联动（底板换材质 ⇒ 标题色族可能变），建议与 ① 同场裁定。
7. 版式风险联动：已解除（包 C E2/E3/E4 已过闸），可安心按 64px 规格出图。
8. 锚点偏移可接受阈值：依上表裁定 —— 建议「Δ ≤ 4 设计 px 且不压内容」；超阈处置 = 改设计字体行框 / 接受 / `drawDialogTitle` 补偿（第三项属包 A 契约改动，须另开单）。

## 5. 收尾闭环（盲审 PASS 后执行）

- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1210` 完成状态与实测摘要（含 21 张清单、包体差分、锚点偏移实测值）
- [ ] `pnpm run kb:sync -- --task=WXG-T-1210` 已执行并记录沉淀统计（新增 / 修改 / 激活 / 归档）
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
- [ ] 已向后续单交付：① 底板材质统一待裁定项（纸面板 vs 木牌；九宫格短板 / 过关恒 blit 中板）；② `buyConfirm` 文案是否改静态（若改 ⇒ 可补第 22 张图）；③ 包体降级选项的最终取舍
