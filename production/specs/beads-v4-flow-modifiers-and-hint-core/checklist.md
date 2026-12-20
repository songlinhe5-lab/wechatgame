# Checklist: Wave 1-A · v4 心流修饰器安全钳位、残局拆雷与交互核心

> 关联：`production/specs/beads-v4-flow-modifiers-and-hint-core/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1349`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零触碰 `view/**`、`rank-panel.ts`、`bead-material-feedback.ts`、`games/beads/package.json` 与 `detail-tips.ts.meta`）
- [ ] `RunFlowModifiers` 禁含 `lowMidComboGraceSec` 与 `flowActionScoreBonus`，中盘全项 `>= 4500ms`
- [ ] `arcGateStars(9) === 21`，匠人订单 `combo-flow` 校准为 `32` 颗，20s 退避已废除
- [ ] 快照新字段均已精确登记进 `PLAY_SHARD_FIELDS` / `FX_SHARD_FIELDS` 且与 `spec.md §3.4` 一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 零改动，`games/beads/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；快照只读投影、视图不持状态
- [ ] 热路径零不必要分配（`pickBestNextHint`、`snapshot-projection`、`feedback-fx` 均复用预分配槽位）

## 3. 测试覆盖与自动化门禁
- [ ] `tests/flow-modifiers.test.ts` 真实覆盖 I-1 钳位、0 阶双态、废 20s 退避、连错/盲点轻提示、残局双口径、满槽绕行、`void` 取消选中、`+2s` 迟滞、3 埋点
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `tests/ui-golden.test.ts` **13/13 零漂移**（默认 `showLocateHint === false`）
- [ ] `pnpm run verify` 全量门禁通过

## 4. 框架镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1349` 完成状态（并解锁 `WXG-T-1350`）
- [ ] `pnpm run kb:sync -- --task=WXG-T-1349` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证
