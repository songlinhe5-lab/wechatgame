# 《千面拼豆》一期上线前总控计划（2026-12-24 · 选项 A 双轨全速）

- **日期**：2026-12-24 ｜ **拍板策略**：选项 A（USER 行政/云/真机并行 + 仓内双零交集修复包）
- **基线提交**：`bf282574b`（`WXG-T-1416` `ca001fdc8` / `WXG-T-1417` `bf282574b` 已合入；历史基线 `60e18597c` = `v1.0.313` 旧包）
- **包体实测（`check:size`，2026-12-24 RC2 `v1.0.315`）**：主包 **`3521.9 KB / 4096 KB`**（余量 **`574.1 KB`**）｜分包 `textures` `1576.3 KB` + `audio` `1407.7 KB` = `2984.0 KB`｜总包 **`6505.9 KB / 20480 KB`**｜云网关 `29.4 KB`｜`preflight:wechat --strict --scheme-a --check-dist` `7/7 PASS`｜`cli preview` TOTAL `6,595,986 B` / main `3,541,036 B`｜预览码 `temp/wxg-t-1418-rc2-preview-qr.png`
- **当前判定**：综合就绪分 **`76.1 / 100`** ｜ 发布判定 **`NO-GO`**（解决 P0 项后可达 88–92 分 GO 线）
- **关联任务**：新建并行包 **`WXG-T-1416`**（动效 P0/P1 E1–E4）/ **`WXG-T-1417`**（内容品控与 A00 顺滑 D1–D2）；既有 **`WXG-T-1270`**（总控路线图）/ **`WXG-T-1339`**（RC 真机总卡）/ **`WXG-T-1363`**（v4.6 真机总卡）/ **`WXG-T-1364`**（V4-06 云回灌修复待重测）

---

## 1. 就绪度评分与双档工期估算

| 评估维度 | 权重 | 得分 | 核心实证依据 |
|---|---:|---:|---|
| 1. 核心与元游戏功能完整度 | 25% | **92 / 100** | 23 章 207 关、4 型道具/沙漏/升级/灵光、渐进开启、装扮 4 页签、咪豆/16 印章/备料单/展厅、云同步 CRDT、35 条音频全落码；缺口为 86 关 `refined` 待目检、2 组同章重名、`daily_drop` 未接线、本地公告空表 |
| 2. 工程质量与发布包基础设施 | 15% | **90 / 100** | `v1.0.313` 真构建；主包 3519.7 KB（余 576.3 KB）、总包 6503.7 KB；`check:assets` 95/95 零孤儿；`verify` 28/28；`preflight --scheme-a` 7/7 |
| 3. 真机实测闭环（`[R]`） | 20% | **25 / 100** | `RC-01..RC-10` 10/10 `[待实测]`；`V4-01..V4-13` 12/13 `[待实测]`（`V4-06` 曾复现 P0，`WXG-T-1364` 已修待重测）；真机 D1/D2 与 6 屏美术走查未闭 |
| 4. 数值平衡与首日留存曲线 | 15% | **68 / 100** | 207/207 关 `bot` 定价、0 条外部真机样本（A01 旧拟合 MAPE 39.4%）；71%（147/207）关卡被线性地板覆盖；A00 L01/L03 偏重且倒挂；删清色奖秒+方案 A 锁 12 槽安全网变薄 |
| 5. 效果与动效质量（含开销） | 10% | **72 / 100** | 演出齐全但存在：每帧改 `fontSize` 触发 TTF 重光栅化、常驻呼吸击穿脏帧门控、生产 tint 臂吞托盘/波浪缩放、`drawLiftBeadShadow` 每帧高分配、`reduceMotion` 遗漏甩手惯性 |
| 6. 外部资质、合规与云保底 | 15% | **60 / 100** | AppID/插件/VPS 上传/云环境已通，合规 P0=0/P1=0；软著、ICP+小游戏备案、主体认证、隐私指引、自审手签、`WCA-01` 云配置均未闭 |
| **加权总分** | **100%** | **76.1 / 100** | 收口 Track A–E 后预计 **88–92 / 100（GO）** |

**工期估算（研发与外部审批并行）**：
- **最小可提审闭环**：约 **5–7 人日**（双总卡首测 1d + 动效 `WXG-T-1416` 1.5–2d + 内容/A00 `WXG-T-1417` 与真机修复 2–3d + 终封复测 0.5–1d）。
- **高质量稳留存一期版**：约 **10–14 人日**（追加外部 `t_act` 采样与 `LV-04` 校准、86 关 `refined` 全量目检、方案 A 12 槽难度/经济微调、脏帧门控恢复）。
- **外部行政关键路径（最长日历项）**：软著常规 **30–60 自然日** → 主体认证+ICP/小游戏备案 **7–20 工作日** → 微信首次提审 **3–7 工作日**。

---

## 2. Track A–F 可勾选总任务表

### Track A · 外部资质线（USER 独占 · 阶段 0 · 立刻启动）
- [ ] **A1. 软著申请**〔P0 · 关键路径〕登记全称 `千面拼豆游戏软件 V1.0`，申请表「简称」栏必填 `千面拼豆`（见 `production/release/beads/launch-prerequisites.md §1.5`）。
- [ ] **A2. 微信后台称名四项**〔P0 · 备案前定死〕名称 `千面拼豆` / 简称 `千面`（⛔ 不用「拼豆」） / 简介复制 §1.5 定稿 **55 字**（含「同色整组归位」、禁写金币/一颗一颗/款数）。
- [ ] **A3. 主体认证 + 类目 + ICP 与小游戏备案**〔P0 · 依 A1/A2〕类目选「游戏 › 休闲游戏」。
- [ ] **A4. 《用户隐私保护指引》填报**〔P0 · 提审前置〕按 `production/release/beads/privacy-guide-draft.md` 填报。
- [ ] **A5. 《游戏自审自查报告》改版并手签**〔P0 · 终封前〕将 `production/release/beads/self-audit-report-draft.md` 两处版本号（L21、L71，现基准 `v1.0.271`）覆写为当前 `v1.0.313`（或终封 build 号）打印手签（≤5 MB）。
- [ ] **A6. TapTap 标题与简介**〔P2 · 并行不阻塞〕照 `launch-prerequisites.md §1.5` 第 5 行填写。

### Track B · 云环境保底（USER 独占 · 阶段 1 `WCA-01`）
- [ ] **B1. GUI 部署最新 `game-gateway`**〔P0〕开发者工具部署 `dist/cloud-gateway/game-gateway`（29.4 KB 已自检，含 `boot.sync` / `doc.batchSave` / 进度单调守卫）。
- [ ] **B2. 固定函数规格**〔P0〕控制台固定内存 **128 MB**、超时 **5s**。
- [ ] **B3. 配额告警与超量保护**〔P0〕开启月调用量 **60% / 80%** 微信推送告警 + 超量保护/按量兜底。
- [ ] **B4. 免费环境到期切换**〔P0 · 上线前 ≥7 天〕核对 `cloud1-…5817` 15 天到期规则，上线前 ≥7 天切 **19.9 元/月基础包**。

### Track C · 双真机总卡首测（USER + QA · 1–2 天内）
> 预览码已就绪：`temp/wxg-t-1418-rc2-preview-qr.png`（`v1.0.315` RC2，2026-12-24 实测；旧 `temp/wxg-t-1339-rc-preview-qr-20261224.png` `v1.0.313` 留档）。
- [ ] **C1. 跑通 RC 总卡 `RC-01..RC-10`**〔P0 · ~30 min〕按 `production/qa/beads/device/phase1-rc-master-acceptance.md` 实测双分包、咪豆、装扮、动效、小喇叭外放（含 `WXG-T-1185/1188`）、好友榜（`TODO-SOC-06`）、云闭环+`msgSecCheck`（`WCA-03`）、方案 A 零广告无 `D-100` 噪音、大盘帧率 `ShellPerfProbe`（补齐 6 屏真机美术走查与 D1/D2）。
- [ ] **C2. 跑通 v4.6 总卡 `V4-01..V4-13`**〔P0 · ~25 min〕按 `production/qa/beads/device/v4.6-progression-wave-device-acceptance.md` 重点复测 **`V4-06`（`WXG-T-1364`）**、无云档新号 `V4-01..V4-05`、4 页签/白黑珠对比、3 条 v4.6 新音效。

### Track D · 功能缺口、内容品控与数值平衡
- [x] **D1. 内容品控与合规尾项（`WXG-T-1417`）**〔P1 · `S`〕修 A05 双「瓢虫」、A17 双「陀螺」；收口 `R-05` `L00088` 教堂改「彩窗钟楼」去十字架；修 `systems-index.md` 2 处滞后文档表述。（已闭合并入 `bf282574b`）
- [x] **D2. A00「初见集」顺滑排期（`WXG-T-1417`）**〔P1 · `S`〕将 `mandala.json` 顺序调整为 `L00004`（198 豆/T0）↔ `L00003`（332 豆/T1），使 A00 档位严格单调 `[0,0,0,1,1,1,1,1,1]`。（三源同换已闭合并入 `bf282574b`）
- [ ] **D3. 外部玩家真机 `t_act` 采样与 `LV-04` 校准**〔P1 · `M`〕采集 ≥3–5 名外部体验玩家首通样本填入 `production/qa/beads/timing-samples.jsonl`（现 0 条 `source:'device'`），评估方案 A 12 槽下 T2/T3 超时率与 3★ 可达性、Lv3/Lv4 连击窗口。
- [ ] **D4. 86 关 `refined` 豆面目检转 `confirmed`**〔P1–P2 · `M`〕优先 A07–A10，其余可随 1.0.x 推进。

### Track E · 特效与动效 P0/P1 必修（`WXG-T-1416`）
- [x] **E1. Cocos `cc.Label` 8px 分桶+节点缩放**〔P0〕消除弹窗 Q 弹与连击飘字逐帧 TTF 重光栅化。（已闭合并入 `ca001fdc8`）
- [x] **E2. 生产 tint 臂缩放对齐**〔P1〕`drawTray` `tlScale` 与 `isWave` 同步写 `scaleX/scaleY`。（已闭合并入 `ca001fdc8`）
- [x] **E3. 热路径每帧堆分配清理**〔P1〕`drawLiftBeadShadow`、`drawConfetti`、`drawFinishContent`、`drawTray`/`drawGrid`/`drawPowerupBand` 复用缓冲并严格复位。（已闭合并入 `ca001fdc8`）
- [x] **E4. `reduceMotion` 惯性守卫 + 匠艺 UUID 回填 + 规格同步**〔P1〕`endGesture` 判 `reduceMotion`、`drawOpeningTag` 末尾柔淡出、回填 4 款匠艺 8 枚真实 `.meta` UUID、更新 `ux-spec §5` 与 `assets-spec §1.6.8`。（已闭合并入 `ca001fdc8`）

### Track F · 最终封版、复测与提审
- [ ] **F1. 集中修复回归 + 终版构建**〔P0〕合并 C/D/E → `verify` 28/28 + `preflight --strict --scheme-a --check-dist` 7/7 → 非沙箱 `build:cocos` 核主包 ≤4096 KB。
- [ ] **F2. VPS 固定 IP `cli upload` → 体验版全 P0 复验 PASS**〔P0〕。
- [ ] **F3. 挂载 A1–A5 人工提审与发布**〔P0 · USER 审批〕。

---

## 3. 双并行交接包零交集拓扑

| 包号 | Task ID | 路径 | 允许修改域（零交集证明） |
|---|---|---|---|
| **包 1** | **`WXG-T-1416`** | `production/specs/beads-prelaunch-vfx-motion-fixes/` | `packages/framework/src/adapters/cocos/{label-font-bucket,bindings}.ts` + 镜像、`packages/framework/tests/adapters/label-font-bucket.test.ts`、`games/beads/src/view/**`、`games/beads/src/game/beads-game/board-camera*`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`、`games/beads/design/{ux/ux-spec,art/specs/assets-spec}.md`、`games/beads/tests/vfx-motion-prelaunch-fixes.test.ts` |
| **包 2** | **`WXG-T-1417`** | `production/specs/beads-prelaunch-content-and-a00-polish/` | `games/beads/design/levels/{singles/L00052,L00088,L00163,chapters/mandala,review/face-review}.json`、`games/beads/src/config/levels-data.ts` + 镜像、`games/beads/design/gdd/systems-index.md`（纯文档注记）、`games/beads/tests/{level-flow-quality,difficulty,level-content-quality}.test.ts` |

两包硬白名单 **0 文件重叠**，可在两台执行端 IDE 并行开工。

---

## 4. 数值平衡与功能审计关键摘录

- **关卡与定时**：207 关 100% `pricing.source='bot'`、`timing-samples.jsonl` 45 条全为 `internal`（外部 `device` = **0**）；`MIN_SEC_PER_BEAD_BY_TIER` 在 **147/207 关（71.0%）** 覆盖点击定价；A01 旧拟合 MAPE 39.4%。
- **首章 A00 现状**：`L00001` 217 豆/135s（12 槽满槽 36 次）、`L00003` 332 豆/225s（T1）、`L00004` 198 豆/160s（T0）。`WXG-T-1417` 先互换 `L00004↔L00003` 消倒挂；更深层的时长/豆数调整留真机 `t_act` 回来后进 `LV-04`。
- **经济收支**：一次性总供给（全 3★ 19,800 + 16 印章 525）= **20,325 豆**；零广告常驻 **1,195 豆/周**（含复刷/灵光上限 1,720/周）；全部永久消费（台垫 2,300 + 珠面 4,500 + 光效托盘 2,450 + 道具升级 4,800）= **14,050 豆**（盈余 +6,275 豆，由 1.1 季节包/画框承接）。
- **其他留档项（不阻塞一期）**：`daily_drop` 零业务调用；本地 `announcements.ts` 为空 `[]`；`panels-rank-ad-coordinator.ts:401` 残留 `'即将开放'`（被 `revive.test.ts` 契约锁）；`TELEMETRY_ENDPOINT=''`；冲刺模式入口按裁定隐藏。

---

## 5. 动效工具选型定案

- **硬约束**：主包余量仅 **`576.3 KB`**；`RenderModel` 仅 12 种冻结指令（无 `rotation` / `additive`）；Cocos 已裁剪 `animation/tween/particle/spine`。
- **一期定案**：**0 新 SDK**，先修完 `WXG-T-1416`（E1–E4）并恢复稳帧。
- **1.1 推荐**：用一份小 ADR 给 `BlitCommand` 补 `rotation` + `additive`（可选 `Text.scale`），外部用 Figma Motion / Jitter / Effekseer 导出序列帧或柔光贴图进 `subpackages/textures` 分包（~0 KB 运行时增量，保留 L3 与 Harness 同源）。
- **二期备选**：**PAG**（400–900 KB WASM 放分包，全屏/赛季庆典）、**Rive**（300–800 KB WASM，强状态交互宠物）、**Lottie**（纯 JS 易卡低端机主线程，不推荐）、**Spine**（仅限多换装骨骼宠物且需解禁引擎模块）。

---

## 6. Go / No-Go 终审门控

放行提审须同时满足：① `verify` 28/28 + `preflight --strict --scheme-a --check-dist` 7/7 + `check:size` 主包 ≤4096 KB；② `RC-01..RC-10` 与 `V4-01..V4-13` 全部 P0 真机 `PASS` 留证（含 `WXG-T-1364` 与 `D-100` 零噪音）；③ `WCA-01` 云配置 128 MB/5s/告警/基础包确认；④ A1–A5 外部资质齐备且 USER 人工审批提审。
