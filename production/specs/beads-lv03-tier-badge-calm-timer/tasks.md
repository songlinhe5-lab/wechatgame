# Tasks · beads-lv03-tier-badge-calm-timer（WXG-T-1179）

## 执行端启动指令（一键复制给 Trae / Qoder / Cursor / CodeBuddy）

```
触发 wxgame-handoff-exec，承接 production/specs/beads-lv03-tier-badge-calm-timer/ 交接包（WXG-T-1179，Base Commit 0c874256）。
先读 spec.md §3 契约与 §4 硬白名单、§5 Out of Scope；按 tasks.md T1→T8 拓扑施工。
红线：L1–L5（AGENTS.md §3）；⛔ 每帧 difficultyOf / 每帧 new；⛔ 手改金样本 sha；⛔ 触碰白名单外文件。
每 SubTask 完成跑其验证命令；T6 重抓须在干净 worktree 锚点；收尾跑 pnpm run verify + check:links + check:tasks + check:golden-reg，
回填 checklist.md 与 production/TASKS.md / TASKS-DETAIL.md，commit + push 并回传工具调用清单（命令 + 退出码 + 关键读数）。
```

---

## T1 · tuning 三常量（几何/表现真源先行）

- **目标文件**：`games/beads/src/config/tuning/gameplay.ts`、`level-select.ts`、`level-detail.ts`
- **改法**：
  - gameplay.ts：`TIMER_URGENT_T` 邻位新增 `export const TIMER_CALM_FRAC = 0.5;` + 注释「前半哑色分界（表现层），⛔ 不进 systems-index §3」。
  - level-select.ts：`cellArt` 内新增 `tierBadge: { h: 24, r: 8, padX: 6 }` + 注释指向 spec §3.1。
  - level-detail.ts：`LEVEL_DETAIL_GEO` 新增 `caption: { yDown: 831 }` + 净空注释（805/858 之间）。
- **验证**：`pnpm run typecheck`

## T2 · shell 投影 + MetaViewData 三 optional 字段

- **目标文件**：`games/beads/src/view/meta-types.ts`、`games/beads/src/game/beads-shell.ts`
- **改法**：
  - meta-types.ts：`wallTierBadges?: readonly (string | undefined)[]`、`detailColorCount?: number`、`detailBeadCount?: number`（注释标 WXG-T-1179 与 L5 约束）。
  - beads-shell.ts:1590-1591 墙序重建同处：缓存 `_wallTierBadges`（逐槽 `difficultyOf(level).tier >= 2 ? LABELS[tier] : undefined`；⛔ 每帧重算）；1930-1932 投影段按引用赋 `v.wallTierBadges`。
  - beads-shell.ts:1170-1173 开详情段：复用同一次 `difficultyOf` 结果投影 `.c`/`.n` 到两新字段。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-menu-wall.test.ts tests/meta-level-detail.test.ts`

## T3 · 选关 VM + 角标绘制腿

- **目标文件**：`games/beads/src/view/level-select-view-model.ts`、`games/beads/src/view/meta-widgets.ts`
- **改法**：VM 接口 + create 初始化 + update 一行 `c.tierBadge = data.wallTierBadges?.[slot]`；`drawLevelSelectCell` 按 spec §3.1 公式画 rect+text（饰层 'hud' 段内、星带之后）；几何全读 `LEVEL_SELECT_GEO.cellArt`（K-085）。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/level-select-view-model.test.ts tests/arc-level-select-page.test.ts tests/arc-wall-locked.test.ts`
- **新增断言**（spec §6.1/6.2）：难/超难格恰 rect+text 各 1、简单格零命令、锁格零命令、缺投影零 throw、九格对象复用。

## T4 · 详情橱窗说明行腿

- **目标文件**：`games/beads/src/view/meta-level-detail-page.ts`
- **改法**：双标签段后追加说明行：两字段齐 ⇒ center 文字于橱窗轴（`plate.x + (377.5 − GEO.plate.x)`）、y 换算读同文件双标签 `DIFF_DY`/`TIME_DY` 既有换算式同口径（⛔ 不另造第二套换算）；模板 `` `${c} 色 · ${n} 豆` ``；缺省零命令。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-level-detail.test.ts tests/level-detail-showcase.test.ts tests/showcase-single.test.ts`
- **新增断言**（spec §6.5/6.6）：说明行恰 1 条、净空 ≥15、缺字段零命令、largeText 字号不变；共享腿切片守卫随新命令更新（⛔ 删断言凑绿）。

## T5 · 倒计时前半哑色

- **目标文件**：`games/beads/src/view/play-page.ts`
- **改法**：spec §3.2 两行（calm guard + timerColor 三元）；⛔ iconColor/脉冲/几何不动。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts tests/stars-total-hud.test.ts`
- **新增断言**（spec §6.3/6.4）：开局 textDim / 40% text / ≤10s danger 三腿 + timeTotal=0 不 NaN。

## T6 · 金样本重抓批 + §12 登记（T1–T5 提交后）

- **目标文件**：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`docs/architecture/ui-architecture-beads.md`
- **改法**：
  1. T1–T5 完成并 commit 得锚点 A；`git worktree add --detach .worktrees/wt-1179-golden A`；
  2. 在干净检出内跑复取器（spec §3.4 命令，`WXG298_SOURCE_REV` = A 短哈希），连跑两遍 sha 自证；
  3. 夹具整份回拷主树；§12 追加登记行（日期 2026-12-05、任务号、两因归因、实测漂移态清单）；
  4. 移除 worktree。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts` + `pnpm run check:golden-reg`

## T7 · 设计文档三件注记

- **目标文件**：`games/beads/design/ux/ux-spec.md`、`level-detail-spec.md`、`arc-level-select-spec.md`
- **改法**：ux-spec 版本头 v1.62 + HUD 行注记「前半哑色 TIMER_CALM_FRAC」；level-detail-spec 新增 §14 说明行（几何/文案/缺省/验收引 spec §6）；arc-level-select-spec 新增角标节（仅难/超难、图案槽右上角、锁格不挂、T-1135 空间裁定解除范围）。
- **验证**：`pnpm run check:links`

## T8 · 收尾闭环

- **目标文件**：`production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/specs/beads-lv03-tier-badge-calm-timer/checklist.md`
- **改法**：回填完成状态与验证读数；`pnpm run kb:sync -- --task=WXG-T-1179` 摘录沉淀统计；全量门禁 `pnpm run verify` + `check:links` + `check:tasks`；commit + push + `git ls-remote` / `git reflog show origin/develop` 双取证。
- **验证**：上述命令退出码全 0（⛔ SKIP 当 PASS）。

---

## Review Fix Queue

（盲审端追加 T-Fix-01..N 占位；执行端 ⛔ 自填自勾）