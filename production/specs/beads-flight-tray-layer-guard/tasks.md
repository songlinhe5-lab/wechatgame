# Tasks: beads-flight-tray-layer-guard

> 执行端按 `wxgame-handoff-exec` SOP 承接。Base Commit `4bcd99c768fd13a4bdb03700c0b6ef688f61f538`。只补守卫，⛔ 改业务代码。

## Task 列表

- [x] `T1` 读 `spec.md` 全文 + `production/TASKS-DETAIL.md §WXG-T-1169`（用户裁定原话）+ `games/beads/tests/flight-fx.test.ts` M2（L446–477，快照构造与 trayStart/trayEnd 口径）。
- [x] `T2` 按 spec §3 追加 M3 层序守卫（矢量臂 + tint 臂）+ M2 标题「之后」→「之前」。
- [x] `T3` 变异自证（K-089，隔离 worktree，⛔ 主树改源码）：变异 B 必红 ≥1 例、变异 A 仍必红；还原后全绿；记录红例数。
- [x] `T4` 定向 5 文件 + 聚合门禁全绿；`git diff --name-only` 100% 落 spec §4 白名单；⛔ `git add -A`（并发脏文件 K-045：`games/beads/package.json`、`games/breakout/cocos/settings/v2/packages/information.json` 等）。
- [x] `T5` commit + push + `git ls-remote` / `git reflog show origin/develop` 取证；回填本文件与 checklist；通知盲审端复审。
  - **取证（2026-12-05 · Trae）**：施工提交 `38265482`（4 文件 = 守卫测试 + tasks + checklist + pre-commit 重建 ctx 产物）；`git ls-remote origin develop` = `38265482` ✅；`reflog show origin/develop@{0}: update by push` ✅。⛔ 未 `git add -A`，并发脏文件（`games/beads/package.json`、`games/breakout/.../information.json`、未追踪 `.meta` 群）零混入。§5 收尾闭环留盲审 PASS 后。

## Review Fix Queue

- [x] `T-Fix-01` **[P1]** `games/beads/tests/flight-fx.test.ts` — 用户裁定后半句「珠子飞进托盘的槽，需要在托盘上面」（toTray 路 `flightsTray` 容器在 `drawTray` 之后）**零机械覆盖**：盲审变异 B（toTray 调用挪到 `drawTray` 前）下 beads 全量 161 文件 2259 passed / 0 failed 仍全绿（2026-12-05 隔离 worktree 实证）。既有 S7/ux03 只断言容器存在性，存在性 ≠ 层序。业务代码本身逐行核验正确，本单只补守卫。
  - **执行记录（2026-12-05 · Trae）**：新增 M3（`flow04-m3-tray-above`，`FLIGHT_KIND_BOARD_TO_TRAY` progress 0 快照）——矢量臂断 `flightsTray` 起始 > `trayEnd` 且飞行圆在其子树内；tint 臂断 `fx.flight === 1` blit 索引 ∈ (`flightsTray` 起始, 对应 `containerEnd`) 且 > `trayEnd`；M2 标题「之后」→「之前」（断言逐字节未动）。
  - **变异自证（隔离 worktree `/tmp/wt-1169-guard` @`c19b0658`，已删除）**：变异 B（toTray 挪到 `drawTray` 前）⇒ M3 必红 1 例（`expected 236 to be greater than 335`）；变异 A（toGrid 挪到 `drawTray` 后）⇒ M2 必红 1 例、M3 保持绿；两变异 `git checkout` 还原，主树源码零触碰。
  - **门禁**：定向 5 文件 **94/94**（基线 93 + M3，金样 13 态零漂移）；typecheck / check:arch（1 既有 warning）/ check:es5spread 303 文件 / check:frozen-values / framework:sync:check（未动源码，镜像一致）/ check:links / check:tasks 全绿；`verify` **26 PASS / 0 WARN / 0 SKIP / 0 FAIL**。
  - **目标文件**：`games/beads/tests/flight-fx.test.ts`（只追加 `[WXG-T-1169 · T-Fix-01]` 守卫；附带 M2 标题「之后」→「之前」修正 [P2]，⛔ 动既有断言）
  - **修改要求**：spec §3 四条——①矢量臂 `flightsTray` 容器起始索引 > `trayEnd` 且飞行圆在其子树内；②tint 臂在途珠 blit 在 `flightsTray` 子树内；③M2 标题修正；④变异 B 必红自证后还原。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flight-fx.test.ts tests/flow-audit-regressions.test.ts tests/ux03-render-baseline.test.ts tests/play-page.test.ts tests/ui-golden.test.ts && pnpm run typecheck && pnpm run verify`

## 执行端启动指令（可复制）

```
按 wxgame-handoff-exec SOP 执行 production/specs/beads-flight-tray-layer-guard/：
Base Commit 4bcd99c7。只改 games/beads/tests/flight-fx.test.ts（追加 M3 层序守卫 + M2 标题修正），
⛔ 改 play-page.ts / bead-render.ts / 镜像 / 其他测试 / 金样夹具。
变异自证必做：隔离 worktree 把 drawFlights(..., true) 挪到 drawTray 前 ⇒ 新断言必红后还原。
定向 5 文件 + verify 全绿后 commit + push + ls-remote 取证。⛔ git add -A（并发脏文件）。
```