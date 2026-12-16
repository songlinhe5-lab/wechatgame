# checklist — 90 关生图批验收（WXG-T-1325）

## A. 逐关卡（每关写回后必过，任一不过 ⛔ 不得进台账）

- [ ] 盘形：`rows === cols === base` ∈ [10,64]；pattern 行数/行宽与字段一致
- [ ] 字符集 ∈ `.x1-9A-Z`；色数 C ∈ [4,16]（legacy 白名单除外）
- [ ] tier 判定正确（C≤5→0 / 6–8→1 / 9–12→2 / 13+→3），**N ∈ [120,500]/[220,550]/[260,720]/[600,1300]**
- [ ] `misplaced` 甲档初盘链重建；**K-222 每色珠数守恒自检通过**；`swaps: []`
- [ ] legibility `judge` **fails=[]**（T1–T7，⛔ 未调门限）
- [ ] beads-bot `--patch` 重定价成功：`cleared=true`、`blockers=[]`
- [ ] 门禁⑥：同章同类 DI 严格递增无撞车；门禁⑫：与章内邻关 t2 比值 ≤2×（BOSS ≤2.5×）
- [ ] 台账：`issue → refined`，note 保留原文 + 追加 `【生图 …】` 说明

## B. R1 批附加（金样区 L00002/4/6/7/8）

- [ ] `difficulty.test.ts` EXPECT_DI + 主序已重录
- [ ] `beads-powerup-account.mjs --levels=18 --caps=12,24,48 --trials=2000` 重跑，DW_12/DW_CAP/DM_12 已按 ACCOUNT_JSON rows 更新（level=manifest 序）
- [ ] ui-golden 官采重抓（`WXG298_SOURCE_REV=$(git rev-parse --short HEAD)` 命令见 spec §3.3）
- [ ] `ui-architecture-beads.md` §12 登记行含「判据复核」

## C. 批尾（每批一次）

- [ ] `pnpm run levels:sync && pnpm run levels:check` 绿
- [ ] `pnpm run framework:sync && pnpm run verify` **27 项全 PASS**
- [ ] `git commit --only <白名单>`（⛔ 混入 `games/beads/package.json`、cocos `information.json` 等并发脏文件）；commitlint 过（scope ∈ 枚举、含 WXG-T-1325）
- [ ] `git push origin develop` 后 `git ls-remote origin develop` 与本地 HEAD 一致

## D. 收尾（R12）

- [ ] 审阅页重生成：`temp/level-face-review/index.html`，台账分布 issue=0 / refined=115 / confirmed=92
- [ ] Token 用量逐批记入 `production/qa/token-plan-usage-ledger.md`
- [ ] 生图留档落 `games/beads/design/forensics/regen/<uid>/`（⛔ 伪造编辑器产物；L1）
- [ ] TASKS 双件置完成 + `check:links` 绿 + push 取证
- [ ] 回报用户：审阅页 + 分布 + 证据表（spec §9）

## E. 红线速查

⛔ 改 confirmed/refined 未打回关 · ⛔ 手改 `levels-data.ts`/`chapters/*.json` · ⛔ 调 T1–T7 门限（K-012）
⛔ 破坏 K-222 守恒 · ⛔ 手工编辑 `.scene/.prefab/.meta`（L1）· ⛔ `Math.random()`（L4）
⛔ 用旧 ts-js-resolve 命令跑 beads-bot（已过时）· ⛔ 全池批修
