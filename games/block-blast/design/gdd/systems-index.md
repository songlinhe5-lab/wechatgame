# 系统清单与依赖索引（Systems Index）

- 项目：`block-blast` · 版本 v1.2（MVP）
- 用途：定义系统边界、依赖顺序，以及**全局数值基线（唯一真源）**；后续所有 GDD / UX / 美术 / QA 文档与代码均以此为准，避免数值漂移。
- 自动化对账：`node tools/scripts/check-frozen-values.mjs --game=block-blast`

## 1. 系统清单

| # | 系统 | 模块落位 | 优先级 | 一句话职责 |
|---|---|---|---|---|
| S1 | 棋盘与方块目录 | `src/core/BoardModel.ts` / `PieceCatalog.ts` | P0 | 8×8 棋盘状态机、19 块标准目录、落子合法性、无副作用预判与行列消除 |
| S2 | 动态发牌与安全网 | `src/core/PieceGenerator.ts` | P0 | 4 状态节奏发牌（`opening/flow/rescue/monetize`）+ Safety Net DFS 防死局 |
| S3 | 核心门面与计分 | `src/core/GameCore.ts` | P0 | 串联棋盘/发牌/Combo 计分/道具/JSON 存档快照，对外暴露 `IGameCore` |
| S4 | 灰盒布局与输入 | `src/view/Layout.ts` / `InputHandler.ts` | P0 | 750×1334 及长屏自适应、Banner ≥40px 安全区、拖拽上移偏移与网格吸附 |
| S5 | 渲染模型与换皮 | `src/view/Renderer.ts` / `palette.ts` | P0 | 纯只读渲染模型（只读访问 `IGameCore` 零拷贝查询与缓存位，禁止每帧 `exportSave()` 深拷贝），支撑灰盒验证与后续材质换皮 |
| S6 | 平台存档、账号档案与 IAA 广告 | 统一复用 `@wxgame/framework`（`services.storage / capabilities.ad / share`）+ 框架 `BannerAdPort` | P1 | 双层本地 JSON 持久化（账号档案 `PlayerProfile` + 局内残局 `GameSaveState`）、激励视频单飞锁、插屏频控、Banner 显隐与微信分享（废弃重复的 `platform/AdAdapter.ts` 与 `platform/StorageAdapter.ts`） |

## 2. 依赖排序（Dependency Order）

```text
S1 棋盘与方块目录 ──► S2 动态发牌与安全网 ──► S3 核心门面（IGameCore）
                                                    │
                                    ┌───────────────┴───────────────┐
                                    ▼                               ▼
                         S4/S5 灰盒视图与换皮                S6 平台存档与 IAA 广告
```

- `src/core/**` 与 `src/view/**` 严禁依赖 `cc` / DOM / `wx` / `Math.random()`（架构守卫 L2/L3/L4）。
- View 层禁止直接修改游戏状态，所有规则计算经 `IGameCore` 驱动（L5）。

## 3. 全局数值基线（Global Constants）· ❄️ 冻结令

> **唯一真源**（Single Source of Truth）：本节覆盖 Block Blast MVP 的所有游戏数值与常量。任何设计、美术、QA 文档或代码不得另立第二套数值；修改须先改本节并在 §6 登记变更记录，再同步落码 `src/config/tuning.ts` 与压测复验。
> **刻意例外**：本地存档键名与存档 JSON Schema 版本归代码（`src/core/types.ts` 与 `platform/StorageAdapter.ts`）管理。
> **冻结状态**：2026-12-31 经 1000 局无界面压测（`policy=greedy`）验证后正式冻结。

### 3.1 画布、坐标与安全区

| 常量 | 值 | 说明 |
|---|---|---|
| `DESIGN_W` | 750 px | 设计分辨率宽（竖屏） |
| `DESIGN_H` | 1334 px | 设计分辨率高（竖屏基准，长屏纵向延展） |
| `DEFAULT_TOP_SAFE_INSET` | 88 px | 顶部刘海/微信胶囊默认安全避让高度 |
| `DEFAULT_BANNER_HEIGHT` | 100 px | 底部常驻 Banner 预留逻辑高度 |
| `MIN_BANNER_SAFE_GAP` | 40 px | 托盘底沿到 Banner 顶沿的硬性最小安全间距（审核防误触红线） |
| `DEFAULT_BANNER_SAFE_GAP` | 44 px | 默认 Banner 安全间距（留 4px 余量） |

### 3.2 棋盘、方块与拖拽手感

| 常量 | 值 | 说明 |
|---|---|---|
| `BOARD_SIZE_FROZEN` | 8 | 棋盘边长（8×8 网格；代码契约导出 `BOARD_SIZE = 8`） |
| `TRAY_SIZE_FROZEN` | 3 | 每轮发牌槽位数（代码契约导出 `TRAY_SIZE = 3`） |
| `PIECE_CATALOG_COUNT` | 19 | 标准方块库总数（small 5 / medium 7 / large 3 / awkward 4） |
| `DRAG_OFFSET_MIN_CELLS` | 1.2 | 拖拽时方块相对指尖上移偏移下限（格子高度倍率） |
| `DRAG_OFFSET_MAX_CELLS` | 1.5 | 拖拽时方块相对指尖上移偏移上限（格子高度倍率） |
| `DEFAULT_DRAG_OFFSET_CELLS` | 1.35 | 默认拖拽上移偏移（居中取值，兼顾视野与操作幅度） |

### 3.3 4 状态动态发牌与安全网 DFS

| 常量 | 值 | 说明 |
|---|---|---|
| `OPENING_MAX_ROUND` | 5 | 开局爽期轮次上限（`round <= 5` 或空位率 `> OPENING_EMPTY_THRESHOLD`） |
| `OPENING_EMPTY_THRESHOLD` | 0.7 | 开局爽期空位率判定阈值（70%） |
| `FLOW_STREAK_MIN_ROUNDS` | 2 | 连续消除轮次达到此值进入 `flow` 心流期 |
| `RESCUE_EMPTY_THRESHOLD` | 0.45 | 空位率低于 45% 触发 `rescue` 濒死拉扯期（启用安全网 DFS） |
| `FRAGMENTED_EMPTY_THRESHOLD` | 0.55 | 棋盘无 3×3 连续空位且空位率低于 55% 时提前触发 `rescue` |
| `MONETIZE_BEST_RATIO` | 0.85 | 当前分达到开局前历史最高分（`runStartBestScore`）85% 触发 `monetize` 高压收割期 |
| `NEAR_BEST_MIN_SCORE` | 300 | 触发 `nearBest` 临近破纪录高压与提示的最低历史最高分门槛（防新号首局误触发） |
| `MONETIZE_ROUND_THRESHOLD` | 22 | 单局达到第 22 轮触发 `monetize` 高压收割期（防安全网无限续命） |
| `MAX_SAFETY_ATTEMPTS` | 24 | 安全网 DFS 随机采样最大重试次数（超限走确定性构造兜底） |
| `MAX_FLOW_GUARD_ATTEMPTS` | 8 | `flow` 阶段单块可放保底最大重试次数（防连消中途突死） |
| `DFS_BRANCH_CAP` | 12 | 安全网 DFS 每步落点分支上限（锁死单步延迟 < 10ms） |
| `FLOW_DOUBLE_CLEAR_PROB` | 0.65 | `flow` 阶段优先选用单步可消 ≥2 行解牌的概率（其余回落单消解牌） |
| `WEIGHTS_OPENING` | **[15, 40, 35, 10]** | `opening` 分级权重 `[small, medium, large, awkward]` |
| `WEIGHTS_FLOW` | **[25, 50, 10, 15]** | `flow` 分级权重 `[small, medium, large, awkward]`（无 3×3 空位时避发 `sq_3x3`） |
| `WEIGHTS_RESCUE` | **[55, 35, 5, 5]** | `rescue` 分级权重 `[small, medium, large, awkward]` |
| `WEIGHTS_MONETIZE` | **[10, 25, 35, 30]** | `monetize` 分级权重 `[small, medium, large, awkward]`（放宽安全网保底） |

**阶段裁决优先级（自上而下命中即止）**：
1. `monetize`：`runStartBestScore >= NEAR_BEST_MIN_SCORE && score >= runStartBestScore * MONETIZE_BEST_RATIO` 或 `round >= MONETIZE_ROUND_THRESHOLD`
2. `rescue`：`emptyRatio < RESCUE_EMPTY_THRESHOLD` 或（无 3×3 连续空位且 `emptyRatio < FRAGMENTED_EMPTY_THRESHOLD`）
3. `flow`：`streakClearRounds >= FLOW_STREAK_MIN_ROUNDS`
4. `opening`：`round <= OPENING_MAX_ROUND` 或 `emptyRatio > OPENING_EMPTY_THRESHOLD`
5. 默认回落：`flow`

### 3.4 计分与道具

| 常量 | 值 | 说明 |
|---|---|---|
| `BASE_LINE_CLEAR_SCORE` | 10 | 单行/单列基础消除分；公式：`placedCells + lines * BASE_LINE_CLEAR_SCORE * lines * max(1, combo)` |
| `ALL_CLEAR_BONUS` | 200 | 完美清盘（All Clear，64 格全空）一次性固定奖励分（不乘 `combo`，防数值通胀） |
| `FREE_REFRESH_FIRST_RUN_COUNT` | 1 | 全账号历史首局赠送的免费「换一换」体验次数（用完后永久走激励视频） |
| `MAX_REFRESH_PER_RUN` | 3 | 单局「换一换」最大使用次数（含账号首局免费体验那 1 次；仅对局中可用，死局禁用） |
| `DEFAULT_MAX_REVIVES` | 2 | 单局激励视频复活最大次数（清空中心 3×3 + 刷新保底 3 块） |
| `REVIVE_CLEAR_SIZE` | 3 | 复活清空中心区域边长（3×3，即 8×8 棋盘行 `2..4`、列 `2..4`） |
| `REVIVE_COUNTDOWN_S` | 5 s | 死局复活弹窗初始倒计时（秒） |
| `REVIVE_RESUME_COUNTDOWN_S` | 3 s | 激励视频中途取消或拉取失败后，复活弹窗重置给予的二次决策倒计时（秒） |
| `REVIVE_RESCUE_BUFFER_ROUNDS` | 1 | 复活成功后强制给予的 `rescue` 节奏缓冲轮数（避免刚看广复活即撞 `monetize` 恶牌） |

### 3.5 IAA 商业化频控

| 常量 | 值 | 说明 |
|---|---|---|
| `INTERSTITIAL_MIN_GAMES` | 2 | 前 2 局结束不弹插屏广告（保护次留与首日体验） |
| `INTERSTITIAL_COOLDOWN_MS` | 60000 ms | 两次插屏广告之间最小冷却间隔（60 秒） |

### 3.6 包体预算

| 项 | 上限 | 口径 |
|---|---|---|
| 微信主包红线 | ≤ 4096 KB（4 MB） | 平台硬约束，不可突破 |
| 主包 + 分包合计红线 | ≤ 20480 KB（20 MB） | 平台硬约束（未开通体积扩展资质档） |
| MVP 内部主包目标 | ≤ 2000 KB | 留足分包与换皮余量 |

### 3.7 体感、磁吸与果冻 Duangduang 动效常量

| 常量 | 值 | 说明 |
|---|---|---|
| `MAGNET_SNAP_RADIUS_CELLS` | 0.72 | 1 格邻域磁吸容错半径（格子边长倍率） |
| `CANCEL_RETURN_MS` | 120 ms | 非法落点松手后滑回原托盘槽位的缓动时长 |
| `HIT_STOP_MS` | 33 ms | 2+ 行齐消触发的微顿帧时长（约 2 帧 @60fps） |
| `CLEAR_FLASH_MS` | 240 ms | 满行消除同色亮闪与缩散时长 |
| `MAX_ACTIVE_PARTICLES` | 48 | 对象池果冻滴粒子同屏硬上限（保低端安卓 60fps） |
| `JELLY_PLACE_WOBBLE_AMP` | 0.18 | 果冻落块欠阻尼弹簧初始振幅 |
| `JELLY_PLACE_WOBBLE_MS` | 340 ms | 果冻落块欠阻尼余震总时长 |
| `JELLY_NEIGHBOR_AMP` | 0.08 | 落块紧邻四周已落格传导抖动振幅 |
| `JELLY_NEIGHBOR_DELAY_MS` | 28 ms | 邻格传导抖动延迟 |
| `MAT_PULSE_HALF_LIFE_S` | 0.9 | 桌垫四角呼吸光晕脉冲指数衰减半衰期（秒） |

> **数值两级管理边界**：玩法/节奏/商业化/安全区/时序硬边界常量冻结于 §3 并同步 `src/config/tuning.ts`；纯表现层动画曲线参数（弹簧阻尼 `d`/角频率 `ω`、拎起弹动、飘字位移、粒子重力、桌垫能量增量等）统一置于 `src/config/juice-tuning.ts`，不纳入 §3 冻结表，但严禁反向决定任何玩法逻辑时序（K-052）。

## 4. Core 对外契约（`IGameCore`）

- `startNewGame(seed?)`: 重置棋盘、分数与节奏，发首轮 3 块并返回初始存档快照。
- `startTutorialGame()`: 使用确定性 17 格首局引导预置盘与固定首轮 3 块开局。
- `loadSave(save)` / `exportSave()`: 完整序列化/恢复棋盘、托盘、节奏与确定性 `rngState`。
- `preview(trayIndex, anchorRow, anchorCol)`: 无副作用返回落点合法性、影子格与即将消除行列。
- `placePiece(trayIndex, anchorRow, anchorCol)`: 执行落子、消除、计分、Combo 维护与死局判定。
- `applyPowerUp('revive_clear_3x3' | 'refresh_tray')`: 执行复活或保底换一换。
- 零拷贝只读视图访问器：`getCell(row, col)`、`getTraySlot(index)`、`isSlotPlaceable(index)`（仅在落子/发牌/读档/道具时刷新 3 位缓存，避免每帧 `exportSave()` 与暴力 `preview()` 分配）。

## 5. 1000 局压测验证基线（M1 落码复测）

> 本基线为 M1 落码（`runStartBestScore` 修复、`FLOW_DOUBLE_CLEAR_PROB` 双消优先与 `ALL_CLEAR_BONUS`）后 1000 局实测数据（WXG-T-1511）。

命令：`node games/block-blast/scripts/stress-test.mjs --games=1000 --policy=greedy`（2027-01-01 实测）

- 稳定性：**PASS**（0 死循环 / 0 跑飞，总耗时 3534.6 ms，均值 3.535 ms/局，单步峰值 2.489 ms）。
- 存活轮数：P25 = 22 · 中位 = 23 · 均值 = 21.94 · P90 = 26 · max = 39。
- 得分与空位：得分中位 3320（P25 = 2249 / P90 = 5749）；死局空位率中位 45.3%。
- 四阶段活跃度：`opening` 13.3% / `flow` 64.8% / `rescue` 11.9%（触达 77.5% 局）/ `monetize` 10.1%（触达 77.7% 局）。

## 6. 变更记录

| 版本 | 日期 | 变更 | 依据 |
|---|---|---|---|
| v1.0 | 2026-12-31 | 首版冻结：落位 6 大系统与 §3 全部 MVP 常量（画布/安全区/棋盘/4状态发牌与安全网/计分道具/IAA频控/包体预算） | `concept.md` + 1000 局压测调优对比 |
| v1.1 | 2027-01-01 | 增补 `NEAR_BEST_MIN_SCORE`、`ALL_CLEAR_BONUS`、`FREE_REFRESH_FIRST_RUN_COUNT` 及 §3.7 体感与果冻 Duangduang 动效常量 | `mvp-prd.md` 定稿与制作人评审 |
| v1.2 | 2027-01-01 | 增补 `FLOW_DOUBLE_CLEAR_PROB`、`MAX_REFRESH_PER_RUN`、`REVIVE_COUNTDOWN_S`、`REVIVE_RESUME_COUNTDOWN_S`、`REVIVE_RESCUE_BUFFER_ROUNDS`；收口平台能力至 `@wxgame/framework`；明确两级数值边界与零拷贝只读契约 | `mvp-prd.md` v1.1 评审定稿 |
| v1.3 | 2027-01-01 | M1 复验注记：按 M1 落码重跑 1000 局压测并回填 §5 基线（中位轮数 23、单步峰值 2.489 ms、`monetize` 触达 77.7%），§3 常量未变更 | WXG-T-1511 M1 复验 |
