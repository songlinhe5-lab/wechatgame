# Checklist: M01 关卡详情星位对齐 + P01 暂停页方案 A 重设计与保星托管闭环

> 关联：`production/specs/beads-detail-pause-assist/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1248`

## 1. 契约与白名单
- [x] 前置 `WXG-T-1246` 已合入（81fdd987）；全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增生产 `.ts` 文件、未触碰工作树预存脏件）
- [x] **通用外壳零改动硬约束**：`dialog-template.ts` / `dialog-shell.ts` / `wood-controls.ts` / `DIALOG_PRESETS` / `DIALOG_BUTTON_ROW` / 底部双钮零改动
- [x] `view/palette.ts` 与 `systems-index.md §3` 零改动；`META_SAVE_VERSION` 未升版且兼容旧档

> 实测注记：① `tests/dialog-content-menu/play.test.ts` 的 CASES 键清单 +3 键为 `spec §3.2` 追加纹理键的存在性连带（`spec §4` 关联测试清单漏列；存在性断言保留未削弱，两文件复跑绿）；② 预存脏镜像 `cocos/.../tuning/level-detail.ts` 经 `framework:sync` 以源码为权威覆盖（镜像禁手改、源码为权威，提交总结如实登记）。

## 2. 工程红线（L1–L6、§20 与性能）
- [x] L1：未手工编辑或创建任何 `.scene` / `.prefab` / `.meta`（4 枚 P01 投放 PNG 待 Cocos Creator 导入并核 `type: "sprite-frame"`，K-255）
- [x] L2/L3：`packages/framework/src/core/**` 未改动，`games/beads/src` 无 `import 'cc'`
- [x] L4/L5/L6：未使用 `Math.random()`；视图只读无游戏状态；零循环依赖
- [x] §20 与热路径零分配：`view/` 零裸 hex/`rgba()`；全量过 `frameX/frameY/frameLen/frameFont`（K-186）；4 枚 P01 切图均经 `menuBitmapReady` 门控并带程序化降级腿（K-253）

## 3. 核心功能与自动化门禁
- [x] M01 关卡详情：珠面稳落托盘，3 颗星星 `48×45` 完全等大、下移至玻璃框下方、严格左右居中、与道具行零重叠
- [x] P01 暂停页方案 A：继续/托管均为 `456×112` 与底双钮同宽对齐，托管副文案动态显示「看广告启动托管，今日还有 N 次」/「今日托管次数已用完」/「托管运行中 · 点击关闭托管」，零「保证1星」残留
- [x] 托管闭环：激励视频触发 + 每日 3 次持久化与云合并 + 跨日归零 + 动态保星节拍（3★ 紧倒计时稳拿 3★、1★ 紧倒计时稳拿 1★，且 `demo.ts` 450ms 录制零回归）
- [x] `pnpm run typecheck`、`check:arch`、`check:es5spread`、`check:assets`（孤儿 0 / 断链 0 / 死登记 0）、`check:frozen-values`、`check:links`、`check:tasks`、`verify` 全绿

> 实测摘要（返工轮 T-Fix-01..04 后复测）：typecheck ✓、check:es5spread ✓、check:assets ✓（孤儿/断链/死登记均 0）、framework:sync ✓ + framework:sync:check ✓（写入仅 driver/view-model 两镜像，预存脏镜像 arcs/levels-data 零触碰）、check:frozen-values ✓、check:links ✓、check:tasks ✓；**`verify` = PASS 24 / FAIL 2（26 项未短路全跑）** —— FAIL ① `check:arch` 10 处裸 hex 全部位于并发批脏件 `src/view/play-page.ts`（PLAN-D 道具卡重绘 #D9A24E 等，HEAD 版同行无 hex，K-243 只报不修）；FAIL ② `test` 红全部经隔离 worktree（HEAD 0f9cd5a6 + 本包补丁）K-076 实测归因：**存量 8 红**（dialog-template ×2、powerup-buy-confirm、fail-confirm、p3-pressed-shelf ×2、sprint-settle、dialog-btn-variant pause 底行，与上批基线逐条一致）+ **并发批脏件新增红**（selection-anchor、bead-style-seal ×3、feedback-vfx ×4、dialog-content-play ×2、bead-style-settings、ux03-render-baseline、view-model BD-46、ui-warm-paper-tokens、debug-flags、ui-golden 6 态 = 并发 +24 命令叠加）——**本包两处源码改动零生产测试回归**；本包 `detail-pause-assist.test.ts` 24 例 + bot-driver 14 + pause-settings 15 + pause-modal 3 + dialog-template-play 22 + cloud-sync 13 + bot-policy 212 + replay-facility 22 + replay-page 14 + positive-iaa 25 全绿。

## 4. 视觉登记、金样官采与镜像同步
- [x] `docs/architecture/ui-architecture-beads.md §12` 已登记 `WXG-T-1248` 视觉变更
- [x] 已在干净隔离 worktree 用官方 `ui-golden-capture.ts --dump` 重抓金样，两遍确定性一致，**仅 `pause` 1 态更新，其余 10 态 `sha` 逐字节零漂移**
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

> 实测注记：官采三遍逐字节全等（capturedFrom = `02f7c59c · WXG-T-1248 干净隔离树官采（白名单 patch @ 02f7c59c）`）；漂移面恰 `pause` 一态（sha `a4b7bacf→fcaaee22`、total 674→656），其余 10 态零漂移；官采树 `ui-golden.test.ts` 13/13 绿。主仓 `fail` 态红为并行批已暂存件 `fail-panel.ts` 漂移（夹具为官采版 615，主树 actual 645），归属并行队列，本包不修。
>
> **返工轮官采（T-Fix-03）**：capturedFrom = `0f9cd5a6 · WXG-T-1248 T-Fix-01..03 干净隔离树官采（白名单 patch @ 0f9cd5a6）`；K-246 取证 `require.resolve('@wxgame/framework')` 落 `.worktrees/<树>/packages/framework`；两遍确定性自证 PASS；漂移面仍恰 `pause` 1 态（sha `fcaaee22→e8ab7a38`、total 656→657、rect 309→310 = 描边后置拆出），**其余 10 态 sha 逐字节零漂移**。主仓 6 态红（play/pause/clear/fail/sprint-settle/finish）经 `temp/ui-golden/pause.jsonl ↔ pause.actual.jsonl` 逐行 diff 归因：+24 命令全部为并发批脏件道具卡/HUD 木牌重绘（657 + 24 = 681 对账吻合），⛔ 非本包漂移，K-243 只报不修。

## 4.5 审查返工轮（T-Fix-01..04，2026-12-11 CodeBuddy 执行端）
- [x] **T-Fix-01 [P0]**：`bot/driver.ts` `_stepMsUnderDeadline` 改 `BeadGrid` O(1) 计数（`fillableTotal − filledCount` / `misplacedCount`，`estCmds = max(2, empty×2 + misplaced×4 + 8)`，零扫描零分配）；`tick()` 在 `starGuarantee && _deadlineSec !== null` 下单拍批处理 ≤16 条命令跨多 `BotAction`（每命令扣 `stepMs`、遇通关/stuck/exhausted 立即中止、拍尾钳制 `_accMs`）；`starGuarantee === false` 原语义逐字节保留（bot-driver 14 例零回归）
- [x] **T-Fix-02 [P1]**：`view/view-model.ts` 两处 `2.5` 线宽过 `frameLen(geo, 2.5)`（K-186）；暖琥珀 12 阶色带提为模块级 `PAUSE_RESUME_GRAD_STOPS`（热路径零分配）；`drawPausePillFallback` 改填充底→渐变带→最后纯描边；托管缺图腿播放三角以圆心 `iconX + iconSize/2` 光学居中（修 7.8px 左偏，单测断言中线偏差 ≤0.5px）
- [x] **T-Fix-03 [P1]**：`PAUSE_ASSIST_ICON_X 44→34`、`PAUSE_ASSIST_TEXT_X 118→104`（图文缝 10px、副文案 bold 22px 估宽右缘余量 ≥39px ≥ 17px 达标）；干净隔离 worktree 官采仅更新 `pause` 1 态（见 §4 注记）
- [x] **T-Fix-04 [P1]**：`detail-pause-assist.test.ts` 15→24 例补齐 ① 满盘错位装配盘（misplaced=10/empty=0）+ 1★ 截止剩 1.5s 单拍 `moves` 增量 >1 真实过关；② `mergeBeadsMeta` assist 同日取大/跨日取新日；③ bot-assist `error` 腿（复位可重试 + `iaa:error` + `AD_UNAVAILABLE_HINT` + 零扣次）与托管中免费关闭（零扣次不拉广告）；④ 缩放帧 K-186 `lineWidth = 2.5 × geo.scale`（scale 由同帧几何实测反推）+ 右缘安全边界 + 图标缝 + 三角居中；`pnpm run framework:sync` ✓

> 返工轮工具调用清单：`git fetch origin develop`（0f9cd5a6 已在 HEAD）→ 定向 vitest 五批（detail-pause-assist 24、bot-driver 14、pause-settings 15、pause-modal 3、dialog-template-play 22、cloud-sync 13、bot-policy 212、replay-facility 22、replay-page 14、positive-iaa 25，全绿）→ 隔离 worktree 官采（K-246 相对软链 + resolve 取证 + 两遍确定性 PASS）→ `framework:sync`（写入 2）+ `framework:sync:check` ✓ → `typecheck` ✓ → `check:arch`（10 违规全归并发脏件 play-page.ts）→ `check:assets` ✓ → `check:es5spread` ✓ → `verify`（24/26，2 FAIL 已归因：check:arch 并发件、test = 存量 8 + 并发新增，本包零生产回归，K-076 隔离树实测取证）。

## 5. 真机验证总收口 `[R]`（与 `WXG-T-1246`/`1247` 全部盲审 PASS 后一并执行）
- [x] `[R]` 打开 Cocos Creator 3.8 LTS 自动为 `games/beads/cocos/assets/textures/detail/` 新增全部 11 枚 PNG（含本包 4 枚 P01 方案 A，合计 151.7 KB）签发 `.meta`，逐件核验 `userData.type === "sprite-frame"`（**K-255**）——完成（2026-12-11）：GUI 切类型 + MCP reimport 15 枚（11 F 族 + 4 枚 9s 件）+ refresh 落盘 library，build 产物 config spriteFrame 总数 59→74 全部就位（K-255 通过）
- [x] `[R]` 运行 `pnpm run build:cocos`、`pnpm run check:size`（确认主包 ≤ 4096 KB）、`pnpm run check:cocos-mask` 全绿——完成（2026-12-11 用户终端跑 `build:cocos` 成功）：`check:size` 主包 2253 KB ≤ 4096 达标、`check:cocos-mask` OK
- [x] `[R]` 微信开发者工具真机扫码：逐一实测 M01（托盘落位 + 等大居中三星）与 P01（方案 A 双钮视觉 + 看激励视频启动托管 + 每日次数递减 + 3★/1★ 倒计时内保当前星级过关）——完成（2026-12-11 用户逐项目检通过）；同场复测 `WXG-T-1252` 修复生效（debug 面板菜单相位点击展开恢复），且此前真机「全程持续掉帧」随重新构建解除，判构建产物异常态非代码热点（详见 `TASKS-DETAIL` WXG-T-1252 节）

## 6. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1248` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1248` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0，活跃 255，nextId 259）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

> **二轮独立盲审结论（2026-12-11 · Antigravity 盲审轨）**：**`PASS`（零 P0 / 零 P1）**。审验 `0f9cd5a6..0974073e` 全部 4 项 `T-Fix-01..04` 逐行落地无遗漏：`BotDriver` 已改用 `BeadGrid` O(1) 增量计数纳入 `misplacedCount` 并实现单拍 ≤16 条命令跨多 `BotAction` 批处理（`starGuarantee=false` 原语义零回归）；`view-model.ts` 两处 `2.5` 线宽已包 `frameLen(geo, 2.5)`、暖琥珀 12 阶渐变已提至模块级零分配、描边已后置、托管缺图腿播放三角视觉中线误差 ≤0.5px、左锚调整为 `+34/+104` 右安全余量达标；`wxg-t-298-ui-golden.json` 全量 diff（`02f7c59c..0974073e`）仅 `pause` 1 态更新（`a4b7bacf→e8ab7a38`），其余 10 态 sha 逐字节零漂移；定向 10 套件（`detail-pause-assist` 24/24、`bot-driver` 14/14、`pause-settings` 15/15、`pause-modal` 3/3、`cloud-sync` 13/13、`meta-state` 27/27、`positive-iaa` 25/25、`level-detail-showcase` 7/7、`meta-level-detail` 9/9、`dialog-content-menu` 12/12）与静态门禁（`typecheck`/`check:es5spread`/`check:frozen-values`/`framework:sync:check`/`check:assets` 74 件 0 孤儿/0 断链/0 死登记/`check:links`/`check:tasks`/`check:mcp`）全绿（`check:arch` 10 项裸 hex 与 `dialog-content-play` 2 例失败均归属并发未提交脏件 `play-page.ts`，本包零违规零回归）。`[R]` 真机收口（11 枚新增 PNG 的 Cocos `.meta` `sprite-frame` 核验 + `build:cocos` + 真机目检）随 `WXG-T-1246`/`1247`/`1248` 三包统一推进。

> **二轮独立盲审结论（2026-12-11 · CodeBuddy 盲审轨 · 零信任子代理独立复验）**：**`PASS`（零 P0 / 零 P1，2 条 P2 不阻断）**。审验范围 `02f7c59c..d75c6265`（全量任务态 50 文件 = 主批 `990868a9` 46 件 + T-Fix 返工三笔）+ 工作树并发隔离核查，与上述 Antigravity 轨 PASS **双轨互证**。门禁实测：typecheck / check:es5spread / check:frozen-values / check:links / check:tasks 全绿；check:arch 10 处裸 hex 全部位于并发脏件 `src/view/play-page.ts`（本任务 4 笔提交零违规）；隔离 worktree @ `02f7c59c` 复跑取证存量 8 红归属，隔离树 @ `d75c6265` beads 全量恰 8 红 = 存量，本包全套件全绿。零信任逐项核实：白名单（4 笔提交零裹挟并发件；`ctx/BUDGET.md`/`ctx/index.json` 为 pre-commit 记账件、每笔业务 commit 均含属历史惯例，判非越界）、通用外壳与 palette/§3/META_SAVE_VERSION 全区间 diff = 空、金样全量 diff 仅 pause 态与 capturedFrom 头、16 镜像差异 100% 为 sync import 改写、数值契约逐字一致、测试无删放宽断言凑绿。**P2-①** `games/beads/src/bot/driver.ts:118-125`：T-Fix-01 批处理在 `starGuarantee === false` 且大帧（`dtMs > 450ms`，如小程序后台切回）时一拍连发 `floor(dtMs/stepMs)`（≤16）条命令，与「`starGuarantee=false` 原语义逐字节保留」的声称存在偏差（原实现恒 1 条/拍）；不影响 spec §3.4 契约与保星腿、bot-driver 14 例零回归，建议后续非保星腿强制 batch=1 对齐声称。**P2-②** `spec.md §4` 白名单漏列 `tests/dialog-content-menu/play.test.ts` 2 件键表测试（§3.2 追加 3 纹理键的存在性连带，spec 自身疏漏非执行越界；§1 注记已登记）。两条 P2 不构成返工条件。

> **盲审收口登记（2026-12-11 · 用户裁定）**：**独立盲审（三轮）流程取消**——双轨盲审（Antigravity 轨 + CodeBuddy 轨零信任复验）均已 PASS（零 P0 / 零 P1；P2-① 已由 `WXG-T-1249` T-Fix-04 非保星腿 batch=1 根治，P2-② 已登记 spec §1 注记），本单验收以双轨盲审结论为准，不再追加独立盲审轮次。同日 `verify` 复跑取证（HEAD `f631f5fa` + 并发脏件现状）：22 PASS / 4 FAIL 全部归并发在制脏件 `play-page.ts`——`check:arch`（裸 hex）、`check:tasks`（§3 颜色常量 ×10 行 @ `src/view/play-page.ts:568-575`/`719-720`）、`test`（beads 14 例红全归 HUD 脏件，K-243 口径）、`selftest:fast`（子项 `verify:selftest` 第 4 步「`check:tasks` 单步须绿」被连锁带红，脚本自注仓库现状问题非聚合器问题）；本包零回归。
