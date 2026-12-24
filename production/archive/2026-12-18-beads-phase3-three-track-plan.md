# 《千面拼豆》阶段 3 三轨解耦规划（UI/设计 × 视图框架 × 纯代码逻辑）

- **创建日期**：2026-12-18 · **主规划单**：**WXG-T-1329**（收编原规划 `WXG-T-1224..1227`、`WXG-T-1234..1237`、`WXG-T-1243`）
- **基线提交**：`40816a601cc06bfa222007a97949b96d0cfb930b`
- **状态**：**归档（2026-12-24，用户令）**：阶段 3 全 9/9 包（`P3-A1`..`P3-C4`）已盲审 PASS 闭合，无未竟项
- **关联文档**：
  - [2026-12-10 · 一期玩法缺口与核心策略增强提案](../plans/2026-12-10-beads-phase1-gameplay-gap-and-strategy.md)（`WXG-T-1223`）
  - [2026-12-14 · 1 期上线总控路线图](../plans/2026-12-14-beads-phase1-launch-roadmap.md)（阶段 3）
  - [世界观与风格总纲](../../games/beads/design/worldview-bible.md) v1.0（`WXG-T-1219`）
  - [经济再平衡与 30 天出口梯度](../../games/beads/design/proposals/star-economy-and-retention.md#L767)（§17，`WXG-T-1233`）
  - [跨 IDE 协同规划法](../../my-skills/wxgame-handoff-plan/SKILL.md)

---

## 0. 已拍板核心口径（2026-12-18 用户确认：`甲 / 甲 / 甲 / 甲`）

| # | 决策项 | 拍板结果 | 对架构与白名单的影响 |
|---|---|---|---|
| **Q1** | **主界面新入口落位** | **甲 · 复用双页签零增钮** | 「七日签到」弹窗升双页签（`工坊日历 \| 每日备料单`）；「展厅」弹窗升双页签（`作品墙 \| 手艺印章`）；主界面仅在橱窗边新增咪豆互动热区，不动既有 12 个按钮几何 |
| **Q2** | **装扮馆扩容交互** | **甲 · 双页签 + `◀ 1/2 ▶` 分页** | 复用 `drawDialogTemplate('tall')` 与 2×2 卡片几何，顶部增加 `珠面 \| 台面垫` 页签，底部增加翻页器，零滚动手势复杂度 |
| **Q3** | **4 款匠艺珠面生图通道** | **甲 · Figma AI 抽卡 + 脚本提掩码** | Antigravity 经 Figma MCP `generate_image`（`gpt-image-2.5-flare`）三槽抽卡选原画 → REST 导出 PNG → `bead-surface-gen.py --mode ai --src` 提取对齐四棱轮廓的 128×128 双档 tint 掩码 |
| **Q4** | **交接包落盘节奏** | **甲 · 首轮并发落盘 2 包 + 总控** | 立刻落盘 `P3-A1`（Antigravity 设计/规格）与 `P3-C1`（逻辑/契约/5 款台垫），立即双 IDE 并行；其余包随上游定版滚动落盘 |

---

## 1. 三轨硬白名单解耦架构

利用 `MetaViewData` 只读投影（工程铁律 L5），把阶段 3 拆为文件白名单互不重叠的三条并行轨：

| 轨道 | 负责 IDE | 职责范围 | 硬白名单路径 |
|---|---|---|---|
| **轨 A · 设计与 AI 抽卡资产** | **Antigravity 独占** | Figma UI 定版、AI 三槽抽卡（咪豆 6 姿态 + 4 款珠面 + 印章/备料切图）、REST 导出与量化/提掩码入库 | Figma `PBIK3RbfGlfzFsAnd97ZsP`、`games/beads/design/art/**`、`games/beads/cocos/assets/textures/**` |
| **轨 B · UI 框架与只读视图** | **Antigravity 或独立执行 IDE** | 扩展 `DialogTemplate` 双页签与分页框架、搭建装扮馆双页签、咪豆 4 场景视图、印章册/备料单只读视图（Mock 驱动 Harness 先行验收） | `games/beads/src/view/**`、`games/beads/src/config/tuning/menu.ts`（几何）、`dev/harness/**` |
| **轨 C · 代码逻辑、存档与接线** | **Cursor / Trae / Qoder / CodeBuddy** | 冻结阶段 3 ViewModel 契约、5 款低饱和台垫数据包 + HSV≤12% 门禁、咪豆 FSM/首摸 5 豆、16 枚印章判定、每日备料单+周宝箱、埋点、4 珠面注册与壳层总接线 | `games/beads/src/config/skins/**`、`config/bead-styles/**`、`config/bead-material-feedback.ts`、`systems/**`、`game/meta-*`、`game/beads-shell.ts`、`tests/**` |

---

## 2. 阶段 3 完整 9 包拆分拓扑

| 包号 | Task ID | 收编 BACKLOG | 轨道 / 负责 IDE | 核心交付物 | 依赖 | 状态 |
|---|---|---|---|---|---|---|
| **P3-A1** | **`WXG-T-1329`** | `WXG-T-1224` | 轨 A · Antigravity | Figma 阶段 3 UI 4 屏规范稿（装扮馆双页签分页 / 签到&备料 / 展厅&印章 / 咪豆 4 场景）+ `shop-cat-spec.md`（≤300KB 预算） | — | ✅ **已完成**（`ed0ab06c8`） |
| **P3-A2** | **`WXG-T-1329`** | `WXG-T-1227` | 轨 A · Antigravity | 咪豆首期 `style2`/`style5` 双套 3 姿态 Sunburst 定稿 + Nano Banana 3 抠图 → 分包落位（59.4 KB） | `P3-A1` | ✅ **已完成**（`77198ce5e`） |
| **P3-A3** | **`WXG-T-1235`** | `WXG-T-1235`（资产） | 轨 A · Antigravity | 4 款器物匠艺珠面 Figma AI 抽卡 + Sunburst 定稿 → `bead-surface-gen.py --mode ai --src` 提 128×128 双档掩码落 `mainres/` | — | ✅ **已完成**（`d0437f1d9`） |
| **P3-C1** | **`WXG-T-1330`** | `WXG-T-1234`（逻辑） | 轨 C · 执行端 IDE | 冻结阶段 3 四组 ViewModel 契约 + 5 款低饱和台面垫（250–600 豆）+ HSV≤12%/V≥0.78 机械门禁 + 买断/CRDT 单测 | — | ✅ **已完成**（`75f48341d` / 盲审 PASS `229245623`） |
| **P3-C2** | **`WXG-T-1332`** | `WXG-T-1225` / `1226`（逻辑） | 轨 C · 执行端 IDE | 咪豆首期 3 姿态确定性 FSM（对局挂起、会话气泡 ≤1）+ `BeadsMeta` 每日首摸 5 豆 + 双套 `catStyleSet` + CRDT（零新增 `src/*.ts`） | `P3-C1` | ✅ **已完成**（`3c822e9e8` / 盲审 PASS） |
| **P3-C3** | **`WXG-T-1333`** | `WXG-T-1236` / `1237` / `1243` | 轨 C · 执行端 IDE | 16 枚手艺印章册逻辑 + 每日备料单（3 任务 + 周宝箱 + 位级广告守卫换任务）+ `AnalyticsPort` 埋点（零新增 `src/*.ts`） | `P3-C2` | ✅ **已完成**（`fedcaffb4` / 盲审 PASS） |
| **P3-B1** | **`WXG-T-1331`** | `WXG-T-1234`（UI） | 轨 B · UI 执行端 | 通用双页签/分页绘制原语 + 装扮馆「珠面 \| 台面垫」2×2 分页 UI 升级 + `BeadsShell` 台垫买断穿戴接线（零新增 `src/*.ts`） | `P3-A1` + `P3-C1` | ✅ **已完成**（`0b339f8ea` / 盲审 PASS） |
| **P3-B2** | **`WXG-T-1334`** | `WXG-T-1226` / `1236` / `1237`（UI） | 轨 B · UI 执行端 | 咪豆 4 场景只读渲染（对局 0 节点）+ 印章册/备料单只读视图 + 6 键纹理登记清孤儿 | `P3-A2` + `P3-B1` | ✅ **已完成**（盲审 PASS） |
| **P3-C4** | **`WXG-T-1335`** | `WXG-T-1235`（工程）+ 总装 | 轨 C · 执行端 IDE | 4 款匠艺珠面注册与音振物性表 + `BeadsShell` 全量投影接线 + 镜像同步 + 全量回归/金样官采 | `P3-A3` + `P3-B2` + `P3-C3` | ✅ **已完成**（`87489a296` / 盲审 PASS；阶段 3 全 9/9 包收口） |

---

## 3. 并行甘特路线与共通工程红线

```text
Wave 1（即刻并行）:  Antigravity [P3-A1 / WXG-T-1329]  ║  执行端 IDE [P3-C1 / WXG-T-1330]
                            │                          ║             │
Wave 2（中期并行）:  Antigravity [P3-A2] ──▶ [P3-A3]   ║  执行端 IDE [P3-C2] ──▶ [P3-C3]
                            │                          ║  UI 端      [P3-B1] ──▶ [P3-B2]
                            └──────────────────────────╨─────────────┴──▶ Wave 3 总装 [P3-C4]
```

**全轨道共通红线**：
1. ⛔ **L1 铁律**：禁止手改 `.scene` / `.prefab` / `.meta`；无编辑器施工时优先复用现有 `.ts` 模块（零新增 `src/*.ts` 防 `.ts.meta` 债），新图片须待 Cocos Creator 编辑器自动生成 `.meta`。
2. ⛔ **L4 / L5 与热路径零分配**：禁用 `Math.random()`（全部走 `services.rng` 或 `dateKey` 确定性派生）；所有新增 ViewModel 只读投影，`buildRenderModel()` / 视图层零状态突变。
3. ⛔ **L0 与冻结表边界**：不修改 `packages/framework/src/contracts/**`；不擅自改 `systems-index.md §3` 冻结数值（台垫与新珠面定价属 `[非冻结·playtest 可调参位]`）。
4. ⛔ **主包红线（4096 KB）**：咪豆序列帧与新珠面纹理全部走 `subpackages/textures`，分包未就绪时零白屏、零主界面布局漂移。
