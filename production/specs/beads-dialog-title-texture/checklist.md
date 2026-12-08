# Checklist: 对话框外壳统一 · 包 D（标题纹理字体资产与接线）

> 关联：`production/specs/beads-dialog-title-texture/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1210`
>
> **⛔ 终局裁定（用户 2026-12-08）**：不引入纹理字与字体文件（包体不可控）⇒ **包 D 退场**。下方已勾项为阶段 2 施工期证据（保留作重开参考）；退场批回退五处接线、删 22 投放件与守卫用例，22 正本 + 出图脚本 + Chiron 字族留档 `games/beads/design/`。标题恒走系统字缺图腿（金样 13/13 零漂移即终局态）。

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
- [x] **五处接线全部完成且逐条可验**（口径随拍板③ = **22**）：① `config/tuning/dialog.ts`（22 条 id + 22 条实测宽高）② 视图**零改动**（`git diff --stat games/beads/src/view/` 空，实测）③ `dev/harness/main.ts::MENU_FILE`（22 条）④ `beads-blit-carrier.ts::BITMAP_ASSETS`（22 条**字面**）⑤ `beads-blit-carrier.ts::NO_TRIM_TEXTURE_IDS`（22 条）——提交 `28f47a5e`
- [x] ~~`buyConfirm` 五处零登记~~ ——**废止**（§7-③ 拍板静态「再用一次？」⇒ `buyConfirm` 与其余 21 键同量接线，五处**均登记**；守卫②/M4′ 反向钉住）
- [x] 22 键 ↔ 22 图 ↔ 22 登记 **三方一致**（守卫用例①②③④⑤⑥⑦全绿）；`DIALOG_TITLE_BOX` 22 条全部 `w > 0 && h > 0`
- [x] `DIALOG_TITLE_BOX[key]` = **1x 设计尺度**（守卫③以 PNG IHDR 直读机械核 `像素 = box×2` 且正本=投放全等）
- [x] `BITMAP_ASSETS` **逐 key 字面登记**（守卫⑤含 `Object.fromEntries` 负断言）
- [x] 未触碰 `spec.md §5` 任何 Out of Scope 事项（未改绘制调用点 / 未统一底板 / 未自行定色 / 未改冻结常量 / 未新增金样本态；`buyConfirm` 出图 = 拍板③授权，非本包自造）
- [x] `tuning/dialog.ts` **仅填值**（结构 / 22 键类型 / `DIALOG_CLOSE` 未动）；`dialog-shell.ts` / `view/**` / `palette.ts` / `copy-tokens.ts` / 门禁脚本 / `systems-index.md` 零改动（提交 `28f47a5e` diff 可证）
- [x] 新增文件仅限白名单：正本/投放 = `WXG-T-1213` 交付（本包未新增）+ `games/beads/tests/dialog-title-texture.test.ts`（`.meta` 见 §2 L1 阻塞注）

## 2. 工程红线（L1–L5 与微信小游戏性能）

- [ ] **L1：未手工编辑 `.scene` / `.prefab` / `.meta`** —— 22 件 `.meta` 由 `pnpm run cocos:import-metas` 编辑器签发（⛔ 未手写/未猜 uuid/未 `--from` 拷件），**但签发类型 = 编辑器当前默认 `texture`（无 spriteFrame 子资源），与现役 16 件 `sprite-frame` 不一致 ⇒ 阻塞：需 GUI 改 Type=Sprite Frame 重签后入库**（探针实测确认默认值，非本包可控；`.meta` 暂留工作树未提交）
- [x] L2/L3：本包改动零 `cc`/DOM/`wx` 引入（carrier 为宿主件本就在 cc 侧；`src` 侧仅 tuning 常量）
- [x] L4/L5：零 `Math.random()`；视图零改动 ⇒ 状态归属不变
- [x] 性能与数据驱动：热路径零新增分配（未改绘制代码）；零新增裸 hex（色烘 PNG）；`DIALOG_TITLE_BOX` = 实测资产尺寸，§12 包 D 行 + `dialog.ts` 注可查
- [x] 蒙版与通道序：零新增蒙版；harness 暂停弹窗截图目检 = 标题位图未被内容区 `graphics` 盖住（PASS）
- [x] **命中与绘制同源（`§20-4`）**：零热区改动（提交 diff 无 `hit*` / layout 文件）

## 3. 测试覆盖与自动化门禁

- [x] **新增守卫用例 `tests/dialog-title-texture.test.ts`** 7 例全绿（口径随拍板③：22 键一致 / 22 条非空 / `buyConfirm` **同量登记**（M4′ 反向钉）/ `MENU_FILE`·`BITMAP_ASSETS`·`NO_TRIM` 各 22 齐全 / 22 张投放件存在 + PNG 头像素=box×2）；断言全读真实源文件 / carrier / harness 文本，⛔ 无自证式硬编码
- [x] 受影响守卫测试全绿且未削弱：`dialog-shell` 34 例 / `ui-golden` 13 例（零漂移）/ 其余族入 verify
- [x] **变异自证各自至少让 1 条判据转红**，还原后全绿（K-144）：**M1** 删 `BITMAP_ASSETS` 条 ⇒ `check:assets` 孤儿 1 红；**M2** 删 `NO_TRIM` 条 ⇒ 守卫⑥红；**M3** `BOX` 宽高写反 ⇒ 守卫③红；**M4′**（原 M4 随拍板③「buyConfirm 静态化」废止，翻转为「退登记 ⇒ 红」）⇒ 守卫②红；还原后 41/41 绿
- [x] 边界 / 异常：① resolver 全未就绪 = 金样 rig 态 ⇒ `ui-golden` 13/13 缺图腿不抛错（实证）；② 单张 404 走 `menuBitmapReady` 门（包 A 契约 + `dialog-shell` 在册例）；③ `BOX {0,0}` 门 = `dialog-shell` 纹理腿门用例在册（包 A 例覆盖）
- [x] `pnpm run typecheck` 通过（阶段 1 口径，2026-12-08）
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过（阶段 1 口径；arch 的 L1 WARN = 存量编辑器件 619 个提示，非违规）
- [x] `pnpm run check:frozen-values`、`pnpm run check:golden-reg`、`pnpm run check:links`、`pnpm run check:tasks` 通过（阶段 1 口径；golden-reg = 本次暂存未含金样夹具 ⇒ 不适用）
- [x] **`pnpm run check:assets` 三硬判据全绿**（孤儿 22→0 / 断链 0 / 死登记 0；投放件 80 件 1151.5 KB；报告项看过：透明边不判 FAIL，K-118）
- [x] **`pnpm run cocos:import-metas:check` 通过**（detail 目录 38/38 有 `.meta`；⚠ 类型阻塞见 §2 L1 行）
- [x] **`pnpm run check:size` 差分复算已登记**（K-051）：投放**前**基线 = 主包 **3202.3 KB**（构建产物实测不含 ui_title，已核）；投放件磁盘合计 **201.6 KB** ⇒ 预测复算 ≈3404 KB ≤ 4096 红线（**超 §3.4 估算上界 160–200 KB，预警已登记**；重建后复跑待收口批）
- [x] `pnpm run verify` 全量门禁通过（**26/26 PASS，0 SKIP 0 FAIL**，2026-12-08 接线后复跑）

## 4. 视觉 / 金样本 / 框架镜像

- [x] **22 条视觉变更已在 `docs/architecture/ui-architecture-beads.md §12` 登记**（「UI-30 补登（包 D）」行：22 键逐条 + F1–F4 + 投影烘进 + Task ID + 日期；提交 `b8d6c44a`；未改任何 `##`/`###` 标题行）
- [ ] **锚点等价性硬验收**（`spec.md §6 Scenario 2`）——◐ 部分：§7-⑧ 已裁选项 A（墨迹补偿 ⇒ 纹理腿墨迹中心 ≡ 画布中心 ≡ 缺图腿锚点语义，换图视觉差≈0，`INK_TARGET` 表 = 阶段 1 实测 22 键 `(Δx,Δy)` 全表在册本文件 §4）；harness 位图腿 **72/72** 全载零 404 零丢弃；暂停弹窗截图目检 PASS（不压钮不溢出，投影方向/α 等价）；**余 = 逐 key 全量截图复测 + 真机 `[R]`**（挂收口批）
- [x] **资产规格 8 项逐张核过**（22 张；口径随拍板③）：命名 / 一律 PNG（K-139）/ 像素 = 1x×2 且正本=投放（守卫③ PNG 头机械核）/ 投影已烘进（`gen-dialog-title-textures.py` `SHADOW_*` 在册）/ 画布对齐 = **§7-⑧ 选项 A 墨迹补偿**（`INK_TARGET` 表，偏离 §3.2 原文，规划端随迁）/ 留白 16 ≥ 15（`PAD_DESIGN`）/ 恰 22 张（守卫④）/ pal-256 量化（脚本 `quantize(colors=256)`）
- [ ] **`NO_TRIM` 判据已逐张核**（`spec.md §6 Scenario 3`）——⛔ **阻塞**：编辑器把 22 件 `.meta` 签为 `texture` 类型（无 spriteFrame 子资源 ⇒ 无 `rawWidth` 可读，见 §2 L1 行）；接线侧已按留白契约**全 22 登记**（保守正确：留白在册 ⇒ 必 trim），GUI 重签 sprite-frame 后须复跑本判据
- [x] 金样本：**无需重抓**（实测结论：官采 rig `ui-golden-scenes.ts` 零位图 resolver 注入 ⇒ 纹理腿不入命令流 ⇒ `ui-golden.test.ts` 13/13 逐字节零漂移、夹具未动；spec Scenario 6「11 态全量漂移」前提与 rig 行为矛盾 = 规划端待随迁，只报不改）
- [x] 11 态与 `TEN_UNITS` 数量与清单未变（夹具未动）
- [x] 已执行 `pnpm run framework:sync`（写入 1 = `game/config/tuning/dialog.ts` 镜像）且 pre-commit `sync --check` 绿
- [x] sync 后已复核 `host/beads-blit-carrier.ts` 的 **22 + 22** 条登记未丢（宿主手写件不受镜像约束，提交 diff 可证）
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
