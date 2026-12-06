# TODO-LV-04 · 全池倒计时二次校准真机样本采集规程（WXG-T-1180）

> 状态：**采集通道已落地（T1），真机实测 BLOCKED**（见 §0）。本文件只落**测法、样本门槛与空白回填表**；
> ⛔ 任何格子严禁在实测前预填数字（K-036 未执行≠通过 / K-051 纸面推论须实测）。
> 判定阈值与回调面沿用 `games/beads/design/levels/levels-spec.md` §5.0.1（单关 25% / 全池均值 15%），
> 本规程不自建第二套阈值；候选顶 600/1200 与定案条件见 `games/beads/design/proposals/sec3-5-level-time-cap-draft.md`。
> 台账真源 = `production/qa/beads/timing-samples.jsonl`（每行一条样本，本批已迁入内部留档读数 45 条）。

## 0. 当前状态与解除条件

| 项 | 状态 | 说明 |
|---|---|---|
| 采集通道（`level:cleared/failed` 五字段 + `TimingSampleRing` + `__lv04` 抄录柄 + analytics 透传） | ✅ 已落地 | 确定性单测 `games/beads/tests/timing-sample-probe.test.ts` 全绿 |
| 样本台账迁入（A01 九关 + 2026-12-02 四档 36 条） | ✅ 已落 `timing-samples.jsonl` | 全部 `source:'internal'`；真源注记 = levels-spec §5.0.1 |
| 真机外部玩家首通样本 | **BLOCKED** | 无项目 AppID / 开发成员权限 ⇒ 预览二维码不可出；且无 iOS / Android 真机在手 |
| 解除条件 | — | ① AppID + 开发成员权限就位；② iOS + Android 各 ≥1 台；③ `pnpm run build:cocos` 后微信开发者工具**预览**扫码进真机调试模式 |
| 上线后被动通道 | **BLOCKED（登记项）** | `wx.reportEvent` 需微信公众平台**后台注册自定义事件**（事件 ID `level:cleared` / `level:failed` + 参数键）；本批 ⛔ 不建后端，注册后 T1 透传字段自动进事件分析 |

## 1. 前置（每台设备各自走一遍）

1. **构建**：`pnpm run build:cocos`（release 基线档，判例 K-111；`debugAllowed=true` 档才有 `__lv04`）；微信开发者工具**预览**生成二维码，真机扫码。
2. **进调试态**：真机右上角「…」→ 开发调试（vConsole）。
3. **挂柄确认**：vConsole Console 执行 `typeof __lv04` ⇒ 必须返回 `"object"`。返回 `"undefined"` = 该包 `debugAllowed=false`，**停测**，检查构建档位。
4. **清环**：每人开工前先 `__lv04.clear()`，保证抄录段 = 本次会话（环仅 64 槽，满则覆盖最旧）。
5. **玩家标识**：抄录时在台账行填 `player`（匿名编号即可，如 `p1-ios-a`）与 `device`（机型）；同一玩家 ⛔ 跨设备混计。

### 1.1 抄录方法（无需日志通道）

每过一关（或失败一次），该样本已自动入环。一组关卡打完后，Console 执行：

```text
__lv04.rows()
```

返回值即 JSONL（每行一条 `{uid,outcome,elapsedMs,taps,actions,timeTotal,firstClear,ts}`，旧→新），
**逐行原样抄回** `timing-samples.jsonl` 并补 `player/source/tier/trayCap/device/ts/task` 注记字段
（`tActS = round(elapsedMs / 1000)`；`source:'device'`）。抄完 `__lv04.clear()` 再进下一段，⛔ 攒满 64 槽才抄（覆盖即丢样）。

## 2. 采集脚本（每设备 × 每玩家）

> 目标 = 给 §3 门槛凑**有效首通样本**：`outcome:'cleared'` 且 `firstClear:true` 的行才计入 n；
> 失败行（`'failed'`）是截尾样本，照抄入库但 ⛔ 不计 n（分析器只作超时压力旁证）。

1. **逐关首通**：从各难度档抽关打**首次通关**（未打过的新关；复刷行 `firstClear:false` 不入 n）。
2. **档位配额**（每档有效首通 n、跨 ≥3 名玩家，见 §3）：优先覆盖 `t_act` 分布两端——每档至少含
   最小盘与最大盘各 1 关；BOSS 档（`isBossLevelId` 真值 = 章末位）单独配额。
3. **不干预玩法**：正常想槽位、正常拖放；⛔ 不用道具加速腿刻意压时间（样本要代表真实玩家节奏）；
   用了道具就照打，`actions/taps` 如实入样。
4. **每设备静置**：连续 ≥6 关后休息 ≥60s（热降频防护，沿 baseline §6.2），⛔ 边充电边测。

## 3. 样本充分性判据（定案批消费，本批只采不算）

| 条件 | 允许的定案动作 | 出处 |
|---|---|---|
| 每难度档有效首通 **n ≥ 8 且跨 ≥3 名玩家** | 直取分档 `t_act ÷ pricing.taps` 均值改 `SEC_PER_TAP_BY_TIER`（须单调，否则回落统一缩放） | levels-spec §5.0.1-2/3；变更单草案 §3 |
| **n ∈ [3,8)**（某档） | 只允许**统一缩放**保四档相对形状（v1.1 判例，WXG-T-1075） | 同上 |
| **n < 3**（某档） | 仅逐关 `pricing.source='playtest'` 覆盖，⛔ 动该档斜率 | 同上 |
| 定案时 `capFeasibility` 越界数（普通 >600s / BOSS >1200s） | 必须 = 0，否则先重算越界关或上调候选顶 | 变更单草案 §2 |

## 4. 实测回填表（⛔ 预填 = 结论作废；全部 [待真机回填]）

### 4.1 设备与环境

| 字段 | iOS | Android |
|---|---|---|
| 机型 / 系统版本 | [待真机回填] | [待真机回填] |
| 微信版本 / 基础库 | [待真机回填] | [待真机回填] |
| 构建 commit | [待真机回填] | [待真机回填] |
| 玩家编号（匿名） | [待真机回填] | [待真机回填] |

### 4.2 档位样本计数（回填 = 从 `timing-samples.jsonl` 按 `source:'device'` 过滤统计）

| 档 | 有效首通 n（目标 ≥8） | 玩家数（目标 ≥3） | 判定（§3 哪一档动作） |
|---|---|---|---|
| T0 简单 | [待真机回填] | [待真机回填] | [待真机回填] |
| T1 中等 | [待真机回填] | [待真机回填] | [待真机回填] |
| T2 难 | [待真机回填] | [待真机回填] | [待真机回填] |
| T3 超难 | [待真机回填] | [待真机回填] | [待真机回填] |
| BOSS | [待真机回填] | [待真机回填] | [待真机回填] |

### 4.3 抄录段索引

| 段 | 设备 | 玩家 | 抄录时间戳 | 行数 | jsonl 追加区间 |
|---|---|---|---|---|---|
| 1 | [待真机回填] | [待真机回填] | [待真机回填] | [待真机回填] | [待真机回填] |

## 5. 收尾纪律

- 每批真机抄录**当日**回写 `timing-samples.jsonl`（追加行，⛔ 改史）+ §4 表；分析器重跑
  `node tools/scripts/calibrate-level-timing.mjs`（默认吃该 jsonl）出新基线报告，定案批只消费报告，⛔ 手算。
- `--apply` 全库重算属**定案批**动作，且必须带 `--samples-confirmed`（机械闸）；本批 checklist 禁跑。
- 任何「通道已就位所以校准完成」的写法都违反 K-036：**只有 §4.2 计数达标并过 §3 判据后，校准才算可定案**。
