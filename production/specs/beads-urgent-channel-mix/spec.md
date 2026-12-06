# WXG-T-1183 · 告急通道混音修复批（beads-urgent-channel-mix）— spec

> **Base**：`752c6bfb`（develop，2026-12-06）。**领号**：WXG-T-1183（下一可用 1184）。
> **来源**：WXG-T-1179 真机扫码复验发现「告急心跳真机听不见」→ 教训已入账 K-250/K-251/K-252（`pnpm run kb:sync --task=WXG-T-1179`，2026-12-06）。
> **设计点已拍板（2026-12-06 用户）**：**Q1 = A 双层心跳**（低频 lub-dub 保留降增益 + 新增 ≥250Hz 敲击层）；**Q2 = A 维持 170Hz + 设备轴注**。T0 门已开，执行端可按 tasks.md 动工。

## 1. 问题与目标

**现象（真机）**：倒计时告急段 1Hz 心跳在手机上**不可感知**；同时 BGM 按「禁用 <170Hz 给心跳让位」执行多年——让出来的低频位没人放得出来，**让了个空位**（K-250）。

**代码事实（本 spec 取证，全部现读）**：

| 件 | 事实 | 出处 |
|---|---|---|
| 心跳合成 | lub `strike(t=0, 98→62Hz, g=0.55)` + dub `strike(t=140ms, 82→80Hz, g=0.42)`，partials `[1,2.1]`（二次分音 ≈172–206Hz），末端 `lowpass 380Hz` | [gen-sfx.mjs](../../../my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs) `sfx_urgent_beat` |
| 时长/体积 | 235 ms / 4.5 KB（capMs 1000） | `audioAssets.ts::AUDIO_ASSET_DURATIONS_MS/_SIZES` |
| 派发 | `timer:urgent` 边沿首拍 + `timer:tick ∧ remaining≤TIMER_URGENT_T` 后续拍；周期 = `AUDIO_URGENT_BEAT_PERIOD`(=TIMER_TICK 1.0s)，限流 0.9s | [effects-dispatch.ts](../../../games/beads/src/game/beads-game/effects-dispatch.ts) L196-200；`tuning/audio.ts` L78-80 |
| 让位线 | BGM 全曲「禁用 <170Hz，低频位留给 `sfx_reject` 与 1Hz 心跳」 | `design/audio/bgm-main-composition.md` §2.1/§4 汇总 |
| 同根因先例 | r12 诊断：pad F3–F4 因「手机/笔记本小喇叭 <300Hz 几乎不辐射」上移八度 F4–C5 | 同上 L330-351 |
| 设备物理 | 真机小喇叭辐射下限 ~180–250Hz（1179 扫码实测） | K-250 |

**harness 侧为何全绿**：A05 判据全部是事件/时域/预算断言，无频谱与辐射可感知维度（K-251）⇒ 本批验收必须含**真机扫码人工听检门**。

**目标**：
- G1 告急心跳在真机小喇叭可感知（ lub-dub 轮廓仍在，1Hz 周期与派发链零改动）。
- G2 让位规则补「设备辐射下限」轴并登记实测注，防后续批次照纸面线重排（K-250-③）。
- G3 `sfx_reject`（185ms「咚」）同坑顺检：若其主能量同样低于辐射下限，只登记不改（另单）。

## 2. 范围与红线

- 数值真源 `design/gdd/systems-index.md §3.12`：本批**不改任何冻结常量**（周期/限流/节拍红线全部原样）；新音的包络数值属 `audio-events §4.3 [TODO]` 设计值，非 §3 冻结面。
- 工程铁律：L1–L5；生成脚本非热路径，但 `audioAssets.ts` 仍是纯数据表；⛔ `Math.random()`（脚本内 rng 用现有种子管线）。
- 音频生成纪律（K-251）：harness/单测绿 ≠ 完工，真机听检是 G1 的唯一有效判据。
- 存量/环境红只报不修（K-243）。

## 3. 设计点（待拍板）

### 3.1 Q1 心跳修复形态

| 选项 | 内容 | 代价 |
|---|---|---|
| **A 双层心跳（推荐）** | 保留低频 lub-dub 层（增益 0.55/0.42 → 约 0.35/0.28，好设备加成）+ 新增高频敲击层（t=0/140ms，基频 ~330→300Hz，partials `[1,2]`，短 decay ≤40ms）；`lowpass 380` 放宽至 ~1200 或分层滤波 | 体积 +~1KB（预算 120KB 余量 ~7KB）；小喇叭靠敲击层可闻 |
| B 基频上移 | lub-dub 基频 98/82 → 262/220Hz（保持 strike 结构），lowpass 相应上移 | 心跳「闷锤」听感变「敲木」，情绪曲线偏离 audio-spec §1「温和」；体积不变 |
| C 只修文档+视觉 | 承认小喇叭心跳不可闻，紧张感改由视觉独担 | 违背「设计要承载就须可感知」；audio-spec 静音可玩红线本已保证视觉独担可行，但听觉通道整体放弃 ⇒ 不推荐 |

### 3.2 Q2 BGM 让位线

| 选项 | 内容 |
|---|---|
| **A 维持 170Hz + 设备轴注（推荐）** | 让位线在好设备上仍成立；文档补「该让位在小喇叭设备上因辐射下限而空位」实测注 + Q1 落地后心跳高频层与 BGM 220–1200Hz 主能量区的避让说明 |
| B 抬至 250Hz | 与辐射下限对齐，但 BGM 音域表（T1/T2/T3 pad 下限）连锁改动面大，且好设备低频位白白让出 |

## 4. 文件白名单（越界即停回报）

1. `my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`（配方，仅 `sfx_urgent_beat` 函数体 + 注）
2. `games/beads/src/config/audioAssets.ts`（该 clip base64 + SIZES/DURATIONS 表项，脚本再生成）
3. `games/beads/cocos/assets/scripts/game/config/audioAssets.ts`（`framework:sync` 生成，⛔ 手改）
4. `games/beads/design/audio/audio-events.md`（§1/§2 心跳行包络注）
5. `games/beads/design/audio/bgm-main-composition.md`（让位线设备轴注；§4 汇总表同句加注）
6. `games/beads/design/audio/audio-spec.md`（§情绪曲线/§混音小节心跳可感知注）
7. `games/beads/tests/audio-asmr-assets.test.ts`（**仅当**预算数值需动；优先不动）
8. `production/qa/beads/`（G4 听检记录追加）
9. 台账三件 + 本交接包

## 5. Out of Scope

- 派发链与冻结常量（`timer:*` 事件、`AUDIO_URGENT_*`、`AUDIO_HEARABLE_FLASH_HZ`）；
- BGM 音频文件重制（本批只改文档注；若 Q1=A 后仍掩蔽，另单）；
- `sfx_reject` 修复（G3 只检不改）；
- `.scene/.prefab/.meta`、金样夹具（本批不触渲染帧 ⇒ ui-golden 应零漂移，异常即停回报）。

## 6. 验收判据

| # | 判据 | 类型 |
|---|---|---|
| A1 | 新 clip 时长 ≤235ms（capMs 1000 内）、SIZES 表更新、`audio-asmr-assets` 预算守卫绿 | 机验 |
| A2 | 高频层主能量 ≥250Hz（脚本内 FFT 或分音表核对：基频 330 + partial 2 ⇒ 660）| 机验（生成端） |
| A3 | 1Hz 周期、0.9s 限流、`timer:urgent/tick` 派发断言逐字不动（`audio-cadence` / A05 相关例原样绿） | 机验 |
| A4 | **真机扫码听检：告急段心跳可感知且不与 `sfx_place` 糊混** | **人工门（K-251）** ✅ **PASS（2026-12-06 用户扫码）**：「心跳可感知」「与落座音可区分」；记录 `production/qa/beads/test-cases-g-perceptual.md` §G.7 |
| A5 | 文档三处注落地、`check:links` 绿 | 机验 |
| A6 | `framework:sync:check` 一致；`verify` 全绿 0 SKIP | 机验 |

## 7. 验证命令

`pnpm --filter @wxgame/beads exec vitest run tests/audio-asmr-assets.test.ts tests/audio-cadence.test.ts` → `pnpm run framework:sync && pnpm run framework:sync:check` → `pnpm run check:links` → `pnpm run verify` → 真机扫码（wxgame-minigame-bridge 流程，A4）。

## 8. 风险与回滚

- 体积超预算（112.7+~1 ≈ 114KB < 120）：若实测越线 ⇒ 提高 MP3 压缩档或砍低频层增益，⛔ 抬 `AUDIO_SFX_BASE64_BUDGET_KB`（冻结镜像）。
- 高频敲击与 combo/落座音掩蔽：听检不过 ⇒ 降敲击增益（0.2 起步）而非砍频率。
- 回滚 = revert 资产+配方两提交（文档注可独立保留）。
