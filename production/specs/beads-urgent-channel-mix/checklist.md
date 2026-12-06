# WXG-T-1183 · checklist — 告急通道混音修复批

## §1 红线自检（逐项核）
- [x] 未触 `.scene/.prefab/.meta`；未改 `palette.ts` / `SAVE_VERSION`。
- [x] 未改冻结常量：`AUDIO_URGENT_BEAT_PERIOD`/`AUDIO_URGENT_MIN_INTERVAL`/`AUDIO_HEARABLE_FLASH_HZ`/`AUDIO_SFX_BASE64_BUDGET_KB` 与 systems-index §3.12 逐字不动（M3 变异跑完已还原 `= TIMER_TICK`，`git status` 无该件）。
- [x] 派发链 `effects-dispatch.ts` 零改动（本批白名单外）。
- [x] 无 `Math.random()`（生成脚本走既有种子 rng 管线）。
- [x] 镜像只由 `framework:sync` 生成，⛔ 手改。
- [x] 越界 / 存量红：只报不修（K-243），登记于 §4。（beads 全量 7 skip = 存量环境性跳过，非本批引入）

## §2 门禁矩阵（全绿才收口）
| 命令 | 期望 | 实测 |
|---|---|---|
| `vitest run tests/audio-asmr-assets.test.ts tests/audio-cadence.test.ts` | 全绿（A1/A3） | ✅ 15+15 |
| beads 全量 vitest | 全绿，派发/A05 例零改动原样过 | ✅ 163 文件 2291 绿（7 skip 存量） |
| `framework:sync` + `framework:sync:check` | 一致 | ✅ |
| `pnpm run check:links` / `check:tasks` | 绿 | ✅ links；tasks 收口时跑 |
| `pnpm run verify` | 全绿 0 SKIP（ui-golden 零漂移 = 不触渲染自证） | ✅ 26/0/0/0 |
| 真机扫码听检 | **A4 人工门**：结论 + 设备型号回写 spec §6 | ✅ **PASS**（2026-12-06 用户扫码：可感知 + 与落座音可区分；§G.7） |

## §3 变异自证（跑完还原，报错原文登记）
| 变异 | 期望 | 实测 |
|---|---|---|
| M1 新 base64 塞回旧 clip（其余表项不动） | `audio-asmr-assets` 或时长/尺寸守卫红 | **实测绿**（15/15 pass）⇒ **守卫缺口**：测试只验帧魔数/预算/键集，无 base64↔配方内容交叉核验；本批新旧尺寸/时长恰等（4.5KB/235ms）故任何表守卫都抓不到。登记另单候选 |
| M2 高频层基频改 <250Hz（如 180） | A2 生成端核对红 / 听检 FAIL 记录 | **逐 bin 红**：330/660 bin 由 0.185/0.072 跌至 ≈0（≥250Hz 合计 0.344→0.086，残值全来自未变异的第二 strike 600Hz）；总量阈值版（hi>0.02）漏检 ⇒ **A2 必须逐 bin 核基频+分音，⛔ 只看总量** |
| M3 动 `AUDIO_URGENT_BEAT_PERIOD` 一处 | cadence/派发断言红（证冻结面有牙） | **红** ✓：`audio-dispatch` 2 例（A05-05/06 限流表 `MIN_INTERVAL = PERIOD−0.1` + A05-11/12/13 心跳间隔 `toBeCloseTo(1.0)`）报错原文即断言失败；跑完还原复绿 |

## §4 边界与并发
- [x] PAUSED 零拍、解除告急停拍（A05-12）：本批未触 ⇒ beads 全量原例绿即抽查通过。
- [x] 首拍边沿 + tick 同帧去重（0.9s 限流）：原例零改动（audio-dispatch A05-11/12/13 全绿）。
- [x] 施工前 `git status` 核对：工作树仅本批六件（配方 + 资产 src/镜像 + 文档三件），无他方 hunk 混入。
- **G3 顺检结论（只登记不改）**：`sfx_reject` 基频 150Hz **低于**辐射下限 180–250Hz，但 partial 2.4/4.9 = 360/735Hz + 第二 strike 296Hz 在地板上方 ⇒ 小喇叭可闻、低频质感薄；1179 扫码仅报心跳不可闻未报 reject = 旁证。如需增肥另单。

## §5 收口
- [x] 台账三处回填（头注 1184 / 主表行 / DETAIL 施工记录）。
- [x] 沉淀候选 0–3 条回传；kb:sync 统计摘入。**候选 2 条暂不入账**：`criteria-measure-evidence`(7999)/`criteria`(7810)/`testing-guard`(7857) 三片全贴 8000 顶 ⇒ 入账需按 INDEX §4 走「标签内再切」批（脚本迁移，另单）；候选 = ①资产表守卫只验帧魔数/预算/键集，无 base64↔配方内容交叉核验（M1 塞旧值全绿实证）②频谱/分量类判据须逐 bin 核基频+分音，总量阈值会被残值分量撑绿（M2 实证）。本批规划侧 kb:sync 统计（1179 批）：新增 3（K-250/251/252）/ 修改 0 / 激活 0 / 归档 0。
- [ ] 提交链 + push + `git ls-remote` 取证。（机械批 `96462bdc` ✓；收口批提交后取证）

## §6 盲审节（盲审端回填）
（待 `wxgame-handoff-review`：range = `752c6bfb..` 施工提交）
