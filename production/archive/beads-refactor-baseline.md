# 《千面拼豆》架构重构 Phase 0 实证基线与拆单提案

> 任务：`WXG-T-1368` ｜ 规划正本：`2026-12-21-beads-architecture-refactor-plan.md` v2.0 ｜ Base Commit：`71aa7f9b94e33ad9fe9e3a12e78addc0e539e220`
> **归档（2026-12-24，用户令）**：规划正本 Wave F Batch 1–5 全闭合（宿主 `beads-game.ts` 2,926L→976L 退出拆分候选），本基线件随正本同批移入 `production/archive/`；余真机 `[R]` 腿已接账 Track 5 TODO-DEV-04。
> 扫描 HEAD：`11fc37c6587da8127e1a5d93e70e0dbfdeff55cb`（2026-12-22，并发会话将 HEAD 自 Base 推进至本提交）｜ 口径：`estimateTokens`（CJK≈1/字符、ASCII≈1/4）
> 数据来源：`tools/scripts/analyze-beads-arch.mjs --json`、`--code-map`、`bench-beads-phase0.mjs --json`、`pnpm run bench:beads:ux03 -- --json`、`rg` 只读检索；零业务源码改动。

## §1 基线元信息与双维体量全景

### 1.1 全集实测

| 范围 | 文件 | 行数 | 估算 tok | 均值 | 超线占比 |
|---|---:|---:|---:|---|---|
| `games/beads/src/**/*.ts` | 181 | 93,867 | 1,211,981 | 518.6 行 / 6,696 tok | `>500行` 37 件（20.4% 文件 / 68.8% tok / 71.6% 行）；`>1000行` 17 件（9.4% / 53.7% / 57%）；`>5000tok` 51 件 |
| `games/beads/tests/**` | 219 | 89,355 | 1,183,168 | — | `>1000行` 14 件（见 §1.3） |

其他：导出符号提取 181 文件；`>100行` 超长函数 61 个；零运行时环 `cycles=0`。源码中 fan-out 最高 `game/beads-game.ts` 61、`game/beads-shell.ts` 52、`snapshot-projection.ts` 27、`view/view-model.ts` 24、`view/play-page.ts` 20。

### 1.2 Top 25 双维棘轮表（Token Top25 ∪ 行数 Top25 去重 28 件）

> 建议棘轮上限 = 对存量非生成文件按 `ceil(当前×1.03)` 锁定行/tok 双维只减不增；生成数据载荷登记白名单豁免（R-7/R-8）。

| # | 文件 | 行数 | 估算 tok | 建议棘轮上限(行/tok) |
|---:|---|---:|---:|---|
| 1 | `config/levels-data.ts` | 19203 | 171374 | 冻结（生成豁免） |
| 2 | `game/beads-game.ts` | 7145 | 103571 | 7360/106679 |
| 3 | `view/play-page.ts` | 4569 | 69284 | 4707/71363 |
| 4 | `game/beads-shell.ts` | 4280 | 62365 | 4409/64236 |
| 5 | `game/beads-game/feedback-fx.ts` | 2352 | 29181 | 2423/30057 |
| 6 | `config/audioAssets.ts` | 51 | 26961 | 冻结（生成豁免） |
| 7 | `config/tuning/menu.ts` | 1290 | 23228 | 1329/23925 |
| 8 | `view/bead-render.ts` | 1470 | 23181 | 1515/23877 |
| 9 | `game/meta-state.ts` | 1919 | 22084 | 1977/22747 |
| 10 | `view/view-model.ts` | 1589 | 20804 | 1637/21429 |
| 11 | `config/tuning/motion.ts` | 1087 | 19762 | 1120/20355 |
| 12 | `config/tuning/gameplay.ts` | 1060 | 18136 | 1092/18681 |
| 13 | `game/state.ts` | 1314 | 16557 | 1354/17054 |
| 14 | `game/cloud-sync.ts` | 1545 | 16071 | 1592/16554 |
| 15 | `view/meta-layout.ts` | 1128 | 15046 | 1162/15498 |
| 16 | `view/skins-content.ts` | 1371 | 14684 | 1413/15125 |
| 17 | `config/tuning/board.ts` | 794 | 14488 | 818/14923 |
| 18 | `view/meta-menu.ts` | 832 | 12990 | 857/13380 |
| 19 | `game/beads-game/board-camera-controller.ts` | 1125 | 12790 | 1159/13174 |
| 20 | `view/scene-vfx.ts` | 1101 | 12568 | 1135/12946 |
| 21 | `view/palette.ts` | 784 | 12036 | 808/12398 |
| 22 | `game/save-schema.ts` | 891 | 12034 | 918/12396 |
| 23 | `game/beads-game/snapshot-projection.ts` | 733 | 11959 | 755/12318 |
| 24 | `view/menu-signage.ts` | 725 | 11847 | 747/12203 |
| 25 | `view/meta-types.ts` | 738 | 11443 | 761/11787 |
| 26 | `systems/powerups.ts` | 797 | 10132 | 821/10436 |
| 27 | `view/signin-content.ts` | 791 | 9325 | 815/9605 |
| 28 | `game/meta-save-schema.ts` | 774 | 10316 | 798/10626 |

### 1.3 Token 炸弹与 >1000 行巨型测试

| Token 炸弹 | 行 | tok | tok/行 | 命中规则 |
|---|---:|---:|---:|---|
| `config/levels-data.ts` | 19203 | 171374 | 8.9 | `generated&&tok>=50000` |
| `config/audioAssets.ts` | 51 | 26961 | 528.6 | `lines<=200&&tok>=8000`；`tok/line>=80` |
| `config/palettes-data.ts` | 130 | 10213 | 78.6 | `lines<=200&&tok>=8000` |

`>1000` 行测试 14 件：`vfx-theme-and-tray-skins` 1613L/20693tok、`bead-style-settings` 1556/23981、`v4-urgent-hint-vfx-ui` 1512/18115、`board-camera` 1465/19758、`positive-iaa` 1204/14195、`powerup-upgrade-and-flow-aura` 1183/12882、`stamps-and-daily-prep` 1177/12890、`bead-render` 1167/20855、`phase2-transition-polish-and-perf` 1128/12240、`iron-finale` 1084/14344、`cat-stamps-prep-ui` 1071/11667、`meta-menu-wall` 1045/16666、`flow-combo-score-and-tray-fix` 1041/12436、`bead-style-seal` 1036/22123（均为 `games/beads/tests/*.test.ts`）。

## §2 近 10 笔 WXG 提交工作集 Token 与共变簇审计

统计窗口：近 10 笔触及 `games/beads/src/` 的非 merge 提交（`--commits=10`）；`top3Share` = 最大 3 文件 tok 占该笔工作集比例。

| 提交 | 日期 | 主体（简） | 文件 | 总行 | 总 tok | Top3% |
|---|---|---|---:|---:|---:|---:|
| `71aa7f9b` | 12-22 | WXG-T-1366 网关 doc.erase + 单调性 | 2 | 5825 | 78436 | 100 |
| `7ad544cb` | 12-22 | WXG-T-1365 真机清档 debug 腿 | 3 | 5963 | 80088 | 100 |
| `622b2dec` | 12-22 | WXG-T-1364 云回灌渐进矩阵自刷 | 1 | 4280 | 62365 | 100 |
| `3c5d6ea4` | 12-22 | WXG-T-1363 L01 橱窗 A00 boss | 2 | 1069 | 15634 | 100 |
| `6f81b31b` | 12-22 | WXG-T-1362 T-Fix-01 胶囊净空 | 1 | 1371 | 14684 | 100 |
| `6897b379` | 12-22 | WXG-T-1362 Wave 5-B 道具升级/光韵 | 12 | 22668 | 324585 | 72.5 |
| `c0e4269b` | 12-22 | WXG-T-1358 T-Fix 跨模式灵光预览 | 1 | 7145 | 103571 | 100 |
| `e0fe76ee` | 12-22 | WXG-T-1358 Wave 5-A 道具体系/A′ | 17 | 18097 | 249737 | 58.2 |
| `f9debc60` | 12-22 | WXG-T-1357 T-Fix review queue | 3 | 10220 | 146333 | 100 |
| `e032d223` | 12-22 | WXG-T-1357 VfxTheme/托盘皮肤 | 20 | 29670 | 414893 | 56.7 |

共变簇 Top15（同一提交共同出现次数）：`beads-game`↔`snapshot-projection` 3、`beads-game`↔`snapshot-shards` 3、`beads-game`↔`state` 3、`snapshot-projection`↔`snapshot-shards` 3、`snapshot-projection`↔`state` 3、`beads-shell`↔`cloud-sync` 3、`beads-shell`↔`play-page` 3、`beads-shell`↔`skins-content` 3、`snapshot-shards`↔`state` 3、`play-page`↔`skins-content` 3；`beads-game-types` 分别↔`beads-game`/`snapshot-projection`/`cloud-sync`/`meta-save-schema`/`meta-state` 均 2。
文件频次 Top：`beads-shell` 6、`beads-game` 4、`cloud-sync` 4、`skins-content` 4、`snapshot-projection`/`snapshot-shards`/`state`/`play-page` 各 3。若按单笔最高 414,893 tok 与 324,585 tok 计，常规单工作集仍处 146k–415k tok，远超 ≤50k 目标。

## §3 依赖拓扑与代码隔离缺口

- **环检测**：`cycles = []`（0 环，复用 `check:arch` 既有 `L6-cycle` 语义扫描）。
- **跨层违例 10 条（`R-1-backward`，允许 type-only 单列）**：
  1. `config/levels.ts:36 → game/misplaced-assembler.ts`（runtime）
  2. `config/skins/cool-violet.ts:19 → view/palette.ts`（type）
  3. `config/skins/registry.ts:25 → view/palette.ts`（runtime）
  4. `config/skins/warm-paper.ts:13 → view/palette.ts`（runtime）
  5. `config/tuning/daily-challenge.ts:8 → view/meta-types.ts`（type）
  6. `systems/clear-panel.ts:35 → game/state.ts`（type）
  7. `systems/daily-challenge.ts:23 → game/difficulty.ts`（runtime）
  8. `systems/daily-challenge.ts:24 → view/meta-types.ts`（type）
  9. `systems/flow-modifiers.ts:18 → game/state.ts`（type）
  10. `systems/pause-panel.ts:35 → game/state.ts`（type）
- **同级切片互引 36 条（runtime，不含 `import type`）**：
  - `config/tuning` 25 条：`audio`→`gameplay@1`、`audio`→`motion@3`、`bead-style`→`motion@1`、`board`→`visual@1`、`board`→`layout@2`、`dialog`→`board@19`/`layout@20`/`menu@21`/`level-detail@22`/`timeout-panel@23`、`gallery`→`level-select@13`、`gameplay`→`board@1`/`layout@2`、`menu`→`board@2`/`layout@3`/`visual@4`、`motion`→`gameplay@1`/`layout@2`/`board@3`、`powerup-layout`→`visual@1`/`layout@2`/`gameplay@3`、`replay-ui`→`layout@12`/`board@13`/`menu@14`。
  - `view/bead-styles` 6 条：`diagonal-facet`→`facet-4@31`；`registry`→`diagonal-facet@47`/`dual-tone-13@48`/`facet-4@49`/`handdrawn@50`/`lineart-18@51`。
  - `game/beads-game` 3 条：`control-map`→`hit-test@26`、`hud-router`→`hit-test@17`、`snapshot-projection`→`menu-projection@35`。
  - `config/skins` 2 条：`registry`→`cool-violet@23`/`warm-paper@24`。
  - **定性**：`config/tuning` 25 条属配置子域基础依赖、`registry.ts` 7 条（`config/skins` 2 + `view/bead-styles` 5）属合法聚合入口；真正需 Wave E 重点封禁的业务同级互引为 `game/beads-game/` 3 条 + `view/bead-styles/diagonal-facet→facet-4` 1 条。
- **生成载荷直引 21 处（runtime 9 / type-only 12）**：
  - runtime(9)：`config/audio-voices.ts:20→audioAssets`；`config/levels.ts:37→levels-data`、`:38→palettes-data`；`game/difficulty.ts:26→levels-data`、`:27→palettes-data`；`index.ts:12→levels-data`；`view/palette.ts:10→levels-data`、`:11→palettes-data`、`:76→palettes-data`。
  - type-only(12)：`menu-projection.ts:10`、`beads-shell.ts:100`、`level-import.ts:25`、`state.ts:40`、`step-bounds.ts:24`、`ui/play-binding.ts:26`、`view/bead-outline.ts:36`、`level-select-view-model.ts:12`、`menu-signage.ts:67`、`meta-menu.ts:17`、`meta-types.ts:12`、`palette.ts:77`（目标为 `levels-data`/`palettes-data`）。
- **`config/tuning.ts` 巨型 Barrel**：34 行 / 331 tok，fan-in **105**（runtime 100），fan-out 19；超长子文件：`menu` 1290L/23228tok、`motion` 1087/19762、`gameplay` 1060/18136、`board` 794/14488（4 个合计 75.6k tok）。
- **超长函数 Top10**：`play-page.ts::drawGrid` L1604–2723(1120L)、`beads-shell.ts::_applyMetaAction` L2436–3016(581L)、`play-page.ts::drawTray` L2897–3449(553L)、`beads-game.ts::constructor` L970–1477(508L)、`beads-shell.ts::init` L1170–1565(396L)、`beads-game.ts::_buildStateMachine` L4347–4690(344L)、`play-page.ts::drawComboVfx` L3752–4053(302L)、`view-model.ts::drawClearContent` L990–1282(293L)、`feedback-fx.ts::writeSnapshot` L1639–1913(275L)、`play-page.ts::drawHud` L983–1256(274L)；全集 61 个 `>100` 行函数。

## §4 v2.0 §1.4 既有缺陷/分配线索逐条核验表

| 线索 | 判定 | 最新 HEAD 实证与行号 |
|---|---|---|
| `beads-game.ts` 滞后注释 | 确认存在 | 模块地图 L27–46 列 13 个协作类，实际 `game/beads-game/` 已有 14 个文件，漏登记 `menu-projection.ts`；L40 对 snapshot-projection 的描述仍有效 |
| `feedback-fx.ts` 滞后注释/零分配 | 部分确认 + 另有新位置 | 头注 L15/L210–213 声明共享空数组，写快照 L1662–1666 确已用 `NO_TRAY_LAND_*`；但 `pushTrayLand` L1092–1097 首次登记仍 `{ slots: [], steps: [] }` 新建对象+2 数组（冷路径，非每帧）；`writeSnapshot` L1639–1913 走定长池，帧内零新数组成立 |
| 极长单行 `tuning.js` import | 确认存在 | `game/beads-game.ts:64` 单行 1,969 字符，自 `../config/tuning.js` 一次导入 70+ 符号 |
| `control-map.ts::hitUi` 门控/参量漂移 | 确认存在（两处漂移均未修） | ① `control-map.ts:124` 裸调 `hitLocateHintButton(x, y)` 缺失 `this._host.showLocateHint` 门控（对比 `hud-router.ts:80` 的 `playing && h.showLocateHint && hitLocateHintButton(x, y)`）；② `control-map.ts:136` 调 `panel.hitTest(x, y, this._host.mode)` 缺失第 4 参 `assistAdUsable`（对比 `panel-router.ts:163` 的 `panel.hitTest(x, y, h.mode, h.assistAdUsable ?? true)`）；需 `control-map.ts` + `beads-game.ts` 宿主接线修复 |
| `SolverFxQueue` 隐性分配/穿透直写 | 确认存在（冷路径分配） | 接口 L269–288，字段 L514；`_armSolverFx` L6941–6956 每次臂化新建 1 对象 + 6 个 `new Array().fill(-1)`（`cellRows/cellCols/landRows/landCols/landSteps`），非定长池；推进 `_stepSolverFx` L6968–6988 写棋盘并直接置空 `_solverFx` |
| `feedback-fx.ts` 穿透直写 | 已修复（分片收口） | `writeSnapshot` L1639 起仅收 `SnapshotFx` 分片类型（`snapshot-shards.ts`），未见跨片写整份快照；分片纯度由 `snapshot-shards.test.ts` 守 |
| `board-tap-router.ts` 隐性分配/穿透直写 | 确认存在 | `tryDirectFill` L252 `anchor.order.filter(...)` 每次点击新数组+闭包；L267 `targets = [{...}]`；L330 `consumption.slice(used)`；并以 `this._host.boardSelected = ...` L257/L317/L324 与 `_host.markConsumed()` L262 直改权威态 |
| `crash-snapshot-io.ts` 直改 `Tray` 字段与临时 `new BeadGrid` | 确认存在 | `new BeadGrid(level.pattern)` L137、`new BeadGrid(buildStagePattern(stageIndex).pattern)` L146 每次恢复/校验临时建盘；`apply()` L300–304 直接写 `h.tray.slot(i).state/colorIdx`（绕过 Tray 写口）；另有 `grid.clearCell/fill/setBead` 直接写格 |
| `snapshot-projection.ts` 稳态重复扫描 | 确认存在 | 每帧投影 L260 `projectSnapshot`→`projectPlayShard` L298；L367–386 全格遍历；L431–455 托盘/组扫描；L400 每帧调 `src.board.refreshNavigation()`；`projectMenuShard` L545 等再扫；`debugLog` 计数也在投影内 |
| `board-camera-controller.ts` 导航扫描 | 确认存在 | `refreshNavigation` L294–303 每帧取 `computeFitZoom(..., contentColSpan())` 并调 `_refreshOffscreenArrow(fit)` L950；后者 L990–1010 全盘扫描，选中色无空格时 L1015–1030 再全盘扫挡路豆；零分配但 O(rows×cols) ×2 |
| `tests/snapshot-shards.test.ts` 正则脆性 | 确认存在 | 文件 L39 `SRC()` 读源码；`fnBody()` L51–79 用 `includes(name+`(`) && trimEnd().endsWith('{')` 找定义行并手工配花括号；`writtenFields()` L83–90 用 `/\bs\.([A-Za-z0-9_]+)...\s*=(?!=)/` 抽字段；拆分/换行即可能误判 |

## §5 工具链与静态源码正则脆性测试清单

- **`package.json` 真实门禁**：`test`（`pnpm -r run test` + 5 个 `node --test` 工具单测）、`typecheck`、`verify`/`verify:strict`（聚合器，含 `check:arch`/`check:tasks`/`check:links` 等）、`check:arch`（+`:selftest`）、`check:contracts`、`check:es5spread`、`check:links`、`check:tasks`、`check:size`、`check:assets`、`levels:check`/`palettes:check`/`framework:sync:check`/`cocos:check`/`ctx:check`、`check:bead-style-pool`/`check:board-seam`/`check:host-tests`/`check:golden-reg`、`selftests` 分层。
- **`ui-golden`**：`games/beads/tests/ui-golden.test.ts` 只读对拍 checked-in `__fixtures__/wxg-t-298-ui-golden.json`，随 `vitest run` 执行；复取只允许 `tests/ui-golden-capture.ts` 可复现锚重抓，禁手改夹具（K-051/053）。
- **源码文本/正则扫描型测试（`readFileSync` 读源码，共 40 件）**：
  - 高风险（直接解析源码结构/排版/调用计数）：`snapshot-shards.test.ts`（`fnBody`/`writtenFields` 正则，见 §4）、`game-view-decoupling.test.ts`（逐语句正则抽 import，L70/L111/L135–141）、`bead-style-settings.test.ts`（`applySettingsAction(` 计数 L631、源码 `.includes/not.toContain` L627–700）、`bead-style-pool.test.ts`（读脚本与 style 文件+正则 L288–430）、`dialog-btn-variant.test.ts`（`stripComments` 全 src 扫描 L57）、`difficulty.test.ts`（`DIFFICULTY = Object.freeze(` 等 L140–216）、`save-schema.test.ts`（源文件正则计数 L727–970）、`save-identity-boot.test.ts`（`GAME_SRC` L250/314）、`bead-cell-standard.test.ts`（读自身测试文件断言在场 L100–112）、`dialog-content-play.test.ts`（carrier/harness/serve 源码 L187–198）。
  - 其余：`arc-ticket-gate`、`arc-ticket`、`audio-asmr-assets`（`gen-sfx.mjs` 禁 `Math.random`）、`bead-charset`、`bead-render`、`bead-style-ledger`、`blit-carrier-reuse`、`blitdbg-switch`、`cat-stamps-prep-ui`、`dialog-shell`、`dialog-template-menu`、`dialog-template-play`、`dialog-template`、`flow-hint-ui`、`levels-dir-pipeline`（`levels-data.ts`↔snapshot）、`menu-plate-title`、`menu-side-btn-bitmap`、`meta-menu-wall`、`modal-scrim-layer`、`phase2-transition-polish-and-perf`、`play-page`、`powerup-bar-m2-ui-and-shell`、`save-pointer-identity`、`settings-content`、`signin-content`、`skin-system`、`skins-dual-tab`、`stars-total-hud`、`ux03-render-baseline`、`vfx-theme-and-tray-skins`。
  - 扫到但只读 JSON/夹具/文档、不属于源码文本正则的排除项：`bead-style-seal`（QA md + fixtures）、`bot-*`、`brands`、`color-cue-perceptibility`、`lv04-cap-and-frozen-align`、`replay-*`、`ui-golden`。

## §6 性能基线实测（`[N]` Node 端 · `[R]` 真机留白）

**口径**：`[N]` = 本机 Node `v24.4.1` / `Darwin 27.2.0 arm64` / `Apple M4` / `commit 11fc37c65`，不含 Canvas 绘制；`[R]` = 真机 / 微信开发者工具读数**留白未采集**（环境无真机与上传凭据，待 Wave D 前由真机侧补测）。

### 6.1 既有 `pnpm run bench:beads:ux03 -- --json`（warmup=30 frames=120，单位 ms）

| 盘 | C0 logic/view | C1 logic/view | C2a logic/view | C2b logic/view | C3 logic/view | C4 logic/view |
|---|---|---|---|---|---|---|
| L00016 | .003/.131 | .002/.145 | .043/.151 | .045/.180 | .044/.154 | .049/.211 |
| L00029 | .004/.160 | .001/.261 | .066/.239 | .067/.274 | .069/.311 | .066/.365 |
| SYN-32 | .001/.227 | .001/.194 | .031/.228 | .029/.312 | .030/.223 | .029/.268 |
| SYN-48 | .002/.310 | .001/.316 | .061/.325 | .064/.448 | .064/.423 | .062/.494 |

p95 最高：SYN-48/C4 view 1.419、L00029/C3 view 0.790、SYN-32/C4 0.474；真关 L00016/C4 view p95 0.488、logic p95 0.196。视图侧 heap 多为 +0.33–1.81 KB/帧，logic heap 受 GC 呈负值；每态 2 次 logic GC、view 3–6 次。

### 6.2 `bench-beads-phase0.mjs --json`（warmup=20 frames=120，p50/p95/max，单位 ms）

| 指标 | L00016(32×32) | L00029(48×48) |
|---|---|---|
| idle `update` | .003/.008/.037 | .003/.010/.028 |
| idle `snapshot` | .039/.061/.163 | .072/.144/.273 |
| idle 整帧 | .043/.070/.201；heap 249.1 B/帧 | .075/.164/.299；heap 945.5 B/帧 |
| nav `refreshNavigation` | 0/.001/.014 | 0/.001/.004 |
| nav `update` / `snapshot` | .004/.013/.041；.041/.086/.179 | .004/.047/.193；.066/.320/.620 |
| nav 整帧 | .086/.166/.375；heap 1533.2 B/帧 | .137/.760/1.018；heap 551.7 B/帧 |
| ops 整帧 | .306/3.147/8.456；mean .831；maxOp 8.164；heap 3984.0 B/帧 | .254/1.659/4.244；mean .543；maxOp 4.120；heap 147.8 B/帧 |
| ops attempts | 选盘 229/取回 22/选托 44/落子 26/道具 2/寻珠 33 | 选盘 234/取回 28/选托 55/落子 33/道具 2/寻珠 33 |
| ops 成功 | 229/22/44/21/2/1 | 234/28/55/29/2/1 |

**解读**：稳态 `update` 仅 .003–.004 ms，`snapshot`（含 `projectSnapshot`）占稳态整帧 >90%（.039 vs .043；.072 vs .075）；导航帧 `refreshNavigation` 本身近 0（<0.02 ms），但 `snapshot`/`update` 占主导；高频操作尖峰（maxOp 8.164/4.120 ms，p95 整帧 3.147/1.659 ms）集中在板面选珠/取回与逐次 `snapshot` 读取（`stepOps` 内含快照），已足以作为 Wave D 优化前基线。寻珠成功 1/33 为冷却门正常行为；`[R]` 真机读数留白。

## §7 `code-map` 原型实测与 Wave A 落盘评估

- 命令：`node tools/scripts/analyze-beads-arch.mjs --code-map`（只读 stdout，无入盘）。
- 实测：输出 **2,903 行**（meta `outputLines=2904`，含尾换行）/ **106,636 字符**（111,404 bytes），独立 `estimateTokens = 28,402 tok`（脚本 meta 标注 `estimateTokens=28379`）；覆盖 181 文件、源码 93,867 行，按文件输出导出符号起止行与 `// #region` 区间（当前源码 `#region` 锚点为 0 处）。
- 评估（结合 K-266 与 `ledger` 档 ≤16k tok）：整份 `ctx/code-map.md` 入库将超 `ledger` 上限 ~77%，且会挤占 `ctx/` 历史与检索预算，**不建议整体落盘**。Wave A 建议：① 首选「本地按需生成 + `.gitignore` 忽略」或按目录切片（索引页 ≤2k tok + 子片 ≤4k tok）；② 先给巨石补 `#region` 锚点再生成，使 `--code-map` 具备语义跳转价值；③ 任何入库方案须独立评审并满足 `ctx:check`。

## §8 Wave A–E 正式拆单提案表（待人工评审签发）

> 每单单一类型（`context-infra`/`bugfix`/`pure-refactor`/`perf`/`guardrail`）、精确白名单、前置依赖、双收益、验证命令与回滚策略；并行同波次白名单严禁相交。工作集降幅为目标区间，实施单须按同场景实测留证。

| 代号 | 波次 | 类型 | 精确文件白名单（新/改） | 前置 | 双收益（工作集 tok 降幅 + 工程/性能） | 验证命令 | 回滚 |
|---|---|---|---|---|---|---|---|
| A1 | A | context-infra | 新 `tools/scripts/gen-code-map.mjs`（或复用现有 `--code-map`）；改 `package.json`、`.ignore`、`.cursorignore`、`.gitignore` | 无 | 忽略 3 个生成载荷（208,548 tok）+ `code-map` 按需生成，检索/常驻减少 ~208k tok；零业务风险 | `pnpm run ctx:ignore:selftest && node tools/scripts/analyze-beads-arch.mjs --code-map >/dev/null` | 单提交 revert（纯配置/脚本） |
| A2 | A | pure-refactor | 新 `games/beads/src/config/data-facade.ts`；改 `config/audio-voices.ts`、`config/levels.ts`、`game/difficulty.ts`、`view/palette.ts`、`index.ts` | A1 | 生成载荷 **runtime 直引 9→≤3**（仅 runtime 9 处；type-only 12 处不在本单，另列 B7 迁移薄契约）；改关卡/色板/难度免载入 171k+26k tok；契约收口 | `pnpm run typecheck && pnpm run levels:check && pnpm run palettes:check && pnpm run check:arch` | 单提交 revert，字面量/导出不改 |
| A3 | A | context-infra | 改 `game/beads-game.ts`、`view/play-page.ts`、`game/beads-shell.ts`、`game/beads-game/feedback-fx.ts`、`game/meta-state.ts`、`view/view-model.ts`、`game/state.ts`、`view/bead-render.ts`、`game/cloud-sync.ts`（仅 `#region`+模块地图注释） | A1 | 巨石获得行区间锚点，模块定位从整读→按区读（目标阅读量降 50%+）；纯注释零行为变化 | `pnpm run typecheck && node tools/scripts/analyze-beads-arch.mjs --json`（region>0）`&& pnpm run verify` | revert 注释文件；无运行时影响 |
| B1 | B | pure-refactor | 改 `config/tuning.ts`、`config/tuning/{menu,motion,gameplay,board}.ts`；新 `config/tuning/menu-*.ts`、`motion-*.ts`、`gameplay-*.ts`、`board-*.ts`（每片 150–400 行） | A3 | 单编辑片 ≤5.5k tok（当前 14–23k，-60%~-80%）；`tuning.ts` fan-in 105 语义不变 | `pnpm run check:arch && pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/difficulty.test.ts` | 逐片 revert；barrel 重新聚合 |
| B2a | B | perf | 改 `game/beads-game/board-tap-router.ts`；新 `games/beads/tests/board-tap-router.test.ts` | A3 | 消除直填点击 `L252 filter` / `L267 数组字面量` / `L330 slice` 3 处分配，运行时零新增临时数组；仅分配优化，不改 Host 契约 | `pnpm --filter @wxgame/beads exec vitest run tests/board-tap-router.test.ts && pnpm run bench:beads:ux03 -- --json` | revert 单实现文件（公共入口不变） |
| B2b | B | pure-refactor | 改 `game/beads-game/board-tap-router.ts`、`game/beads-game.ts`（宿主具名写口接线）、`games/beads/tests/board-tap-router.test.ts` | B2a | `this._host.boardSelected = ...` 直写 L257/L317/L324 收敛为宿主具名写口（含 `beads-game.ts` 接线），去掉穿透双写 | `pnpm run typecheck && pnpm run check:arch && pnpm --filter @wxgame/beads exec vitest run tests/board-tap-router.test.ts` | 单提交 revert，恢复直写 |
| B3 | B | bugfix | 改 `game/beads-game/crash-snapshot-io.ts`、`entities/tray.ts`、`entities/grid.ts`；改 `games/beads/tests/save-schema.test.ts` 相关断言 | A3 | 消除 Tray 字段直写与 2 处临时 `new BeadGrid`；恢复路径单一写口，防双真源/未来 snapshot 竞态 | `pnpm --filter @wxgame/beads exec vitest run tests/in-level-snapshot.test.ts && pnpm --filter @wxgame/beads exec vitest run tests/save-schema.test.ts && pnpm run typecheck && pnpm run check:arch` | revert 3 文件；快照格式兼容不变 |
| B4a | B | pure-refactor | 改 `game/beads-game.ts`；新 `game/beads-game/solver-fx-queue.ts`；改 `games/beads/tests/solver-vfx.test.ts` | A3 | 移出 `SolverFxQueue` 类型与 `_armSolverFx`/`_stepSolverFx` 到独立协作模块；`beads-game.ts` 缩减约 60 行、减少每单必读巨石；定长池改造另列 D3 `perf` | `pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/solver-vfx.test.ts && pnpm run check:arch` | 单提交 revert，行为逐帧等价 |
| B5 | B | pure-refactor | 改 `game/state.ts`；新 `game/state/{play,panel,menu,debug,fx}.ts`；改 `games/beads/tests/snapshot-shards.test.ts`（如需） | A3 | `game/state.ts`（1,314 行 / 16,557 tok / fan-in 27（runtime 3）/ `beads-game`↔`state` 共变 3 次）按 `snapshot-shards.ts` Play/Panel/Menu/Debug/Fx 五分片拆分，单域契约 ≤150 行/≤2k tok，改单域免整读 | `pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts && pnpm run verify` | 逐片 revert；公开字段/类型转发保持兼容 |
| B6 | B | bugfix | 改 `game/beads-game/control-map.ts`、`game/beads-game.ts`（`ControlMapHost.showLocateHint` 接线并复核 `assistAdUsable`）、`games/beads/tests/flow-hint-ui.test.ts` | A3 | 修 `hitUi` 两处漂移：L124 补 `this._host.showLocateHint` 门控（对比 `hud-router.ts:80`）、L136 补 `assistAdUsable ?? true` 第 4 参（对比 `panel-router.ts:163`）；按下/抬起热区同序，避免隐藏寻珠钮与托管不可用面板误命中 | `pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/flow-hint-ui.test.ts && pnpm run check:arch` | 单提交 revert（仅 3 文件） |
| B7 | B | pure-refactor | 新 `games/beads/src/config/data-contract.ts`；改 `game/beads-game/menu-projection.ts`、`game/beads-shell.ts`、`game/level-import.ts`、`game/state.ts`、`game/step-bounds.ts`、`ui/play-binding.ts`、`view/bead-outline.ts`、`view/level-select-view-model.ts`、`view/menu-signage.ts`、`view/meta-menu.ts`、`view/meta-types.ts`、`view/palette.ts` | A2、B5 | 生成载荷 type-only 直引 12→0（改指薄契约 ≤150 行）；与 A2 runtime 9→≤3 分单协同，生成载荷不再被业务文件散落直引 | `pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts` | 逐文件 revert；仅 import 路径变更 |
| C1 | C | pure-refactor | 改 `view/play-page.ts`；新 `view/play-page/draw-grid.ts`、`draw-hud.ts`、`draw-tray.ts` 等（一单仅剥 1 域，先 `drawGrid`） | A3 | `play-page.ts` 69.3k tok 中 `drawGrid` 1120 行剥离，改棋盘绘制工作集从 69k→≤20k（-70%）；`ui-golden` 零漂移 | `pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts && pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts && pnpm run typecheck && pnpm run check:arch` | revert 新增目录+薄转发恢复单文件 |
| C2 | C | pure-refactor | 改 `game/meta-state.ts`；新 `game/meta-state/{stamina,stamps,progress,cat}.ts` 薄切（先剥 1 域：体力/库存） | C1 | 高频经济域编辑工作集 22k→≤6k（-70%），化解 10+ 域共居 | `pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts && pnpm run verify` | 单域文件 revert；公开方法转发不变 |
| C3 | C | pure-refactor | 改 `view/view-model.ts`；新 `view/view-model/{pause,shop,sprint,clear,fail,finish}.ts`（先剥 1 域） | C2 | 面板弹窗分节脱离 20.8k 巨石，改单面板工作集 ≤5k；减少相互误触 | `pnpm --filter @wxgame/beads exec vitest run tests/view-model.test.ts && pnpm run typecheck` | revert 单域文件 |
| C4 | C | pure-refactor | 改 `game/beads-shell.ts`；新 `game/beads-shell/{replay,daily,shop,progression}.ts`（一单仅 1 域，先 `replay`） | C3 | 近 10 单频次最高文件（6 次，62.4k tok）按域剥离，改回放/每日工作集 62k→≤15k；并行白名单冲突下降 | `pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts && pnpm run typecheck && pnpm run check:arch` | revert 该域文件；壳层入口转发保持 |
| C5 | C | pure-refactor | 改 `game/beads-game.ts`；新 `game/beads-game/powerup-coordinator.ts`（先剥道具协调 1 域） | C4 | 103.6k tok 主巨石减载，改道具单工作集 103k→≤25k；module map 同步更新（修 §4 漏列） | `pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-and-flow-aura.test.ts && pnpm run verify` | revert 新增文件，旧方法保留 1 行转发 |
| C6 | C | pure-refactor | 改 `game/beads-game/feedback-fx.ts`；新 `game/beads-game/feedback-fx/{flight,combo,wave,cue}.ts`（先剥飞行/落座池 1 域） | C5 | 29.2k tok 特效巨石按子域切片，改单类特效工作集 ≤8k；`snapshot-shards` 写面不变 | `pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts && pnpm run typecheck` | revert 新子目录；`writeSnapshot` 仍只写 FX 片 |
| D1 | D | perf | 改 `game/beads-game/snapshot-projection.ts`、`game/beads-game/board-camera-controller.ts`；改 `games/beads/tests/board-camera.test.ts` | C1、C2 | 消除投影每帧 `refreshNavigation`(L400) 的重复全盘扫描（camera L990–1030 ×2），以脏标/单扫复用；目标 snapshot/nav 帧 p50 降 ≥20%，`[R]` 真机补测确认 | `pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts && pnpm run bench:beads:ux03 -- --json` | 单提交 revert；仅内部缓存，不改快照语义 |
| D2 | D | perf | 改 `game/beads-game.ts`（`selectBoardBead`/`retrieveSelectedGroup` 热点）、`systems/placement.ts`；改 `bench-beads-phase0.mjs` 采样项（可选） | C5、D1 | 针对 §6 `maxOp` 8.164/4.120 ms 尖峰做分配与重复扫描收口；目标 ops p95 降 ≥30%，不改变规则判定 | `pnpm --filter @wxgame/beads exec vitest run tests/place-combo.test.ts && pnpm run bench:beads:ux03 -- --json` | 单提交 revert；行为回归以既有全量测试兜底 |
| D3 | D | perf | 改 `game/beads-game/solver-fx-queue.ts`（B4a 迁出后的定长池）、`games/beads/tests/solver-vfx.test.ts` | B4a、D1 | 解环器 `L6941` 每次臂化 6 个 `new Array().fill(-1)` 改定长池复用（只重置游标/槽），消除冷路径数组分配；行为逐帧等价 | `pnpm --filter @wxgame/beads exec vitest run tests/solver-vfx.test.ts && pnpm run bench:beads:ux03 -- --json` | 单提交 revert；池容量上限与解环器序列长度一致 |
| E1 | E | guardrail | 改 `tools/scripts/check-architecture.mjs`、新 `tools/scripts/arch-baseline.json`；改 `tools/scripts/check-architecture.test.mjs`（或 selftest 内嵌） | A2、B1、B5、B7、D1 | 把同级切片隔离（重点业务互引 4 条：`game/beads-game` 3 + `diagonal-facet→facet-4` 1；`config/tuning` 25 基础依赖与 `registry.ts` 7 聚合入口白名单放行）、生成载荷单点封装（A2/B7 后 0 新增）、双维棘轮（§1.2）、L1–L6 升为 error，阻断巨石复发 | `pnpm run check:arch && pnpm run check:arch:selftest && pnpm run verify` | revert 守卫脚本与基线 JSON；不影响业务 |

**Phase 0 发现但未修的缺陷/漂移登记（遵照 spec §5，不顺手修）**：① `board-tap-router.ts:252/267/330` 隐式分配与 Host 直写（`L257/L317/L324` 改 `boardSelected`）；② `crash-snapshot-io.ts:137/146` 临时 `new BeadGrid` 与 `:300–304` Tray 字段直写；③ `snapshot-projection.ts:400` 每帧导航刷新 + camera 双次全格扫描（`950–1030`）；④ `SolverFxQueue` 冷路径 6 次数组分配（L6941–6956）；⑤ 分层反向依赖 10 条（§3）；⑥ 同级切片互引 36 条；⑦ 生成载荷直引 21 处与 `tuning.ts` fan-in 105；⑧ 40 个源码正则脆弱测试；⑨ `beads-game.ts` 模块地图漏列 `menu-projection.ts`；⑩ `control-map.ts::hitUi` 两处漂移（L124 缺 `showLocateHint` 门控、L136 缺 `assistAdUsable` 第 4 参）及 `beads-game.ts` 宿主接线缺口；以上全部只登记，均转 B/D/E 波子单处理。
