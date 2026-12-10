# §3.11 变更单：普通关清色奖秒（单色匠心 `clamp(round(T₁×0.03), 2, 6)`）

| 项 | 值 |
|---|---|
| 文档性质 | **§3 冻结常量变更单（已拍板 · 工程批同单原子落码）**。本单（WXG-T-1229 数值轨 + 工程批）按 §5 动作序一次过 `systems-index §3.11` + `tuning/gameplay.ts` + `beads-game.ts` + 镜像 + 单测 + 门禁 |
| 日期 | 2026-12-10 |
| 任务号 | **WXG-T-1229**（`TODO-P1-S2`，上游规划 `WXG-T-1223`，Bot 验证 `WXG-T-1242`） |
| 拍板依据 | 用户 2026-12-10 拍板 **D-4 / D-6**：启用普通关清色奖秒，**只加倒计时、不动判星** |
| 证据真源 | [phase1-p0-bot-sim-20261210.md](../../../production/qa/beads/phase1-p0-bot-sim-20261210.md) §2（全库 207 关普通池 184 关 S2 仿真，含超时挽救敏感性与星级分布对照） |
| 数值真源 | `games/beads/design/gdd/systems-index.md §3.11`（现役 v2.21：`BOSS_COLOR_CLEAR_BONUS_SEC = 8 s` Boss 专用 + 新冻 `COLOR_CLEAR_BONUS_*` 三常量） |

---

## §1 变更内容

| 常量 | 旧值（§3.11 v2.20 现役） | 新值（§3.11 v2.21） | 说明 |
|---|---|---|---|
| `BOSS_COLOR_CLEAR_BONUS_SEC` | 8 s（语义 = 清色奖秒，Boss/普通关共用入口） | **8 s，语义收窄为 Boss 专用恒值**（值不变） | 普通关改走公式腿；Boss 现役「隐性 −8s 判星效应」维持不动、未代改（非本单拍板范围） |
| `COLOR_CLEAR_BONUS_T1_RATIO` | —（新增） | **0.03** | 奖秒占 1★ 档时钟（T₁）比例；T₁ = `tierSecondsFor(level.time, 1, starTierK)`，与本局档无关 |
| `COLOR_CLEAR_BONUS_SEC_MIN` | —（新增） | **2 s** | 短关保底（下限） |
| `COLOR_CLEAR_BONUS_SEC_MAX` | —（新增） | **6 s** | 长关封顶（上限） |
| 保持不变的 §3.11 冻结项 | 激励位 5 位族 / `CLEAR_DOUBLE_AD_DAILY_LIMIT` / `MATERIAL_TRIAL_AD_DAILY_LIMIT` / `INTERSTITIAL_*` 频控三闸 / `REVIVE_BONUS_SEC = 180` | **全部一字不动** | 本变更单只新增普通关清色奖秒公式腿 + 收窄 Boss 常量语义，不动 IAA 频控与续时奖秒 |

**触发口径（全部冻结于本单）**：

- 仅 `mode === 'normal'`（冲刺 / 禅意 / 每日零奖秒；冲刺 setup 随 `_colorBonusMask` 一并清零）；
- 每色至多一次（`_colorBonusMask` 位标记，单调性，重复集齐同色不再触发）；
- 上限钳至本关初始总时长（满钟时 bonus 被 cap 吸收，行为不变）；
- **只加倒计时、不动判星**（D-4）：`GameTimer.addTime(sec, cap)` 语义不变（加 remaining 不加 total）⇒ 判星腿以 `_normalColorBonusSec` 累计加秒补偿，结算 `_clearElapsed` 加该值、`computeClearStars` 第 2 参改 `timer.total + _normalColorBonusSec`，与「无奖秒局」数学恒等。**补偿额 = 实际到账**（发放前后 remaining 实际增量）：票面额被本关初始总时长 cap 吸收的部分本就没有延长本局，若照票面补偿会虚增 elapsed 破坏恒等（金样 clear 帧「用时N秒」已实测抓到该漂移并据实修正口径）。

---

## §2 变更动因与 207 关复跑证据

### 2.1 为什么改（单色匠心的正向激励缺口）

现役清色奖秒仅 Boss 关生效：普通关玩家逐色清完没有即时正向反馈，「单色匠心」玩法鼓励（规划逐色清完）缺一条可感知的奖励腿。D-4 口径明确为纯倒计时激励——不动判星 ⇒ 不改变星级经济，零存档字段、零 IAA 频控联动。

### 2.2 全库 207 关复跑摘要（详见 `phase1-p0-bot-sim-20261210.md` §2）

| 维 | 读数 |
|---|---|
| 普通关有效清色累计奖秒（184 关，30s / 66s，p95 = 54 s） | 中位 **30 s**，占 T₁ **12.8%**（max 18.4%），与现役 Boss 占比 12.2% 对齐 |
| 峰值 | L00095 红包（7 有效色 × 6s = 42s / 228s） |
| 超时挽救敏感性 | 超时 5% 边缘局挽救 **100%**；超时 10% 挽救 **75.5%** |
| 星级分布（v1.78 按实际用时判星） | **0 漂移**（elapsed/total 同步补偿 ⇒ 判星与无奖秒局恒等） |
| 与 S5 叠加（从容一局，`TODO-P1-S5` 另案） | `1.25× T₁` 重度卡关 207/207 可挽救 |

---

## §3 与历史裁定的关系

| 历史裁定 | 本单处置 |
|---|---|
| 现役 §3.11 `BOSS_COLOR_CLEAR_BONUS_SEC = 8 s`（Boss 关清色奖秒） | 值不变，语义收窄为 **Boss 专用恒值**；普通关不再走 8s 恒值改走公式腿 |
| v1.78 按实际用时判星 | 严格保持：加秒同步进判星 total 与 elapsed 补偿，星级分布 0 漂移（Bot 验算 PASS） |
| D-6（Bot 验算先行） | 由 WXG-T-1242 完成（207 关 PASS），本单为工程落码批 |

---

## §4 下游施工影响清单（工程批白名单）

| 落点 | 改动说明 |
|---|---|
| `games/beads/design/gdd/systems-index.md` §3.11 + `systems-index-changelog.md` | `BOSS_COLOR_CLEAR_BONUS_SEC` 行加 v2.21 收窄注；新增 `COLOR_CLEAR_BONUS_*` 三冻结行；版本行 v2.21 |
| `games/beads/src/config/tuning/gameplay.ts`（+ Cocos 镜像） | 新增三常量 + 纯函数 `colorClearBonusFor(t1Sec)`（非法入参回落下限 2） |
| `games/beads/src/game/beads-game.ts` | `_maybeColorCue` gate 改 `mode==='normal'` 全关化（秒数 = boss ? 8 : 公式值）；新字段 `_normalColorBonusSec`（normal setup 与 `_setupSprintRun` 随 `_colorBonusMask` 清零）；normal 结算腿 elapsed/total 双补偿；daily 腿与 Boss 腿零改动 |
| `games/beads/tests/color-clear-bonus.test.ts`（新增） | 4 例：公式边界 / 普通关 id91 双色触发与钳 cap / 冲刺零奖秒 / early-late 清色顺序两局判星恒等 + Boss 恒 8 回归锚 |
| 金样本（`ui-golden`） | 预期零漂移（`timer:bonus` 无视图订阅，奖秒不产生视觉节点变化） |

---

## §5 工程落码动作序

1. 先改文档：`systems-index.md §3.11` + `changelog v2.21 行` + 本变更单（遵循 AGENTS.md §4 文档先于代码）；
2. 改 `tuning/gameplay.ts` 与 `beads-game.ts` 与测试，跑 `pnpm run framework:sync` 同步 Cocos 镜像；
3. 跑全量门禁：`pnpm run typecheck` / `check:arch` / `check:es5spread` / `check:frozen-values`（A 面对账三新常量）/ `cocos:check` / `selftest:fast` + beads 全量 vitest + ui-golden 读数；
4. 落码验收通过后回填台账（`production/BACKLOG.md` / `TASKS.md` / `TASKS-DETAIL.md` + plan §TODO-P1-S2 行）并 commit + push。
