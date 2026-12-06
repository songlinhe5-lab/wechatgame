# WXG-T-1185 · checklist — 结束边界音批（beads-timeup-sfx）

## §1 红线自检（逐项核）
- [x] 未触 `.scene/.prefab/.meta`；未改 `palette.ts` / `SAVE_VERSION`。**实测**：`git show --name-only 61e88225 faf9f23f` = 20 件，逐件对照 spec §4 白名单全落位（ctx 三件 = `ctx:build` 机械产物，见 §4）。
- [x] §3.12 只动 `AUDIO_CLIP_TOTAL` 22→23（v2.14）；`AUDIO_SFX_BASE64_BUDGET_KB` / `AUDIO_SFX_PCM_BUDGET_BYTES` / `AUDIO_URGENT_*` / `TIMER_*` 逐字不动（`check:frozen-values` 绿，verify 26 项内）。
- [x] 派发链只**追加**一条 `level:failed` 订阅（尾部），既有订阅序与 clip 映射逐字保持（effects-dispatch diff = import +1 行 + 尾部订阅 +2 注释行，L71 触觉表与 A05-12 心跳腿零改动）。
- [x] 无 `Math.random()`（新配方走 FNV-1a+Mulberry32 既有种子管线；check:arch 绿）。
- [x] `audioAssets.ts` 由脚本整表再生成（其余 21 条字节零变化 diff 自证，tasks 2.1 实测）；镜像只由 `framework:sync` 生成（sync:check 绿）。
- [x] ux-spec §5 新行与 audio-events §1 行**同批**（同落 `61e88225`，判例 Q-A05-5 原子批禁拆）。
- [x] 越界 / 存量红：只报不修（K-243），登记于 §4。本批唯一红 = typecheck（A05-28 归零腿 TS2367 收窄，**本批引入**）⇒ 已修 `faf9f23f`，非存量。

## §2 门禁矩阵（全绿才收口）
| 命令 | 期望 | 实测 |
|---|---|---|
| `gen-sfx.mjs` 再生成 + 逐 bin 自检脚本 | A2：基频+分音 ≥250Hz 逐 bin 有能量；≤capMs | ✅ 6 bin（1046.5/783.99 + 3.9×/9.2× 分音）全 PASS；180Hz 泄漏 0.07%；380ms ≤ 400ms（`/private/tmp/timeup-a2-check.mjs`，用后即删） |
| `vitest run tests/audio-asmr-assets.test.ts tests/audio-dispatch.test.ts tests/audio-cadence.test.ts` | 全绿（A1/A3/A4） | ✅ 3 files / 75 tests |
| beads 全量 vitest | 全绿，A05 派发例零改动原样过 | ✅ 164 files / 2306 passed（7 skipped = 存量口径） |
| `framework:sync` + `framework:sync:check` | 一致 | ✅（tasks 2.5 + verify 内 sync:check 绿） |
| `pnpm run check:links` / `check:tasks` | 绿 | ✅（verify 内双绿；台账回填后复跑） |
| `pnpm run verify` | 全绿 0 SKIP（ui-golden 零漂移 = 不触渲染自证） | ✅ **26/26 全绿 0 SKIP**（三轮：一轮 24/26 → typecheck 红修 `faf9f23f`；二轮 25/26 = ctx:check 对 HEAD 校验遇台账未提交；三轮收口提交 `6ed5828c` 后全绿） |
| 真机扫码听检 | **A7 人工门**：可闻 / 可区分 / 中性，结论 + 设备回写 spec §6 | 🔄 一轮听检 12-06：可闻 ✓、与心跳可区分 ✓、**「无可惜感」⇒ 配方返修**（下表）；待复听 |

**听检返修复跑（2026-12-06，E♭5 叹息音型）**：
- A2 逐 bin：6 bin（1046.5/622.25 + 3.9×/9.2×）全 PASS，180Hz 泄漏 0.09%，380ms ≤ 400ms（`/private/tmp/t1185-a2-check.mjs`，用后即删）。
- 再生成 diff 自证：仅时间戳 + `sfx_timeup` 行，其余 21 条字节零变化；base64 总量 **119.7 KB** 不变（余量 0.3 KB）。
- 定向三件 75 绿；beads 全量 **166 files / 2338 passed**（7 skipped，增量为 1186/1187 批测试）；`framework:sync:check` 一致；`check:links` 绿。
- 变异 M1–M4 不复跑（派发链/账本/守卫面零改动，仅 DSP 数值参变）。
- **二轮返修 12-06**（用户判两击版「还是差」）：三音下行 C6→E♭5→C5 + 末音 glide 下坠 −4%；A2 **9 bin 全 PASS**（180Hz 泄漏 0.27%、380ms）；diff 仍 = 时间戳 + timeup 行、119.7KB 不变；定向四件 113 绿（含 1188 新例）。

## §3 变异自证（跑完还原，报错原文登记）
| 变异 | 期望 | 实测 |
|---|---|---|
| M1 配方基频改 <250Hz（如 180） | A2 逐 bin 红（1183 M2 同谱） | ✅ 红：`low 180Hz \|X\|=1.07e+4 leak=43101.84% FAIL`，且 1046.5/783.99 主 bin 塌缩 1.08e4→1.06e1；还原后 A2 PASS |
| M2 删 `level:failed` 订阅一行 | audio-dispatch 新例红（证派发判据有牙） | ✅ 红 3/4：A05-28 注入帧 / sprint 同边沿 / 两局两发三例 `expected 0 to be 1`（静音门控例不受影响 = 门控在订阅前，符合设计）；还原绿 |
| M3 `AUDIO_CLIP_TOTAL` 改 23 但 SPEC_CLIPS 不加 | A05-24/长度断言红（账本闭合有牙） | ✅ 红 2：A05-24「§1 的 id 全部在 tuning 有常量…」+「挂载不改变闭合集：voice 表仍是 23 个 id」；还原绿 |
| M4 手工改 `sfx_timeup` base64 一个字符 | `audio-asmr-assets` 帧魔数/尺寸守卫红（⚠ 1183 M1 已证无内容交叉核验 = 已知缺口，只验魔数级） | ✅ 红：`sfx_timeup 非合法 MPEG 帧: expected false to be true`（改首三字符破 sync word）；⚠ 确认已知缺口 = 中段任意字符改动不红（无内容哈希交叉核验）；还原绿 |

## §4 边界与并发
- [x] 归零帧与心跳末拍同帧并发（2 声 ≤6）：audio-cadence 密度断言原样绿（75 tests 内）；听检若判糊走 spec §8 回退案（另裁不预设）。
- [x] 续时（`onRewarded`）后再归零 = 第二次 `level:failed` ⇒ 应再发一次（状态机天然单次触发语义）；测试覆盖两局两发（A05-28 第三例，`toHaveLength(2)`）。
- [x] 施工前 `git status` 核对：systems-index 工作树干净（Neon 1184 返工 `8961cda2` 已入库，tasks 3.4）；本批提交 pathspec 逐件列名（`61e88225` / `faf9f23f`），⛔ `-A`。
- [x] sprint 终局同边沿（Q3=A）：`levelId='sprint'` 帧发声含在 A3 新例（A05-28 第二例绿）。
- [x] 并发披露（K-045）：区间内并发 merge `0c40e1a4`（Neon 1184 轨，合并 origin/develop 串流）改写了本批施工提交哈希（`a116b934`→`61e88225`，内容一致）；`faf9f23f`（typecheck 返修 + ctx 索引重建三件 `ctx/index.json`/`BUDGET.md`/`hot-files.md`）为 rebase 后索引过期的机械修复，ctx 三件不在 spec §4 白名单 = `ctx:check` C 项修复提示要求的标准动作，登记于此。**收口期再并发**：Neon 领走 1186（`f70da933`，本批头注原预留 1187 未涉）⇒ 台账两处冲突手工合并（1186 行/节保留 + 1185 状态更新），ctx 三件 rebase 取任一侧后 `ctx:build` 统一重建（`b91a6aba`）。

## §5 收口
- [x] 台账三处回填（头注 1186 / 主表行 / DETAIL 施工记录）+ `check:tasks` 绿。
- [x] 沉淀候选 0–3 条回传（三分片贴顶 ⇒ 只回传不入账，INDEX §4 再切批另单）；`kb:sync --task=WXG-T-1185` 统计 = **活跃 249 / 新增 0 / 修改 0 / 归档 0**（nextId 253）。
- [x] 提交链 + push + `git ls-remote origin develop` 取证（判例 K-142，⛔ 靠 `git status` 推定）。**实测**：链 = `d4c09fef`（收口回填）→ `57b18bc6`（verify 终态）→ `b91a6aba`（rebase 后 ctx 重建），rebase 越过 Neon 并发 `f70da933`（1186 领号，K-046 撞号披露见 §4）；`git ls-remote origin develop` = `b91a6aba` ✓。

## §6 盲审节（盲审端回填）
（待 `wxgame-handoff-review`：range = `b6f74f0e..` 施工提交，现 HEAD = 收口提交）
