# WXG-T-1188 · tasks — 组内换锚选音不重播

> Base `01bc2815`；用户 12-06 已拍板（AskUserQuestion 四问：Q1 保留 / **Q2 整组只发一次** / Q3 保留 / Q4 三音下行+尾音下坠归 1185）。

## Task 1 · 落码
- [x] 1.1 `beads-game-types.ts` payload + `reanchor?: boolean`（注 1188）。
- [x] 1.2 `beads-game.ts` `_emit('board:selected')` + `reanchor: stillRaised`。
- [x] 1.3 `effects-dispatch.ts` `board:selected` 订阅首行 reanchor 早退 + 注。
- [x] 1.4 `framework:sync` 镜像 + `sync:check`。

## Task 2 · 测试
- [x] 2.1 `audio-dispatch.test.ts` 新例：reanchor=true 零发声 / false 照发。
- [x] 2.2 `selection-anchor.test.ts`：两处 toEqual 补 `reanchor:false` + 新例「抬起完成后换锚 ⇒ true；未抬完 ⇒ false」（`h.advance(0.4)` 越过 `SELECT_LIFT_MS`）。
- [x] 2.3 定向四件绿（113 tests）+ beads 全量 **2345 passed / 7 skipped**。

## Task 3 · 文档
- [x] 3.1 systems-index §4 行 + 头注 v2.15 + changelog v2.15。
- [x] 3.2 audio-events §1 `sfx_select` 行注。
- [x] 3.3 ux-spec §5 错位珠选中行注 + 头注 v1.64。
- [x] 3.4 `check:links` 绿（12-06 实测 OK）。

## Task 4 · 收口
- [ ] 4.1 `pnpm run verify` 26/26。
- [ ] 4.2 台账（头注领号 1188 / 主表行 / DETAIL 节）+ `ctx:build`。
- [ ] 4.3 提交链 + push + `git ls-remote` 取证。
- [ ] 4.4 出码复听（与 1185 二轮共用一次 build + preview）。
