# Checklist: TODO-MT-05 正向 IAA 闭环补强

> 关联：`production/specs/beads-mt-05-positive-iaa/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1191`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发脏树）
- [ ] `systems-index.md`（v2.16）§3.11 5 个新冻结常量、Won't 修订、§3.14 协同注与 §4 6 条 `iaa:*` 事件及 `systems-index-changelog.md` 与 `spec.md §3.1` 完全一致
- [ ] 所有导出常量、类型、函数签名、几何尺寸（`double-coins` `230×88`、`skin-confirm` 三钮 `146×88`、`InterstitialPacer`、`BeadsMeta` 4 字段）与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（零改 `packages/framework/**`、`SAVE_VERSION(7)`、`META_SAVE_VERSION`、`palette.ts`/`wood-palette.ts`、`gallery*`/`level-detail`/`stamina-empty`）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [ ] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`（零新增 `games/beads/src/**` 文件 ⇒ 零新增 `.ts.meta`）
- [ ] L2/L3：`packages/framework/src/**` 零改动；`games/beads/src/**` 无 `import 'cc'` 及 `wx.`/`window.`/`document.` 全局直访
- [ ] L4/L5/L6：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层零状态零裸 `#rrggbb`/`rgba()`、`game/ → ui/ → view/` 依赖方向合规
- [ ] 热路径零分配：`ControlMap.clearPanelOptions` 查模块级冻结表，`projectPanelShard` / `drawClearPanel` / `drawSkinConfirmPage` 无每帧对象分配，无遗留无闸门 `console.log`
- [ ] 零存档污染：`trialBeadStyle` 纯内存驻留，绝不写入 `settings.beadStyle`、`save-schema` 或 `ownedBeadStyleIds`；普通局离局自动回退

## 3. 测试覆盖与自动化门禁
- [ ] `games/beads/tests/positive-iaa.test.ts` 完整覆盖 `spec.md §6` Scenarios 1–5（K-089 反假绿 + K-245 多帧逐检查点重取快照）
- [ ] `pnpm run check:frozen-values` 通过（5 个新增 §3.11 冻结常量全部进 A 面机械对账且 0 FAIL）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest`（`positive-iaa` / `clear-panel` / `meta-state` / `cloud-sync` / `snapshot-shards` / `effects-dispatch` / `beads-shell` / `zen-mode` / `audio-cadence` / `bead-material-feedback` / `ui-golden` / `bead-style-seal`）全绿
- [ ] `pnpm run verify` 全量门禁通过（记录 PASS / WARN / SKIP / FAIL 原始汇总）

## 4. 视觉 / 金样本 / 框架镜像
- [ ] 已先在 `docs/architecture/ui-architecture-beads.md §12` 新增日期戳视觉变更登记行，再在干净锚执行 `ui-golden-capture.ts` 官采更新 `wxg-t-298-ui-golden.json`（`check:golden-reg` 放行）
- [ ] 相对 Base `05345a3f`，金样仅 `clear` 1 帧 sha 变更，其余 10 帧（`main-menu`、`level-select`、`level-select-mid`、`settings`、`signin`、`play`、`pause`、`fail`、`sprint-settle`、`finish`）逐字节零漂移；`bead-style-seal.test.ts` 12/12 零改夹具全绿
- [ ] 已执行 `pnpm run framework:sync` 同步全部 20 份 `games/beads/cocos/assets/scripts/game/**` 镜像，且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1191` 完成状态与实测摘要
- [ ] `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` Track E `TODO-MT-05` 已勾选回填
- [ ] `pnpm run kb:sync -- --task=WXG-T-1191` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 独立盲审记录（由 `wxgame-handoff-review` 填写）

> 待执行端完工并回报后由独立盲审端填写。
