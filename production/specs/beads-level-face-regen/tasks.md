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
- [x] R8：L00132 / 134 / 140 / 142 / 147 / 150 / 153 / 154（A14–A16，8 关；L00153 绑杆效果、L00154 无房屋背景）
- [x] R9：L00157 / 160 / 162 / 165 / 166 / 169 / 176 / 177 / 180 / 181 / 183 / 184 / 192 / 195 / 204 / 205 / 206（A17–A22，17 关，可拆两批；L00157 带绳、L00177 青花配色、L00195 带紫）
- [x] 各批尾门禁 + commit+push

## R10 · D 桶 4 关（用户明言重做）

- [x] L00093 灯笼（样子对，重做提质感）｜L00124 太阳（现效果不行，全新）｜L00179 画卷（中间图案更复杂）｜L00201 三明治（重做，轮廓像）
- [x] 批尾门禁 + commit+push

## R11 · E 桶 11 关（T0 拍板后，按新题材生图）

- [x] L00031 海星 / 52 瓢虫 / 95 鞭炮串 / 98 粽子 / 104 小号 / 141 魔法药水瓶 / 151 洒水壶 / 156 棉花糖 / 163 陀螺 / 187 皇冠 / 207 面条碗（物品名以 T0 拍板为准；台账 note 记「换物品：旧→新」）
- [x] 批尾门禁 + commit+push

## R12 · 收尾

- [x] `node tools/scripts/level-face-review.mjs` 重生成审阅页（issue 应 → 0、refined → 115）
- [x] `issue-triage.md` 各桶状态回写；`production/TASKS.md` / `TASKS-DETAIL.md` WXG-T-1325 置完成
- [x] `pnpm run verify` 27 全 PASS + `pnpm run check:links` → commit+push → `git ls-remote origin develop` 取证
- [x] 向用户回报：审阅页路径 + 台账分布 + Token 用量账（`production/qa/token-plan-usage-ledger.md` 追加行）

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

### 三次盲审返工（2026-12-17 · wxgame-handoff-review，范围 4af5caca0..cf2ed4f77，R9+R12 收尾）

- [x] **T-Fix-06 ｜ P1 ｜ `games/beads/design/levels/singles/L00181.json`（古灯）** — 现盘 `pattern-legibility.mjs` 判读 **未过**：`T2 blocksPerColor=2.33`（门限 ≤2，即 21 块/9 色）、`T4 silks=2`（门限 ≤1）；`psn=7.76` 落 W1 警告带。违 spec §2 第 5 步 / checklist A「`fails=[]`」硬契约（该关被误标 `[x]`）。要求：仅对该关精修 `pattern`——合并同色碎块（把孤立 1–2 格的同色块并入邻块）并去掉 1 格宽细丝，使 T2≤2、T4≤1（T1/T3/T5/T6/T7 保持通过），同时维持 **C9 → tier2、N∈[260,720]**（现 N394，改后须仍落档）、K-222 每色守恒、`swaps: []`；随后 `beads-bot --patch` 重定价。验证：`node -e` 调 `pattern-legibility.mjs` 该关 `judge().fails` 为空 + `pnpm run levels:sync && pnpm run levels:check && pnpm run verify` 27 全 PASS。白名单：`games/beads/design/levels/singles/L00181.json`、levels-data 双产物、`forensics/regen/L00181/` 留档、台账/Token 账/本文件。
- [x] **T-Fix-07 ｜ P1 ｜ `production/qa/token-plan-usage-ledger.md`（R9 行）** — R9 行写着「全部…过 pattern-legibility.mjs（fails=[]）」，对 L00181 不实（实测 T2=2.33 / T4=2）。要求：T-Fix-06 修毕后在该行追加一条修正注记（追加式，⛔ 删史）：注明 L00181 初出 fails 未过、T-Fix-06 精修后转绿；同时核对 R9 行 17 关 C/N 读数（现盘实测一致，无需改数）。验证：逐关重跑 `pattern-legibility.mjs` 17 关全 `fails=[]`，读数与行内一致。
- [x] **T-Fix-08 ｜ P2 ｜ `games/beads/package.json`** — 本提交 `cf2ed4f77` 混入 `version 1.0.291 → 1.0.293`；该件此前一直为**并发会话脏文件**（spec §7 / checklist C：⛔ 勿混入），且 TASKS 全表无 1.0.293 记录。要求：澄清归属并二选一处置——① 若属并发会话版本变更：把 package.json 恢复 1.0.291（或随该会话自己的票提交），本单不背；② 若属本单有意升版：在 `production/TASKS-DETAIL.md` WXG-T-1325 节补一行版本说明。验证：`git log -- games/beads/package.json` 与 TASKS-DETAIL 有据可查。
- [x] **T-Fix-09 ｜ P2 ｜ `games/beads/tests/powerup-price-and-calm-mode.test.ts` + `games/beads/tests/level-flow-quality.test.ts:5`** — ① 前者因 L00206 重出（time 537→449）改了期望值，但把字面 `644` 改成公式 `Math.round(l206.time * CALM_MODE_TIME_MULTIPLIER)`（与实现共用常量，断言略软化）；要求改回字面值 `toBe(539)` 并保留 `calmSecondsFor` 调用；② 后者顶部第 5 行注释仍写「T0/T1 全 134 关」，实测已 135（本轮 134→135 重锚正确）。验证：`cd games/beads && npx vitest run tests/powerup-price-and-calm-mode.test.ts tests/level-flow-quality.test.ts` + `pnpm run verify` 27 全 PASS。白名单：两测试件（`powerup-price-and-calm-mode.test.ts` 已补入 spec §8 批间联动）。

### 第十三轮盲审返工（2026-12-17 · wxgame-handoff-review，范围 37b2b3882..1687658b8，r4-regen-brief2 余 4 关）

- [ ] **T-Fix-10 ｜ P1 ｜ `games/beads/design/levels/singles/L00066.json`（菠萝）** — ① **C=3 越 spec §3 硬约束 C∈[4,16]**（levels:check 不拦但系交接契约，第一轮同型曾判 P0）；② 菠萝特征缺失：果身 8 行纯色块无斜交菱格纹、冠叶系两根竖条（形似兔耳），不满足补充单「一眼是菠萝」。要求：加第 4 色（果身亮高光列或冠叶棕尖均可，色板 artkal-s），果身铺斜交叉菱格纹（对角线交替），冠叶改 3–5 片外展尖叶；写回后按现盘终值重锚台账 note + Token 账（append 注记，⛔ 删史）。验证：`node /tmp/beads-refine/tool.mjs L00066 <pat>` 判读 OK + `pnpm run levels:check` + `pnpm run verify` 27/27。
- [ ] **T-Fix-11 ｜ P1 ｜ `games/beads/design/levels/singles/L00111.json`（小汽车·第三次打回项）** — 硬要求未达：① 右轮（rows 17–22，cols 21–27）纯黑胎单层，**无浅辋无毂心**；左轮仅胎+辋两层无独立毂心；② 两轮非正圆（左 5×6 不规则块、右 6×6 缺角）且左右不对称；③ bbox 底线=轮底（rows 23–31 全空），未满足「轮下留 2–3 行」。要求：双轮均**正圆三层**（黑胎 S16 + 浅辋 S01 + 毂心第三色），车身底线上抬使轮下在盘内留 2–3 行；其余判据（K-222 守恒/`swaps=[]`/甲档/重定价）随批复跑。验证：目验轮形 + `tool.mjs` 判读 OK + `pnpm run levels:check` + `pnpm run verify`。
- **P2 记录（不阻断）**：① 门禁⑫ 新增软 WARN `A11:L00107->L00106(1.84×)`（L00107 重定价 t2 95→83 所致，<2.0× 硬闸，接受或微调 L00107 N 消警）；② `ctx/index.json` 混入 `1687658b8`（hook 噪声，沿第十一/十二轮先例）；③ L00107 喇叭口在底部未「朝上外翻」，特征清晰度候用户 R5 复核拍板。
