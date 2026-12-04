# Tasks: Beads AV-05 普通关四类叠声退出播放

> 关联 Spec：`production/specs/beads-av-05-sfx-thin/spec.md` ｜ Task ID：`WXG-T-1171`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-av-05-sfx-thin/`（Task ID：`WXG-T-1171`，Base Commit：`faf36dfcea37ed3cb2c5c9d613c1b89e93d206a8`）：
1. 完整阅读 `production/specs/beads-av-05-sfx-thin/spec.md`、`tasks.md`、`checklist.md`，以及 spec 点名的 `systems-index` §3.12、`ux-spec` §5、`audio-events.md` §1 与教训 `K-046`、`K-053`、`K-089`、`K-174`。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 白名单与 `AGENTS.md` §3（L1–L5）。不得改 `AUDIO_CLIP_TOTAL`、不得删 clip、不得改触觉。不得暂存或回滚工作区已有脏文件：`games/beads/package.json`、`games/beads/cocos/assets/scripts/game/view/bead-render.ts`、`games/beads/cocos/assets/scripts/game/view/play-page.ts`。
4. 按 Task 1 → Task 3 顺序执行。先改测试期望再改实现。全部门禁通过后回填 `checklist.md` §1–§4，`§5` 留给盲审 PASS。commit + push，并用 `git ls-remote` 与 `git reflog show origin/<branch>` 取证。
```

## Tasks

- [x] Task 1: 先改测试期望（K-089）
  - [x] SubTask 1.1: 道具、普通关连击、放错断连的派发期望
    - **目标文件**：`games/beads/tests/effects-dispatch.test.ts`
    - **具体改法**：按 `spec.md` §3。有格子的 `powerup:used` 期望只剩 `AUDIO_CLIP_POWERUP`。默认 `isNormalMode = false` 的三档分流保持。补一条 `isNormalMode = () => true` 时 tier 1/2/3 零连击 clip。`combo:break` `reason === 'wrong'` 在普通关与默认（冲刺口径）都零 `AUDIO_CLIP_COMBO_BREAK`。普通关 `timeout` 仍零发声；冲刺 `timeout` 仍响。空 `affectedCells` 仍零发声。不要删材质调制与三档分流的冲刺用例。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/effects-dispatch.test.ts`
  - [x] SubTask 1.2: 端到端播放列表里的面板音与溶解音
    - **目标文件**：`games/beads/tests/audio-dispatch.test.ts`
    - **具体改法**：`played` 里「叮 + 溶解」改为只有「叮」。面板入/出的 `toHaveLength(1)` / `toContain(PANEL_IN|OUT)` 改为 0 次。时长表与 `SPEC_CLIPS` 里这些 clip 的存在性断言保留（clip 未删）。`sfx_ui_tap`、`sfx_star` 的既有断言不削弱。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-dispatch.test.ts`
  - [x] SubTask 1.3: 真链测试冲突断言同批翻（规划端补授权 · 方案 A）
    - **目标文件**：`games/beads/tests/audio-cadence.test.ts`、`games/beads/tests/iron-finale.test.ts`
    - **具体改法**：`audio-cadence` 普通关 wrong 例（L260–277）与冲刺 wrong 腿（L313–315）的 `toContain(AUDIO_CLIP_COMBO_BREAK)` 翻为 0 次，用例标题与注记改 `[WXG-T-1171]`；`sfx_reject` 并存腿、`heavy` 触觉腿、总线事件腿逐字不动。`iron-finale` S1-5（L389）`toContain(AUDIO_CLIP_PANEL_IN)` 翻为 `not.toContain` 并改写行注释（面板仍开、彩带仍臂，退的是抽屉音）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-cadence.test.ts tests/iron-finale.test.ts`

- [x] Task 2: 按契约改派发，并回写两份规格
  - [x] SubTask 2.1: 三处派发门
    - **目标文件**：`games/beads/src/game/beads-game/effects-dispatch.ts`
    - **具体改法**：`powerup:used` 去掉 `sfx(AUDIO_CLIP_DISSOLVE)`，保留空列表早退与 `sfx(AUDIO_CLIP_POWERUP)`。`combo:up` 在 `isNormalMode()` 为真时 return，不播三档。`combo:break` 在 `reason === 'wrong'` 时 return；普通关 `timeout` 的现有早退保留；冲刺 `timeout` 仍播。不改函数签名，不改触觉表。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/effects-dispatch.test.ts`
  - [x] SubTask 2.2: 去掉面板抽屉音调用
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **具体改法**：删除 `playing` 入场的 `AUDIO_CLIP_PANEL_OUT`，以及 paused / game-over / finish / 结算面板自然打开 / 快进打开的 `AUDIO_CLIP_PANEL_IN`。面板 `open` / `close`、星级循环里的 `AUDIO_CLIP_STAR`、按钮上的 `AUDIO_CLIP_UI_TAP` 不动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-dispatch.test.ts`
  - [x] SubTask 2.3: 规格音效列与事件表
    - **目标文件**：`games/beads/design/ux/ux-spec.md`、`games/beads/design/audio/audio-events.md`
    - **具体改法**：§5 解环器只复用魔法「叮」，溶解「沙」不在该路径播放（行不删，K-053）。普通关归位连击写明升调只走落座音高，不播 `sfx_combo_t1/t2/t3`。连击断连写明 `wrong` 不另播，普通关超时维持静默。面板入/出音效列改为无，视觉列不动。`audio-events.md` §1 对应行改触发说明，不删行，不改 22 的对账数；§3.1「`powerup:used` 帧」同帧核算半句随迁（补授权，仅措辞，封顶数与「均 ≤6」结论不改）。旧文案一律 `~~划线~~` 逐字留档（K-053）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/effects-dispatch.test.ts tests/audio-dispatch.test.ts`

- [x] Task 3: 镜像与全量门禁
  - [x] SubTask 3.1: 同步 Cocos 镜像并跑全量
    - **目标文件**：`games/beads/cocos/assets/scripts/game/game/beads-game.ts`、`games/beads/cocos/assets/scripts/game/game/beads-game/effects-dispatch.ts`（仅同步产物）
    - **具体改法**：若仓内惯例用 `pnpm run framework:sync` 复制这两件，只提交同步产生的这两件差异。不要把 `view/play-page.ts`、`view/bead-render.ts` 的既有改动带进提交。
    - **验证命令**：`pnpm run framework:sync:check && pnpm run typecheck && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`

> 执行编排缺口回报（2026-12-04）：`audio-cadence.test.ts` / `iron-finale.test.ts` 与 §3 契约相抵，用户拍板方案 A ⇒ 已扩进 `spec.md §4` 白名单并落为 SubTask 1.3，非 T-Fix。
