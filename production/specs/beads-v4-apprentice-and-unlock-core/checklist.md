# Checklist: Wave 2-A · v4.6 学徒成长、渐进开启核心与双核心防线

> 关联：`production/specs/beads-v4-apprentice-and-unlock-core/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1351`

## 1. 白名单与工程铁律
- [x] 全部改动严格落在 `spec.md §4` 白名单内（零触碰 `motion.ts`、`bead-material-feedback.ts`、`feedback-fx.ts`、`beads-shell.ts`、`src/view/**`、`src/ui/**`、`iron-finale.test.ts`、`v4-urgent-hint-vfx-ui.test.ts`、`wxg-t-298-ui-golden.json`）
- [x] 4 项并发脏文件（`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`detail-tips.ts.meta`、`flow-modifiers.ts.meta`）经用户拍板（T-Fix-01 方案 A）追认为独立工作区同步提交 `e5ba03177`（非本单白名单改动）；本单返工全程未再触碰该 4 文件，当前工作树残留脏文件 `games/beads/package.json` 未暂存
- [x] L1–L5 合规：零 `.scene/.prefab/.meta`、零 `import 'cc'`、零 `Math.random()`、双闸门冷却与引导门使用确定性运行钟（零 `Date.now()`）、热路径零分配

## 2. 契约与真源核对
- [x] `systems-index.md §3.11` 升 **v2.36**（`INTERSTITIAL_MIN_CLEARS 3→9`）+ changelog v2.36 + `tuning/gameplay.ts` + `positive-iaa.test.ts` 同批同步
- [x] 学徒 2 阶对齐 `L05 / 12★`；4 阶 `58★ + Lv2(32)` 仅提前解锁满配手感，通 `L27` 才统一交棒 S12；老档 `>=27` 自动毕业、`1..26` 不降阶
- [x] `meta-save-schema.ts` 仅扁平追加可选字段（不升 `META_SAVE_VERSION`），`cloud-sync.ts` CRDT 单调合并完成
- [x] `canTriggerErrorHint` 双闸门（`>=2500ms` 且 `>=max(4500, rank<=1 ? 6000 : locateCooldownMs)`）与 `isVoidTapBeyondGuardBand`（`clamp(cell*1.5, 14, 28)`）已单测锁死
- [x] 梯次首通豆 A00 `10/15/20` / A01 `15/20/25` / A02 `15/25/35` / A03+ `20/30/40`；`grantClearCoins` 缺省不倒扣；`stamina<=5` 动态茶歇 +2 心允许软溢出
- [x] `InRunGuideGate` 同屏 1 条 / 普通间隔 `>=10s` / 单局 `<=2` 条 / 仅急救可打断；`powerupBarVisible` 默认 `true` 保金样

## 3. 门禁与收尾
- [x] 定向测试（`flow-modifiers` / `apprentice-track` / `progressive-unlock` / `positive-iaa` / `meta-state` / `cloud-sync` / `stamps-and-daily-prep` / `clear-coins` / `ui-golden` 15/15 零漂移）全绿
- [x] `framework:sync` + `framework:sync:check` + `check:frozen-values` + `pnpm run verify` 实测 **26/27 PASS + 1 FAIL（`check:cocos-mask` 既有陈旧构建产物缺失 2 张主菜单贴图，非本单改动）**
- [x] `production/TASKS.md` 与 `TASKS-DETAIL.md` 已回填 `WXG-T-1351`
- [x] `pnpm run kb:sync -- --task=WXG-T-1351` 已执行并摘录统计（无新增时还原 `knowledge/CHANGELOG.md`）
- [x] 已 `commit` + `push` 并完成 `git ls-remote origin develop` + `git reflog show origin/develop` 取证
