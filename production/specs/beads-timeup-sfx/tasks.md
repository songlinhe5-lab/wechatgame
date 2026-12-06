# WXG-T-1185 · tasks — 结束边界音批（beads-timeup-sfx）

> 依赖序 T0→T1→T2→T3→T4→T5→T6；每项跑通验证命令再勾选。Base `b6f74f0e`；拍板门已开（2026-12-06：**Q1=A / Q2=A / Q3=A**）。

## Task 0 · 拍板门（用户）
- [x] 0.1 Q1 音色形态 / Q2 时长档 / Q3 派发范围已由用户拍板并回写 spec §3（2026-12-06：**Q1 = A 下行温和双音（C6→G5 马林巴两击）/ Q2 = A capMs 400 / targetMs 380 / Q3 = A `level:failed` 全覆盖**）。

## Task 1 · 配方（gen-sfx.mjs）
- [ ] 1.1 `SFX_TABLE` +1 行 `{ id:'sfx_timeup', capMs:400, targetMs:380, desc:'中性「时间到」下行双音（马林巴）' }`；`RECIPES` +1 配方（Q1=A：strike t=0 1046.5 + t≈110ms 783.99，MARIMBA 模态，decay ~150/160ms，lowpass ~4600，注 `[WXG-T-1185]` + K-250 依据）；头注计数「21 条」→「22 条」两处同步。
- [ ] 1.2 单条自检：Goertzel **逐 bin** 核基频+分音 ≥250Hz 主能量（A2，⛔ 总量阈值）；时长 ≤ capMs；`temp/` 试听产物用后即删（自检脚本放 `/private/tmp`）。

## Task 2 · 资产与接线
- [ ] 2.1 `node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs` 整表再生成（lame-cli 96kbps）→ diff 自证：仅时间戳 + `sfx_timeup` 新增行，其余 21 条 base64 字节零变化。
- [ ] 2.2 `tuning/audio.ts`：`AUDIO_CLIP_TIMEUP = 'sfx_timeup'` + `AUDIO_CLIP_TOTAL` 22→23（注 v2.14 引 §3.12）。
- [ ] 2.3 `audio-voices.ts`：+1 回退条目（`bus:'sfx'`，durationMs = 工程占位 ≤capMs，注「现网 = DSP 素材轨」判例格式）。
- [ ] 2.4 `effects-dispatch.ts`：`attachAudioCues` 尾部（`sprint:stage` 之后）+`bus.on('level:failed', () => sfx(AUDIO_CLIP_TIMEUP))`（Q3=B 则加 `levelId` 门控）；import 补常量；既有订阅序逐字不动。
- [ ] 2.5 `pnpm run framework:sync && pnpm run framework:sync:check`。

## Task 3 · 文档四件
- [ ] 3.1 `ux-spec.md` §5：「倒计时告急」行后新增「**时间到边界**」行（视觉列 = 失败面板入场既有态引用，不新造动效；音效列 = 中性「时间到」双音；时长 = Q2 拍板值）；头注 v1.62→**v1.63**（任务号 WXG-T-1185 + 一句话裁定摘要）。
- [ ] 3.2 `audio-events.md`：§1 +`sfx_timeup` 行（触发源 = `level:failed` 边沿，game-over onEnter 帧）+ 计数 22→23；§2.1 新增行对账 + §2.2 反向 22/23 口径；§3.1 档位（推荐 P1，与拍板结果一致）+ 同帧最坏情形注（归零帧 = timeup+心跳末拍 = 2 ≤6）；§3.2 限流 = **0**（状态机天然单次，判例 = iron_steam 行）；§4 +A05-28（`level:failed` 帧恰 1 次 + 非归零帧零误发 + 静音门控照常）；§5 否决行「失败（时间到）悲情音」**划线留注**（K-053：否决的是悲情音；中性边界音已由用户 2026-12-06 拍板另立 WXG-T-1185，支柱 1/D7 不受触）。
- [ ] 3.3 `audio-spec.md` §4.3：+1 配方行（波形候选/包络结构/滤波/时长上限 = Q2 值/数值 `[TODO]` 或实测注）。
- [ ] 3.4 `systems-index.md` §3.12：`AUDIO_CLIP_TOTAL` 22→**23**（⚠ 动工前核 Neon 1184 返工已入库，工作树该件必须干净）+ `systems-index-changelog.md` v2.14 行。
- [ ] 3.5 `pnpm run check:links` 绿。

## Task 4 · 测试与全量门禁
- [ ] 4.1 `audio-dispatch.test.ts`：SPEC_CLIPS +`AUDIO_CLIP_TIMEUP`；DURATION_CAP_MS +1；新例 = `level:failed` 注入帧 `played` 恰含 1 次 `sfx_timeup`、`level:cleared`/续时/暂停路径零误发、`sfxMuted` 门控照常（A3/A4）。
- [ ] 4.2 `audio-asmr-assets.test.ts`：口径同步（「21 条」→「22 条」、`AUDIO_CLIP_TOTAL = 22` 断言 → 23、键集 ≡ SFX_TABLE）跑绿（A1/A4）。
- [ ] 4.3 定向三件全绿后 beads 全量 vitest（A05 原例逐字绿 = 零回归）。
- [ ] 4.4 `pnpm run verify` 全绿 0 SKIP；ui-golden 零漂移自证不触渲染（A6）。

## Task 5 · 真机听检（人工门 K-251）
- [ ] 5.1 `pnpm run build:cocos`（判真 = `assets/main/index.js` mtime）→ 微信开发者工具 CLI preview 出码（绝对路径 `--qr-output`）→ 用户扫码：归零瞬间可闻 / 与心跳落座可区分 / 中性不阴郁（Q3=A 加验冲刺终局）。
- [ ] 5.2 结论回写 spec §6-A7 行 + `production/qa/beads/test-cases-g-perceptual.md` §G.8。

## Task 6 · 收口
- [ ] 6.1 台账回填（头注 1186 / 主表行状态 / DETAIL 施工记录）；`pnpm run check:tasks` 绿。
- [ ] 6.2 沉淀候选回传 0–3 条（注意：criteria-measure-evidence / criteria / testing-guard 三分片贴顶未切批 ⇒ 只回传不入账，INDEX §4 再切批另单）；`kb:sync --task=WXG-T-1185` 统计摘入。
- [ ] 6.3 提交 + push（pathspec 隔离 + `git pull --rebase`；commitlint scope=beads）；`git ls-remote origin develop` 取证。

## Review Fix Queue
（盲审端追加 `T-Fix-*`；当前空）
