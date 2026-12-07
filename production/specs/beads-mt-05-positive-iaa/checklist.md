# Checklist: TODO-MT-05 正向 IAA 闭环补强

> 关联：`production/specs/beads-mt-05-positive-iaa/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1191`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发脏树；`games/beads/package.json` 1.0.176 为 WXG-T-1190 残留，⛔ 未提交未裹挟）
- [x] `systems-index.md`（v2.16）§3.11 5 个新冻结常量、Won't 修订、§3.14 协同注与 §4 6 条 `iaa:*` 事件及 `systems-index-changelog.md` 与 `spec.md §3.1` 完全一致
- [x] 所有导出常量、类型、函数签名、几何尺寸（`double-coins` `230×88`、`skin-confirm` 三钮 `146×88`、`InterstitialPacer`、`BeadsMeta` 4 字段）与 `spec.md §3` 完全一致（`positive-iaa.test.ts` 逐值钉死）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（零改 `packages/framework/**`、`SAVE_VERSION(7)`、`META_SAVE_VERSION`、`palette.ts`/`wood-palette.ts`、`gallery*`/`level-detail`/`stamina-empty`）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [x] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`（零新增 `games/beads/src/**` 文件 ⇒ 零新增 `.ts.meta`；新增件仅 `tests/positive-iaa.test.ts`，tests 面不入镜像不受 L1 约束）
- [x] L2/L3：`packages/framework/src/**` 零改动；`games/beads/src/**` 无 `import 'cc'` 及 `wx.`/`window.`/`document.` 全局直访
- [x] L4/L5/L6：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层零状态零裸 `#rrggbb`/`rgba()`、`game/ → ui/ → view/` 依赖方向合规
- [x] 热路径零分配：`ControlMap.clearPanelOptions` 查模块级冻结表，`projectPanelShard` / `drawClearPanel` / `drawSkinConfirmPage` 无每帧对象分配，无遗留无闸门 `console.log`
- [x] 零存档污染：`trialBeadStyle` 纯内存驻留，绝不写入 `settings.beadStyle`、`save-schema` 或 `ownedBeadStyleIds`；普通局离局自动回退（Scenario 2 三条离局腿 + 逐字节存档对照实证）

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/positive-iaa.test.ts` 完整覆盖 `spec.md §6` Scenarios 1–5（K-089 反假绿 + K-245 多帧逐检查点重取快照；21/21 绿）
- [x] `pnpm run check:frozen-values` 通过（5 个新增 §3.11 冻结常量全部进 A 面机械对账且 0 FAIL）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`positive-iaa` / `clear-panel` / `meta-state` / `cloud-sync` / `snapshot-shards` / `effects-dispatch` / `beads-shell` / `zen-mode` / `audio-cadence` / `bead-material-feedback` / `ui-golden` / `bead-style-seal`）全绿
- [x] `pnpm run verify` 全量门禁通过：**PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（首轮 `cocos:check` FAIL = 镜像 tsc `strict:false` 下 `!verdict.allowed` 不收窄 ⇒ 改 `=== false` 判别后复验全绿）

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已先在 `docs/architecture/ui-architecture-beads.md §12` 新增日期戳视觉变更登记行，再在干净锚执行 `ui-golden-capture.ts` 官采更新 `wxg-t-298-ui-golden.json`（`check:golden-reg` 放行；登记与夹具同提交）
- [x] 相对官采锚（HEAD `5f86fe26`，src 面零差异），金样仅 `clear` 1 帧 sha 变更，其余 10 帧（`main-menu`、`level-select`、`level-select-mid`、`settings`、`signin`、`play`、`pause`、`fail`、`sprint-settle`、`finish`）逐字节零漂移；`bead-style-seal.test.ts` 12/12 零改夹具全绿。**注**：相对 Base `05345a3f` 另见菜单族 5 态漂移，属分支内 `76d2e6bd`（WXG-T-1190 收尾批，§12 已登记）既有变更，⛔ 非本单引入
- [x] 已执行 `pnpm run framework:sync` 同步全部 20 份 `games/beads/cocos/assets/scripts/game/**` 镜像，且 `pnpm run framework:sync:check` 通过（framework 128 + game 168 全量一致）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1191` 完成状态与实测摘要
- [x] `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` Track E `TODO-MT-05` 已勾选回填
- [x] `pnpm run kb:sync -- --task=WXG-T-1191` 已执行并记录沉淀统计（活跃 249，新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 独立盲审记录（由 `wxgame-handoff-review` 填写）

- **一轮盲审（2026-12-07，`05345a3f..7607157f`，提交 `b41f8a54`）**：**FAIL（需返工）**。主干架构、§3.11 5 项冻结常量 A 面机械对账、`clear` 态 1 帧金样官采（其余 10 帧零漂移）、21 份 Cocos 镜像同步与 S3 封箱全绿，但检出 3 项 P1 + 1 项 P2 缺陷并追加 `tasks.md ## Review Fix Queue`：
  - `T-Fix-01` [P1]：`BeadsGame._resetLevelForArtifact()`（暂停重开）与 `goToLevel()`（局内直跳）漏清 `_trialBeadStyle`；
  - `T-Fix-02` [P1]：非小游戏宿主（`!isMiniGame`）下 `skin-confirm-trial` 激励广告广播腿断链并永久锁死；菜单 `stamina-refill` 广播腿漏在途守卫与 `iaa:*` 漏斗；
  - `T-Fix-03` [P1]：`drawSkinConfirmPage`（`buy` 态）试用余量提示与确认文案纵向重叠 `10.16px` 且水平穿出 `456px` 内容框；
  - `T-Fix-04` [P2]：`skin-tap`（`iaa:offer`）与 `skin-confirm-trial` 点击门广告位能力守卫口径未收拢。
- **二轮复审（2026-12-07，`b41f8a54..3a579ba7`，全量 `91ad70bc..3a579ba7`）**：**PASS（零 P0 / 零 P1 缺陷）**。
  - **白名单复核**：返工提交 `3a579ba7` 改动 9 文件（3 业务源码 + 3 Cocos 游戏镜像 + `positive-iaa.test.ts` + `tasks.md` + `ctx/index.json`），全量 8 笔执行提交 100% 落在 `spec.md §4` 白名单内；零 `.scene`/`.prefab`/`.meta` 变更，工作树干净无并发夹带。
  - **逐项复核**：
    - `T-Fix-01` ✅：`goToLevel()` + `_resetLevelForArtifact()` 补齐 `_trialArmedInRun` 回退腿，全量核查 `_setupLevel` 全部 9 处调用点无漏网；`positive-iaa.test.ts` 补齐暂停重开 / 失败重试 / 局内直跳 3 条实测腿（符合 K-089 / K-245）。
    - `T-Fix-02` ✅：`BeadsShell` 新增 `_materialTrialStyleId` 与 `_finishMaterialTrialRewarded/Dismissed/Error` 单飞收口，handlers 腿与 `init()` 广播腿共用；关窗守卫 `overlay === 'skin-confirm'`；`stamina-refill` 广播三腿补在途守卫与 `iaa:*` 漏斗；补 `!isMiniGame` + `MockRewardedAdProvider.settle` 全链路单测。
    - `T-Fix-03` ✅：`drawSkinConfirmPage` 仅 `buy` 态上移三锚（`0.72 / 0.43 / 0.27`），试用提示改 `UI_FONT.cell`（22px）置 `innerY + 24`（与确认提示底缘净空 `20.12px`，宽 `~358–374px < 456px` 零穿框），`equip` 态零改动，复用既有 `WOOD_CONTENT_TEXT` token 零裸 hex，金样零漂移。
    - `T-Fix-04` ✅：抽 `_materialTrialAdUsable(services)` 在曝光与点击门共用，与 `clearDoubleAvailable` 同口径（不阻断 P2 备注：`_materialTrialAdUsable === false` 未单列负向单测用例）。
  - **自动化门禁实测**：定向 `vitest` **12 文件 197/197 PASS**（含 `positive-iaa.test.ts` 23、`ui-golden.test.ts` 13、`bead-style-seal.test.ts` 12、`beads-shell.test.ts` 32 等）；全量 `pnpm run verify` **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（含 `framework:sync:check`、`typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:links`、`check:tasks`、`cocos:check`、`harness:smoke` 等全绿）；`ctx:check` **OK**。
  - **知识库同步**：`kb:sync --task=WXG-T-1191` 统计：活跃 249，**新增 0 / 修改 0 / 激活 0 / 归档 0**。
  - **真机声明**：微信真小游戏宿主广告位（`clear-double-coins` / `material-trial` / `natural-break`）实机拉起与收益回传依赖真机与 AppID/广告位配置，代码与 Mock/协议全链单测就绪，真机待复验。
