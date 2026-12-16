# tasks — 90 关豆面重新生图批次（WXG-T-1325）

> 执行端：`wxgame-handoff-exec`（跨 IDE）。逐任务施工，契约见同目录 `spec.md`（§号引用），验收见 `checklist.md`。
> 每批完成即勾选 `[x]`、跑批尾门禁（spec §6）、`git commit --only`（spec §7）+ push。

## 前置

- [x] **T0 · E 桶题材拍板门（用户）**：已锁定 11 个新物品名（海星/瓢虫/鞭炮串/粽子/小号/魔法药水瓶/洒水壶/棉花糖/陀螺/皇冠/面条碗），R11 已解锁。

## R1 · mandala 金样区 5 关（⚠️ spec §3.3 四步联动必做）

- [x] L00002 小花｜B 放大盘（13x10→22x22，定稿 C）
- [x] L00004 太阳帽｜C2 重画（定稿 C）
- [x] L00006 蝴蝶｜B 放大盘（11x14→22x22，定稿 C）
- [x] L00007 彩虹｜B 放大盘（8x14→22x22，定稿 C）
- [x] L00008 小屋｜B 放大盘（12x11→22x22，定稿 B）
- [x] 金样四件套：difficulty.test.ts EXPECT_DI+主序 / beads-powerup-account 重跑更新 DW_12·DW_CAP·DM_12 / ui-golden 官采重抓 / ui-architecture-beads.md §12 登记（含判据复核）
- [x] 批尾：sync/check/verify 27 全 PASS → commit+push

## R2 · B 桶其余 9 关（同题材放大盘）

- [x] L00013 向日葵（22→26）｜L00015 玫瑰（20→26，过门禁⑫）｜L00090 拱桥（26→32，桥面弧形）｜L00096 中国结（22→26，特征明显）
- [x] L00111 小汽车（22→26）｜L00112 自行车（22→26）｜L00117 摩托车（32→36，tier2 N≤720）
- [x] L00170 花瓶（38→40，突出瓶身、花缩小、过门禁⑫）｜L00178 香炉（30→34，香放大）
- [ ] 批尾门禁 + commit+push

## R3–R9 · C2 桶 61 关（同题材重画，按章分批，每批 ≤10）

- [x] R3：L00018 / 21 / 22 / 24 / 27 / 35 / 36（A01–A03，7 关）
- [x] R4：L00042 / 44 / 48 / 51 / 58 / 59 / 60 / 62 / 63 / 64（A04–A06，10 关；经 T-Fix-04 重锚后转绿）
- [x] R5：L00067 / 69 / 75 / 76 / 77 / 78 / 79（A07–A08，7 关）
- [x] R6：L00087 / 88 / 94 / 97 / 99 / 100（A09–A10，6 关；L00088 必含十字架）
- [x] R7：L00108 / 113 / 119 / 123 / 125 / 127（A11–A13，6 关；L00123 必含土星光环、L00127 必含人轮廓）
- [ ] R8：L00132 / 134 / 140 / 142 / 147 / 150 / 153 / 154（A14–A16，8 关；L00153 绑杆效果、L00154 无房屋背景）
- [ ] R9：L00157 / 160 / 162 / 165 / 166 / 169 / 176 / 177 / 180 / 181 / 183 / 184 / 192 / 195 / 204 / 205 / 206（A17–A22，17 关，可拆两批；L00157 带绳、L00177 青花配色、L00195 带紫）
- [ ] 各批尾门禁 + commit+push

## R10 · D 桶 4 关（用户明言重做）

- [x] L00093 灯笼（样子对，重做提质感）｜L00124 太阳（现效果不行，全新）｜L00179 画卷（中间图案更复杂）｜L00201 三明治（重做，轮廓像）
- [x] 批尾门禁 + commit+push

## R11 · E 桶 11 关（T0 拍板后，按新题材生图）

- [x] L00031 海星 / 52 瓢虫 / 95 鞭炮串 / 98 粽子 / 104 小号 / 141 魔法药水瓶 / 151 洒水壶 / 156 棉花糖 / 163 陀螺 / 187 皇冠 / 207 面条碗（物品名以 T0 拍板为准；台账 note 记「换物品：旧→新」）
- [x] 批尾门禁 + commit+push

## R12 · 收尾

- [ ] `node tools/scripts/level-face-review.mjs` 重生成审阅页（issue 应 → 0、refined → 115）
- [ ] `issue-triage.md` 各桶状态回写；`production/TASKS.md` / `TASKS-DETAIL.md` WXG-T-1325 置完成
- [ ] `pnpm run verify` 27 全 PASS + `pnpm run check:links` → commit+push → `git ls-remote origin develop` 取证
- [ ] 向用户回报：审阅页路径 + 台账分布 + Token 用量账（`production/qa/token-plan-usage-ledger.md` 追加行）

---

## Review Fix Queue

（用户对 refined 关复核打回时追加，格式沿 WXG-T-1322/1324：`T-Fix-NN | P级 | uid | 现象 | 期望 | 白名单`）

- [ ] （待用户复核 C1 25 关后填充；14:30 旧导出已判定为精修前草稿，不作打回依据）

### 盲审返工（2026-12-16 · wxgame-handoff-review，范围 0b39d21e2..117af79f8）

- [x] **T-Fix-01 ｜ P1 ｜ L00052 瓢虫 / L00093 灯笼 / L00156 棉花糖** — 现盘有效色 C=3，违 spec §3.1「C∈[4,16]（legacy 豁免仅 L00001–9）」。要求：给该 3 关补第 4 色（瓢虫补绿茎叶/灯笼补穗色/棉花糖补纸筒色，从 `palette.json` artkal-s 取新码），重建 misplaced（derangeCell 甲档 + K-222 守恒自检）、`beads-bot --patch` 重定价、核门禁⑥⑫ 与邻关 DI/t2；若用户裁定接受 C=3 则改为回改 spec §3.1 并在 §12/台账登记裁定。验证：逐关 `pattern-legibility` `fails=[]` + `pnpm run levels:sync && pnpm run levels:check && pnpm run verify` 27 全 PASS。白名单：`singles/L00052.json`、`L00093.json`、`L00156.json`、`levels/review/face-review.json`、levels:sync 产物、`token-plan-usage-ledger.md`。
- [x] **T-Fix-02 ｜ P1 ｜ `production/qa/token-plan-usage-ledger.md`** — R11 行 L00052「C6·N321」/ L00156「C5·N181」、R10 行 L00124「C3·N475」与 `117af79f8` 重量化后现盘（C3·N292 / C3·N176 / C4·N320）不符。要求：按 T-Fix-01 修后终值一次性回改三处读数（追加「修正」注记，⛔ 删史）。验证：`node -e` 逐关重算 C/N 与 ledger 行一致。白名单：仅该 ledger 件。
- [x] **T-Fix-03 ｜ P2 ｜ `tasks.md:27`、`spec.md:88`** — R3–R9 标称「57 关」应为 61（7+10+7+6+6+8+17）；顺带 R3/R10 五关台账 note 补 `【生图 2026-12-16】` 前缀（保留现文）。验证：`pnpm run check:links` + `grep -c "57 关" tasks.md` = 0。白名单：交接三件套、`levels/review/face-review.json`。

### 二次盲审返工（2026-12-16 · wxgame-handoff-review，范围 a74b4a37e + 工作树 R4 批）

- [x] **T-Fix-04 ｜ P0 ｜ `games/beads/tests/level-flow-quality.test.ts:109`** — R4 重出 L00042 孔雀（N 183→325）后 S2 钉死表 `expectN.L00042` 未重锚，`pnpm run verify` test 项红（工作树实测 FAIL 1：`expected 325 to be 183`）。要求：仅把 `expectN` 中 `L00042: 183` 改为 `L00042: 325`（其余 L00049/129/131 三钉不动；⛔ 删断言、⛔ 放宽 island 判据）。验证：`npx vitest run tests/level-flow-quality.test.ts`（beads 目录）+ `pnpm run verify` 27 全 PASS。白名单：该测试件 + R4 十关既有件。
- [x] **T-Fix-05 ｜ P2 ｜ `production/specs/beads-level-face-regen/tasks.md`** — R4 行在 verify 未绿前已勾 `[x]`，违「跑通验证命令后再勾选」纪律；T-Fix-04 修毕随批提交时保持勾选即可（注记补一句「经 T-Fix-04 重锚后转绿」）。后续批次一律 verify 全绿后才勾。
