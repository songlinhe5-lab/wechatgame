# WXG-T-1185 · tasks — 结束边界音批（beads-timeup-sfx）

> 依赖序 T0→T1→T2→T3→T4→T5→T6；每项跑通验证命令再勾选。Base `b6f74f0e`；拍板门已开（2026-12-06：**Q1=A / Q2=A / Q3=A**）。

## Task 0 · 拍板门（用户）
- [x] 0.1 Q1 音色形态 / Q2 时长档 / Q3 派发范围已由用户拍板并回写 spec §3（2026-12-06：**Q1 = A 下行温和双音（C6→G5 马林巴两击）/ Q2 = A capMs 400 / targetMs 380 / Q3 = A `level:failed` 全覆盖**）。

## Task 1 · 配方（gen-sfx.mjs）
- [x] 1.1 `SFX_TABLE` +1 行 `{ id:'sfx_timeup', capMs:400, targetMs:380, desc:'中性「时间到」下行双音（马林巴）' }`；`RECIPES` +1 配方（Q1=A：strike t=0 1046.5 + t≈110ms 783.99，MARIMBA 模态，decay ~150/160ms，lowpass ~4600，注 `[WXG-T-1185]` + K-250 依据）；头注计数「21 条」→「22 条」两处同步。
- [x] 1.2 单条自检：Goertzel **逐 bin** 核基频+分音 ≥250Hz 主能量（A2，⛔ 总量阈值）；时长 ≤ capMs；`temp/` 试听产物用后即删（自检脚本放 `/private/tmp`）。**实测 2026-12-06**：6 目标 bin |X| 1.6e-1～2.8e-3 全过；低频泄漏 <1% 主能量；380ms ≤ 400ms ⇒ A2 PASS。

## Task 2 · 资产与接线
- [x] 2.1 `node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs` 整表再生成（lame-cli 96kbps）→ diff 自证：仅时间戳 + `sfx_timeup` 新增行，其余 21 条 base64 字节零变化。**实测**：diff = 时间戳 1 + `sfx_timeup` 键 1 + SIZES/DURATIONS 行各 1；base64 总量 **119.7 KB**（timeup 6.9 KB > spec 估 4.6 KB——估算按 mp3 字节计，预算按 base64 计 ⇒ **余量 0.3 KB**，已回写 §3.12/A05-25）。
- [x] 2.2 `tuning/audio.ts`：`AUDIO_CLIP_TIMEUP = 'sfx_timeup'` + `AUDIO_CLIP_TOTAL` 22→23（注 v2.14 引 §3.12）。
- [x] 2.3 `audio-voices.ts`：+1 回退条目（`bus:'sfx'`，durationMs = 工程占位 ≤capMs，注「现网 = DSP 素材轨」判例格式）。
- [x] 2.4 `effects-dispatch.ts`：`attachAudioCues` 尾部（`sprint:stage` 之后）+`bus.on('level:failed', () => sfx(AUDIO_CLIP_TIMEUP))`（Q3=A 零分支）；import 补常量；既有订阅序逐字不动。
- [x] 2.5 `pnpm run framework:sync && pnpm run framework:sync:check`（写入 4 镜像件，check 一致）。

## Task 3 · 文档四件
- [x] 3.1 `ux-spec.md` §5：「倒计时告急」行后新增「**时间到边界**」行；头注 v1.62→**v1.63**。
- [x] 3.2 `audio-events.md`：§1 +行 + 计数 22→23；§2.1 新增行对账 + §2.2 22/23 口径；§3.1 P1 档 + 归零帧同帧注（2 ≤6）；§3.2 限流 0 行；§4 +A05-28（含 A05-24/25 口径同步）；§5 否决行划线注（K-053）。
- [x] 3.3 `audio-spec.md` §4.3：+1 配方行。
- [x] 3.4 `systems-index.md` §3.12：`AUDIO_CLIP_TOTAL` 22→**23**（动工前已核 Neon 1184 返工 `8961cda2` 入库、工作树干净）+ 头注 v2.14 + changelog v2.14 行。
- [x] 3.5 `pnpm run check:links` 绿。

## Task 4 · 测试与全量门禁
- [x] 4.1 `audio-dispatch.test.ts`：SPEC_CLIPS +`AUDIO_CLIP_TIMEUP`；DURATION_CAP_MS +1；新例 `A05-28` describe（注入帧恰 1 次 / sprint 同边沿 / 真实归零两局两发 / 静音门控）；另同步口径 2 处（asset 挂载 21→22、闭合集 22→23）。
- [x] 4.2 `audio-asmr-assets.test.ts`：口径同步（「21 条」→「22 条」×3、TOTAL 断言 22→23）跑绿。
- [x] 4.3 定向三件全绿后 beads 全量 vitest（A05 原例逐字绿 = 零回归）。**定向实测**：3 files / 75 tests 全绿；**全量实测 2026-12-06**：164 files / 2306 passed（7 skipped = 存量口径）。
- [x] 4.4 `pnpm run verify` 全绿 0 SKIP；ui-golden 零漂移自证不触渲染（A6）。**实测三轮**：一轮 24/26（typecheck 红 = A05-28 归零腿 TS2367 属性收窄，本批引入 → 返修 `faf9f23f`；selftest:fast 红 = 并发 merge 后 ctx 索引过期 → ctx:build 重建）；二轮 25/26（ctx:check 对 HEAD 校验遇台账三件未提交）；三轮收口提交后 **26/26 全绿 0 SKIP**。

## Task 5 · 真机听检（人工门 K-251）
- [ ] 5.1 `pnpm run build:cocos`（判真 = `assets/main/index.js` mtime）→ 微信开发者工具 CLI preview 出码（绝对路径 `--qr-output`）→ 用户扫码：归零瞬间可闻 / 与心跳落座可区分 / 中性不阴郁（Q3=A 加验冲刺终局）。**一轮听检 12-06 反馈**：「无可惜感」⇒ 配方返修 E♭5 叹息音型（spec §3 注）+ 挂账候选两条（select 质感 / place 音量，见 DETAIL 1185 节）；**待复听**（判据：惋惜感到位 / 仍可闻 / 不阴郁）。**二轮返修 12-06**：用户判两击版「还是差」⇒ 三音下行 C6→E♭5→C5 + 末音下坠（spec §3 注），A2 9 bin 复跑 PASS；待复听。
- [ ] 5.2 结论回写 spec §6-A7 行 + `production/qa/beads/test-cases-g-perceptual.md` §G.8。

## Task 6 · 收口
- [ ] 6.1 台账回填（头注 1186 / 主表行状态 / DETAIL 施工记录）；`pnpm run check:tasks` 绿。
- [ ] 6.2 沉淀候选回传 0–3 条（注意：criteria-measure-evidence / criteria / testing-guard 三分片贴顶未切批 ⇒ 只回传不入账，INDEX §4 再切批另单）；`kb:sync --task=WXG-T-1185` 统计摘入。
- [ ] 6.3 提交 + push（pathspec 隔离 + `git pull --rebase`；commitlint scope=beads）；`git ls-remote origin develop` 取证。

## Review Fix Queue
（盲审端追加 `T-Fix-*`；当前空）
