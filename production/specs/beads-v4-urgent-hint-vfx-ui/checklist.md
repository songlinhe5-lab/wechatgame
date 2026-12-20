# Checklist: Wave 1-B · 告急宽光晕两段递进、E1–E3 增强与 M5 进度条

> 关联：`production/specs/beads-v4-urgent-hint-vfx-ui/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1350`

## 1. 契约与白名单
- [ ] 已确认 `WXG-T-1349` 已合并在当前 Base Commit 之前
- [ ] 全部修改严格落在 `spec.md §4` 白名单内（零触碰 `game/**`、`systems/**`、`motion.ts`、`games/beads/package.json`、`detail-tips.ts.meta`）
- [ ] 盘缘光环严格单通道互斥（`M2 预留 > U1 > Lv4 Fever > Lv3 Burst`）
- [ ] 严禁金色靠近珠面；`RANK_DAILY_RULE_LINES` 每日榜 `4200` 文案完好无损
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L3/L5：`games/beads/src` 无 `import 'cc'`；视图只读快照不持状态
- [ ] 真机 Blit 层序：`drawBoardRimHalo` 必打 `back: true`；多目标未做全盘暗罩
- [ ] D1 `reduceMotion` 退化齐全；色值走 `palette.ts` 无新增裸 hex；热路径零分配

## 3. 测试与金样门禁
- [ ] `tests/v4-urgent-hint-vfx-ui.test.ts` 覆盖优先级栈、双钳位、两段摇晃、色盲联动、D1 静退、M1 分流、M5 进度条
- [ ] `ui-golden` 变更已先登 `ui-architecture-beads.md §12` 并由官方脚本重抓（禁手改夹具），菜单族态零漂移
- [ ] `pnpm run typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:links`、`check:tasks` 全绿
- [ ] `pnpm run verify` 全量门禁通过

## 4. 框架镜像与收尾
- [ ] `pnpm run framework:sync` 且 `framework:sync:check` 通过
- [ ] `TASKS.md` / `TASKS-DETAIL.md` 已回填 `WXG-T-1350`（并解锁 `WXG-T-1351` / `WXG-T-1353`）
- [ ] `pnpm run kb:sync -- --task=WXG-T-1350` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push` 并完成 `git ls-remote` + `git reflog show origin/develop` 取证
