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

> 实测摘要：typecheck ✓、check:arch ✓（1 warning 存量）、check:es5spread ✓、check:assets ✓（孤儿/断链/死登记均 0）、check:frozen-values ✓、check:links ✓、check:tasks ✓；**`verify` ≠ 全绿：PASS 25 / FAIL 1** —— FAIL 为 `test` 项 exit 1：beads 9 红 = 存量 8 红（dialog-template ×2、powerup-buy-confirm、fail-confirm、p3-pressed-shelf ×2、sprint-settle、dialog-btn-variant pause 底行；HEAD `02f7c59c` 纯基线三遍复现即红，非本包引入）+ `ui-golden` fail 态 1 红（并行批已暂存件 `fail-panel.ts` 漂移，K-243 只报不修）；framework 738/738、breakout 239/239 全绿；本包新增 `detail-pause-assist.test.ts` 15 例 + 键表连带 2 文件复跑 49/49 绿。

## 4. 视觉登记、金样官采与镜像同步
- [x] `docs/architecture/ui-architecture-beads.md §12` 已登记 `WXG-T-1248` 视觉变更
- [x] 已在干净隔离 worktree 用官方 `ui-golden-capture.ts --dump` 重抓金样，两遍确定性一致，**仅 `pause` 1 态更新，其余 10 态 `sha` 逐字节零漂移**
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

> 实测注记：官采三遍逐字节全等（capturedFrom = `02f7c59c · WXG-T-1248 干净隔离树官采（白名单 patch @ 02f7c59c）`）；漂移面恰 `pause` 一态（sha `a4b7bacf→fcaaee22`、total 674→656），其余 10 态零漂移；官采树 `ui-golden.test.ts` 13/13 绿。主仓 `fail` 态红为并行批已暂存件 `fail-panel.ts` 漂移（夹具为官采版 615，主树 actual 645），归属并行队列，本包不修。

## 5. 真机验证总收口 `[R]`（与 `WXG-T-1246`/`1247` 全部盲审 PASS 后一并执行）
- [ ] `[R]` 打开 Cocos Creator 3.8 LTS 自动为 `games/beads/cocos/assets/textures/detail/` 新增全部 11 枚 PNG（含本包 4 枚 P01 方案 A，合计 151.7 KB）签发 `.meta`，逐件核验 `userData.type === "sprite-frame"`（**K-255**）
- [ ] `[R]` 运行 `pnpm run build:cocos`、`pnpm run check:size`（确认主包 ≤ 4096 KB）、`pnpm run check:cocos-mask` 全绿
- [ ] `[R]` 微信开发者工具真机扫码：逐一实测 M01（托盘落位 + 等大居中三星）与 P01（方案 A 双钮视觉 + 看激励视频启动托管 + 每日次数递减 + 3★/1★ 倒计时内保当前星级过关）

## 6. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1248` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1248` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
