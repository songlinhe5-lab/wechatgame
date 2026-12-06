# Spec: WXG-T-1181 遗留三条修复批（空容器对 / framediff ARMS / 夹具 flow）

- **Feature**: `beads-seal-leftover-batch`
- **Task ID**: `WXG-T-1182`
- **Target**: `beads`
- **Orchestration Mode**: 轻量单域（渲染微优化 + 测试工装重定 + 封箱复评登记）
- **Base Commit**: `4346d2fd`（= origin/develop，2026-12-06 提交前重锚；原锁 `5ec8430b`，规划期间并发会话推进 4 提交，均不触本单代码/测试/夹具白名单件；台账 LV-04 hunk 已随其入库）
- **用户拍板（2026-12-06）**：Q1=A（framediff 现池四臂＋同构护栏）；Q2=A（夹具 flow 搭第二十九次复评批刷新）。
- **Authoritative Sources**:
  - `production/specs/beads-seal-recapture-drain/checklist.md` §6（三条缺陷登记正本，P2-A / P2-B / P3）
  - `games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json` → `s3.frame78` / `provenance.s3_frame_recheck_t1179`（第二十八次复评先例）
  - `production/qa/beads/test-cases-k-ledger-2.md` §K.5.1（封箱基准判据台账，最新 = 补19）
  - `games/beads/design/proposals/bead-visual-style-spec.md` §11.2 / §12.2 C7（差分义务正本）
  - `docs/architecture/adr/0033-*`（容器体系）· `games/beads/design/gdd/systems-index.md §3`（本单零数值改动）
  - `knowledge/lessons/**`：K-042（真源化后另配不变量守卫）、K-051（禁纸面值）、K-053（基准修订唯一通道）、K-060（变异方向须有牙）、K-167（单变量回退归因）、K-243（存量红只报不修 ⇒ 本单即其「另单」）

## 1. Why

WXG-T-1181 同源根治时登记三条只报不修（K-243），本单收口：

| 条 | 缺陷（规划期已独立实证） | 修法 |
|---|---|---|
| P2-A | `play-page.ts::drawFlights` L764：`flightCount>0` 时 toTray 路**无条件**开 `flightsTray` 容器对，本路零活跃珠仍白 +2 条命令/帧 | 预扫本路活跃珠再开容器（§3.1） |
| P2-B | `bead-style-framediff.ts::ARMS` 写死 S5 三档：`lineart-18`/`dual-tone-13` 已出池（`driveStyleTo` 红）；现池 matte/jelly/pearl 是 facet-4 同构 clone ⇒「臂间必互异」护栏亦红 | ARMS 改从 `registeredStyleIds()` 派生，护栏翻转为「同构必全等」（§3.2） |
| P3 | 夹具 `s3.frame78.flow` L1822 计时器 `fill:#2A2E43` 为旧值 ⇒ `sha256(flow)=1fe79b3c…` ≠ 存的 `febe50e7…`（sha 本身与现码一致）；无判据引用 flow | 官方复取器 `WXG211_DUMP_FLOW` 重出 flow 整段替换 + 第二十九次复评登记（§3.3），⛔ 手改 |

## 2. What Changes

- `games/beads/src/view/play-page.ts`：`drawFlights` toTray 路容器改条件开启（预扫）；同步订正 L740-763 注释（保留 T-1149/T-1154/T-1169 归属注）。
- `games/beads/cocos/assets/scripts/game/view/play-page.ts`：`pnpm run framework:sync` 生成镜像（⛔ 手改）。
- `games/beads/tests/ux03-render-baseline.test.ts`：S2「等价性前哨」L310-323 断言翻转（珠全落座 ⇒ 零 `flightsTray` 容器）。
- `games/beads/tests/flow-audit-regressions.test.ts`：S7 新增回归例「纯 tray→board 飞行帧 ⇒ 零 flightsTray 命令」。
- `games/beads/tests/seal-fixture-consistency.test.ts`（**新增**，1 例）：夹具 flow 自一致守卫 `sha256(s3.frame78.flow.join('\n')) === s3.frame78.sha` 且 `flow.length === total` ⇒ P3 型漂移今后当场红；**后续复评批义务**：凡 render 变更致 sha 变，flow 须同批刷新（登记于补20）。
- `games/beads/tests/bead-style-framediff.ts`：ARMS/BASELINE/护栏按 §3.2 重定；头注「存量失效」段替换为新口径登记。
- `games/beads/design/proposals/bead-visual-style-spec.md`：§11.2-d 后追加 §11.2-e（池收敛后重取记录）；§12.2 C7 义务行加一句指针（不改义务原文）。
- `games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json`：仅 `s3.frame78.flow` 整段替换 + `provenance.s3_frame_recheck_t1182` 新增；`recheckLedger.entries` **零新入账**（total/sha 零漂移，口径同 t1179 先例）。
- `production/qa/beads/test-cases-k-ledger-2.md`：追加 §K.5.1-补20（第二十九次复评 + flow 刷新，基线数值零改动）。
- `production/specs/beads-seal-recapture-drain/checklist.md`：§6 三条行末各加 `→ WXG-T-1182` 交叉引用（⛔ 原判词逐字不动）。
- 台账：`production/TASKS.md` / `TASKS-DETAIL.md` 领号与回填。

## 3. 接口、数据与数值契约

### 3.1 P2-A 容器开启条件（drawFlights）

- 签名不变：`function drawFlights(builder: RenderModelBuilder, snap: BeadsSnapshot, inks: BeadInks, toTray: boolean): void`。
- `flightCount <= 0 || reduceMotion` 早退**不变**；toGrid 路（`toTray=false`）无容器**不变**。
- toTray 路开容器前预扫（标量循环 + `break`，**零分配**，热路径纪律）：

```ts
let active = false;
for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
  if (snap.flightKinds[i] === FLIGHT_KIND_BOARD_TO_TRAY && snap.flightProgress[i]! < 1) { active = true; break; }
}
if (!active) return; // 本路零活跃珠 ⇒ 整路不发任何命令（含容器对）
builder.beginContainer('flightsTray');
```

- 活跃判定 = `kind === FLIGHT_KIND_BOARD_TO_TRAY && progress < 1`，与循环体既有过滤（L768-772）**逐字同口径**（屏外起点钳边后仍画，不影响判定）。
- `flightDraft.flight = true` 与 `endContainer` 位置随早退自然短路，成对性不破坏。

### 3.2 P2-B framediff 重定（用户拍板 A）

- `const ARMS = registeredStyleIds();`（真源派生，注册序；现值 = `['facet-4','matte','jelly','pearl']`，id 真源 `config/tuning/bead-style.ts` L222-224）；`const BASELINE = ARMS[0];`（「四棱居首」由 registry 结构性约束钉住）。
- 护栏翻转（同构 clone ⇒ Δ=0 是**期望**）：
  - `new Set(ARMS.map(id => results[id].frame78.total)).size === 1`（整帧 total 全等）；
  - `new Set(ARMS.map(id => results[id].frame78.sha)).size === 1`（整帧 sha 全等）；
  - frame0 sha 全等护栏（`nonBeadFamilyClean`）**保留不变**；
  - 逐 kind 闭合机制保留（期望恒 `boardDelta === beadDelta × 78 === 0`）。
- `driveStyleTo` 的 `game.beadStyle === 目标档` 断言**保留**（同构臂下换肤失灵的唯一定向守卫，K-042）。
- ⛔ 出池风格（lineart-18/dual-tone-13/handdrawn/diagonal-facet）不再进 ARMS；其绘制器由历史契约测试覆盖，本单不动。
- `perBeadSmall` 观测腿、输出路径 `temp/wxg-t-211-s5/framediff.json`、跑法命令均不变。
- 头注登记：池收敛（2026-11-29 用户令）后差分语义 = 同构全等；**未来池内出现异构风格 ⇒ 全等护栏红 = 强制重评差分义务**（这是门，不是缺陷）。

### 3.3 P3 夹具刷新 + 第二十九次复评（用户拍板 A）

- 复评锚 = 含 T1–T3 的提交之**干净 detached worktree**（K-167 口径，⛔ 混合工作树）。
- 官方复取器两遍确定性自证；期望读数**逐字不变**：`frame78 total=1836 kinds={"polygon":376,"rect":936,"line":353,"circle":159,"container":1,"containerEnd":1,"text":10}`、`frame0=1290`、`cases=96/45`；两帧 sha 不变（封箱帧 `flightCount=0` 早退 ⇒ P2-A 零扰动）。
- `WXG211_DUMP_FLOW=1` 重出 frame78 flow ⇒ **整段替换** `s3.frame78.flow`（脚本产物搬运，⛔ 手改单行，K-053）；替换后自检 `sha256(flow.join('\n')) === s3.frame78.sha`（febe50e7…）。
- `provenance.s3_frame_recheck_t1182` 新增，文案要素：第二十九次复评 · 变更源 = drawFlights 条件容器（封箱两帧零扰动证明）+ flow 字段刷新（旧值 L1822 `#2A2E43` → 现码 `#6E7288`，仅该 1 行差异）· 复取锚提交号 · 两遍 sha 逐字相同 · `recheckLedger` 无新入账项（total 差 0 且 sha 不变，口径同 t1106c/t1179 纯改写先例）。
- 数值真源：本单**零新增常量、零色值、零 §3 冻结常量改动**。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `production/specs/beads-seal-leftover-batch/{spec,tasks,checklist}.md`
- `games/beads/tests/seal-fixture-consistency.test.ts`（仅夹具 flow 自一致守卫，⛔ 不搬夹具参数）

### 允许修改
- `games/beads/src/view/play-page.ts`（仅 `drawFlights` 及其头注）
- `games/beads/cocos/assets/scripts/game/view/play-page.ts`（仅 `framework:sync` 生成）
- `games/beads/tests/ux03-render-baseline.test.ts`
- `games/beads/tests/flow-audit-regressions.test.ts`
- `games/beads/tests/bead-style-framediff.ts`
- `games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json`（仅 §3.3 两处；⛔ 其余节点 / `recheckLedger.entries`）
- `games/beads/design/proposals/bead-visual-style-spec.md`（仅 §11.2-e 追加 + C7 指针行）
- `production/qa/beads/test-cases-k-ledger-2.md`（只追加补20）
- `production/specs/beads-seal-recapture-drain/checklist.md`（仅 §6 三行加交叉引用）
- `production/TASKS.md`（头注号段 + 主表一行）· `production/TASKS-DETAIL.md`（`## WXG-T-1182` 小节）
- 本包 `tasks.md` / `checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）
- ⛔ `packages/framework/**`、`games/breakout/**`、其他游戏目录
- ⛔ `src/config/tuning/**`、`design/gdd/systems-index.md §3` 冻结常量
- ⛔ `tests/ui-golden*` 夹具（静态帧零漂移预期；若实测漂移 ⇒ 停下回报，⛔ 擅自重抓）
- ⛔ `tests/bead-style-seal.test.ts` / `seal-fixture.ts` / `bead-style-seal-recapture.ts`（1181 刚收口，本单零改动）
- ⛔ 并发会话在途件（规划时实测 = ctx×3 已暂存 + `my-skills/wxgame-minigame-bridge/SKILL.md`；执行端提交前须重新 `git status` 核对归属，若台账混入他方 hunk 按 tasks.md T5.2 隔离，⛔ 不代提）

## 5. Out of Scope（明确不做）

- ❌ toGrid 路容器化 / 容器体系（ADR-0033）任何改动；`flights` 旧 id 兼容腿不动。
- ❌ 出池风格回池、新风格入池、`registeredStyleIds()` 真源改动。
- ❌ 96/45 参数矩阵搬迁（K-051）；framediff 输出路径/跑法变更。
- ❌ ui-golden 金样重抓（零漂移预期，13/13 实证即可）。
- ❌ LV-04 定案批（WXG-T-1180 后续）任何内容；并发会话台账 hunk 代提交。
- ❌ 1181 包其余判词/登记的改写（只加交叉引用）。

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径 —— 空容器对消失、真飞行容器保留
- **WHEN** 纯 tray→board 飞行帧（`fx.pushTrayToBoard`，`flightCount>0`、零 board→tray）
- **THEN** 命令流零 `flightsTray` container/containerEnd（新回归例）；生产每帧 −2 条命令。
- **AND WHEN** board→tray 在途（`progress<1`）
- **THEN** `flightsTray` 容器对存在且整体在托盘容器之后（flight-fx M3 / S7 既有判据不改一字仍绿）。

### Scenario: 边界 / 空状态
- **WHEN** 珠全落座（board→tray 全 `progress=1`，`flightCount>0`）
- **THEN** 零 `flightsTray` 容器（ux03 前哨断言翻转后绿）；container/containerEnd 计数仍相等（0=0）。
- **AND WHEN** `flightCount=0` 静态帧 / `reduceMotion`
- **THEN** 早退口径不变，零容器命令（S7 既有腿绿）；封箱两帧与 ui-golden 逐字节零漂移。

### Scenario: 异常 / 变异自证（K-060，跑完还原）
- **M1** 还原无条件 `beginContainer` ⇒ 新回归例 + ux03 前哨**必红**（≥2 例）。
- **M2** 预扫去掉 `progress<1` 条件 ⇒ ux03 前哨**必红**（全落座帧误开容器）。
- **M3** framediff 护栏改回「臂间必互异」⇒ 工具跑**必红**（同构池下无互异对象）。
- **M4** 夹具 flow 手改任一行 ⇒ 新守卫 `seal-fixture-consistency` **必红**（刷新前跑一次 = 红基线实证 P3，刷新后转绿）。

### Scenario: framediff 重定后正常跑
- **WHEN** 仓根跑 `node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/bead-style-framediff.ts`
- **THEN** 四臂 `game.beadStyle` 逐臂断言过；frame78 total/sha 全等、frame0 sha 全等、逐 kind 闭合全 holds；产出 `temp/wxg-t-211-s5/framediff.json`。

### Scenario: 第二十九次复评 + flow 刷新
- **WHEN** 干净锚 worktree 跑官方复取器两遍（`WXG211_CAPTURE=s3 WXG211_DUMP_FLOW=1`）
- **THEN** §3.3 期望读数逐字不变、两遍 sha 相同；替换后夹具 `sha256(flow)===febe50e7…` 成立；`bead-style-seal` 12/12 绿；provenance/补20 登记落盘。