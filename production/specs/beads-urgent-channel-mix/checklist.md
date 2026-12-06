# WXG-T-1183 · checklist — 告急通道混音修复批

## §1 红线自检（逐项核）
- [ ] 未触 `.scene/.prefab/.meta`；未改 `palette.ts` / `SAVE_VERSION`。
- [ ] 未改冻结常量：`AUDIO_URGENT_BEAT_PERIOD`/`AUDIO_URGENT_MIN_INTERVAL`/`AUDIO_HEARABLE_FLASH_HZ`/`AUDIO_SFX_BASE64_BUDGET_KB` 与 systems-index §3.12 逐字不动（数值真源纪律）。
- [ ] 派发链 `effects-dispatch.ts` 零改动（本批白名单外）。
- [ ] 无 `Math.random()`（生成脚本走既有种子 rng 管线）。
- [ ] 镜像只由 `framework:sync` 生成，⛔ 手改。
- [ ] 越界 / 存量红：只报不修（K-243），登记于 §4。

## §2 门禁矩阵（全绿才收口）
| 命令 | 期望 |
|---|---|
| `vitest run tests/audio-asmr-assets.test.ts tests/audio-cadence.test.ts` | 全绿（A1/A3） |
| beads 全量 vitest | 全绿，派发/A05 例零改动原样过 |
| `framework:sync` + `framework:sync:check` | 一致 |
| `pnpm run check:links` / `check:tasks` | 绿 |
| `pnpm run verify` | 全绿 0 SKIP（ui-golden 零漂移 = 不触渲染自证） |
| 真机扫码听检 | **A4 人工门**：结论 + 设备型号回写 spec §6 |

## §3 变异自证（跑完还原，报错原文登记）
| 变异 | 期望 | 实测 |
|---|---|---|
| M1 新 base64 塞回旧 clip（其余表项不动） | `audio-asmr-assets` 或时长/尺寸守卫红 | （施工填） |
| M2 高频层基频改 <250Hz（如 180） | A2 生成端核对红 / 听检 FAIL 记录 | （施工填） |
| M3 动 `AUDIO_URGENT_BEAT_PERIOD` 一处 | cadence/派发断言红（证冻结面有牙） | （施工填） |

## §4 边界与并发
- [ ] PAUSED 零拍、解除告急停拍（A05-12）：本批未触 ⇒ 抽查一例绿即可。
- [ ] 首拍边沿 + tick 同帧去重（0.9s 限流）：原例零改动。
- [ ] 施工前 `git status` 核对；他方在途件（ctx 生成件按钩子机制随行，口径同 1181/1182 盲审）⛔ 裹挟。

## §5 收口
- [ ] 台账三处回填（头注 1184 / 主表行 / DETAIL 施工记录）。
- [ ] 沉淀候选 0–3 条回传；kb:sync 统计摘入。
- [ ] 提交链 + push + `git ls-remote` 取证。

## §6 盲审节（盲审端回填）
（待 `wxgame-handoff-review`：range = `752c6bfb..` 施工提交）
