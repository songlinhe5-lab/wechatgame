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

- [x] `difficulty.test.ts` EXPECT_DI + 主序已重录
- [x] `beads-powerup-account.mjs --levels=18 --caps=12,24,48 --trials=2000` 重跑，DW_12/DW_CAP/DM_12 已按 ACCOUNT_JSON rows 更新（level=manifest 序）
- [x] ui-golden 官采重抓（`WXG298_SOURCE_REV=$(git rev-parse --short HEAD)` 命令见 spec §3.3）
- [x] `ui-architecture-beads.md` §12 登记行含「判据复核」

## C. 批尾（每批一次）

- [x] `pnpm run levels:sync && pnpm run levels:check` 绿
- [x] `pnpm run framework:sync && pnpm run verify` **27 项全 PASS**
- [x] `git commit --only <白名单>`（⛔ 混入 `games/beads/package.json`、cocos `information.json` 等并发脏文件）；commitlint 过（scope ∈ 枚举、含 WXG-T-1325）
- [x] `git push origin develop` 后 `git ls-remote origin develop` 与本地 HEAD 一致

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

## F. 盲审核验记录（wxgame-handoff-review）

- **2026-12-16 第一轮**（范围 `0b39d21e2..117af79f8`）：FAIL → T-Fix-01..03（C=3 越界 ×3、Token 账读数漂移、批次计数 57→61）。已由 `a74b4a37e` 关闭。
- **2026-12-16 第二轮**（范围 `3a37a0f21..a74b4a37e`）：PASS（R1/R2/R3/R10/R11 共 36 关逐关契约 + 金样四件套 + verify 27 全 PASS）。
- **2026-12-16 第三轮**（R4 批 `2f8ba2867` 前）：FAIL → T-Fix-04（`level-flow-quality.test.ts:109` 钉值 `L00042:183` 未重锚，test 红）+ T-Fix-05（R4 先勾 `[x]` 后验绿纪律）。
- **2026-12-16 第四轮**（范围 `a74b4a37e..2f8ba2867`）：**PASS** —— 定向 `vitest run tests/level-flow-quality.test.ts` 9/9；`verify` 27 PASS / FAIL 0 / SKIP 0；R4 十关逐关审计违规 0（C/N/tier/守恒/fails=[]/pricing bot cleared/台账 refined+【生图】）；白名单 77 件全在范围内、⛔ 无 `.scene/.prefab/.meta`；台账分布 confirmed 92 / refined 71 / issue 44；T-Fix-04/05 已勾并注记「经 T-Fix-04 重锚后转绿」。
- **2026-12-16 第五轮（R5 批）**（范围 `834438f8d..ddce77c28`）：**PASS** —— `verify` 27 PASS / FAIL 0 / SKIP 0（含 test 43.7s、levels:check 十二闸、typecheck）；R5 七关（L00067 香蕉 26×26 C4 N226 t0 / L00069 草莓 26×26 C4 N230 t0 / L00075 蜡笔盒 26×26 C5 N248 t0 / L00076 橡皮 26×26 C4 N168 t0 / L00077 书本 30×30 C7 N290 t1 / L00078 订书机 26×26 C4 N250 t0 / L00079 书包 26×26 C7 N311 t1）逐关违规 0；台账精确 7 关 `issue→refined`（分布 confirmed 92 / refined 78 / issue 37）；Token 账 R5 行（21 次出图 / 锁定 7 张）与现盘逐项吻合；白名单 76 件全在 §8 范围、⛔ 无 `.scene/.prefab/.meta`、未混入并发脏文件。
- **2026-12-16 第六轮（R6 批）**（范围 `11fd5ff04..dfd8887e2`）：**PASS** —— `verify` 27 PASS / FAIL 0 / SKIP 0（含 test 42.5s、levels:check 十二闸、typecheck）；R6 六关（L00087 风车 26×26 C5 N193 t0 / L00088 教堂 34×34 C6 N296 t1〔实测塔顶含十字架：色 3 竖条 rows 2–6 含横条 row 4〕/ L00094 圣诞树 26×26 C5 N150 t0 / L00097 月饼 28×28 C6 N277 t1 / L00099 礼物盒 28×28 C6 N314 t1 / L00100 舞狮头 28×28 C6 N314 t1）逐关违规 0；台账精确 6 关 `issue→refined`（分布 confirmed 92 / refined 84 / issue 31）；Token 账 R6 行（18 次出图 / 锁定 6 张）与现盘逐项吻合；白名单 66 件全在 §8 范围、⛔ 无 `.scene/.prefab/.meta`、未混入并发脏文件。
- **2026-12-16 第七轮（R7 批）**（范围 `a50194ae9..43c2f34fb`）：**PASS** —— `verify` 27 PASS / FAIL 0 / SKIP 0（含 test 43.3s、levels:check 十二闸、typecheck）；R7 六关（L00108 口琴 34×34 C9 N423 t2 / L00113 小火车 26×26 C5 N234 t0 / L00119 大游轮 42×42 C13 N644 t3 / L00123 行星 32×32 C6 N282 t1〔目视含土星光环：色 6 对角环带 64 颗贯穿星体〕/ L00125 飞碟 32×32 C7 N265 t1 / L00127 宇航员 38×38 C10 N452 t2〔目视含人轮廓：头盔+躯干+四肢〕）逐关违规 0；台账精确 6 关 `issue→refined`（分布 confirmed 92 / refined 90 / issue 25）；Token 账 R7 行（18 次出图 / 锁定 6 张）与现盘逐项吻合；白名单 66 件全在 §8 范围、⛔ 无 `.scene/.prefab/.meta`、未混入并发脏文件。
- **2026-12-16 第八轮（R8 批）**（范围 `8dc09c422..3f83e8068`）：**PASS** —— `verify` 27 PASS / FAIL 0 / SKIP 0（含 test 42.9s、levels:check 十二闸、typecheck）；R8 八关（L00132 三角龙 30×30 C5 N392 t0 / L00134 霸王龙 30×30 C6 N267 t1 / L00140 飞马 32×32 C6 N450 t1 / L00142 小精灵 34×34 C5 N427 t0 / L00147 玉米 24×24 C4 N180 t0 / L00150 麦穗 34×34 C5 N269 t0 / L00153 稻草人 44×44 C7 N450 t1〔目视含竖杆绑结：色 3 竖杆 rows 32–41 + 绑结 rows 29–31〕/ L00154 水井 36×36 C9 N538 t2〔目视无房屋背景：圆形井圈+井口+水体〕）逐关违规 0；台账精确 8 关 `issue→refined`（分布 confirmed 92 / refined 98 / issue 17）；Token 账 R8 行（24 次出图 / 锁定 8 张）与现盘逐项吻合；白名单 87 件中 86 件在 §8 范围，仅 `games/beads/tests/level-flow-quality.test.ts` 系 T0/T1 计数重锚（133→134，因 L00153 tier 2→1；断言 closePairs28===0 未放宽）——已列入 §8 批间联动白名单（P2-记录，不阻断）；⛔ 无 `.scene/.prefab/.meta`、未混入并发脏文件。
- **2026-12-17 第九轮（R9+R12 收尾）**（范围 `4af5caca0..cf2ed4f77`）：**FAIL（2×P1 + 2×P2 → T-Fix-06..09）** —— `verify` 27 PASS / FAIL 0 / SKIP 0；R9 十七关 16 关合规、**L00181 古灯不合规**（legibility 实测 T2=2.33>2、T4=2>1，判 FAIL；该关被误勾 `[x]`）；R12 收尾物齐（台账 confirmed 92 / refined 115 / issue 0，TASKS 双件已回填完成，R9 Token 账新增行 51 次出图/17 张与现盘 17 关吻合）；专项目视通过（L00157 带绳/尾、L00177 青花蓝白 S143+S24+SE1、L00195 带紫 S22+SE8）；但 `games/beads/package.json`（1.0.291→1.0.293 并发脏件）被混入提交（T-Fix-08）、`powerup-price-and-calm-mode.test.ts` 未入白名单且断言由字面 644 改为公式（T-Fix-09）、`level-flow-quality.test.ts:5` 注释仍 134 而实测 135。返工单见 `tasks.md`「三次盲审返工」。
- **2026-12-17 第十轮（返工收口复审）**（范围 `f904302a0..e7817a478`）：**PASS** —— T-Fix-06~09 逐项实测闭环：① L00181 古灯 `fails=[]`（T2 blocksPerColor 1.89≤2、T4 silks 1≤1），C9·48×48·N441 落 tier2 [260,720]、K-222 守恒、`swaps=[]`、bot `cleared=true`；② Token 账 R9 行 append 修正注记（终值 C9·N441·time=349s，未删史）；③ `games/beads/package.json` 已还原 1.0.291；④ `powerup-price-and-calm-mode.test.ts` 期望回字面 `539`、`level-flow-quality.test.ts:5` 注释改 135；`pnpm run verify` **PASS 27 / WARN 0 / SKIP 0 / FAIL 0**；tasks.md T-Fix-06~09 已勾 `[x]`；白名单合规（无 L1 触碰、无并发脏件混入）。
- **2026-12-17 第十一轮（R3 复核返工·生图交接单 4 关）**（范围 `8ace9d6d0..b4a8e2508`，`c8bff58b0` TP 初版 + `b4a8e2508` Figma 定稿替换）：**PASS** —— `pnpm run verify` **PASS 27 / WARN 0 / SKIP 0 / FAIL 0**（含 test、levels:check 十二闸、typecheck）+ `check:links`/`check:tasks` 绿；四关逐关实测：L00066 桃子 24×24·C5·N265·t0 / L00107 萨克斯 32×32·C4·N191·t0 / L00111 小汽车 32×32·C6·N322·t1 / L00120 人造卫星 30×30·C5·N199·t0——tier 区间、K-222 每色守恒、`swaps=[]`、色板 artkal-s 全过，`paletteCodes` 与盘面色频逐值核对一致；四关 clean PNG 目验特征清晰（桃=心形+绿叶棕柄+沟纹高光 / 萨克斯=J 形弯管+吹嘴+喇叭口 / 小汽车=双正圆轮黑胎白辋+红身双蓝窗 / 卫星=舱体+对称双帆板+顶碟）；台账精确 4 关 `issue→refined`（终分布 **confirmed 180 / refined 27 / issue 0**，R3 全 25 issue 关闭环）；Token 账两段 append（TP 4 次调用 + Figma AI 12 次调用/锁定 4 张，定稿段 `850:73/76/81/79` 读数与现盘逐值吻合，未删史）；**ui-golden 联动提醒实测消解**：四关均在官采视口外，`ui-golden.test.ts` 13/13 绿零漂移 ⇒ 无需 §12 登记/重抓；白名单 45 件全在交接单范围（singles×4 + levels-data×2 + regen 留档×36 + 台账 + Token 账 + ctx 工具噪声）、⛔ 无 `.scene/.prefab/.meta`、`information.json` 并发脏件未混入（仍留工作树）。P2 记录（不阻断）：① 交接单建议规格越界——L00107 建议 24×24·N260–340 实 32×32·N191、L00120 建议 N240–320 实 N199（硬闸全绿 + 用户拍板定稿，可接受偏差）；② 工作树 `ctx/index.json` MM 噪声与 `information.json` 脏件待下批提交时清理。
- **2026-12-17 第十二轮（R4 生图交接单 13 关 · 执行端他 IDE）**（范围 `852223ffd..cef4570ff`，`cef4570ff` 9 关 Figma AI 重出写回）：**CONCERNS（仅 P2，不阻断）** —— `pnpm run verify` **PASS 27 / WARN 0 / SKIP 0 / FAIL 0**（含 test、levels:check 十二闸、typecheck）+ `check:links`/`check:tasks` 绿；`levels:sync` 幂等（levels-data.ts×2 零漂移）；已写回 9 关逐关实测：L00070 24×24·C5·N220·t0 / L00095 40×40·C8·N310·t1 / L00100 28×28·C6·N320·t1 / L00103 20×20·C4·N131·t0 / L00118 25×25·C9·N405·t2 / L00124 24×24·C4·N188·t0 / L00169 26×26·C6·N260·t1 / L00175 22×22·C4·N120·t0 / L00184 27×27·C5·N211·t0——tier 区间、K-222 每色守恒、`swaps=[]`、甲档 `derangeCell`（F=0）、判读 `OK`（bpc≤2/silk≤1/speck≈0/parts=1，L00103 bpc=2·silk=1 贴线过）、色板 artkal-s、`beads-bot --patch` 重定价 `cleared=true` 全过；门禁⑫⑪⑧基线对照**净改善**（⑫ 19→17、⑪ 126→120、⑧ 24→24，9 关零新增违规）；台账 9 关 `issue→refined`（终分布 **confirmed 188 / refined 15 / issue 4**）；`information.json` 并发脏件未混入。P2 记录（不阻断）：① **台账/Token 账定稿读数失实**——7 关括号内 N/C/尺寸系选稿初稿值（如 L00070 记 C3·N146 实 C5·N220、L00124 记 32×32·N340 实 24×24·N188），已按现盘逐值修正台账 note + Token 账 append 修正注记（未删史）；② `ctx/hot-files.md`+`ctx/index.json` 混入 `cef4570ff`（hook 重建噪声，沿第十一轮先例记录）；③ **交接单 13 关仅完成 9 关**——L00066/L00107/L00111/L00120 未动，且 L00066/L00120 台账 note 含新指示（换水果/换主题，与交接单原主题冲突），需用户拍板主题后再走生图管线，⛔ 执行端自行换题。
- **2026-12-17 第十三轮（R4 补充交接单 4 关）**（范围 `37b2b3882..1687658b8`）：**FAIL（2×P1 → T-Fix-10/11）** —— `pnpm run verify` **PASS 27 / WARN 0 / SKIP 0 / FAIL 0** + `levels:sync` 幂等 + `levels:check` 十二闸绿；四关机械核验全过（K-222 守恒、`swaps=[]`、甲档 F=0、tier N 区间、判读 OK、artkal-s、`cleared=true` 重定价 L00066 27→16 steps）；台账/Token 账读数**与现盘逐值对齐**（第十二轮教训已内化，终分布 **confirmed 188 / refined 19 / issue 0**）；金样区 L00001–9 未触碰、四关均在官采视口外零夹具漂移。**但目验两关不达标**：① L00066 菠萝 **C=3 越 spec §3 硬约束 C∈[4,16]**（levels:check 不拦、契约违例同型第一轮曾判 P0）且果身无菱格纹、冠叶两根竖条；② L00111 小汽车（第三次打回硬要求项）**右轮纯黑单层无辋无毂心、左轮缺毂心、两轮非正圆、轮下未留 2–3 行**。P2：⑫ 新增软 WARN `A11:L00107->L00106(1.84×)`（<2.0× 硬闸）；`ctx/index.json` 混入（hook 噪声先例）；L00107 喇叭口朝向候用户复核。返工单 tasks.md T-Fix-10/11。
- **2026-12-17 第十四轮（第十三轮返工 T-Fix-10/11 二次盲审）**（范围 `fd4a257cd..312cdb823`）：**PASS** —— ① L00066 菠萝：C=3→**4**（补 S14，artkal-s 合法重量化）回契约区间，果身斜交菱格纹（S03/S04 交替）+ 冠叶 4 片外展尖叶目验达标，24×24·N166·tier0·甲档 F=0·守恒·`swaps=[]`·重定价 steps 36/`cleared=true`；② L00111 小汽车：双轮 **8×8 正圆三层**（黑胎 S16+浅辋 S01+毂心 S03）左右对称、车身底线上抬 row 21 轮底 row 25 盘内留 6 行、双圆窗，32×32·C6·N355·tier1·判读 OK·steps 65/`cleared=true`；台账/Token 账按现盘终值对齐（append 未删史），T-Fix-10/11 已勾 `[x]`；`levels:sync` 幂等、`levels:check` 绿、⑫ 维持 18 处零新增（L00111 t0→t1 未引新跃迁）、`verify` **PASS 27/FAIL 0/SKIP 0**。台账终分布 **confirmed 188 / refined 19 / issue 0**。P2（不阻断）：`ctx/index.json` 混入（先例）；L00066 note「深棕」措辞与 S14 实际黄色号不符（读数无误）；L00107 喇叭口朝向候用户 R5 复核。
- **2026-12-17 R5 复核反馈入库 + 分诊**（用户导出 `~/Downloads/face-review.json` → 入库 `aa2525784`）：**confirmed 205 / refined 1 / issue 1**（17 关 refined 转 confirmed；打回 2 关）。① **L00070 葡萄**（「完全没有葡萄形状」）→ **用户拍板手工重绘**，我端 6 珠扇贝串形 3-2-1（上紫下蓝渐变 + 珠间 V 缝 + 大叶深绿主脉 + 橙柄）：24×24·C5·N219·tier0·甲档 M=219/219 满错豆·判读 OK（bpc/silk/speck 全过）·steps 39·`cleared=true`，已置 refined（`f881492e5`）；② **L00100 舞狮头**（第 4 次打回「仍不像」）→ **用户拍板最后再出一次**，出 `r5-regen-brief.md`（3 变体；仍无兽面感则回报换物品候选 邮筒/中国结/拨浪鼓）。流程补记：漏跑 `framework:sync` 曾使 `verify` 1 FAIL，补跑后 **PASS 27 / WARN 0 / SKIP 0 / FAIL 0**；门禁⑫ 零新增；审阅页重生成（total 207 / confirmed 205 / refined 1 / issue 1）。
- **2026-12-17 R6 盲审（L00100 舞狮头生图写回）**（范围 `98d2a44c6..683696853`）：**PASS（机械全绿；候用户目验）** —— 执行端 `683696853` 写回 L00100：28×28·C6·N486·tier1·甲档 M=486/F=0·`swaps=[]`·K-222 守恒·判读 OK（bpc=2/speck=0/silk=0/parts=1）·重定价 steps 76/`cleared=true`/time=326s；`levels:sync` 幂等、`levels:check` 绿、门禁⑫ 维持 18 处零新增、`verify` **PASS 27 / WARN 0 / SKIP 0 / FAIL 0**；白名单（singles + `forensics/regen/L00100` 12 件 + levels-data×2 + 台账 + Token 账）在 spec §8 内；台账/Token 账与现盘终值对齐（Figma 3 次调用/锁定 1 张，append 未删史）。⚠ 用户 `~/Downloads/face-review.json` md5=`5b33535a…`，与 R5 入库版本（`aa2525784`）**逐字节相同** ⇒ 无新反馈可入库，本轮仅盲审收口；台账 **confirmed 205 / refined 2**（L00070 手工葡萄 + L00100 狮头）候用户目验后导出。P2：`ctx/index.json` 混入（hook 噪声，沿先例）。
- **2026-12-17 R7 复核反馈入库收口**：用户新导出 `~/Downloads/face-review.json`（md5 `8c7c040f…`，`updatedAt 2026-12-17T11:58:48Z`）入库——L00070 葡萄（手工重绘 6 珠扇贝串形）与 L00100 狮头（生图重出 28×28·C6·N486）均转 **confirmed**。**台账终分布 confirmed 207 / refined 0 / issue 0**，审阅页重生成（total 207 / confirmed 207 / issue 0）；WXG-T-1325 全 7 轮复核闭环收口。填报：`pre-verify` 复跑 `verify` 27/27 PASS、`check:tasks` OK、`kb:sync` 活跃 265（新补号 0）。
- **覆盖声明**：A 节逐关卡判据已验核范围 = 全部 90 关（R1–R12），**90/90 符合**（89 关前轮已过，L00181 经 T-Fix-06 本轮复核通过）。校验官声明：B/C 勾选为本轮盲审实测确认，非替执行端自证。
