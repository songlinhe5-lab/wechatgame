# WXG-T-1188 · 组内换锚选音不重播（beads-reanchor-silence）— spec

> **Base**：`01bc2815`（develop，1185 听检返修一轮收口 HEAD）。**领号**：WXG-T-1188（下一可用 1189）。
> **来源**：用户 2026-12-06 听检四问拍板——「点到已经抬起的珠子是否还需要叮咚的声音？」⇒ 裁定 **整组只发一次**：已抬起组内换锚（`selectBoardBead` 命中 `stillRaised`）不再重播 `sfx_select`。
> **同批顺带**（1185 二轮返修，见 `beads-timeup-sfx/spec.md §3` 注）：`sfx_timeup` 双音 → **三音下行 C6→E♭5→C5 + 末音 glide 下坠 −4%**（用户判 E♭5 两击版「还是差」）。

## 1. 问题与目标

- 现状：点已抬起组内另一颗珠 = 换锚，视觉不重播斜坡（WXG-T-236 `stillRaised` 判据），但 `board:selected` 事件照发 ⇒ `effects-dispatch` 重播 1.12x 选音 = 用户报的「叮咚」。
- 目标：G1 换锚零发声（整组只在初次选中发一次）；G2 未抬完换锚（斜坡重播）声音照发（声画一致）；G3 事件契约向后兼容（`reanchor?` 可选字段，bot/replay/视觉零影响）。

## 2. 方案（payload 扩展 + 派发门，最小改动）

- `beads-game-types.ts`：`'board:selected'` payload + `reanchor?: boolean`。
- `beads-game.ts`：`_emit('board:selected', { …, reanchor: stillRaised })`（判据与视觉斜坡复位门同源，⛔ 不复制逻辑）。
- `effects-dispatch.ts`：`board:selected` 订阅首行 `if (payload.reanchor) return;`——事件照发（锚转移/`selectedColor`/回放零改动），只拦发声。
- ⛔ 否决案 B（换锚不发事件）：视觉与快照依赖事件驱动，砍事件 = 破坏 §4 契约；案 C（派发端自持状态去重）：模块头注「零实例状态」红线。

## 3. 文件白名单

1. `games/beads/src/game/beads-game-types.ts`
2. `games/beads/src/game/beads-game.ts`（仅 `_emit` 一处 +1 字段）
3. `games/beads/src/game/beads-game/effects-dispatch.ts`（仅 `board:selected` 订阅）
4. `games/beads/cocos/assets/scripts/game/**` 三镜像（`framework:sync` 生成）
5. `games/beads/tests/audio-dispatch.test.ts`（新例）+ `games/beads/tests/selection-anchor.test.ts`（两处 toEqual + 换锚真链新例）
6. `games/beads/design/gdd/systems-index.md §4` 行 + 头注 v2.15 + changelog v2.15
7. `games/beads/design/audio/audio-events.md §1` `sfx_select` 行注
8. `games/beads/design/ux/ux-spec.md §5` 错位珠选中行注 + 头注 v1.64
9. 台账三件 + 本交接包

## 4. 验收判据

| # | 判据 | 类型 |
|---|---|---|
| B1 | `reanchor=true` 注入帧 ⇒ `sfx_select` 零入队；`false/undefined` 照发（`audio-dispatch` 新例） | 机验 |
| B2 | 抬起完成后组内换锚真链 ⇒ payload `reanchor:true`；未抬完 ⇒ false（`selection-anchor` 新例） | 机验 |
| B3 | 既有选音/锚态/回放用例零回归（beads 全量 + `pnpm run verify` 26/26） | 机验 |
| B4 | 真机听检：点已抬起组内珠不再「叮咚」，首选仍有一声 | **人工门** |

## 5. 红线

L1–L5 不动；`HAPTIC_MAP` 零改动（`board:selected` 本就不映射触觉）；§3 冻结数值零改动（仅 §4 契约行）；限流/预算零变化（不发新 clip）。
