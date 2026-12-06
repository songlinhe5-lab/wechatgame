# WXG-T-1185 · checklist — 结束边界音批（beads-timeup-sfx）

## §1 红线自检（逐项核）
- [ ] 未触 `.scene/.prefab/.meta`；未改 `palette.ts` / `SAVE_VERSION`。
- [ ] §3.12 只动 `AUDIO_CLIP_TOTAL` 22→23（v2.14）；`AUDIO_SFX_BASE64_BUDGET_KB` / `AUDIO_SFX_PCM_BUDGET_BYTES` / `AUDIO_URGENT_*` / `TIMER_*` 逐字不动。
- [ ] 派发链只**追加**一条 `level:failed` 订阅（尾部），既有订阅序与 clip 映射逐字保持。
- [ ] 无 `Math.random()`（新配方走 FNV-1a+Mulberry32 既有种子管线）。
- [ ] `audioAssets.ts` 由脚本整表再生成（其余 21 条字节零变化 diff 自证）；镜像只由 `framework:sync` 生成。
- [ ] ux-spec §5 新行与 audio-events §1 行**同批**（「§5 未列不发明」纪律；判例 Q-A05-5 原子批禁拆）。
- [ ] 越界 / 存量红：只报不修（K-243），登记于 §4。

## §2 门禁矩阵（全绿才收口）
| 命令 | 期望 | 实测 |
|---|---|---|
| `gen-sfx.mjs` 再生成 + 逐 bin 自检脚本 | A2：基频+分音 ≥250Hz 逐 bin 有能量；≤capMs | （回填） |
| `vitest run tests/audio-asmr-assets.test.ts tests/audio-dispatch.test.ts tests/audio-cadence.test.ts` | 全绿（A1/A3/A4） | （回填） |
| beads 全量 vitest | 全绿，A05 派发例零改动原样过 | （回填） |
| `framework:sync` + `framework:sync:check` | 一致 | （回填） |
| `pnpm run check:links` / `check:tasks` | 绿 | （回填） |
| `pnpm run verify` | 全绿 0 SKIP（ui-golden 零漂移 = 不触渲染自证） | （回填） |
| 真机扫码听检 | **A7 人工门**：可闻 / 可区分 / 中性，结论 + 设备回写 spec §6 | （回填） |

## §3 变异自证（跑完还原，报错原文登记）
| 变异 | 期望 | 实测 |
|---|---|---|
| M1 配方基频改 <250Hz（如 180） | A2 逐 bin 红（1183 M2 同谱） | （回填） |
| M2 删 `level:failed` 订阅一行 | audio-dispatch 新例红（证派发判据有牙） | （回填） |
| M3 `AUDIO_CLIP_TOTAL` 改 23 但 SPEC_CLIPS 不加 | A05-24/长度断言红（账本闭合有牙） | （回填） |
| M4 手工改 `sfx_timeup` base64 一个字符 | `audio-asmr-assets` 帧魔数/尺寸守卫红（⚠ 1183 M1 已证无内容交叉核验 = 已知缺口，只验魔数级） | （回填） |

## §4 边界与并发
- [ ] 归零帧与心跳末拍同帧并发（2 声 ≤6）：audio-cadence 密度断言原样绿；听检若判糊走 spec §8 回退案（另裁不预设）。
- [ ] 续时（`onRewarded`）后再归零 = 第二次 `level:failed` ⇒ 应再发一次（状态机天然单次触发语义）；测试覆盖两局两发。
- [ ] 施工前 `git status` 核对：systems-index 工作树必须干净（Neon 1184 返工 `M` 件已入库后才动，K-045）；本批提交 pathspec 逐件列名，⛔ `-A`。
- [ ] sprint 终局同边沿（Q3=A）：`levelId='sprint'` 帧发声含在 A3 新例。

## §5 收口
- [ ] 台账三处回填（头注 1186 / 主表行 / DETAIL 施工记录）+ `check:tasks` 绿。
- [ ] 沉淀候选 0–3 条回传（三分片贴顶 ⇒ 只回传不入账，INDEX §4 再切批另单）；`kb:sync --task=WXG-T-1185` 统计摘入会话结论。
- [ ] 提交链 + push + `git ls-remote origin develop` 取证（判例 K-142，⛔ 靠 `git status` 推定）。

## §6 盲审节（盲审端回填）
（待 `wxgame-handoff-review`：range = `b6f74f0e..` 施工提交）
