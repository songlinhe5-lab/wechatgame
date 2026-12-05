# Spec · beads LV-03：选关难/超难角标 + 详情橱窗期望行 + 倒计时前半哑色

- **Feature**：beads-lv03-tier-badge-calm-timer
- **Task ID**：WXG-T-1179
- **Target**：`games/beads`（view + shell 投影 + tuning；零玩法逻辑改动）
- **Orchestration Mode**：轻量单域（UX/视图单域，不跨职责域）
- **Base Commit**：`0c874256`
- **Authoritative Sources**：
  - `games/beads/design/gdd/systems-index.md` §3（⛔ 本单零改动；`TIMER_URGENT_T=10` 现状见 `config/tuning/gameplay.ts:177`，非 §3 冻结项）
  - `games/beads/design/ux/level-detail-spec.md` §13（双标签现役；§13.5「选关格另批再议」= 本单）
  - `games/beads/design/ux/arc-level-select-spec.md`（选关版面正本）
  - `games/beads/design/ux/ux-spec.md` §HUD（倒计时胶囊信息分区与告急三通道，line 88/90）
  - `docs/architecture/ui-architecture-beads.md` §12（金样本登记纪律）
  - 教训：K-085（几何从布局真源取数）、K-167（漂移单变量归因）、K-248（重抓基线取批首父提交夹具）、K-245（快照别名假绿）、K-080（kb:sync 归因）
- **用户拍板（2026-12-05，AskUserQuestion 三问均选推荐）**：
  1. 选关角标 = **仅难/超难两档**挂文字角标（简单/中等零噪声）；
  2. 倒计时 = **前半哑色**（剩余 >50% 数字 `textDim`，后半恢复 `text`，≤10s 告急三通道不变）；
  3. 详情期望 = **橱窗说明行**「N 色 · M 豆」（图案底缘 805 与星行 858 之间净空）。
- **词汇订正**：计划 TODO-LV-03 原文「简单/标准/挑战/BOSS」为旧词汇；现役四档真源 = `DIFFICULTY_TIERS.LABELS = ['简单','中等','难','超难']`（`config/tuning/gameplay.ts:325-327`，色数口径 T-1136）。本单一切档名只读该表。

---

## 1. 背景与现状

- 详情双标签已落地（`meta-level-detail-page.ts:166-183`：难度左段 + 约 X 分钟右段）；缺**精确色数/总豆数期望**。
- 选关格三带 = 关名名牌（顶，动态宽 max w−8）/ 图案槽（中，142×99）/ 星带（底）⇒ 顶带无角标空位；角标落**图案槽右上角**（饰层 'hud' 段，恒在珠面 Graphics 之上，T-1030 层序）。
- 倒计时胶囊数字恒 `palette.text`（`play-page.ts:546`），仅 `snap.urgent`（≤`TIMER_URGENT_T`=10s）切 danger + 脉冲。
- 金样本 11 态含 `level-select` / `level-select-mid` / `play` / `pause` 等 ⇒ 本单**预期漂移**，须同批官方重抓 + §12 登记。

## 2. 设计决策（已拍板，不再议）

- 角标只挂 tier≥2（难/超难）；锁格不挂（未解锁不剧透难度）。
- 哑色只改**数字 fill**；时钟图标色、脉冲、胶囊几何、告急三通道、音频心跳全不动。
- 说明行只读 shell 投影的精确 c/n；⛔ 视图 import `difficultyOf` / 自查关表（L5，同 §13.3）。
- 三个新投影字段一律 **optional**（现网约 15 处测试字面量构造 `MetaViewData`，required 会批量假红）。

## 3. 接口、数据与数值契约

### 3.1 选关角标

| 件 | 契约 |
|---|---|
| `MetaViewData.wallTierBadges?: readonly (string \| undefined)[]` | 9 槽与 `wallSlots` 平行；shell 在 `beads-shell.ts:1590-1591` 重建墙序同处缓存重建（⛔ 每帧 `difficultyOf`）；tier≥2 ⇒ `DIFFICULTY_TIERS.LABELS[tier]`，否则 `undefined`；`1930-1932` 处按引用投影 |
| `LevelSelectCellViewModel.tierBadge: string \| undefined` | `createLevelSelectViewModel` 初始化 `undefined`；`updateLevelSelectViewModel` 逐帧 `c.tierBadge = data.wallTierBadges?.[slot]`（零分配） |
| 绘制腿 `drawLevelSelectCell`（meta-widgets.ts） | `if (!cell.locked && cell.tierBadge)`：rect + text 于图案槽右上角：`ix = x + a.imageLeft`、`iy = y + (h − a.imageTopDown − a.imageH)`（与 `drawLevelSelectCellArt` 同式）；badge 左缘 = `ix + a.imageW − bw`、底缘 = `iy + a.imageH`；`bw = Array.from(label).length × 14 + 12`、`bh = 24`、`r8`；fill `palette.text`、字 `palette.woodText`、`UI_FONT.badge`、center/middle |
| 几何真源 | `LEVEL_SELECT_GEO.cellArt.tierBadge = { h: 24, r: 8, padX: 6 }`（`config/tuning/level-select.ts`；字号读 `UI_FONT.badge`=14，⛔ 视图裸数字） |

### 3.2 倒计时前半哑色

| 件 | 契约 |
|---|---|
| `TIMER_CALM_FRAC = 0.5` | `config/tuning/gameplay.ts` 新增；注释标明「表现层常量，⛔ 不进 systems-index §3」（同 DI 系数判例） |
| `play-page.ts` 数字色 | `const calm = snap.timeTotal > 0 && snap.remaining > snap.timeTotal * TIMER_CALM_FRAC;`<br>`timerColor = snap.urgent ? palette.danger : (calm ? palette.textDim : palette.text)`；`iconColor` / 脉冲 / 几何逐字不变 |

### 3.3 详情橱窗说明行

| 件 | 契约 |
|---|---|
| `MetaViewData.detailColorCount?: number` / `detailBeadCount?: number` | shell 开详情处（`beads-shell.ts:1170-1173` 同段）复用 `difficultyOf(level)` 结果的 `.c` / `.n` 投影；缺省 ⇒ 不画 |
| 几何真源 | `LEVEL_DETAIL_GEO.caption = { yDown: 831 }`（`config/tuning/level-detail.ts`）；22px 字面 820..842，距图案底缘 805 净空 15、距星行顶 858 净空 16 |
| 绘制腿 `meta-level-detail-page.ts` | 两字段齐 ⇒ `builder.text` 中心 = 橱窗轴 377.5（相对牌偏移同 §12 口径）、y 由 `caption.yDown` 换算；文案模板 `` `${c} 色 · ${n} 豆` ``（同 `约 X 分钟` 内联模板判例）；`UI_FONT.cell` / `palette.plateTitleInk` / center/middle；⛔ 不读 `largeText`（同 §13 双标签判例） |

### 3.4 金样本重抓批

- 复取器：`games/beads/tests/ui-golden-capture.ts`（跑法见其头注：`WXG298_SOURCE_REV=$(git rev-parse --short HEAD) node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/ui-golden-capture.ts`）。
- ⛔ 只在**干净 worktree 锚点**（T1–T5 提交后 `git worktree add --detach`）复取（K-167/K-248）；连跑两遍 sha 自证。
- 登记：`docs/architecture/ui-architecture-beads.md` §12 加一行「+**…登记…（2026-12-05 …」**（`check:golden-reg` 正则守）；漂移归因写明两因（角标 / 哑色）与实测漂移态清单。
- 夹具：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 整份替换；⛔ 手改 sha/total/kinds。

## 4. 文件变更白名单（Hard Whitelist）

**允许新增**：
- `production/specs/beads-lv03-tier-badge-calm-timer/{spec,tasks,checklist}.md`（规划端已建）

**允许修改**：
- `games/beads/src/config/tuning/gameplay.ts`（仅新增 `TIMER_CALM_FRAC`）
- `games/beads/src/config/tuning/level-select.ts`（仅 `cellArt.tierBadge`）
- `games/beads/src/config/tuning/level-detail.ts`（仅 `GEO.caption`）
- `games/beads/src/view/meta-types.ts`（三个 optional 字段 + 注释）
- `games/beads/src/view/level-select-view-model.ts`（VM 字段 + 投影一行）
- `games/beads/src/view/meta-widgets.ts`（`drawLevelSelectCell` 角标腿）
- `games/beads/src/view/meta-level-detail-page.ts`（说明行腿）
- `games/beads/src/view/play-page.ts`（数字色三元）
- `games/beads/src/game/beads-shell.ts`（墙序缓存重建 + 详情投影）
- 测试守卫：`games/beads/tests/level-select-view-model.test.ts`、`arc-level-select-page.test.ts`、`arc-wall-locked.test.ts`、`meta-level-detail.test.ts`、`level-detail-showcase.test.ts`、`showcase-single.test.ts`、`play-page.test.ts`、`stars-total-hud.test.ts`
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅官方复取器整份重抓）
- `docs/architecture/ui-architecture-beads.md`（仅 §12 登记行）
- `games/beads/design/ux/ux-spec.md`（HUD 行 v1.62 注记 + 版本头）
- `games/beads/design/ux/level-detail-spec.md`（新增 §14 说明行）
- `games/beads/design/ux/arc-level-select-spec.md`（新增角标节）
- `production/TASKS.md`、`production/TASKS-DETAIL.md`（收尾回填）
- `knowledge/**`（仅经 `kb:sync` 收尾）
- **[执行期自补 · 用户 2026-12-05 批准扩单]** `games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json` + `games/beads/tests/bead-style-seal.test.ts`（仅复评登记注释，⛔ 零断言改动）：T5 哑色为纯 fill 改写 ⇒ 封箱两帧 total/kinds 零变仅 sha 动（同 `s3_frame_recheck_t1106c` 先例），须走 §K.5.1 复评通道重封 s3 基线（仿 WXG-T-1172 ① 镜像白名单追认判例）

**禁止触碰**：`.scene`/`.prefab`/`.meta`；`packages/framework/**`；`games/breakout/**`、`apps/beads-studio/**`；`systems-index.md` §3；`config/copy-tokens.ts`（档名走 LABELS 投影，⛔ 新文案令牌）；音频链（`audio-voices.ts`/`effects-dispatch.ts`）；`adapters/cocos/bindings.ts`；`ui-golden-scenes.ts` / `ui-golden.test.ts` / `ui-golden-capture.ts`（覆盖集与复取器零改）。

## 5. Out of Scope

- 简单/中等档角标、编号牌染色、选关格第二维文字（T-1135 裁定维持）。
- 倒计时进度条胶囊 / 藏数字方案（拍板否掉）。
- 副标题追加色数豆数（拍板否掉）。
- CVD 辅助调色板、ghostSymbol 任何复活（WXG-T-1178 已裁不采纳）。
- `TIMER_URGENT_T` / 星级档位 / 定价任何数值改动；§3 变更单。
- 走马灯 / 首页卡片难度信息。

## 6. 验收场景（WHEN / THEN）

1. **主路径·角标**：WHEN A06 墙序 P6（难）/P9（超难）已解锁 THEN 对应格图案槽右上角恰一枚角标（rect+text 各 1），文案 = LABELS[2]/[3]；P1（简单）格零角标命令。
2. **边界·锁格/缺投影**：WHEN 格 locked 或 `wallTierBadges` 缺省（旧测试字面量） THEN 零角标命令、零 throw；VM 九格预分配对象复用（⛔ 每帧 new）。
3. **主路径·哑色**：WHEN 开局 remaining=timeTotal THEN 数字 fill=`palette.textDim`、图标仍 `hintBlue`；WHEN remaining=40%×total THEN fill=`palette.text`；WHEN remaining≤10 THEN danger+脉冲逐字同现状。
4. **边界·零总时**：WHEN timeTotal=0 THEN 不 NaN、fill=`palette.text`（calm _guard 短路）。
5. **主路径·说明行**：WHEN 开详情且 c/n 齐 THEN 恰一条 center 文字于橱窗轴、yDown 831，文案「6 色 · 180 豆」式；WHEN 任一缺省 THEN 零说明行命令；largeText 档字号不变。
6. **几何净空**：说明行字面 820..842 与图案底缘 805 / 星行顶 858 净空 ≥15；角标 bh24 ≤ imageH99、bw(超难)=40 ≤ imageW142。
7. **金样本**：重抓后 `ui-golden.test.ts` 11 态全绿；§12 登记行在；`check:golden-reg` 绿；漂移态清单与两因归因写入登记。
8. **门禁**：typecheck / check:arch / check:es5spread / check:frozen-values / verify / check:links / check:tasks 全绿（⛔ SKIP 当 PASS）。