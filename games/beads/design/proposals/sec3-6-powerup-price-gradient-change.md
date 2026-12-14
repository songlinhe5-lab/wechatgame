# §3.6 变更单：道具恢复价格梯度（熨贴片 150 / 抖豆筛 80 / 扫豆刷 60）

| 项 | 值 |
|---|---|
| 文档性质 | **§3 冻结常量变更单（已拍板 · 已采纳落码）**。**状态（2026-12-14）：已随 `systems-index §3 v2.23`（`WXG-T-1270`）采纳落码**——`tuning/gameplay.ts` 三原子 + `POWERUP_BUY_PRICES` 查表、镜像与单测同批（见下方 §5 动作序收尾）。本批（WXG-T-1228 数值轨）完成 207 关 bot 核验与变更单落盘，⛔ 不含并发脏树内的 `src/` 施工，落码时按 §5 动作序一次过 `systems-index §3.6` + `tuning/gameplay.ts` + 镜像 + 单测 + 金样 |
| 日期 | 2026-12-10 |
| 任务号 | **WXG-T-1228**（`TODO-P1-S1`，上游规划 `WXG-T-1223`） |
| 拍板依据 | 用户 2026-12-10 拍板 **D-3 选甲**：熨贴片 **150** / 抖豆筛 **80** / 扫豆刷 **60** |
| 证据真源 | [phase1-p0-bot-sim-20261210.md](../../../production/qa/beads/phase1-p0-bot-sim-20261210.md) §1（全库 207 关 + 23 章 + 最薄 12 关 × 2000 seed 尾部核验） |
| 数值真源 | `games/beads/design/gdd/systems-index.md §3.6`（现役 v1.95：`POWERUP_BUY_PRICE = 100`）；机制正本 `games/beads/design/gdd/powerups-v2.md §5.3` |

---

## §1 变更内容

| 常量 | 旧值（§3.6 v1.95 现役） | 新值（§3.6 变更目标） | 说明 |
|---|---|---|---|
| `POWERUP_BUY_PRICES` | —（原三件共用单常量 `POWERUP_BUY_PRICE = 100`） | **`{ windowRestore: 150, randomRestore: 80, trayRestore: 60 }`** | 按道具归位量与战术位恢复三档价差；`powerupBuyPrice(type)` 签名不变（唯一取价点，logic/view 同源读） |
| ~~`POWERUP_BUY_PRICE`~~ | ~~100~~ | **按 K-053 划线留档退役**（工程批移除单值，或退化为迁移期兼容别名并在同批清零单测引用） | ⛔ 不保留两套并行的价格真源（防双源漂移） |
| 保持不变的 §3.6 冻结项 | `POWERUP_TYPES` / `SIDE = 6` / `RANDOM_RESTORE_COUNT = 12` / `POWERUP_FREE_USES = 1`（账号级永久每型 1 次）/ 不设购买次数上限 | **全部一字不动** | 本变更单**只改购买单价**，不动机制、不动免费额度语义、不复活购买上限 |

---

## §2 变更动因与 207 关复跑证据

### 2.1 为什么改（解决 v1.95 同价 100 导致的退化策略）

`powerups-v2.md §5.3-g` 已登记：三件统一 100 豆后，熨贴片在单次归位量、每颗豆价、清零总成本三维度**严格支配**另两件，理性玩家只会买熨贴片，抖豆筛与扫豆刷沦为摆设；且 100 豆门槛 = 2.19 天签到，压低轻/中度用户的策略试错意愿。

### 2.2 全库 207 关复跑摘要（详见 `phase1-p0-bot-sim-20261210.md` §1）

| 维 | 现役（100 / 100 / 100） | 新梯度（150 / 80 / 60） | 变化 |
|---|---:|---:|---|
| 熨贴片每颗豆价（全池清零均 / 首次） | 3.82 / 2.73 | **5.74 / 4.09** | 抬升至大面积高阶突围位 |
| 抖豆筛每颗豆价（全池清零均 / 首次） | 7.36 / 7.61 | **5.89 / 6.09** | 与熨贴片拉平（比值 **1.03×**） |
| 扫豆刷每颗豆价（`ΔW=9.17` 口径） | 10.90 | **6.54** | 首购门槛降至 1.31 天签到，成为托盘告急/满槽首选 |
| **三件豆/颗最大/最小比** | **`2.85×`** | **`1.14×`** | 满足验收标准 `≤ 2×`，消除严格支配 |
| **「不赚豆」逐关核验（207 关）** | 0 违例 | **0 违例** | 普通最薄关：熨贴片 300 豆（**3.33×** 首通 90）、抖豆筛 2000-seed 尾部最坏 320 豆（**3.56×** 首通 90） |
| **章级普通池（23 章 × 8 关 = 720 豆）** | 0 违例 | **0 违例** | 最低 Arc 1：熨贴片 4,050 豆（5.63×）、抖豆筛 3,680 豆（5.11×） |
| **BOSS 关（23 关，首通 180 豆）** | 0 违例 | **0 违例** | 最薄 L9：熨贴片 2,100 豆（11.67×）、抖豆筛 2,640 豆（14.67×） |

> **与早期 60 / 30 史证的差异**：`powerups-v2 §5.3-c` 时代只有 10 关且 `pA > 45 / pB ≥ 30` 是紧下界；新梯度 `150 / 80 / 60` 处于严格不赚豆下界的 **2.7×–3.3×** 安全垫内，同时把三件单颗性价比压缩进 `1.14×` 窄带。

---

## §3 与历史裁定的关系（K-053 留痕）

| 历史裁定 | 本单处置 |
|---|---|
| v1.95（2026-10-26 六次裁定 B）：三件统一 100 豆 | **取代并划线留档**（由 2026-12-10 D-3 拍板恢复梯度 150 / 80 / 60）；「不赚豆」核心约束与「价格是唯一门槛」继续严格成立 |
| v1.95 免费额度（账号级永久每型 1 次）与取消购买上限 | **原样保留**，零改动 |
| `powerups-v2.md §5.3-g-c`「严格支配代价登记」 | 随本单落码后由「严格支配」更新为「三件 1.14× 窄带战术分工」 |

---

## §4 下游施工影响清单（工程批白名单参考）

| 落点 | 改动说明 |
|---|---|
| `games/beads/design/gdd/systems-index.md` §3.6 + `systems-index-changelog.md` | `POWERUP_BUY_PRICE` 划线留档，新增 `POWERUP_BUY_PRICES` 冻结行并登记新版本号 |
| `games/beads/design/gdd/powerups-v2.md` §5.3 | 追加 §5.3-h 引用本变更单与 207 关复跑结论（§5.3-g 历史读数按 K-053 留档不删） |
| `games/beads/src/config/tuning/gameplay.ts`（+ `tuning.ts` barrel + Cocos 镜像） | 新增 `POWERUP_BUY_PRICES = Object.freeze({ windowRestore: 150, randomRestore: 80, trayRestore: 60 })`；`powerupBuyPrice(type)` 改为查表返回；确认 `beads-shell.ts` / `snapshot-projection.ts` / `play-page.ts` 均已走 `powerupBuyPrice(type)`（零额外调用点修改） |
| `games/beads/src/config/copy-tokens.ts` | 注释里的旧价 `20/30/45` 顺手订正为 `150/80/60` |
| `tools/scripts/check-frozen-values.mjs` | 核对是否收录 `POWERUP_BUY_PRICES` 入 A 面机械对账（避免三方再次漂移） |
| `games/beads/tests/powerups.test.ts`、`powerup-buy-confirm.test.ts` | 断言从统一 `100` 更新为三型分别 `150 / 80 / 60`，补齐三型扣豆金额与余额不足边界用例 |
| 金样本（`ui-golden`） | `play` / `buyConfirm` 道具卡价格角标（若免费用尽态显示价格）检查是否受影响；免费态显示「免费」则零漂移，若发生漂移按 §12 在干净 worktree 重抓登记 |

---

## §5 工程落码动作序（待干净工作树执行）

1. 先改文档：`systems-index.md §3.6` + `changelog` + `powerups-v2.md §5.3-h`（遵循 AGENTS.md §4 文档先于代码）；
2. 改 `tuning/gameplay.ts` 与测试，跑 `pnpm run framework:sync` 同步 Cocos 镜像；
3. 跑全量门禁：`pnpm run typecheck`、`pnpm run check:frozen-values`、`pnpm run check:arch`、`pnpm --filter @wxgame/beads test`、`pnpm run ui-golden`（核对是否需要重抓）与 `pnpm run verify`；
4. 落码验收通过后，将本变更单状态改为「已采纳（v2.xx）」并回填 `WXG-T-1228` 完成状态。
