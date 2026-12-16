# spec — 90 关豆面重新生图批次（WXG-T-1325）

> 交接包（`wxgame-handoff-exec` 执行端专用）。规划端：Trae（WXG-T-1324 收尾会话，2026-12-16）。
> 用户令：C1 桶 25 关本地精修已完成（见 WXG-T-1324）；**剩余 90 关需重新生图，在别的 IDE 处理**。

## §1 背景与范围

- 台账 `games/beads/design/levels/review/face-review.json`：confirmed 92 / refined 25（待用户复核）/ **issue 90**。
- 90 关 = 分诊清单 `games/beads/design/levels/review/issue-triage.md` 的 B/C2/D/E 四桶：

| 桶 | 数量 | 处置 | 章节分布 |
|---|---|---|---|
| B 盘太小需放大 | 13 | 同题材换大盘重画 | mandala×4、A01×2、A09/A10/A12×3、A18/A19×2 |
| C2 整体不像需重画 | 62 | 同题材重画（可提 base） | A01–A22 共 20 章，见 §5 分批表 |
| D 用户明言重做 | 4 | 同题材重做（L00179 要求中间图案更复杂） | A10/A13/A19/A22 |
| E 用户明言换物品 | 11 | **先过 §4 题材拍板门**，再按新题材生图 | A03/A05/A10×2/A11/A15/A16/A17×2/A20/A22 |

- ⛔ 不动 confirmed 92 关与 refined 25 关（后者复核若打回，走本包 `tasks.md` 文末 Review Fix Queue 追加）。

## §2 生图管线（逐关，正本 = skill `wxgame-bead-level-gen`）

1. **选材/提示词**：按台账 note + 章节风格写生图提示词（E 桶用 §4 拍板后的新物品名）。
2. **生图**（双管线二选一，优先 Token Plan；Figma 矢量通路已验证：`.env.local` `FIGMA_API_KEY`，`/v1/me` 200）：出珠面图 → 转 **128×128 珠面** → 量化出豆。
3. **去碎点精修**：修到 `pattern` 满足 §3 全部硬约束。
4. **写回** `games/beads/design/levels/singles/<uid>.json`：`pattern` 新盘 + `misplaced` 用甲档初盘链重建（参考 WXG-T-1324 工具 `/tmp/beads-refine/apply.mjs`，⛔ 勿用 `buildCellInitial`/`solvedToRowstrings` 直连——非连续色会错位重映射；正解 = `derangeCell(flat)` 按原字符集编码）+ `swaps: []` 保持。**K-222 守恒自检必过**（pattern ↔ misplaced 每色珠数一致，否则关卡不可解）。
5. **判读**：`import("tools/scripts/lib/pattern-legibility.mjs")` `analyze`+`judge` 须 **fails=[]**（T1≥9 / T2≤2 / T3≤0.01 / T4≤1 / T5≥25 / T6 parts=1 / T7 shortSide：C≥7⇒16）。⛔ 调门限凑绿（K-012）。
6. **重定价**（⛔ 用旧 SOP 的 ts-js-resolve 命令，已过期报错）：
   ```bash
   node --experimental-transform-types --import=./games/beads/design/forensics/g3/g3-hooks.mjs \
     tools/scripts/beads-bot.ts games/beads/design/levels/singles/<uid>.json --patch
   ```
7. **台账**：该关 `issue → refined`，note 保留原文追加 `【生图 2026-12-XX】<一句话>`。

## §3 单关硬约束契约（每关写回前逐条核）

### §3.1 盘与色
- `rows === cols === base`（换盘后同步改 `rows`/`cols` 字段）；base ∈ **[10, 64]**（门禁⑩）。
- 字符 ∈ `.x1-9A-Z`；色数 C ∈ **[4, 16]**（legacy 4 关白名单除外）。
- 档位只由 C 决定：C≤5→tier0，6–8→tier1，9–12→tier2，13+→tier3。
- **N ∈ tier 区间**（真源 `games/beads/src/config/tuning/gameplay.ts` `TIER_N_MIN/MAX`）：
  tier0 [120,500] / tier1 [220,550] / tier2 [260,720] / tier3 [600,1300]。
  ⇒ 生图量化后色数落入哪档，珠数就必须设计进哪档（WXG-T-1324 判例：L00167 放大弓部到 224 才过⑩）。

### §3.2 门禁联动（levels:check 会拦）
- **⑥ G6**：同类关 DI 严格递增——改后与同章同类关撞车时微调图案（±几颗）错开。
- **⑫**：章内相邻关 **t2 跃迁 ≤2×（普通）/ ≤2.5×（BOSS）**——改前后对比同章邻关 t2（判例：L00203 缩珠 430→284 使 t2 135→104 才过闸）。
- 章内 `chapters/*.json` 若 dims 变化由 `levels:sync` 同步，⛔ 手改。

### §3.3 金样联动（mandala 前 9 关内 5 关触发：L00002/4/6/7/8，⚠️ 高危）
这 5 关在 **A00 前 9 关金样区**（L00002/6/7/8 属 B 桶、L00004 属 C2 桶）：改盘后必须
1. 重录 `difficulty.test.ts` EXPECT_DI + 主序；
2. 重跑 `node --experimental-transform-types --import=./games/beads/design/forensics/g3/g3-hooks.mjs tools/scripts/beads-powerup-account.mjs --levels=18 --caps=12,24,48 --trials=2000`，取 ACCOUNT_JSON rows 的 dwMean/dmMean 更新 `powerups-account.test.ts` DW_12/DW_CAP/DM_12（level = manifest 序）；
3. 重抓 ui-golden 官采：`WXG298_SOURCE_REV=$(git rev-parse --short HEAD) node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/ui-golden-capture.ts`；
4. `docs/architecture/ui-architecture-beads.md` §12 登记行（含「判据复核」，金样漂移必须写）。
其余 86 关不在金样区，预计零联动；若 verify 红再按 WXG-T-1324 批2/批3 方式处理。

### §3.4 B 桶放大基线（建议值，执行端可按判读微调）
| 关 | 现盘 | 建议新盘 |
|---|---|---|
| L00002/L00006/L00007/L00008 | 13x10 / 11x14 / 8x14 / 12x11（N 60–112） | 22x22（N 进 tier 区间；mandala 九宫格构图对齐） |
| L00013 / L00015 / L00096 / L00111 / L00112 | 20–22 方盘 | 26x26 |
| L00090 / L00178 | 26 / 30 方盘 | 30 / 34 方盘 |
| L00117 / L00170 | 32 / 38 方盘 | 36 / 42 方盘（注意 tier2/3 N 上限） |

## §4 E 桶题材推荐表（**已拍板锁定 2026-12-16**）

| 关 | 章（风格） | 现物品 | 拍板新物品 |
|---|---|---|---|
| L00031 | A03 深海湾 | 海马 | **海星** |
| L00052 | A05 虫虫园 | 蚂蚁 | **瓢虫** |
| L00095 | A10 节庆宴 | 红包 | **鞭炮串** |
| L00098 | A10 节庆宴 | 彩蛋 | **粽子** |
| L00104 | A11 乐之声 | 木琴 | **小号** |
| L00141 | A15 幻兽国 | 魔法杖 | **魔法药水瓶** |
| L00151 | A16 农庄乐 | 牛奶罐 | **洒水壶** |
| L00156 | A17 游乐场 | 皮球 | **棉花糖** |
| L00163 | A17 游乐场 | 碰碰车 | **陀螺** |
| L00187 | A20 晶石集 | 宝石 | **皇冠** |
| L00207 | A22 主食料理 | 寿司 | **面条碗** |

## §5 分批表（每批 ≤10 关；批尾必跑 §6 门禁）

| 批 | 内容 | 关 |
|---|---|---|
| R0 | E 桶题材拍板门（用户） | 11 关物品名锁定 |
| R1 | mandala 5 关（⚠️ 金样联动 §3.3：B4 + C2 的 L00004） | L00002/4/6/7/8 |
| R2 | B 桶其余 | L00013/15/90/96/111/112/117/170/178 |
| R3–R9 | C2 桶按章余 61：A01+A02+A03(7) / A04+A05+A06(10) / A07+A08(7) / A09+A10(6) / A11+A12+A13(6) / A14+A15+A16(8) / A17+A18+A19+A20(12) / A21+A22(5)（共 61，可按节奏合并） | 见 issue-triage.md |
| R10 | D 桶 | L00093/124/179/201 |
| R11 | E 桶（R0 后） | 11 关 |
| R12 | 收尾：重生成审阅页 + 台账 + 全量门禁 + push | — |

## §6 批尾与收尾门禁（每批一次）

```bash
pnpm run levels:sync && pnpm run levels:check   # 生成产物 + 十二道闸
pnpm run framework:sync
pnpm run verify                                  # 27 项须全 PASS
node tools/scripts/level-face-review.mjs         # 收尾批重生成审阅页
```

## §7 提交纪律（每批 commit+push）

- `git commit --only <§3/§8 白名单路径>`——工作树存在并发脏文件（`games/beads/package.json`、`games/beads/cocos/settings/v2/packages/information.json` 等）⛔ 勿混入。
- commitlint：`<type>(<scope>)` scope ∈ 枚举（无 `tasks`，台账件用 `docs(beads)`）；header ≤100、body 行 ≤100、全文含 `WXG-T-1325`。
- 改 `.md` 后 pre-commit 自动重建 ctx 索引；push 后 `git ls-remote origin develop` 取证。

## §8 文件白名单（执行端可写范围）

- `games/beads/design/levels/singles/<90 关 uid>.json`
- `games/beads/design/levels/review/face-review.json`、`issue-triage.md`（状态回写）
- `games/beads/src/config/levels-data.ts`、`games/beads/cocos/assets/scripts/game/config/levels-data.ts`（仅 levels:sync 产物）
- `games/beads/design/levels/chapters/*.json`（仅 levels:sync 产物）
- R1 批额外：`games/beads/tests/difficulty.test.ts`、`powerups-account.test.ts`、ui-golden 夹具、`docs/architecture/ui-architecture-beads.md` §12
- 批间联动（必要联动件，仅许重锚硬编码计数/主序，⛔ 放宽断言）：`games/beads/tests/level-flow-quality.test.ts`（T0/T1 关数随重出改档漂移时同步重锚，先例：T-Fix-04 `expectN.L00042`、R8 `133→134`、R9 `134→135`）、`games/beads/tests/powerup-price-and-calm-mode.test.ts`（L00206 重出后 `time` 读数重锚，断言须用字面值）
- 生图中间产物：`temp/` 或 `games/beads/design/forensics/regen/<uid>/`（留档），Token 用量记 `production/qa/token-plan-usage-ledger.md`
- 台账：`production/TASKS.md`、`production/TASKS-DETAIL.md`（WXG-T-1325 状态）

## §9 验收证据（每批回报必附）

1. 每关 legibility `fails=[]` 输出行 + N/C/tier/base 读数；
2. 每关 beads-bot JSON 摘要行（id/tier/N/DI/t2/cleared）；
3. `verify` 27 项汇总表；
4. 台账状态分布（收尾批：issue 应 → 0，refined → 115，待用户复核）；
5. 工具调用清单（`wxgame-handoff-exec` 格式）。
