# Beads AV-05 普通关四类叠声退出播放 Spec

- **Feature**: `beads-av-05-sfx-thin`
- **Task ID**: `WXG-T-1171`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `faf36dfcea37ed3cb2c5c9d613c1b89e93d206a8`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md` §3.12（`AUDIO_CLIP_TOTAL` = **22**、`AUDIO_MAX_PER_FRAME` = **6**、`AUDIO_REJECT_MIN_INTERVAL` = **0.5 s**、`AUDIO_URGENT_BEAT_PERIOD` = **1.0 s**；本单零改这些数）
  - `games/beads/design/ux/ux-spec.md` §5（音效列真源；解环器归位复用魔法「叮」；普通关归位连击 = 升调 ≤4 档；面板入/出当前为抽屉音）
  - `games/beads/design/audio/audio-events.md` §1 / §3.1（21 SFX + `bgm_main`；`sfx_dissolve` 行已随道具反转作废但 clip 保留）
  - `knowledge/lessons/`：`K-046`（领号）、`K-053`（规格行划线留档、不静默删 clip）、`K-089`（先改断言再改实现，禁假绿）、`K-174`（clip 集与事件表不得单方漂移）

## 1. Why

普通关同一手势叠了多条音效，听感挤。三轮复核锁定的改法是少播四类声，不删素材、不改 `AUDIO_CLIP_TOTAL`。齐备和弦已经等落座动画结束再响，过关帧会清掉未响的齐备，这两处保持现状。

## 2. What Changes

- `effects-dispatch.ts`：`powerup:used` 有 `affectedCells` 时只播 `sfx_powerup`；普通关 `combo:up` 不播三档 clip；任意模式 `combo:break` 且 `reason === 'wrong'` 不播 `sfx_combo_break`。
- `beads-game.ts`：去掉面板入/出的 `AUDIO_CLIP_PANEL_IN` / `AUDIO_CLIP_PANEL_OUT` 调用。面板开关、星级「叮」、按钮音不动。
- `ux-spec.md` §5 与 `audio-events.md` §1：按下面契约改音效列说明。clip 行保留。
- `effects-dispatch.test.ts`、`audio-dispatch.test.ts`、`audio-cadence.test.ts`：按新播放断言改期望。禁止删掉「clip 仍存在」的时长表项。
- **〔规划端补授权 · 用户 2026-12-04 拍板方案 A〕** 执行编排缺口回报坐实两份白名单外真链测试与 §3 契约相抵，同批翻断言：`audio-cadence.test.ts`（撞契约③：普通关与冲刺的 wrong 腿仍期望 `sfx_combo_break`）、`iron-finale.test.ts` S1-5（撞契约④：结算面板自然开门仍期望 `sfx_panel_in`）；`audio-events.md` §3.1 同帧核算句随迁（仅措辞，封顶数 6 与结论不变）。

## 3. 接口、数据与数值契约

- **签名不变**：`attachAudioCues(bus, sfx, isBatchLanding = () => false, isNormalMode = () => false, getMaterialId?)`。第四参已是普通关门，本单复用，不新增参数。
- **播放契约**：
  1. `powerup:used` 且 `affectedCells.length > 0` → 只 `sfx_powerup`。`affectedCells` 缺失或空 → 仍零发声。
  2. `combo:up` 且 `isNormalMode()` → 零 clip（tier 1/2/3 都不播）。`isNormalMode()` 为假 → tier 1/2/3 仍分别是 `sfx_combo_t1` / `t2` / `t3`；`tier <= 0` 仍零发声。
  3. `combo:break` 且 `reason === 'wrong'` → 零 `sfx_combo_break`（普通关与冲刺都一样）。普通关 `reason === 'timeout'` 维持零发声。冲刺 `reason === 'timeout'` 仍播 `sfx_combo_break`。`bead:rejected` → `sfx_reject` 不变。
  4. 暂停、失败、通关画面、结算面板打开（**自然开门与快进开门都是**）与从面板态回到 `playing`：零 `sfx_panel_in` / `sfx_panel_out`。`sfx_ui_tap`、`sfx_star`、`sfx_clear`、`sfx_iron_steam`、`sfx_color_complete`、`sfx_place`、`sfx_select`、`sfx_denied`、`sfx_revive_ok`、`sfx_urgent_beat`、`bgm_main` 的现有触发不改。
- **数值**：不改 §3.12 任一格。不改 `tuning.ts` / `audio-voices.ts` / `audioAssets.ts` 的 clip 名单。`AUDIO_CLIP_TOTAL` 保持 22。
- **触觉**：`combo:up` 的 medium、`combo:break` 的 heavy（含普通关 wrong）保持现网。本单只改音效派发。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增

- 无

### 允许修改

- `games/beads/src/game/beads-game/effects-dispatch.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/design/ux/ux-spec.md`（只改 §5 里解环器、普通关归位连击、连击断连、面板入/出的音效说明）
- `games/beads/design/audio/audio-events.md`（只改 §1 对应行的触发说明与 §3.1「`powerup:used` 帧」同帧核算半句〔补授权〕；不删行、不改 `AUDIO_CLIP_TOTAL` 对账数字、不改 §3.1 封顶数与「均 ≤6」结论）
- `games/beads/tests/effects-dispatch.test.ts`
- `games/beads/tests/audio-dispatch.test.ts`
- `games/beads/tests/audio-cadence.test.ts`（〔补授权〕只翻 wrong 断连两腿的 clip 期望与用例标题注记，**触觉腿（`heavy` 照常）与总线事件腿逐字不动**）
- `games/beads/tests/iron-finale.test.ts`（〔补授权〕只改 S1-5 `toContain(AUDIO_CLIP_PANEL_IN)` 断言与行注释，烫熨时序、段界音与 `sfx_dissolve` 零借道断言不动）
- `games/beads/cocos/assets/scripts/game/game/beads-game.ts`（仅当 `pnpm run framework:sync` 重写该镜像）
- `games/beads/cocos/assets/scripts/game/game/beads-game/effects-dispatch.ts`（仅当同步命令重写该镜像）
- `production/specs/beads-av-05-sfx-thin/tasks.md`
- `production/specs/beads-av-05-sfx-thin/checklist.md`

### 明确禁止触碰

- ⛔ `.scene` / `.prefab` / `.meta`
- ⛔ `packages/framework/**`、`games/breakout/**`、`systems-index.md`
- ⛔ `audio-voices.ts`、`audioAssets.ts`、`tuning.ts`、`src/view/**`、`__fixtures__/**`
- ⛔ 工作区已有脏文件：`games/beads/package.json`、`games/beads/cocos/assets/scripts/game/view/bead-render.ts`、`games/beads/cocos/assets/scripts/game/view/play-page.ts`（不暂存、不回滚）

## 5. Out of Scope（明确不做）

- ❌ 删除或改名任何 clip；改音色、包络、响度、`maxPerFrame`
- ❌ 让齐备和弦与落座「嗒」抢同一帧，或取消让位门
- ❌ 关掉 `sfx_select`、`sfx_denied`、`sfx_urgent_beat`、`sfx_tray_full` 死路径、`sfx_stage`
- ❌ 改普通关落座音高阶梯、材质微调制、烫熨三段时点
- ❌ 改触觉映射
- ❌ 金样本重抓（本单不改绘制命令）

## 6. 验收场景（WHEN / THEN）

### Scenario: 解环器生效
- **WHEN** `powerup:used` 且 `affectedCells` 非空
- **THEN** 播放列表只有 `sfx_powerup`，没有 `sfx_dissolve`

### Scenario: 解环器空作用
- **WHEN** `powerup:used` 且 `affectedCells` 缺失或长度为 0
- **THEN** 零发声

### Scenario: 普通关连击升档
- **WHEN** `isNormalMode()` 为真，`combo:up` 的 tier 为 1、2 或 3
- **THEN** 零连击 clip。落座音的 playbackRate 路径不在本函数里，不受影响

### Scenario: 冲刺连击升档
- **WHEN** `isNormalMode()` 为假，`combo:up` tier 为 1、2、3
- **THEN** 分别播 `sfx_combo_t1`、`sfx_combo_t2`、`sfx_combo_t3`。tier 0 零发声

### Scenario: 放错断连
- **WHEN** `combo:break` 且 `reason === 'wrong'`（普通关或冲刺）
- **THEN** 零 `sfx_combo_break`。同帧若另有 `bead:rejected`，仍只有 `sfx_reject`

### Scenario: 超时断连
- **WHEN** 普通关 `combo:break` `reason === 'timeout'`
- **THEN** 零 `sfx_combo_break`（维持 WXG-T-1166）
- **WHEN** 冲刺 `combo:break` `reason === 'timeout'`
- **THEN** 播 `sfx_combo_break`

### Scenario: 面板开关
- **WHEN** 进入 paused / game-over / finish、结算面板打开或快进打开、从这些面板回到 playing
- **THEN** 播放列表不含 `sfx_panel_in` 与 `sfx_panel_out`。按钮点击仍有 `sfx_ui_tap`。结算星入场仍有 `sfx_star`

### Scenario: clip 账本
- **WHEN** 跑现有 clip 集合对账（A05-24 一类）
- **THEN** clip 数仍为 22，`sfx_dissolve` 与 `sfx_panel_in` / `sfx_panel_out` 仍在表内
