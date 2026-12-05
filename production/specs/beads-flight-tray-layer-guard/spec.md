# Spec: beads-flight-tray-layer-guard（WXG-T-1169 回溯盲审 T-Fix 修复包）

- **Task ID**: WXG-T-1169（用户直报 bug 单，无原始三件套；本包按 `WXG-T-1154` 回溯盲审 FAIL → 落修复交接包先例创建）
- **Base Commit**: `4bcd99c768fd13a4bdb03700c0b6ef688f61f538`（盲审时 HEAD = origin/develop）
- **被审施工提交**: `449d0089e0c2a6fe19c7300046b307dd06d03763`（range `06ece900..449d0089`，单提交 12 文件）
- **契约真源**: 用户 2026-12-04 裁定（`production/TASKS-DETAIL.md §WXG-T-1169`）：「珠子飞进珠面的槽，需要在托盘下面；珠子飞进托盘的槽，需要在托盘上面」。

## 1. 背景与盲审结论

1169 施工把 `drawFlights` 按目的地拆两路：`toTray=false`（tray→board / board→board）画在 `drawTray` **前**且不开容器；`toTray=true`（board→tray）开容器 `flightsTray` 画在 `drawTray` **后**。业务实现逐行核验**正确**（含 Cocos 镜像一致、`fx.flight` 标记零泄漏）。

首轮回溯盲审（2026-12-05，Neon）判 **FAIL**：P0×0 / **P1×1** / P2×1。

## 2. 缺陷清单（变异实证，隔离 worktree @Base Commit）

- **[P1-1] toTray 半句裁定零机械覆盖**：把 `drawFlights(builder, snap, inks, true)` 挪到 `drawTray` 之前（违反「飞进托盘的槽在托盘上面」），beads **全量 161 文件 2259 passed / 0 failed / 7 skipped 仍全绿**。既有断言只覆盖：M2 = toGrid 矢量圆在托盘容器**之前**（变异 A 实证必红 ✓）；S7 / ux03 = `flightsTray` 容器**存在性**与 `fx.flight` 排除 ⇒ 存在性 ≠ 层序。同 K-242 / 1172 T-Fix-01「验收场景无守卫」教训族。
- **[P2-1] M2 标题陈旧**：`flight-fx.test.ts:446` 标题仍写「且命令位于托盘**之后**」，与 1169 反转后的断言（之前，L471–476）矛盾，误导后续维护。

## 3. 修复契约（只补守卫，⛔ 改业务代码）

在 `games/beads/tests/flight-fx.test.ts` 追加 `[WXG-T-1169 · T-Fix-01]` 层序守卫（建议 M2 同 describe 内新增 M3，构造 `FLIGHT_KIND_BOARD_TO_TRAY` 活跃飞行快照，参照 M2 的快照构造法）：

1. **矢量臂**（无 tint）：`flightsTray` 容器起始命令索引 **>** `tray` 容器结束索引（`trayEnd`，口径同 M2 L464–467）；且该飞行珠矢量圆位于 `flightsTray` 容器子树内。
2. **tint 臂**（`setBeadTintRuntime` 给 `tex:bead`）：在途珠 blit 位于 `flightsTray` 容器子树内（容器起始之后、对应 `containerEnd` 之前），即容器子树整体在托盘之后 ⇒ 真机压过面板（P0-6 语义）。
3. **M2 标题修正**：「之后」→「之前」（仅标题字符串，⛔ 动断言）。
4. **变异自证（必做，K-089）**：在隔离 worktree 把 `toTray=true` 调用挪到 `drawTray` 之前 ⇒ 新断言**必红**；还原后全绿。记录变异 diff 与红例数。

## 4. 文件变更白名单（硬）

| 文件 | 动作 |
|---|---|
| `games/beads/tests/flight-fx.test.ts` | 只追加 T-Fix-01 守卫 + M2 标题修正；⛔ 删/放宽既有断言 |
| `production/specs/beads-flight-tray-layer-guard/{spec,tasks,checklist}.md` | 勾选与记录回填 |
| `production/TASKS.md` / `production/TASKS-DETAIL.md` | 1169 状态回填（收口时） |

⛔ 白名单外一律 P0 越界。特别地：`games/beads/src/view/**`、`games/beads/cocos/**`（无源码改动 ⇒ 无镜像改动）、其余测试与金样夹具、`games/beads/package.json`（并发会话脏文件，K-045）、`games/breakout/**`。

## 5. Out of Scope

- `play-page.ts` / `bead-render.ts` 业务逻辑（盲审逐行核验正确，变异 A 证明 toGrid 半侧已有牙）。
- 飞行音阶 / 触底门 / 相机等 1154 已收口域。
- 1172/1175 focus-dim 域。

## 6. 验收场景（WHEN/THEN）

1. WHEN Base Commit 原样 THEN 新守卫全绿（正例）。
2. WHEN 变异 B（toTray 路挪到 `drawTray` 前）THEN 新守卫必红 ≥1 例（负例自证）。
3. WHEN 变异 A（toGrid 路挪到 `drawTray` 后）THEN M2 仍必红（既有牙不回归）。
4. WHEN 定向 5 文件（flight-fx / flow-audit-regressions / ux03-render-baseline / play-page / ui-golden）+ `pnpm run verify` THEN 全绿，金样 13 态零漂移、夹具零改动。
5. WHEN `git diff --name-only` THEN 100% 落 §4 白名单。