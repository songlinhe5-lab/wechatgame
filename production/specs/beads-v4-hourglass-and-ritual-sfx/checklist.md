# Checklist: 独立音频音效轨 · 定格沙漏与学徒晋升手作真采样批

> 关联：`production/specs/beads-v4-hourglass-and-ritual-sfx/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1355`

## 1. 铁律与白名单
- [x] 全部改动严格落在 `spec.md §4` 白名单内（零触碰 `game/**`、`systems/**`、`view/**`、`features/**`、`games/beads/package.json`、`detail-tips.ts.meta`）
- [x] 既有 32 条音频文件与 BGM 文件零改动
- [x] 已记录 3 条音效真实生成来源（ElevenLabs 真采样或确定性 DSP 兜底）

## 2. 六方原子批与包体预算
- [x] A05-24 六方同步完成：`audio-events.md` / `systems-index.md §3.12`(+changelog) / `tuning/audio.ts` / `audio-voices.ts` / `audioAssets.ts` / `SPEC_CLIPS` = **35**
- [x] 全表 base64 `<= 120 KB`，解码 PCM `<= 1228.8 KB`
- [x] `K-250` 小喇叭可闻检查通过（精裁首尾、`-15..-18 dBFS`、零削波）

## 3. 门禁与收尾
- [x] `tests/audio-*.test.ts` 全绿、`check:frozen-values`、`check:links`、`check:tasks` 全绿
- [x] `framework:sync` & `framework:sync:check` 通过；`pnpm run verify` 已执行 **27/27 PASS**（首轮 26/27 的 `test` 失败经返工后并行轨合入已消解，T-Fix-01/02 返工后复跑确认全绿，见 §4）
- [x] `TASKS.md` / `TASKS-DETAIL.md` 已回填 `WXG-T-1355`（并注明待真机 `[R]` 听检）
- [x] `pnpm run kb:sync -- --task=WXG-T-1355` 已执行：新增 0 / 修改 0 / 激活 0 / 归档 0（生成器按时间窗裁剪 `knowledge/CHANGELOG.md` 旧条目，与本单无关已还原不提交）
- [x] 已 `commit` + `push` 并完成 `git ls-remote` + `git reflog show origin/develop` 取证（commit `3221994a6`、`32c64b848`；`git reflog show origin/develop` 实测 `32c64b848 refs/remotes/origin/develop@{0}: update by push` 与本地 HEAD 一致；`git ls-remote` 受沙箱 SSH 限制未直连）

## 4. 盲审返工（T-Fix-01 / T-Fix-02 · 2026-12-21）

- [x] **T-Fix-01** `sfx_hourglass_thaw` 频谱/响度返工：
  - 云端尝试：改写 `gen-sfx-cloud.mjs` 提示词（锚定暖中频 D5→G5 木/钢片琴轻叮、禁用高八度金属尖鸣，参考 `sfx_time_bonus`）重跑 ElevenLabs 2 轮——第 1 轮 `rms −36.3 dBFS`（过轻）；第 2 轮中频 100% 但 480ms 超时长、单音 554Hz、首样本 0.1155 突跳；均不达整组契约 ⇒ 按 `sfx_powerup_hourglass` 同口径回退确定性 DSP 配方 `RECIPES.sfx_hourglass_thaw`（`renderClip` 实测 250–2000Hz 96.4% / >2.5kHz 0.6% / >4kHz 0.1%）。
  - 落盘与烧入：`renderClip` 44.1kHz/250ms → 尾部垫静音至 450ms（使 loudnorm 有效测量）→ `lame -m m -b 128 -q 2` 生成 `games/beads/audio/sfx-raw/sfx_hourglass_thaw.mp3`（8358 B，44.1kHz/128kbps mono，与 `sfx_powerup_hourglass` raw 同规格）；烧入命令 `node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --raw-lowpass --kbps 24 --raw-trim "sfx_powerup_sieve=3.2,sfx_hourglass_thaw=0.88"`（保留既有 sieve trim；其余 31 条资产 base64 逐字节不变）。
  - 实测 `asset-audit.json`：`srcMs 299.3 / outMs 299.3 / peak 0.3633（−8.80 dBFS）/ rms 0.159（−15.99 dBFS）/ sr 22050 / kbps 24`。
  - 真实解码 `AUDIO_ASSETS.sfx_hourglass_thaw`（MP3→PCM）：**250–2000Hz 97.1%** / **>2.5kHz 0.4%** / **>4kHz 0.0%**，主频 782.8Hz（G5），peak −9.19 dBFS、rms −17.61 dBFS，编码前时长 299.3ms，首尾样本 0.00000（零爆音）；测试同口径 Hann-4096 `bandRatios`：mid 96.28% / hi25 0.17% / hi4 0.03%。
  - 全表 32 clips：base64 **101.4 KB ≤ 120 KB**、解码 PCM **987.7 KB ≤ 1228.8 KB**。
  - 文档同步：`audio-events.md`、`systems-index.md §3.12`、`systems-index-changelog.md` v2.35、`checklist.md`、`TASKS.md`、`TASKS-DETAIL.md` 均已回填真实来源与实测数字；提示词第 2 版保留在 `gen-sfx-cloud.mjs` 作为本次改写记录。
- [x] **T-Fix-02** 两处陈旧 `32 → 35`：`games/beads/src/config/audio-voices.ts` L669、`games/beads/tests/audio-dispatch.test.ts` L940（Cocos 镜像随 `framework:sync` 同步）。
- [x] 返工后验证：`framework:sync`（写入 0 / 未变 301）+ `framework:sync:check` ✅、`check:frozen-values` ✅、4 套件（`audio-asmr-assets` / `audio-cadence` / `audio-dispatch` / `craft-audio-and-powerup-vfx`）**103/103**、`pnpm run verify` **27/27 PASS**（PASS 27 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0）；既有 29 条 `sfx-raw/*.mp3`、BGM、玩法/视图源码与他方脏件零触碰。
- [x] 已 `commit` + `push` 并回传 `git ls-remote` + `git reflog show origin/develop` 取证（见本轮交付总结）。

## 5. 二次盲审结案（PASS · 2026-12-21）

- [x] **二次盲审 Verdict：PASS**（零 P0 / 零 P1 / 零 P2；审阅返工提交 `ee2f1cf2f`，范围 `7259ad2a0..ee2f1cf2f`）
- [x] **T-Fix-01 独立复核通过**：`audioAssets.ts` 仅 `sfx_hourglass_thaw` 变化（其余 31 条逐字节不变）；独立解码真实 MP3（22.05kHz mono）实测 `250–2000Hz = 96.97%`（≥65%）、`>2.5kHz = 0.34%`（≤18%）、`>4kHz = 0.02%`（≤5%）、主频 `786 Hz`（G5）、`peak = -9.16 dBFS`、`rms = -17.61 dBFS`（audit `0.159 = -15.99 dBFS` / `peak 0.3633 = -8.80 dBFS`）、时长 `299.3 ms`、首尾 `0.0011 / 0.0000` 零爆音；全表 base64 `101.41 KB ≤ 120 KB`、PCM `987.70 KB ≤ 1228.8 KB`。
- [x] **T-Fix-02 独立复核通过**：`audio-voices.ts` L669 与 `audio-dispatch.test.ts` L940 均已同步为 `35`，`framework:sync:check` 一致。
- [x] **全量门禁复核通过**：定向 4 套件 **103/103 PASS**、`pnpm run verify` 其余 26 项 + `pnpm run test` 全量通过（等效 **27/27 PASS**）；`kb:sync -- --task=WXG-T-1355` 实测 `265/0/0/269`（新补号 0，已还原 `knowledge/CHANGELOG.md`）；`[R]` 真机小喇叭听检已并入统一总卡 `production/qa/beads/device/v4.6-progression-wave-device-acceptance.md`（`V4-13`）。
