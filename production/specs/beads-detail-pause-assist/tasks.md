# Tasks: M01 关卡详情星位对齐 + P01 暂停页方案 A 重设计与保星托管闭环

> 关联 Spec：`production/specs/beads-detail-pause-assist/spec.md` ｜ Task ID：`WXG-T-1248` ｜ 前置依赖：`WXG-T-1246`（建议在 `WXG-T-1247` 后串行合入）

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-detail-pause-assist/`（须先确认 `WXG-T-1246` 已合入）：
1. 完整阅读 `production/specs/beads-detail-pause-assist/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训（尤其 K-045/K-186/K-243/K-246/K-248/K-253/K-255）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与硬约束：通用外壳（底板/标题/右上叉/底部按钮）100% 零改动、不动 `palette.ts` 与任何 `.meta`（L1）、不触碰工作树预存脏件；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，金样本重抓必须在干净隔离 worktree 中运行官方 `ui-golden-capture.ts --dump`（K-246/K-248）并自证仅 `pause` 1 态更新、其余 10 态 sha 零漂移；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:assets`、`pnpm run check:es5spread`、`pnpm run framework:sync`、`pnpm run framework:sync:check`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: M01 关卡详情三星等大下移居中对齐
  - [ ] SubTask 1.1: 调整 `LEVEL_DETAIL_GEO.stars` 与 `LEVEL_DETAIL_CONTENT_BAND` 纵距并核验等大绘制
    - **目标文件**：`games/beads/src/config/tuning/level-detail.ts`、`games/beads/src/view/meta-level-detail-page.ts`
    - **具体改法**：按 `spec.md §3.1` 将 `stars` 定为 `size: 48, h: 45, gap: 10`，`starsRise: 146`、`infoRise: 123`、`itemsRise: 92`（保持 `thumbRise: 190` 落托盘不变），三枚星严格以 `band.cx` 左右居中、底缘与道具顶留足净空且全过 `frame*`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/level-detail-showcase.test.ts tests/meta-level-detail.test.ts`

- [ ] Task 2: 托管激励广告、每日 3 次持久化与动态保星节拍闭环
  - [ ] SubTask 2.1: 新增 `botAssist` 广告位、`ASSIST_AD_DAILY_LIMIT = 3` 与 `BeadsMeta`/`MetaState`/云合并日计数
    - **目标文件**：`games/beads/src/config/ad-placements.ts`、`games/beads/src/config/tuning/gameplay.ts`、`games/beads/src/game/meta-save-schema.ts`、`games/beads/src/game/meta-state.ts`、`games/beads/src/game/cloud-sync.ts`
    - **具体改法**：按 `spec.md §3.4` 仿 `materialTrialAdToday` 先例扁平追加 `assistAdToday`/`assistAdDate`（不升 `META_SAVE_VERSION`），实现 `assistAdsLeft`/`canWatchAssistAd`/`consumeAssistAd()` 与云端合并。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts tests/cloud-sync.test.ts`
  - [ ] SubTask 2.2: 接入 `BeadsGame`/`BeadsShell` 激励广告启动托管 + `BotDriver` 动态保星加速节拍
    - **目标文件**：`games/beads/src/bot/driver.ts`、`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`、`games/beads/src/game/beads-game.ts`、`games/beads/src/game/beads-shell.ts`
    - **具体改法**：① `BeadsSnapshot` 投影 `assistAdsLeft`；② `BeadsGame` 扩展 `_adKind` 支持 `'bot-assist'` 并对接 `BeadsShell` 的 `MetaState` 与 `BEADS_AD_PLACEMENTS.botAssist`（领奖后扣 1 次、重置插屏冷却、开托管并自动恢复 `PLAYING`；余 0 拒拉广告弹轻提示；运行中点托管免费关闭）；③ `BotDriver` 新增 `starGuarantee?: boolean`（活托管传 `true`，`demo.ts` 保持 `false`），按开启时所处星级截止线动态压缩步间并在极紧倒计时批执行，保证按当前星级稳过。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/bot-replay.test.ts tests/positive-iaa.test.ts`

- [ ] Task 3: P01 暂停页方案 A 3 枚透明切图投放 + 统一 `ui_icon_ad` 按钮重绘
  - [ ] SubTask 3.1: 投放 3 枚 P01 pal-256 切图并注册至 `DIALOG_CONTENT_TEXTURES` / harness / Cocos carrier
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/config/tuning/menu.ts`、`games/beads/src/systems/pause-panel.ts`、`games/beads/cocos/assets/textures/detail/ui_pause_{resume_bg,assist_bg,play_icon}.png`、`dev/harness/main.ts`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
    - **具体改法**：拷贝 3 枚 pal-256 PNG（32.0 KB，⛔ 不建 `.meta`），扩展 `DIALOG_CONTENT_TEXTURES` 3 键并在 harness/carrier 注册；将 `PAUSE_BTN.resume/assist` 统一调为 `456×112`、间距 `22`（与底双钮同宽对齐）。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 3.2: 按方案 A 重绘 `drawPauseContentLeg` 与动态托管副文案
    - **目标文件**：`games/beads/src/view/view-model.ts`
    - **具体改法**：按 `spec.md §3.3` 实现方案 A 继续主钮（`pauseResumeBg` + `pausePlayIcon` + `'继续'`）与托管按钮（`pauseAssistBg` + 统一 `DIALOG_CONTENT_TEXTURES.adIcon` `60×60` + `'托管'` + `pauseAssistSubLabel(snap.assist, snap.assistAdsLeft)`），双腿经 `menuBitmapReady` 门控并带程序化降级腿，零裸 hex、全量过 `frame*`、热路径零分配；清除旧 `'保证1星'` 文案。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/pause-settings.test.ts tests/pause-modal.test.ts tests/dialog-template-play.test.ts`

- [ ] Task 4: 定向回归测试、§12 登记、干净树金样官采、镜像同步与全量门禁
  - [ ] SubTask 4.1: 新增 `detail-pause-assist.test.ts` 覆盖 M01/P01/广告日限/动态保星全场景
    - **目标文件**：`games/beads/tests/detail-pause-assist.test.ts`（及必要时同步 `spec.md §4` 既有测试）
    - **具体改法**：覆盖 `spec.md §6` Scenario 1–3（含 3★ 紧倒计时稳拿 3★、1★ 紧倒计时稳拿 1★、每日 3 次用尽拦截、跨日恢复、方案 A 双腿、M01 等大居中星位与托盘落位）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/detail-pause-assist.test.ts tests/pause-settings.test.ts tests/level-detail-showcase.test.ts`
  - [ ] SubTask 4.2: 登记 `ui-architecture-beads.md §12`、干净树官采仅更新 `pause` 1 态、镜像同步与全量门禁
    - **目标文件**：`docs/architecture/ui-architecture-beads.md`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`games/beads/cocos/assets/scripts/game/**`
    - **具体改法**：在 `ui-architecture-beads.md §12` 追加 `WXG-T-1248` 视觉登记；运行 `pnpm run framework:sync`；在干净隔离 worktree 按 K-246/K-248 官采仅更新 `pause` 1 态并自证其余 10 态 sha 零漂移；跑全量门禁并回填 `checklist.md`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:assets && pnpm run check:es5spread && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- Task 1, Task 2 can run independently
- Task 3 depends on Task 2 (`snap.assistAdsLeft` 投影就绪)
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

（当前为空）
