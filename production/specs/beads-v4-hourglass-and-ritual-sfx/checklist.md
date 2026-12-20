# Checklist: 独立音频音效轨 · 定格沙漏与学徒晋升手作真采样批

> 关联：`production/specs/beads-v4-hourglass-and-ritual-sfx/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1355`

## 1. 铁律与白名单
- [ ] 全部改动严格落在 `spec.md §4` 白名单内（零触碰 `game/**`、`systems/**`、`view/**`、`features/**`、`games/beads/package.json`、`detail-tips.ts.meta`）
- [ ] 既有 32 条音频文件与 BGM 文件零改动
- [ ] 已记录 3 条音效真实生成来源（ElevenLabs 真采样或确定性 DSP 兜底）

## 2. 六方原子批与包体预算
- [ ] A05-24 六方同步完成：`audio-events.md` / `systems-index.md §3.12`(+changelog) / `tuning/audio.ts` / `audio-voices.ts` / `audioAssets.ts` / `SPEC_CLIPS` = **35**
- [ ] 全表 base64 `<= 120 KB`，解码 PCM `<= 1228.8 KB`
- [ ] `K-250` 小喇叭可闻检查通过（精裁首尾、`-15..-18 dBFS`、零削波）

## 3. 门禁与收尾
- [ ] `tests/audio-*.test.ts` 全绿、`check:frozen-values`、`check:links`、`check:tasks` 全绿
- [ ] `framework:sync` & `framework:sync:check` 通过、`pnpm run verify` 全绿
- [ ] `TASKS.md` / `TASKS-DETAIL.md` 已回填 `WXG-T-1355`（并注明待真机 `[R]` 听检）
- [ ] `pnpm run kb:sync -- --task=WXG-T-1355` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push` 并完成 `git ls-remote` + `git reflog show origin/develop` 取证
