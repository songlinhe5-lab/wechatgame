# 《千面拼豆》代码架构重构规划与执行治理规范（v3.0 · 一期全量闭合与 Wave F 收官路线图）

- **创建日期**：2026-12-21
- **修订版本**：**v3.0（2026-12-23 升级：一期 Phase 0 + Wave A–E 全 31 包盲审 PASS 闭合；新增二期 Wave F 路线图清零 5 项收口缺口与全部 `check:split-candidates` 千行热点，全清后正式归档并移交真机 `[R]` 腿至 Track 5）**
- **关联任务号**：一期 **`WXG-T-1368..1388`、`1390..1399`（✅ 全量闭合）** → 二期 Wave F **`WXG-T-1400..1409`（✅ Batch 1–3 闭合）+ Batch 4 `WXG-T-1410` F1 / `WXG-T-1411` F6（✅ 盲审 CONCERNS 闭合）+ Batch 5 `WXG-T-1413` F5c / `WXG-T-1414` F7（✅ 两轮盲审 CONCERNS 闭合）**
- **基线提交**：一期 `71aa7f9b94e33ad9fe9e3a12e78addc0e539e220` ｜ 二期 Wave F `1e0cdf6794a639616604bd87be2bdcdb3b927cc8`（Batch 2 `db469e3ef`）
- **状态**：**归档（2026-12-24，用户令）**：一期全量闭合 · 二期 Wave F Batch 1–5 全闭合（F5c `WXG-T-1413` 宿主 976L 退出拆分候选、F7 `WXG-T-1414` 三处薄桶改声明叶子；两轮盲审 CONCERNS 零 P0/P1）；§5.5.1 五项清账目标全落；余真机 `[R]` 腿（Wave D1–D3 帧率/GC 复验）按 `WXG-T-1263` 先例移交 Track 5 **TODO-DEV-04** 接账。本件与 `beads-refactor-baseline.md` 同批移入 `production/archive/`。
- **关联在途功能链（协同避让真源）**：
  - [2026-12-20-beads-progression-hint-powerup-vfx-plan.md](../plans/2026-12-20-beads-progression-hint-powerup-vfx-plan.md)（v4.6：`WXG-T-1348~1362` ✅ 已全量闭合；`1363~1367` 为真机验收与清档工具链）
- **关联源码入口与仓内基建**：
  - 核心与组装：[games/beads/src/game/beads-game.ts](../../games/beads/src/game/beads-game.ts) · [beads-shell.ts](../../games/beads/src/game/beads-shell.ts) · [beads-game/](../../games/beads/src/game/beads-game/) · [meta-state.ts](../../games/beads/src/game/meta-state.ts) · [state.ts](../../games/beads/src/game/state.ts) · [snapshot-shards.ts](../../games/beads/src/game/snapshot-shards.ts) · [ui/play-binding.ts](../../games/beads/src/ui/play-binding.ts)
  - 配置、系统与视图：[config/](../../games/beads/src/config/) · [config/tuning.ts](../../games/beads/src/config/tuning.ts) · [entities/](../../games/beads/src/entities/) · [systems/](../../games/beads/src/systems/) · [view/play-page.ts](../../games/beads/src/view/play-page.ts) · [view/view-model.ts](../../games/beads/src/view/view-model.ts)
  - 既有守卫与上下文工具：[check-architecture.mjs](../../tools/scripts/check-architecture.mjs) · [ctx/ROUTES.md](../../ctx/ROUTES.md) · [ctx/hot-files.md](../../ctx/hot-files.md) · [context-tokens.mjs](../../tools/scripts/lib/context-tokens.mjs) · [.ignore](../../.ignore) · [.cursorignore](../../.cursorignore)

---

## §0 核心规划口径汇总（P1–P9）

| # | 规划维度 | 已拍板原则 | 对后续分析与施工的约束 |
|---|---|---|---|
| **P1** | **先分析后拆单** | 本规划**不预先写死** Phase 1+ 的具体施工单清单 | 仅锁定 **Phase 0（全仓体检 + 上下文审计 + 性能摸底 + 拆单提案）** 先行；后续施工单均须基于实仓证据签发 |
| **P2** | **拆分形态选型** | **ES Module 静态拆分 + 薄门面 + 纯函数 / 窄 Host 协作器** | 核心逻辑**不做**运行时动态类加载或深层 OOP 继承树；动态分包仅留给非首屏重资源 / 关卡数据 / 独立子玩法 |
| **P3** | **目录即架构** | **单向分层目录 + 同级正交隔离 + 语义化文件名后缀** | 只看目录树与文件名即可判断职责；禁止新增 `utils.ts`、`common.ts`、`helpers.ts`、`manager.ts` 等泛化大杂烩 |
| **P4** | **双维防反弹预算** | **行数 + 估算 Token 双维预算** + 依赖/循环门禁 | 单靠行数会漏掉高密度单行载荷（如 `audioAssets.ts`：52 行 / 26.9k tok）；新逻辑文件锁定 **150–400 行 / 2k–5.5k tok** 甜点区，硬警线 500 行 / 7.5k tok；存量超标文件登记双维棘轮（只减不增） |
| **P5** | **小游戏性能纪律** | **先 profiling 再改；热路径低/零分配** | 禁止未经实测宣称性能收益；逐帧路径（`update` / 投影 / 导航 / 渲染）原则上避免新对象、新数组、闭包装配及多余全盘扫描 |
| **P6** | **纯重构与行为改动分离** | 结构搬迁单、性能改写单、新功能单严格分开 | 纯重构单不得夹带玩法 / 数值 / UI 改动（`ui-golden` 与行为测试须逐字节一致）；Bug 修复或性能优化独立建单并附对比证据 |
| **P7** | **与功能 Wave 协同** | **严禁**与在途功能任务发生文件白名单对撞 | 对照 `v4.6` 功能链（特别是当前在途 `WXG-T-1358`）排期：优先避让，或挂到合入后的空窗期串行执行 |
| **P8** | **AI 工作集最小化** | **Context-First Isolation 为一级重构目标** | 优先级同时衡量运行态风险与「典型改动工作集的必读 Token 成本（Working-Set Token Cost）」；目标将常规功能单源码工作集从 **220k–386k tok** 压至 **≤ 35k–60k tok**（单文件 1 次 `read_file` 读完） |
| **P9** | **代码侧读路由与数据隔离** | **补齐 `ctx/` 只索引 `.md`、不索引 `.ts` 的盲区** | 建设按需读取的代码行号地图（`code-map`，**不进 always-on 常驻层**）；自动生成的海量载荷与类型契约物理分离、单点门面封装并评估检索排除 |

---

## §1 实仓诊断：Vibe Coding 上下文过载实证与 Phase 0 输入

> **口径说明**：本节体量、Token 与扇入/扇出数据均由 2026-12-22 实仓扫描得出（估算公式对齐本仓 [context-tokens.mjs](../../tools/scripts/lib/context-tokens.mjs)：CJK≈1/字、ASCII≈1/4）；`§1.4` 既有缺陷线索仍需 Phase 0 在最新 HEAD 逐条核验。

### 1.1 全仓体量与 Token 幂律分布（`games/beads/src/`）

- 全集规模：**181** 个 `.ts` 文件 / **93,336** 行 / **~1,149,273** 估算 tokens。
- 幂律聚集：`>1,000 行` 仅 **17** 个文件（9.4%），却占 **53.8%** Token；`>500 行` **37** 个文件（20.4%），占 **68.8%** Token；Top 10 文件独占 **46.2%**（531k tok）。
- 测试侧压力：`games/beads/tests/` 另有 **86,966** 行，头部单测达 **1,036–1,613** 行（如 `vfx-theme-and-tray-skins.test.ts` 1,613 L、`bead-style-settings.test.ts` 1,556 L），放大了单次修改的阅读与排查面。

| 类别 | 文件路径 | 行数 | 估算 tok | 拓扑 / 内部结构实证 | 上下文过载病因 |
|---|---|---:|---:|---|---|
| **数据炸弹** | `config/levels-data.ts` | 19,204 | 171,208 | fan-in **15** | 关卡矩阵与消费方直接耦合，1-hop 污染 15 个文件 |
| **数据炸弹** | `config/audioAssets.ts` | 52 | 26,926 | 单行 Base64 字典 | 典型「行数极短、Token 爆炸」盲区 |
| **数据炸弹** | `config/palettes-data.ts` | 131 | 10,025 | 纯色表生成产物 | 低行数高密度，直接进检索结果 |
| **核心重力井** | `game/beads-game.ts` | 7,125 | 97,893 | out **57** / 1-hop **358k** tok / 293 成员 | 几乎每单必读；单文件超单次 `read_file` 上限约 9 倍 |
| **核心重力井** | `view/play-page.ts` | 4,529 | 65,601 | 10 个绘制分节（HUD/棋盘/托盘/VFX/道具带） | 纯只读绘制却高度聚合，改任一 UI 块须翻全文 |
| **核心重力井** | `game/beads-shell.ts` | 4,126 | 57,701 | out **48** / 1-hop **527k** tok | 生命周期、回放、商店、每日、渐进全混居 |
| **次级重力井** | `game/beads-game/feedback-fx.ts` | 2,353 | 27,858 | 仅 2 处分节注释 / 100 成员 | 多种特效时钟混居，缺区域锚点 |
| **次级重力井** | `view/bead-render.ts` | 1,471 | 21,525 | 珠面渲染大文件 | 与具体风格绘制耦合度待核 |
| **次级重力井** | `game/meta-state.ts` | 1,920 | 21,246 | 13 处分节（体力/库存/升级/心流/猫/印章/渐进） | 10+ 局外域共居，改任一经济域必拉满全文 |
| **次级重力井** | `view/view-model.ts` | 1,590 | 19,837 | 9 面板分节（暂停/购买/冲刺/失败/结算/彩带） | 多弹窗共用巨石，易相互误触 |
| **高扇入契约** | `game/state.ts` | 1,305 | 15,367 | fan-in **26** / 1-hop **208k** tok / **0 分节注释** | 扁平大快照契约，零导航锚点 |
| **次级重力井** | `game/cloud-sync.ts` | 1,448 | 14,747 | 云同步协议与合并逻辑集中 | 随存档字段增长持续膨胀 |
| **大配置分片** | `config/tuning/{menu,motion,gameplay}.ts` | 1,061–1,291 | 16.5k–21.2k | 单子文件仍过千行 | 调优表一次拆分未彻底 |
| **巨型 Barrel** | `config/tuning.ts` | 34 | 328 | fan-in **105** / re-export **19** 子文件 | 全仓高频枢纽，弱化真实依赖拓扑 |
| **高扇入色板** | `view/palette.ts` | 785 | 11,142 | fan-in **50** / 1-hop **193k** tok | 高频引用面过宽，与生成色表耦合 |
| **其余千行级** | `board-camera-controller.ts` / `meta-layout.ts` / `scene-vfx.ts` / `skins-content.ts` | 1,098–1,126 | 11.6k–14.0k | 各具相对独立子域 | Phase 0 评估是否按子域切片 |

### 1.2 近期真实功能单的「工作集 Token 成本」实测

| 任务 | 改动文件数 | 改动集总行数 | 改动集总估算 tok | Top 3 巨石占比 |
|---|---:|---:|---:|---:|
| **`WXG-T-1356`**（道具库存 + 定格沙漏） | 14 | 16,950 | **221,078 tok** | **61.4%**（`beads-game` + `meta-state` + `tuning/gameplay`） |
| **`WXG-T-1361`**（4 槽道具栏 + 青瓷静边） | 12 | 19,112 | **266,701 tok** | **82.9%**（三大重力井合占 221k tok） |
| **`WXG-T-1357`**（VfxTheme + 托盘皮肤 + 9 折券） | 20 | 29,005 | **386,615 tok** | **57.2%**（三大重力井合占 221k tok） |

> 即使每次只改 50–150 行，Vibe Coding 仍被迫触达并反复局部扫描 220k–386k tok 的文件集合——**上下文读取耗时、翻页抖动和注意力稀释，本质上是架构横向聚簇与契约未分离的结果**。

### 1.3 五大上下文读取杀手归因

1. **横向巨型聚合器**：改 A 域（如道具栏或寻珠按钮）必须打开包含 B–J 域的 4k–7k 行主文件。
2. **高扇入大契约与巨型 Barrel**：`state.ts`（fan-in 26）、`palette.ts`（fan-in 50）、`tuning.ts`（fan-in 105）抹平了真实依赖边界，使 AI 无法仅凭 import 判断最小影响面。
3. **生成数据炸弹未隔离**：`.ignore` / `.cursorignore` 目前仅排除了 Cocos 镜像目录（`games/*/cocos/assets/scripts/{framework,game}/**`），未排除纯生成数据载荷，`levels-data.ts` 被 15 处直接引用。
4. **文档有 `ctx/`、源码无 `code-map`**：本仓 `.md` 已有成熟两跳路由（`ROUTES.md` → `hot-files.md`），但 `.ts` 源码既无符号/区块行号索引，大文件又普遍缺少标准化 `#region` 锚点（如 `state.ts` 为 0 处）。
5. **纵向特性散落多处巨石（霰弹式修改）**：以 `WXG-T-1357` 为例，单特性横跨 20 个文件，其中包含 3 个巨石 + `meta-state` + `cloud-sync` + `tuning/menu`，天然抬高并发白名单冲突与漏改风险。

### 1.4 既有优良基线、已生效守卫与 Phase 0 待核验盲区

- **已落地且须直接复用的守卫**（[check-architecture.mjs](../../tools/scripts/check-architecture.mjs)，**禁止重复造轮子**）：
  - `L1–L5` 基础铁律、`L6-cycle`（零运行时环）、`L6-direction`（`view → game` 仅允许 `import type`；`GAME_VIEW_EXCEPTIONS` 已清零）、`L6-save`；
  - `L6-feature-isolation`（`features/` 同级禁止互引，仅允许依赖 `./types.ts`）——**可作为同名切片目录横向隔离的现成模板**；
  - `L6-diagnostics-isolation`、`§20` UI 架构五条守则、`§21` bot/replay 隔离、框架 6 层依赖守卫（ADR-0040）；
  - `beads-game/` 已建立「主文件 + 同名子目录 + 窄 `Host` 接口」范式；`snapshot-shards.ts` 已落地五分片写入面。
- **v1.0 保留线索（交由 Phase 0 在最新 HEAD 逐条核验「确认存在 / 已修复 / 新位置 / 误判」）**：
  - `beads-game.ts` / `feedback-fx.ts` 滞后注释与极长单行 `tuning.js` import；`control-map.ts::hitUi` 门控/参量漂移；`SolverFxQueue` / `feedback-fx.ts` / `board-tap-router.ts` 隐性分配或穿透直写；`crash-snapshot-io.ts` 直改 `Tray` 字段与临时 `new BeadGrid`；`snapshot-projection.ts` 稳态重复扫描与 `tests/snapshot-shards.test.ts` 正则脆性；`board-camera-controller.ts` 导航扫描。
- **Phase 0 必补盲区**：`beads-shell.ts`、`meta-state.ts`、`cloud-sync.ts`、`state.ts`、`view/play-page.ts`、`view/view-model.ts`、`view/bead-render.ts`、`view/meta-menu.ts`、`view/scene-vfx.ts`、`ui/`、`entities/`、`systems/`、`config/` 全集、1,000+ 行测试文件清单，以及与 `WXG-T-1358` 的文件交集。

---

## §2 面向 Vibe Coding 的目标架构、四大隔离支柱与不变式（R-1 至 R-8）

### 2.1 目标单向分层与隔离拓扑

```mermaid
flowchart LR
    GD["config/generated/\n纯生成数据载荷\n（仅单点门面可导 · 检索隔离）"] --> CF["config/\n轻量门面 + 子域调优表\n（≤400 行/片）"]
    CF --> CT["contracts/*-types.ts\n薄契约与五分片状态类型\n（≤150 行 · 零实现）"]
    CT --> EN["entities/ · systems/\n纯领域模型与无状态规则"]
    EN --> GM["game/\n薄门面 + 同名切片目录\n（窄 Host 接口 · 同级禁互引）"]
    GM --> PR["snapshot-projection/\n五分片只读派生"]
    PR --> UI["ui/play-binding\n组装层"]
    UI --> VW["view/\n薄编排 + 同名绘制切片目录\n（纯只读 · 同级禁互引）"]
    IN["infra/ · @wxgame/framework\n平台/音频/存储/埋点端口"] -.-> GM
    IN -.-> VW
```

### 2.2 代码隔离四大支柱（直接面向 Vibe Coding 上下文减负）

1. **支柱 A · 契约与实现分离（Thin Contracts, Fat-Free Headers）**
   - 每个核心协作域优先抽离 ≤150 行 / ≤2k tok 的薄契约文件（`*-types.ts`、`*-host.ts`、`*-ports.ts`）；调用方与单测只需读契约，不必打开数千行实现体。
   - `game/state.ts`（1,305 L / fan-in 26）按既有 `snapshot-shards.ts` 五分片下沉为 `state/{play,panel,menu,fx,debug}-state.ts`，原 `state.ts` 仅保留 ≤100 行类型聚合与构造入口。
   - 每个协作切片声明最小 `Host` 子接口（只暴露实际读写的 3–8 个字段/意图方法），严防演变为第二个上帝对象。

2. **支柱 B · 正交域切片与同级横向隔离（Domain Slicing & Lateral Isolation）**
   - **纯只读视图优先（低风险、高 ROI）**：`view/play-page.ts`（4,529 L）薄化为 ≤200 行绘制层序清单，按现有 10 个分节下沉为 `view/play-page/{hud,board,tray,powerup-band,flight-fx,combo-vfx,locate-overlay,zoom-controls}.ts`；`view/view-model.ts`（1,590 L）按面板拆为独立面板视图模块。
   - **局外经济按域切片**：`game/meta-state.ts`（1,920 L）按 6–8 个清晰生命周期域拆入 `game/meta-state/`（体力钱包、道具库存与升级、灵光心流、印章与每日备料、咪豆猫 FSM、渐进开启与公告队列）。
   - **壳层与核心编排器逐域剥离**：`game/beads-shell.ts`（4,126 L）下沉至 `game/beads-shell/`（回放会话、每日/印章/渐进装配、商城/装扮/IAA 分发、菜单桥接）；`game/beads-game.ts`（7,125 L）与 `feedback-fx.ts`（2,353 L）延续「主文件 + 同名子目录」范式，**每次只剥离 1 个域**（如道具协调、提示/寻珠/学徒协调、连击结算协调、好友榜/广告协调、解环器序列池、特效时钟分片）。
   - **同级切片横向隔离**：将 `check-architecture.mjs` 已有的 `L6-feature-isolation` 规则推广至各同名切片子目录——**同级切片默认禁止互引**，跨切片协同只经下层纯系统或薄门面完成。如此 AI 修改单域时依赖闭包稳定收敛在 **2–4 个小文件（≤25k tok）**。

3. **支柱 C · 生成数据炸弹隔离与去大 Barrel 化**
   - `levels-data.ts`、`audioAssets.ts`、`palettes-data.ts` 实施「手写轻量类型/键名契约」与「自动生成大载荷（`*.generated.ts`）」物理分离。
   - 由 `check:arch` 机械限定：**仅 `config/levels.ts`、`config/audio-voices.ts`、`view/palette.ts` 三个单点门面可导入对应生成载荷**，其余模块一律消费门面或薄契约（立即切断 `levels-data.ts` 15 处扇入造成的 171k tok 1-hop 污染）。
   - 评估仿照 ADR-0036 将纯生成大载荷加入 `.ignore` / `.cursorignore`（保留 `rg -u --no-ignore` 逃生阀），防止 IDE 索引与 AI 全仓检索误吞 Base64 或关卡字符矩阵。
   - `config/tuning.ts` 保留兼容 barrel（避免一次性大改 105 处旧 import），但新增/迁移代码一律**直连子域调优文件**；同时把仍过千行的 `tuning/{menu,motion,gameplay}.ts` 再按子域拆至 ≤400 行。

4. **支柱 D · 代码侧上下文导航基建（把 `ctx/` 成功经验延伸至源码）**
   - **按需代码地图（`code-map`）**：复用仓内已有 TypeScript 5.6 Compiler API 编写只读脚本，生成 `ctx/code-map.md` / `ctx/code-index.json`（每文件行数、估算 tok、导出符号起止行号、1-hop 扇入/扇出）。**硬红线**：该产物属于按需查询层，**严禁写入 `AGENTS.md` / `ctx/ROUTES.md` 常驻层**（守住 `ctx:check` A 项上限）。
   - **过渡期 `#region` 锚点契约**：尚未拆完的存量巨石统一补加标准区域标记 `// #region <domain-id> <职责简述>` / `// #endregion`，由 `code-map` 提取 `domain-id → offset+limit`，实现**零逻辑改动下的秒级精确局部读**。
   - **测试文件同频切片**：新增单元测试遵循「1 域模块 ↔ 1 聚焦测试文件（≤400 行）」，停止向 1,500 行大测持续堆砌。
   - **交接单工作集预算声明**：`production/specs/<feature>/` 交接包须声明必读文件总估算 tok；超过 60k tok 时必须给出精确 `#region` / 行区间，或先挂前置切片单。

### 2.3 文件组织与命名约定

- 延续「主文件 + 同名子目录」范式；**禁建内部聚合 `index.ts` barrel**（显式相对路径导入，避免循环初始化、破坏 tree-shaking、掩盖真实依赖面）。
- 新增文件后缀语义（存量文件不强行大面积改名以控风险）：
  - `*-types.ts` / `*-state.ts` / `*-host.ts` / `*-ports.ts`：纯类型、窄宿主接口、端口声明或扁平状态结构，零副作用（目标 ≤150 行）；
  - `*-rules.ts` / `*-calc.ts` / `*-layout.ts` / `*-resolver.ts`：纯函数，无 Canvas/平台依赖，可直接挂 Node 单测；
  - `*-projection.ts`：只读派生层（状态 → 快照/视图模型），阻断视图反写状态；
  - `*-coordinator.ts` / `*-controller.ts` / `*-runner.ts`：持有少量局部状态并编排纯模块；
  - `*-io.ts` / `*-adapter.ts` / `*-dispatch.ts`：IO、存储、事件总线与平台副作用边界；
  - `*-layer.ts` / `*-overlay.ts` / `*-fx.ts`：纯渲染层 / 表现时钟层，只读快照或写对应分片；
  - `*.generated.ts`：纯脚本生成数据载荷，禁止手改、禁止混入业务逻辑。

### 2.4 八条重构不变式（R-1 至 R-8）

| ID | 重构不变式（须尽量转为 `check:arch` 自动化检查或单测断言） |
|---|---|
| **R-1** | **零循环依赖 & 单向分层**：模块图无环；`config/`、`entities/`、`systems/` 不反向依赖 `game/` 或 `view/`；`game/` 运行时不依赖 `view/`（仅允许 `import type`）；子切片不反向 `import` 宿主主类，同级切片默认禁止互引 |
| **R-2** | **公开契约与外部入口零破坏**：`BeadsGame` 公开 API/事件载荷、存档 Schema、崩溃快照兼容、调试探针 `__beads.game.*` 与 `ui/play-binding.ts` 边界在纯重构单中保持兼容 |
| **R-3** | **热路径分配预算**：每帧固定步、投影、导航刷新与高频批操作不引入逐帧数组/对象字面量、`.filter()/.slice()/.map()` 或无闸门 `console.*` 拼串 |
| **R-4** | **渲染与逻辑唯一真源**：同一命中热区、布局尺寸、残局口径、门控条件不得维护两份手工同步的表或公式 |
| **R-5** | **单一变量与可归因**：结构拆分单、上下文索引单与性能脏标提速单分开提交；任一单合并前可单独回滚，不捆绑无关格式化或全仓重命名 |
| **R-6** | **文档与代码同源**：每次模块迁出或目录调整，须同批更新主文件头部的「模块地图」注释、`#region` 标记、架构基线与 `code-map` |
| **R-7** | **双维体量与工作集预算**：新建逻辑文件黄金甜点区 **150–400 行 / 2k–5.5k tok**，原则上不超过 **500 行 / 7.5k tok**；存量超标文件按「行数 + 估算 tok 双维棘轮」只减不增；常规单特性必读工作集目标 **≤50k tok** |
| **R-8** | **生成载荷与契约隔离**：纯生成大载荷文件禁止包含手写业务类型或逻辑，禁止被指定单点门面之外的业务模块直接 import；薄契约文件保持 ≤150 行 |

---

## §3 微信小游戏执行规律与性能红线

1. **包体与编译兼容红线**：保持 ES Module 静态编译合并，不为「代码拆小」引入运行期动态 `import()`；严格通过 `check:es5spread`（禁非数组展开语法）与 `check:size` 主包/分包体积门禁，确保未误把测试或未用分支打进主包。
2. **上下文隔离拆分 ≠ 运行时抽象膨胀**：全部切片采用静态 ES Module 纯函数与薄协作器，经 esbuild / Cocos 静态打包合并后**零动态加载与零虚表开销**；反而因为单文件更小、边界更清晰，更容易做逐帧分配审查与热路径定位。
3. **内存与 GC 抖动控制**：iOS JSC / Android V8 对短命小对象与临时数组敏感；高频路径（落子、取回、拖拽、缩放、道具触发、帧投影）复用预分配槽池、`TypedArray` 或 `scratch` 结构，复位优先重置标量游标（`count = 0`、`elapsedMs = -1`）。
4. **性能诊断优先于猜测**：先区分耗时落在 ① 逻辑 tick、② `projectSnapshot` / 导航扫描、③ `ui/play-binding.ts` 构建、还是 ④ `view/` Canvas/Blit/文本渲染与微信桥接，再决定是否投入脏标缓存。
5. **渲染与交互安全红线（继承 `v4.6`）**：继续守住 `L1–L5`、`§3.8`（闪烁频率与无位移震屏）、`D1 reduceMotion` 全静退、零额外 PNG 资产。
6. **模块初始化顺序安全**：避免模块顶层执行重计算或相互读取未初始化的导出常量；冻结查找表保持纯数据静态定义。

---

## §4 Phase 0：首单「全仓代码分析、上下文工作集审计与拆单定案」规范

> **本单是当前唯一允许立即开工的任务**。**只产分析报告、基线数据与正式拆单提案，不修改任何业务代码**（仅可新增只读分析/索引脚本草案）。

### 4.1 必查清单
1. **双维规模与热点分布**：用仓内 [context-tokens.mjs](../../tools/scripts/lib/context-tokens.mjs) 统一口径统计 `games/beads/src/` 与 `games/beads/tests/` 全集的行数、估算 tok、导出符号数、>100 行超长函数、以及 fan-in/fan-out 与 1-hop Token 重量 Top 25。
2. **工作集成本与共变簇审计（新增）**：统计最近 10 笔 WXG 功能/修复提交的文件共变矩阵（Co-Change Cluster）与工作集总估算 tok，识别「总是被一起改、却散落在多处巨石里」的域——直接指导 Wave C 切片优先级。
3. **依赖拓扑与隔离缺口审计**：基于现有 `check-architecture.mjs` 复核跨层矩阵、循环引用、同级切片互引情况、`config/tuning.ts` barrel 透传依赖，以及生成数据载荷的直引点清单。
4. **既有线索逐条核验**：对 `§1.4` 全部已知线索逐条给出「确认存在 / 已修复 / 另有新位置 / 误判」与最新行号。
5. **工具链与脆弱测试摸底**：梳理 `package.json` 真实门禁、打包流程、`ui-golden` 运行口径，以及依赖源码文本/正则匹配的单测清单（如 `snapshot-shards.test.ts`）。
6. **基线性能采样**：在代表性大盘关卡（`48×48`–`51×51`）下分段测量稳态等待帧、拖拽帧及高频操作序列的 `update()` / `projectSnapshot()` / `refreshNavigation()` / 视图构建耗时与分配尖峰（区分 Node 端与真机/开发者工具口径）。
7. **在途单冲突面比对**：列出拟重构热点文件与当前在途单（`WXG-T-1358` 等）白名单的交集，给出安全切入顺序。

### 4.2 Phase 0 必须产出的交付物
1. **`production/plans/beads-refactor-baseline.md`**：双维体量 Top 25 与棘轮基线表、最近 10 单工作集 Token 与共变簇矩阵、依赖/直引清单、既有线索核验表、性能基线分段数据、工具链现状（注意严守 `ctx:check` B 项 `ledger ≤ 16,000 tok` 上限）。
2. **正式 Phase 1+ 任务拆单表**：每张子单须写明**精确文件白名单**（零冲突）、**单一目标类型**（`bugfix` / `pure-refactor` / `perf` / `guardrail` / `context-infra` 五选一）、前置依赖与波次、**量化双收益（工作集 tok 下降 + 架构/性能收益）**、验证命令与回滚方案。
3. **只读脚本草案（warning 模式，不阻断 CI）**：`code-map` 生成器草案（含 `#region` 与导出符号行号提取）+ 双维体量/同级隔离检查脚本草案。

---

## §5 Phase 1+ 演进波次（按 Vibe Coding 减负 ROI 排序）与编排框架

Phase 0 评审拍板后，按以下低风险高回报梯次拆入 Antigravity（最终子单列表以 Phase 0 数据为准）：

| 建议波次 | 定位 | 典型候选范围（Phase 0 复核后定案） | 上下文减负与工程收益 |
|---|---|---|---|
| **Wave A** | **即时止血 · 零业务改动** | 生成载荷契约/数据分离 + 单点门面 + `.ignore`/`.cursorignore` 评估；只读 `code-map` 生成器；存量巨石补 `#region` 锚点 | 零逻辑风险，立即让 AI 精准跳转并隔离 208k tok 纯数据炸弹 |
| **Wave B** | **高扇入契约瘦身 + 缺陷收口** | `state.ts` 按五分片拆分；`config/tuning/{menu,motion,gameplay}.ts` 二级拆片；Phase 0 确认的实证缺陷与 Entity 写口收口 | 砍掉 fan-in 26 / 105 的大契约阅读成本，修复真实漂移 |
| **Wave C** | **三大重力井逐域切片** | ① `view/play-page.ts`（纯只读、最安全、收益立竿见影）→ ② `game/meta-state.ts` 与 `view/view-model.ts` → ③ `game/beads-shell.ts` → ④ `game/beads-game.ts` 与 `feedback-fx.ts`（**一单仅剥 1 域**） | 将常规功能单必读工作集从 **220k–386k tok** 降至 **≤35k–60k tok** |
| **Wave D** | **实测热点性能提速** | 以 Phase 0 profile 为唯一依据的脏标/缓存/渲染侧优化（独立 `perf` 单） | 有前后同场景基准证据，避免无效复杂度 |
| **Wave E** | **CI 长期防反弹固化** | 将双维棘轮、同级切片隔离、生成载荷单点封装升级为 `check-architecture.mjs` 严格 error | 结构性阻止巨石反弹与上下文再次膨胀 |

**反过度拆分纪律（防另一种上下文灾难）**：
- AI 最怕两个极端：**7,000 行巨石读不下**，以及 **50 个 25 行碎片跳断调用链**。
- 目标甜点区是 **150–400 行 / 2k–5.5k tok 的高内聚自包含模块**：单文件完整读懂一个域，不需要跨 5 层跳转拼逻辑。
- 零状态计算直接用纯函数模块，不为「形式统一」硬套空壳 `class`。
- 并行同波次子单之间**文件白名单严禁相交**；严格走「建新文件 → 门面接线转发 → 清理旧代码」三步法。

---

## §5.5 二期 Wave F 路线图（v3.0 新增 · 清零收口缺口与全部千行热点）

### 5.5.1 一期（Phase 0 + Wave A–E）收官实绩与 5 项遗留缺口

- **一期实绩（31 包全部盲审 PASS，`4f7b62dfb` + P2 收口 `1e0cdf679`）**：`games/beads/src` `181→242` 文件；`>1,000L` 文件 **`17→10`**（Token 占比 **`53.7%→29.2%`**）；六大巨石全面瘦身（`play-page` 208L、`view-model` 346L、`meta-state` 467L、`feedback-fx` 851L、`beads-shell` 1,484L、`beads-game` 2,926L）；生成载荷直引 `21→3`（门面外清零）；`cycles=0`；`R-8`/`R-1×3`/`R-7` 严格 error 门禁与 42 棘轮已上线（`check:arch:selftest` `81/81`）；Wave D Node `[N]` `snapshot p50` `-65%~-83%`、`ops maxOpMs` `-48%~-54%`、`SolverFx` 定长池零分配。
- **二期 5 项清账目标**：
  1. `§6.2` 第 5 条 **`>120L` 超长函数汇总 `WARN`** 接入 `check-architecture.mjs`（不阻断 CI）；
  2. `config/tuning.ts` barrel 扇入降到 **`≤40`**（立项旧测 144；2026-12-24 签发复测官方口径 **140**），清理 `beads-game.ts` L71/L73 并加 `tuningBarrelMaxFanIn` 棘轮；
  3. 清零 `check:split-candidates` 全部 **8 个 beads 高频千行热点** + `view/play-page/draw-grid.ts`（1,536L / 1,120L 函数）。**2026-12-24 再拍板**：Batch 4 闭合后启动 F5c（`WXG-T-1413`）把 `beads-game.ts` 容器化收到 `<1,000L`；
  4. 补齐 `beads-shell.ts` 头部模块地图（`R-6`），并将工作集预算声明 / 新增单测 ≤400L / 直连 `config/tuning/<subfile>.js` 固化进 `wxgame-handoff-plan` 与 `production/specs/_template/`；
  5. 全部清零后，将本规划与 `beads-refactor-baseline.md` 移入 `production/archive/`，并按 `WXG-T-1263` 先例将真机 `[R]` 腿（Wave D1–D3 帧率/GC 复验）移交 [2026-12-01-minigame-platform-capabilities-plan.md](../plans/2026-12-01-minigame-platform-capabilities-plan.md) Track 5 接账。〔**已执行 2026-12-24**：两件同批移入 archive，接账为 Track 5 TODO-DEV-04〕

### 5.5.2 Wave F 四批次 12 包总表

| 批次 | 代号 | 任务号 | 类型 | 目标模块与收口指标 | 前置 / 并行性 |
|---|---|---|---|---|---|
| **Batch 1** | **F0** | `WXG-T-1400` | `guardrail` | `check-architecture.mjs` 补 `R-7-long-function`（>120L 汇总 WARN）+ `beads-shell.ts` 模块地图 + `wxgame-handoff-plan` & `_template` 固化工作集预算与去 barrel 纪律 | ✅ 已闭合（`b2a6836ee`） |
| **Batch 1** | **F2** | `WXG-T-1401` | `pure-refactor` | `view/play-page/draw-grid.ts`（1,535L / 25.6k tok）→ `≤320L` + 6 子片（`base-helpers` / `cell-empty-locked` / `cell-filled-draft` / `cell-filled-render` / `overlays-locate` / `overlays-finale`，v1.1 改单），`ux03` 路径随迁 | ✅ 已闭合（`7c9c8d012`） |
| **Batch 1** | **F3a** | `WXG-T-1402` | `pure-refactor` | `view/meta-layout.ts`（1,129L / 15.0k tok）→ `≤500L` + 2 子片（`menu-anchored` / `secondary-overlays`），`signinLayout` 留宿主保零改测试 | ✅ 已闭合（`afd693dd6`） |
| **Batch 2** | **F3b** | `WXG-T-1403` | `pure-refactor` | `view/skins-content.ts`（1,372L / 14.7k tok）→ `≤320L` + 4 子片（`powerup-cards` / `theme-cards` / `confirm-page` / `stamina-page`），零改测试 | ✅ 已闭合（`c0ecdae12`） |
| **Batch 2** | **F4a** | `WXG-T-1404` | `pure-refactor` | `game/cloud-sync.ts`（1,560L / 16.2k tok）→ `≤500L` + 3 子片（`announcements-and-policy` / `crdt-merge` / `sync-ops`），零改测试 | ✅ 已闭合（`9088602ba` 同笔） |
| **Batch 2** | **F4b** | `WXG-T-1405` | `pure-refactor` | `view/bead-render.ts`（1,485L / 23.3k tok）→ `≤320L` + 4 子片（`types` / `primitives` / `filled-bead` / `empty-socket`），零改测试 | ✅ 已闭合（`9088602ba`） |
| **Batch 3** | **F4c** | `WXG-T-1406` | `pure-refactor` | `game/beads-game/board-camera-controller.ts`（1,187L）→ `≤490L` | ✅ 已闭合（`a98540cab`） |
| **Batch 3** | **F4d** | `WXG-T-1407` | `pure-refactor` | `view/scene-vfx.ts`（1,102L）→ 门面 `≤140L`（规划原 `≤480L`） | ✅ 已闭合（`4f7a46fdc`） |
| **Batch 3** | **F5a** | `WXG-T-1408` | `pure-refactor` | `game/beads-game.ts`（2,926L / 51.5k tok，构造 935L）纯迁出构造装配 → `≤2,120L`；`<1,000L` 交 Batch 4（2026-12-23 拍板） | ✅ 已闭合（`5eb793ccf`） |
| **Batch 3** | **F5b** | `WXG-T-1409` | `pure-refactor` | `game/beads-shell.ts`（1,493L / 25.2k tok，构造 482L + `_viewData` 182L）→ `≤899L` | ✅ 已闭合（`39d938cc7`） |
| **Batch 4** | **F1** | `WXG-T-1410` | `pure-refactor` | `config/tuning.ts` barrel 去耦（签发复测官方扇入 `140→≤40`，规划旧值 144 作废）+ 清理 `beads-game.ts` L71/L73 + `tuningBarrelMaxFanIn` 棘轮 | ✅ 已闭合（`010b82f68` · 盲审 CONCERNS；官方扇入 140→2） |
| **Batch 4** | **F6** | `WXG-T-1411` | `guardrail` | 收紧 `arch-baseline.json` 与 `--selftest` 快照计数 + 扩编 `BEADS_SLICE_DIRS`/`BEADS_SLICE_HOSTS`；**核验并登记** `beads-game.ts` 仍为 beads 拆分候选。规划归档与 Track 5 移交按 2026-12-24 拍板推迟 | ✅ 已闭合（`b9e5601bf` · 盲审 CONCERNS；切片 9→17，棘轮收到实测） |
| **Batch 5** | **F5c** | `WXG-T-1413` | `non-pure-refactor` | `game/beads-game.ts` 状态容器化 + 公共签名转发，官方行数 `<1,000L` 并退出拆分候选；收编 `WXG-T-1412` 引用锚精简 | ✅ 已闭合（`fe258ea16` · 盲审 CONCERNS；宿主 976L，锚 80 条） |
| **Batch 5** | **F7** | `WXG-T-1414` | `pure-refactor` | 三处薄桶错位改引到声明叶子：`flow-modifiers.ts` / `bead-outline.ts` / `dialog-shell.ts`；`TILE_BLEED` 仍留 `board.js` | ✅ 已闭合（`8da70a876` · 盲审 PASS；三处落到声明叶子） |

### 5.5.3 Wave F 四条硬纪律

1. **新切片体量**：所有新增子模块严守 `R-7`（**≤500L 且 ≤7,500 tok**），直接受 `arch-baseline.json` 的 `newFileLimits` 约束。
2. **禁止新增 barrel 依赖**：所有新增/迁出切片文件一律直连 `config/tuning/<subfile>.js`，**严禁**新增 `config/tuning.js` barrel 导入。
3. **切片隔离**：嵌套切片目录严守零同级 runtime 互引、零反引宿主；严禁手造 `.meta`（L1）。
4. **精确快照维护（`1e0cdf679` 裁定）**：后续收紧 `arch-baseline.json` 时，必须在同一提交同步更新 `check-architecture.mjs --selftest` 的精确快照计数（`!== 7 / 10 / 42`），**禁止**放宽为 `>`。

---

## §6 交付规则与验收门禁（每单必过）

### 6.1 单任务交付包必含 7 项内容
1. **改动摘要与边界声明**：新增 / 修改 / 删除文件清单，确认未越出白名单、未夹带非本单行为变更。
2. **架构与依赖核对**：确认零新增循环引用、零逆向跨层依赖、零同级切片越界互引、零新增泛化文件名。
3. **上下文减负与索引同步（v2.0 新增）**：报告拆前后目标文件「行数 & 估算 tok」变化、对应典型任务工作集 tok 变化，以及 `#region` / 模块地图注释 / `code-map` 同步结果。
4. **性能与分配自查**：涉及热路径时说明是否新增对象 / 数组 / 闭包 / 扫描；`perf` 单须附同场景 benchmark 前后对比。
5. **测试与门禁实跑结果**（本仓现有真实命令）：
   - `pnpm run verify`（含 typecheck、vitest、架构守卫、ES5 spread、kb/levels/links 检查等）；
   - `pnpm run check:arch` 与 `pnpm run check:arch:selftest`；
   - `pnpm run check:size` 与 `pnpm run framework:sync:check`（改 `src/**` 后需同步核验）；
   - 改动 `.md` 时核验 `pnpm run ctx:check`；
   - 涉及 UI / 路由 / 快照 / 表现层时跑 `ui-golden`（纯重构须零漂移）；涉及玩法 / 道具时跑既有仿真或 bot 回归。
6. **未竟项与风险登记**：注明发现但刻意未修的旁路问题、临时薄透传口与真机未测盲区。
7. **独立可回滚提交**：一单一提交，提交说明清晰标注任务号与类型（`refactor` / `perf` / `fix` / `chore` / `docs`），便于 bisect 与单单回退。

### 6.2 CI 长期防反弹门禁（建议 Wave E 正式转为严格 error）
- **零环 & 单向分层**：继承 `check-architecture.mjs` 既有 `L1–L6` / `§20` / `§21` 规则（error）；
- **同级切片横向隔离**：将 `L6-feature-isolation` 规则扩展至 `beads-game/`、`beads-shell/`、`meta-state/`、`play-page/` 等切片子目录（error）；
- **生成载荷单点封装**：禁止非门面模块直接 import `*.generated.ts` 数据载荷（error）；
- **双维体量棘轮**：新建逻辑文件 ≤ 500 行 / ≤ 7,500 估算 tok（纯生成载荷显式登记豁免表）；存量超标文件按基线只减不增（error）；
- **单函数复杂度预警**：新增或修改 >100–120 行的函数输出 warning，引导适度拆分。

---

## §7 施工注意事项与常见风险防线

1. **严防「顺手改逻辑」导致回归失焦**：拆分搬迁期间原样搬迁，先过测试与金样；疑似 bug 另开 `fix` 单处理。
2. **警惕源码文本/正则型单测**：如 `snapshot-shards.test.ts` 对单行排版敏感，拆分或调整换行前须先盘点并保护此类测试。
3. **警惕 `Host` 接口膨胀成第二个上帝对象**：子模块仅声明真实用到的最小只读/意图接口。
4. **保持权威状态单一写入者**：`boardSelected`、`grid`、`tray`、`save` 等权威状态统一由单一所有者提供具名写口，禁双边直写。
5. **控制 `git diff` 可读性**：拆分阶段禁止捆绑全局格式化或无理由重排 import / 目录搬家。
6. **区分 Node 压测与微信真机性能**：关键性能结论最终须以小游戏开发者工具或真机实测为准。
7. **禁止在引用清点前删旧接口**：若外部测试、`beads-shell.ts`、harness 或调试探针仍调用既有方法，先保留 1 行薄透传转发。
8. **严防「碎片化反噬上下文」（v2.0 新增）**：每次拆分须检验「改单域需要打开的文件数 × 总 Token」是否真实下降；若跳数翻倍、理解成本上升，说明切得太碎，应回调合并。
9. **守住 `ctx/` 既有门禁与并发安全（v2.0 新增）**：代码地图产物**绝不**挤入 `AGENTS.md` / `ctx/ROUTES.md` 常驻 A 项预算；计划与基线文档严守 `ctx:check` B 项上限（`ledger ≤ 16,000 tok`）；在共享工作树中严守白名单，不误暂存并发会话的 WIP 文件（判例 K-045）。

---

## §8 附录：Antigravity 任务卡标准模板（Phase 0 与后续子单通用）

```markdown
### 任务卡：<任务号 / 名称>
- **任务类型**：`analysis` | `context-infra` | `bugfix` | `pure-refactor` | `perf` | `guardrail`（每单仅选 1 类）
- **前置依赖**：<已合并任务号 / 无>
- **允许修改的文件白名单**：
  - 新增：<精确路径>
  - 修改：<精确路径>
  - 禁止触碰：<在途功能单文件 / 非本单目录>
- **上下文读取预算与定位锚点**（v2.0 必填）：
  - 必读文件 + `#region` / 行区间：<精确范围>
  - 预估必读工作集：<约 Xk 估算 tok；超 60k 须先缩小锚点或拆前置单>
  - 目标拆分收益：<目标文件行数/tok 降幅，或工作集 tok 降幅>
- **唯一目标**：<1–2 句可验证结果>
- **约束红线**：
  - 遵守 `production/plans/2026-12-21-beads-architecture-refactor-plan.md` §2/§3/§6/§7
  - 不改公开契约、不新增循环依赖与同级切片互引、不夹带非本单目标修改
  - 如涉及热路径，说明分配影响与小游戏兼容规则
- **验收命令与交付物**：
  - <真实 package.json 门禁命令清单>
  - 交付 §6.1 七项说明（含前后行数/tok 与工作集变化；`perf` 单附同场景基准对比）
```

> **下一步动作**：Batch 5 两包已盲审闭合：F5c `WXG-T-1413` 宿主收到 976L 并退出拆分候选，F7 `WXG-T-1414` 三处薄桶已改到声明叶子。规划归档与 Track 5 移交的前置（宿主 `<1,000L` 且拆分候选清零）现已满足，但仍等用户另令再开。

> **归档执行（2026-12-24，用户另令）**：前置已清，本规划与 `beads-refactor-baseline.md` 移入 `production/archive/`；余真机 `[R]` 腿（Wave D 帧率/GC 真机复验，Node `[N]` 口径已实证 `snapshot p50 -65%~-83%` / `ops maxOpMs -48%~-54%` / `SolverFx` 定长池零分配）接账至 [2026-12-01-minigame-platform-capabilities-plan.md](../plans/2026-12-01-minigame-platform-capabilities-plan.md) Track 5 **TODO-DEV-04**（阻塞前置 = Track 0）。历史交接包（`production/specs/beads-refactor-wave-*`）内对本件的史称引用按惯例不回改。
