# 巧拼方块消除（Block Blast）微信小游戏 MVP 初步设计文档

> ⚠️ **文档状态**：本文为 2026-12-31 立项初期概念稿（历史留档）；现行 MVP v1.0 唯一策划正本见 [mvp-prd.md](./gdd/mvp-prd.md)，数值唯一真源见 [systems-index.md](./gdd/systems-index.md) §3（微信好友榜已移出 v1.0 范围）。

> 文档落位：`games/block-blast/design/concept.md`
> 所属仓库：`wechatgame` pnpm monorepo（共用框架 `@wxgame/framework`，工程包 `@wxgame/block-blast`）
> 正式名称 / AppID：`巧拼方块消除` / `wx05dc5219138b14ce`（个人主体 · 休闲游戏 · 纯 IAA）
> 创建日期：2026-12-31

## 1. 项目定位与约束

* **游戏类型**：Block Blast 类（8×8 拖拽方块消除，俄罗斯方块变种）
* **目标平台**：微信小游戏（在现有 `wechatgame/` 工程下新增 `games/block-blast/` 子目录，接入 pnpm workspace 并支持后续独立分包）
* **开发约束**：个人开发，**1 个月内**上线并跑通广告变现闭环
* **商业模式**：纯 IAA（激励视频 + 插屏 + Banner），无内购、无独立后端服务器（本地 JSON 存档 + 微信云开发好友榜）
* **开发策略**：**灰盒 UI 骨架起步 + Headless Core（无头核心）解耦**——先借成熟布局比例验证手感与发牌算法，再套差异化视觉皮肤，避免 UI 与逻辑耦合导致后期难以优化或换皮。

## 2. MVP 范围界定（v1.0）

| 模块 | v1.0 必做 | 延后项（v2.0+） |
| :--- | :--- | :--- |
| **游戏模式** | 经典无尽模式 + 轻量分数里程碑 | 关卡冒险模式、滑动模式、双人对战 |
| **核心机制** | 8×8 棋盘、每轮 3 块、行列消除、Combo 连消倍率、**4 状态动态发牌引擎** | 冰块、锁链、传送门等复杂障碍 |
| **道具系统** | 换一换（刷新 3 块）、复活（清空中心 3×3 + 刷新 3 块） | 金币经济、皮肤抽卡、商城 |
| **存档与数据** | 本地实时 JSON 存档（杀后台秒续玩）+ 微信好友排行榜 | 自建服务端、复杂账号体系 |

## 3. 核心玩法与“爽感”设计

### 3.1 关键交互细节

* **拖拽偏移**：手指按住底部方块拖动时，方块向指尖上方偏移 **1.2 ~ 1.5 个格子高度**，避免手指遮挡落点。
* **实时预览与预判高亮**：拖拽时棋盘显示半透明吸附预览影；即将凑满某行/列时，提前高亮预览该行/列（微弱呼吸光效）。
* **消除反馈**：消除整行/整列时，整条消除线瞬间变为当前落下方块颜色并炸开粒子；配合 `wx.vibrateShort` 短震动与 Combo 阶梯升调音效（Do-Re-Mi...）。
* **低成本微创新**：核心规则不变，通过视觉材质升级（拼豆 / 软弹果冻 / 积木）与 Q 弹落位缓动（`scale 1.0 -> 1.15 -> 1.0`）做差异化。

### 3.2 核心壁垒：4 状态动态发牌引擎

通过棋盘空位率、Combo 状态与分数进度控制发牌节奏，而非纯随机：

| 阶段 (`PacingPhase`) | 判定条件 | 发牌策略 | 情绪目标 |
| :--- | :--- | :--- | :--- |
| **1. `opening`（开局爽期）** | 前 5 轮，或空位率大于 70% | 优先发大块 + 易凑消块，快速铺场并触发首消 | 10 秒内建立掌控感 |
| **2. `flow`（连消心流期）** | 处于 Combo 连消中（连续 2 轮以上消除） | 优先维持可消除节奏，保住 Combo 倍率 | 多巴胺拉满，冲高分 |
| **3. `rescue`（濒死拉扯期）** | 空位率低于 35% | 启动 **Safety Net（安全网 DFS 校验）**，确保 3 块至少存在一种顺序可全部放下 | “差一点就死”的刺激感 |
| **4. `monetize`（商业化收割期）** | 接近历史最高分（如 ≥ 85%）或单局时长较长 | 放宽安全网保底，提高大块/异形块权重，自然制造高压绝境 | 触发高意愿激励视频复活/刷新 |

## 4. 微信小游戏 IAA 商业化方案

* **激励视频（核心）**：
  1. **濒死复活**：无处可放时弹窗（5 秒倒计时），观看后清空棋盘中心 3×3 区域并刷新底部 3 块（每局限 1~2 次）。
  2. **换一换**：玩家主动点击观看，重新生成 3 块保底可放置的新方块。
* **插屏广告**：局间结算/重开触发；严格频控（前 2 局不弹，之后距上次插屏大于 60 秒才触发）。
* **Banner 广告**：底部常驻，与底部 3 块拖拽槽位保持至少 **40px 安全间距**，防止误触踩审核红线。

## 5. 工程目录与架构分层

按仓库 monorepo 规范（`pnpm-workspace.yaml` 与 `docs/agent/repo-layout.md`）落位于 `games/block-blast/`，同时严格遵守架构守卫（`src/` 零 `cc`/DOM/`wx`/`Math.random`，色值集中于 `src/view/palette.ts`，微信平台 API 隔离在 `platform/`）：

```text
games/block-blast/
├── package.json                # @wxgame/block-blast（依赖 @wxgame/framework）
├── tsconfig.json               # 严格 TS 配置
├── vitest.config.ts            # 纯 Node 单测配置
├── design/
│   ├── concept.md              # 本文档（MVP 初步设计）
│   └── art/                    # 美术规范、色板与提案落位
├── src/
│   ├── index.ts                # 子游戏统一入口
│   ├── core/                   # 纯 TS 无头核心层（零引擎/零 UI/零微信 API/零 Math.random）
│   │   ├── types.ts            # 基础类型、MoveResult 动作指令剧本、GameSaveState 存档快照
│   │   ├── PieceCatalog.ts     # 标准方块库（19 个经典块，含 tier 分级）
│   │   ├── BoardModel.ts       # 8×8 棋盘状态机（合法性校验、预判高亮、消除、清空 3×3、clone）
│   │   ├── PieceGenerator.ts   # 4 状态动态发牌 + Safety Net DFS 防死局校验
│   │   └── GameCore.ts         # 门面控制器（串联棋盘、发牌、计分、Combo、存档序列化）
│   └── view/                   # 薄视图层（灰盒起步，后续直接换皮）
│       ├── palette.ts          # 灰盒色板（色值唯一落位）
│       ├── Layout.ts           # 750×1334 及长屏自适应尺寸 + Banner 安全区
│       ├── InputHandler.ts     # 拖拽偏移与网格落点换算
│       └── Renderer.ts         # 棋盘、槽位、预览影、呼吸高亮与消除动效渲染模型
├── platform/                   # 微信平台薄封装（与 src/ 隔离，满足架构守卫）
│   ├── StorageAdapter.ts       # 本地残局存档（wx.getStorageSync / setStorageSync）
│   └── AdAdapter.ts            # 激励视频 / 插屏 / Banner 封装
├── tests/                      # 纯 Node Vitest 单测与压测
└── cocos/                      # 仅 Bootstrap 启动壳（禁止手写 .scene/.prefab/.meta）
```

### Core 层对外核心契约（`IGameCore`）

View 层不写任何规则判断，只调用以下方法并按返回的纯数据指令播动画：

* `startNewGame(): GameSaveState`
* `loadSave(save: GameSaveState): void` / `exportSave(): GameSaveState`
* `preview(trayIndex, anchorRow, anchorCol): PlacementPreview`（驱动影子与即将消除行高亮）
* `placePiece(trayIndex, anchorRow, anchorCol): MoveResult`（返回落点、消除行列、得分、Combo、新牌、是否死局）
* `applyPowerUp(type: 'revive_clear_3x3' | 'refresh_tray'): PowerUpResult`

## 6. 四周排期与当前进度

| 周期 | 核心目标 | 验收标准 |
| :--- | :--- | :--- |
| **Week 1** | Core 核心逻辑 + 灰盒可玩原型 | 拖拽偏移顺滑、预判高亮准确、动态发牌通过 1000 局无界面模拟压测无死循环 |
| **Week 2** | 视觉换皮 + 手感打磨（Juice） | 材质升级、同色碎裂粒子、Combo 升调音效、震动、实时残局存档 |
| **Week 3** | 道具 + IAA 广告 + 微信好友榜 | 激励视频/插屏/Banner 跑通、复活与刷新逻辑无 Bug、排行榜正常 |
| **Week 4** | 真机压测 + 提审 + 上线调优 | 低端安卓机稳 60 帧、通过微信审核、按次留与广告点击率微调发牌权重 |

### 当前进度与下一步

* **已完成**：MVP 产品方案、架构分层落地、`games/block-blast/` 工程骨架与 `core/` 核心模块、`view/` 灰盒层及单测基线。
* **下一步**：接入 `dev/harness` 灰盒可玩画布验证拖拽偏移与预判高亮手感，并跑通 1000 局无界面动态发牌压测与权重调优。
