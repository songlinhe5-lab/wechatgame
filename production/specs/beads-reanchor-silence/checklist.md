# WXG-T-1188 · checklist — 组内换锚选音不重播

## §1 红线自检
- [x] 未触 `.scene/.prefab/.meta` / `palette.ts` / `SAVE_VERSION` / §3 冻结值。
- [x] 事件语义不变：`board:selected` 照发，仅派发侧拦声（视觉/快照/回放零影响）。
- [x] 无 `Math.random()`；无新 clip；限流表零改动。

## §2 门禁矩阵
| 命令 | 期望 | 实测 |
|---|---|---|
| 定向四件 vitest | 全绿（含 B1/B2 新例） | ✅ 4 files / 113 tests |
| beads 全量 vitest | 全绿零回归 | ✅ **2345 passed ｜ 7 skipped**（12-06 复跑） |
| `framework:sync:check` | 一致 | ✅（镜像含 reanchor/三音注释，逐件 grep 核验） |
| `pnpm run verify` | 26/26 0 SKIP | ⏳ 待跑 |
| 真机听检 B4 | 换锚不响 / 首选一响 | ⏳ 待用户扫码 |

## §3 变异自证
- [ ] M1 删派发门 `if (reanchor) return` ⇒ B1 红（audio-dispatch 新例）。
- [ ] M2 `_emit` 去掉 `reanchor` 字段 ⇒ B2 红（selection-anchor 真链例）。

## §4 并发披露
- 与 1185 二轮返修同工作树施工（`gen-sfx.mjs`/`audioAssets.ts`/设计文档 timeup 行 = 1185 面）；`audio-events.md`/`ux-spec.md` 两批行交织同文件 ⇒ 按文件拆提交不可行，合并一笔双号提交（fix(beads) 1185+1188），归属以行内 `[WXG-T-1185]`/`[WXG-T-1188]` 注为凭。
