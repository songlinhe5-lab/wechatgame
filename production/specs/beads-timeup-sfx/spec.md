# WXG-T-1185 · 结束边界音批（beads-timeup-sfx）— spec

> **Base**：`b6f74f0e`（develop，2026-12-06 领号批 HEAD）。**领号**：WXG-T-1185（下一可用 1186）。
> **撞号披露（K-046）**：1183 追记原预留 1184，开工扫号时已被 Neon 会话领走（LV-04 硬顶批）⇒ 改领 1185，1183 DETAIL 追记文字已同步订正。
> **来源**：用户 2026-12-06 于 WXG-T-1183 A4 听检后追记拍板——「倒计时结束瞬间加提示音，与心跳区分」= **新 clip `sfx_timeup`**（中性「时间到」双音，主能量 ≥250Hz 保小喇叭可闻，K-250）。
> **设计点已拍板（2026-12-06 用户，AskUserQuestion 全选推荐）**：**Q1 = A 下行温和双音**（马林巴两击 C6 1046.5→G5 783.99，错峰 ~110ms，短 decay，lowpass ~4600）；**Q2 = A 400ms**（capMs 400 / targetMs 380，§5 红线现值复用）；**Q3 = A 全覆盖**（`level:failed` 一条订阅零分支，普通关 + 冲刺同播）。T0 门已开，执行端可按 tasks.md 动工。
> **听检返修（2026-12-06 用户 A7 反馈「没有可惜的效果」）**：Q1 方向不变（下行温和双音），第二音 G5 783.99 → **E♭5 622.25**（C 小调三级落点叹息音型）、错峰 110→120ms、叹息击 decay 160→220ms / amp 0.38→0.34、lowpass 4600→4300；Q2/Q3 与 §5 否决线（无悲情长尾）不动。同批挂账新单候选：`sfx_select` 质感、`sfx_place` 音量弱（见 tasks.md 挂账区）。**二轮返修（同日复听，用户判两击版「还是差」）**：双音 → **三音下行 C6→E♭5→C5 + 末音 glide 下坠 −4%**（τ100/110/170ms、amp 0.38/0.34/0.30+0.22，LP4300 不变）；A2 复跑 9 bin 全 PASS。四问另三答 = 就位珠/放错音**保留**、「整组只发一次」拆 **WXG-T-1188**。

## 1. 问题与目标

**现状（代码事实，本 spec 现读取证）**：

| 件 | 事实 | 出处 |
|---|---|---|
| 归零边沿 | `tick.expired` → `transition('game-over')` → onEnter `_emit('level:failed', {levelId, elapsedMs, taps, actions, timeTotal})`（sprint 时 `levelId='sprint'`） | [beads-game.ts](../../../games/beads/src/game/beads-game.ts) L3105-3107 / L2762-2772 |
| 触觉 | `level:failed → warning` 已映射 | [effects-dispatch.ts](../../../games/beads/src/game/beads-game/effects-dispatch.ts) L71 |
| 音频 | `attachAudioCues` **无** `level:failed` 订阅 ⇒ 归零瞬间**零发声**，只剩心跳最后一拍 + 静默面板 | 同文件 L196-200（心跳腿）与订阅清单全览 |
| 面板音缺位 | `sfx_panel_in/out` 已退出播放（WXG-T-1171 · AV-05，K-053）⇒ 失败面板入场本就无声 | `audio-events.md §1` 行 50/51 |
| 历史否决 | audio-events §5「失败（时间到）悲情音」被否 = 无 §5 行 + 支柱 1「反馈即时但不激烈」+ D7 无惩罚 | `audio-events.md §5` L198 |

**语义分界（本单立论，K-059 带锚）**：**中性边界音 ≠ 悲情音**。否决的是「否定性/悲情音乐化」（哀伤长尾、低频阴郁、惩罚感）；本单只做「时间到」的**边界标记**——短促、中性音色、无衰减悲情、不违 D7（失败无惩罚，音仅陈述事实）。§5 原否决行**划线留注**（K-053），注中写明分界与拍板出处。

**纪律前置**：audio-events 头注「§5 未列的音效一律不发明」⇒ 本批须**同批回写 ux-spec §5 新增「时间到边界」行**（判例 = WXG-T-128/152 `sfx_denied` 原子批六项）。

**目标**：
- G1 倒计时归零帧有独立、可闻（小喇叭）、与心跳/落座/拒绝语义可区分的「时间到」边界音。
- G2 中性不悲情：不违支柱 1 / D7；听检判据含「不刺耳、不阴郁」主观项。
- G3 账本闭合：clip 22→23 五方同批（§1 表行 / §3.12 / tuning / voices+assets / SPEC_CLIPS），A05-24 活测试不拆批（禁拆判例 = Q-A05-5）。

## 2. 范围与红线

- 数值真源 `systems-index §3.12`：本批**唯一 §3 变更** = `AUDIO_CLIP_TOTAL` 22→**23**（changelog v2.14，v2.13 已被 1184 占用）；周期/限流/预算冻结镜像（`AUDIO_SFX_BASE64_BUDGET_KB=120` 等）⛔ 动。
- 音色配方数值（Hz/包络/增益）属 audio-spec §4.3 `[TODO]` 设计值族，非 §3 冻结面；时长上限引 ux-spec §5 新行（本批拍板值）。
- L1–L5：⛔ `Math.random()`（新配方走 FNV-1a+Mulberry32 种子管线）；`audioAssets.ts` 纯数据表、⛔ 手改（脚本再生成）；镜像只由 `framework:sync` 生成。
- 派发链本批**要动** `effects-dispatch.ts`（+1 订阅），既有订阅序逐字保持（模块头注注册序纪律）；新订阅追加在 `sprint:stage` 之后（尾部，不插中间）。
- 存量/环境红只报不修（K-243）；感知关键音必含真机听检人工门（K-251）。

## 3. 设计点（已拍板 2026-12-06：Q1=A / Q2=A / Q3=A）

### 3.1 Q1 音色形态（中性「时间到」双音）

区分矩阵（现网 clip，全部 ≥250Hz 可闻带）：心跳敲击层 330/300+660/600（1Hz 周期脉冲）｜落座 2100/1800Hz 硬瞬态+260Hz 托盘｜拒绝 150Hz 低「咚」｜星/道具/续时 = **上行**「叮」｜断连（仅冲刺 timeout）= 下行**滑音单音** 440→233。

| 选项 | 内容 | 代价/风险 |
|---|---|---|
| **A 下行温和双音（推荐）** | 马林巴族两击（如 C6 1046.5 → G5 783.99，错峰 ~110ms，短 decay ≤160ms/音，lowpass ~4600）——「哒-叮」收尾轮廓，与全部上行「叮」方向相反、与断连滑音结构不同（两击 vs 一滑） | 下行读感偏「结束」而非「失败」（无低音区、无小调长尾）；体积 ~3.6KB |
| B 同音高双击（木鱼「嗒嗒」） | 同频两击 ~700Hz，最中性 | 与落座「咔-嗒」双瞬态轮廓近似，听检「可区分」风险最高 |
| C 上行双音 | 与 tray_full（死路径）/combo_t1 同形 | 上行读作「奖励/提示」，「时间到」语义弱；与星「叮」混淆 ⇒ 不推荐 |

### 3.2 Q2 时长档（ux-spec §5 新行值 + capMs）

| 选项 | capMs / targetMs | 依据/代价 |
|---|---|---|
| **A 400 / ~380（推荐）** | §5 表头统一红线「反馈 ≤400ms」现值复用，**不新造数**（判例 = `sfx_revive_ok` ≤400 同红线）；96kbps mono ≈ 4.6KB，总量 112.7→~117.3 < 120 ✓ | 预算余量收窄至 ~2.7KB，后续音频批先查此数 |
| B 300 / ~280 | 更省（~3.4KB） | 300 非 §5 既有值 = 新造数值；双音尾音被压 |
| C 500 / ~480 | 与 tray_full 视觉窗同档 | 边界音偏长，违「即时但不激烈」；不推荐 |

### 3.3 Q3 派发范围（`level:failed` 一事件两语义）

| 选项 | 内容 | 代价 |
|---|---|---|
| **A 全覆盖（推荐）** | 订阅 `level:failed` 即发——普通关归零与冲刺终局同边沿同语义（「时间到」），一条订阅、零分支 | 冲刺 NEW BEST 帧多一声（与 `_recordSprintEnd` 同帧，无星音争抢，`maxPerFrame=6` 内） |
| B 仅普通关 | `payload.levelId !== 'sprint'` 门控 | 多一判据分支；冲刺玩家结束瞬间仍无声边界 ⇒ 与 G1 矛盾 |

## 4. 文件白名单（越界即停回报）

1. `my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`（SFX_TABLE +1 行、RECIPES +1 配方、头注计数 21→22）
2. `games/beads/src/config/audioAssets.ts`（脚本整表再生成，其余 21 条字节零变化 diff 自证）
3. `games/beads/cocos/assets/scripts/game/config/audioAssets.ts`（`framework:sync` 生成，⛔ 手改）
4. `games/beads/src/config/tuning/audio.ts`（`AUDIO_CLIP_TIMEUP` 常量 + `AUDIO_CLIP_TOTAL` 22→23）
5. `games/beads/src/config/audio-voices.ts`（+1 回退配方条目，`bus:'sfx'`，数值 = 工程占位不回引规格）
6. `games/beads/src/game/beads-game/effects-dispatch.ts`（`attachAudioCues` 尾部 +1 订阅）
7. `games/beads/design/ux/ux-spec.md`（§5 新增「时间到边界」行，v1.62→**v1.63**）
8. `games/beads/design/audio/audio-events.md`（§1 +行 / §2 双向对账 / §3.1 档位 / §3.2 限流 / §4 新判据 A05-28 / §5 否决行划线注）
9. `games/beads/design/audio/audio-spec.md`（§4.3 配方表 +1 行）
10. `games/beads/design/gdd/systems-index.md` + `systems-index-changelog.md`（§3.12 22→23，v2.14）
11. `games/beads/tests/audio-dispatch.test.ts`（SPEC_CLIPS +1、DURATION_CAP_MS +1、新派发判据例）
12. `games/beads/tests/audio-asmr-assets.test.ts`（计数口径 21→22 / TOTAL 22→23，仅文案与断言值）
13. `production/qa/beads/test-cases-g-perceptual.md`（§G.8 听检记录）
14. 台账三件 + 本交接包

⚠ **并发冲突预告**：白名单 10（systems-index）当前工作树有 Neon 1184 盲审返工在途（`M systems-index.md` + `M specs/beads-lv04-cap-and-sec3-align/checklist.md` + `M calibrate-level-timing.*`）⇒ 施工端动工前必核该件已入库；未入库则等单或只提交本批 hunk（K-045），⛔ 裹挟他方改动。

## 5. Out of Scope

- 心跳停拍时序（A05-12 原样）、`timer:*` 事件与 `AUDIO_URGENT_*` 冻结值、失败面板视觉/动效（`timeout-panel-spec.md` ⛔ 触）；
- `sfx_panel_in/out` 复活（AV-05 裁定逐字不动）；`sfx_reject` 低频质感（1183 G3 挂账另单）；
- 金样重抓（本批不触渲染帧 ⇒ ui-golden 应零漂移，异常即停回报）；`.scene/.prefab/.meta`。

## 6. 验收判据

| # | 判据 | 类型 |
|---|---|---|
| A1 | 新 clip 生成入表：`audioAssets.ts` 22 键、SIZES/DURATIONS +1、base64 总量 ≤120KB、`audio-asmr-assets` 全绿（含计数口径同步） | 机验 |
| A2 | 频谱：Goertzel **逐 bin** 核基频+分音 ≥250Hz 有主能量（⛔ 总量阈值，1183 M2 教训）；时长 ≤ capMs | 机验（生成端） |
| A3 | 派发：`level:failed` 帧入队且**恰 1 次** `sfx_timeup`（NullAudioBackend.played）；非归零帧（暂停/续时/通关）零误发；心跳/续时/告急 A05 原例逐字绿 | 机验 |
| A4 | 账本五方闭合：SPEC_CLIPS ≡ voiceIds ≡ assets 键集(+BGM) ≡ §1 表 ≡ `AUDIO_CLIP_TOTAL=23`；A05-24/A05-25 绿 | 机验 |
| A5 | 文档：ux-spec §5 新行 v1.63 / audio-events 五处 / audio-spec §4.3 / §3.12 v2.14 + changelog；`check:links` 绿 | 机验 |
| A6 | `framework:sync:check` 一致；`pnpm run verify` 全绿 0 SKIP（ui-golden 零漂移自证不触渲染） | 机验 |
| A7 | **真机扫码听检（K-251 人工门）**：① 归零瞬间可闻；② 与心跳/落座可区分；③ 中性不阴郁不刺耳；④ Q3 拍板含冲刺时加验冲刺终局。结论回写 spec + §G.8 | **人工门** |

## 7. 验证命令

`node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`（自检 A2 用 `/private/tmp` 临时脚本，用后即删）→ `pnpm run framework:sync && pnpm run framework:sync:check` → `pnpm --filter @wxgame/beads exec vitest run tests/audio-asmr-assets.test.ts tests/audio-dispatch.test.ts tests/audio-cadence.test.ts` → `pnpm run check:links` → `pnpm run verify` → 真机扫码（wxgame-minigame-bridge 场景三步骤 0：`pnpm run build:cocos` 后 CLI preview，判真看 `assets/main/index.js` mtime）。

## 8. 风险与回滚

- **预算收窄**：112.7 + ~4.6 ≈ 117.3KB（Q2=A 时）⇒ 守卫 `AUDIO_SFX_BASE64_BUDGET_KB=120` 仍绿但余量仅 ~2.7KB；越线 ⇒ 降 targetMs 或 64kbps 单条重渲，⛔ 抬预算常量。
- **与心跳末拍同帧叠声**：归零帧 `timer:tick` 末拍可能与 timeup 并发（不同 id 不去重）⇒ 2 声 ≤6 合规；听检若判糊，回退 = 归零帧抑制末拍（需回写 A05-11，另裁不预设）。
- **§5 否决行改判读风险**：划线注必须写清「否决的是悲情音，非边界音」，防后续批次把本单误读为推翻支柱 1（K-059 带锚 + 用户拍板出处）。
- **systems-index 并发面**：见 §4 预告；施工端先 `git log` 核 Neon 收口再动。
- 回滚 = revert 资产+接线提交（文档行可独立保留为「已裁待做」）；clip 表项按 K-053 保留不删。
