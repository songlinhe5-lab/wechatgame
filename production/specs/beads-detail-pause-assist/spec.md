# M01 关卡详情星位对齐 + P01 暂停页方案 A 重设计与保星托管闭环 Spec

- **Feature**: `beads-detail-pause-assist`
- **Task ID**: `WXG-T-1248`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（包 3/3：M01 关卡详情三星等大下移居中 + P01 暂停页「继续/托管」方案 A 4 枚切图接线 + 托管激励视频每日 3 次与动态保星过关节拍闭环；强前置依赖 WXG-T-1246 已合入以复用 DIALOG_CONTENT_TEXTURES 与 WOOD_CONTROL_INK；强硬约束 = 仅改中间内容区与托管玩法闭环，木牌背板/暖杏金标题/右上叉/底部通用按钮 100% 零改动）`
- **Base Commit**: `7491143f`（⚠ 强前置依赖 `WXG-T-1246` 合入，若与 `WXG-T-1247` 串行则在 `WXG-T-1247` 后合并最稳；规划批已归档 4 枚 P01 方案 A 透明切图正本 `games/beads/design/art/final/assets/detail/ui_pause_*@2x.png` 与 pal-256 待投件 `games/beads/design/art/proposals/dialog-content-20261211/cocos-ready/ui_pause_*.png`；⚠ 工作树预存未提交脏件：`games/beads/cocos/assets/scripts/game/config/{arcs,levels-data,tuning/level-detail}.ts`、`games/beads/package.json`，⛔ 严禁触碰或暂存，K-045/K-137/K-243）
- **Authoritative Sources**:
  - Figma 终稿正本：`PBIK3RbfGlfzFsAnd97ZsP` 页 `672:93`（`对话框统一模版`）已定稿帧：`M01 关卡详情` (`704:118`，珠面 `y=510` 实落托盘、三星统一组件等大 `48×45` 居中 `y=818`、道具 `y=876`)、`P01 暂停` (`704:339`，方案 A 继续主钮 `749:443` + 托管按钮 `749:447`，木牌/标题/底双钮零改动)；切图入库 `716:338` (`748:443, 445, 447, 449`)
  - 用户 2026-12-11 三项拍板：① **M01**：图案落托盘、3 颗星星尺寸一致、再往下移一点点、左右居中；② **P01**：采用 **方案 A（暖琥珀木雕继续 + 奶油枫木金边托管）**；③ **托管玩法（选项 1）**：托管语义 = 保证完成开启时所处星级过关（1★ 倒计时内保 1★，3★ 倒计时内保 3★），按钮提示为「看广告启动托管，今日还有 N 次」，并一并补齐激励视频启动 + 每日 3 次持久化计数 + 动态保星加速节拍
  - 资产来源与规格：`production/qa/asset-provenance.md §0.7`、`games/beads/design/art/specs/assets-spec.md §4.2`、`games/beads/design/art/proposals/dialog-content-20261211/generation-record.txt`
  - 架构与既有先例：`docs/architecture/control-manifest.md §0/§2/§3/§8/§20`、`docs/architecture/ui-architecture-beads.md §12`、`production/specs/beads-mt-05-positive-iaa/spec.md`（WXG-T-1191 激励广告 + 扁平日计数先例）、`AGENTS.md §3`
  - 命中教训：`K-045`/`K-046`/`K-052`/`K-137`/`K-186`/`K-208`/`K-243`/`K-246`/`K-248`/`K-253`/`K-255`

## 1. Why

1. **M01 关卡详情**：现网 `LEVEL_DETAIL_CONTENT_BAND` 中 `starsRise = 156`、`stars.h = 60` 导致星行贴近玻璃底缘且底缘（`96`）与道具行顶缘（`102`）存在 6px 轻叠，且实心/空心星贴图原始有效轮廓尺寸不一致（88×84 vs 82×78）。
2. **P01 暂停页 UI**：原橙色继续钮（400×128 带粗黑边）与大白块托管钮（400×112 静态写死「保证1星」）视觉不协调且未对齐底部按钮行 `456px` 宽度，且静态文案「保证1星」与产品真实定位不符。
3. **托管核心玩法闭环缺失**：目前点托管为免费开关、无激励广告与每日 3 次上限，且 `BotDriver` 恒定 `450ms/步`，在 3★/2★ 倒计时紧张时无法保证按当前星级完成过关。

## 2. What Changes

- **A. M01 关卡详情星位与等大对齐**：
  - `games/beads/src/config/tuning/level-detail.ts`：保持 `thumbRise = 190`（珠面实落托盘），将 `LEVEL_DETAIL_GEO.stars` 收口为等大均匀档（`size: 48, h: 45, gap: 10`），调整 `LEVEL_DETAIL_CONTENT_BAND` 中 `starsRise: 146`、`infoRise: 123`、`itemsRise: 92`（星行 `[101..146]` 距玻璃底缘 `154.5` 净空 `8.5px`、距道具顶 `92` 净空 `9px`，严格以 `band.cx` 左右居中）。
  - `games/beads/src/view/meta-level-detail-page.ts`：三枚星星绘制优先复用等轮廓同尺寸源（`LEVEL_SELECT_TEXTURES.starFilled`/`starEmpty` 同组件 `63×60` 等大，或保持 `LEVEL_DETAIL_TEXTURES` 消费防 `check:assets` 死登记——详见 §3.1 零死登记约定），确保 3 颗星肉眼与像素尺寸严格一致。
- **B. P01 暂停页方案 A 3 枚新切图 + 复用全游统一 `ui_icon_ad` 接线与重绘（P02a 已原位同步）**：
  - `games/beads/src/config/tuning/dialog.ts`：在 `DIALOG_CONTENT_TEXTURES` 追加 3 键：`pauseResumeBg`、`pauseAssistBg`、`pausePlayIcon`（托管按钮左侧图标直接复用 `WXG-T-1246` 已引入的 **`DIALOG_CONTENT_TEXTURES.adIcon`** `ui_icon_ad`，不再使用独立 `pauseAssistIcon`，净省包体 3.0 KB）。
  - `games/beads/src/config/tuning/menu.ts` & `games/beads/src/systems/pause-panel.ts`：将 `PAUSE_BTN.resume` 调为 `{ w: 456, h: 112 }`、`PAUSE_BTN.assist` 调为 `{ w: 456, h: 112 }`，间距 `22px`（总高 `246 ≤ 292`，左右与底部双钮 `456px` 严丝合缝对齐）。
  - 资产投放与注册：从 `proposals/dialog-content-20261211/cocos-ready/` 拷贝 3 枚 P01 pal-256 PNG（合计 **32.0 KB**）至 `games/beads/cocos/assets/textures/detail/`（⛔ 禁手建 `.meta`，L1），在 `dev/harness/main.ts` 与 `beads-blit-carrier.ts` 注册该 3 键。（注：`P02a` 的 `ui_timeout_continue@2x.png` 与 `cocos/assets/textures/detail/ui_timeout_continue.png` 已在规划批原位替换为统一 `ui_icon_ad`，零新增 `.meta`。）
  - `games/beads/src/view/view-model.ts`：重绘 `drawPauseContentLeg` 为方案 A（`menuBitmapReady` 门控 + 高保真程序化降级腿），动态副文案按 `snap.assist` 与 `snap.assistAdsLeft` 切换。
- **C. 托管激励视频 + 每日 3 次持久化 + 动态保星过关节拍**：
  - `games/beads/src/config/ad-placements.ts`：新增 `BEADS_AD_PLACEMENTS.botAssist = 'bot-assist'`。
  - `games/beads/src/config/tuning/gameplay.ts`：新增 `ASSIST_AD_DAILY_LIMIT = 3`（与 `MATERIAL_TRIAL_AD_DAILY_LIMIT = 3` 同口径，非 §3 冻结常量）。
  - `games/beads/src/game/meta-save-schema.ts`、`meta-state.ts`、`cloud-sync.ts`：扁平追加 `assistAdToday: number` / `assistAdDate: string`（**不升 `META_SAVE_VERSION`**，老档缺省回落 `0`），提供 `assistAdsLeft` / `canWatchAssistAd` / `consumeAssistAd()` 与云合并。
  - `games/beads/src/game/state.ts`、`beads-game.ts`、`snapshot-shards.ts`、`snapshot-projection.ts`、`beads-shell.ts`：
    - `BeadsSnapshot` 增 `readonly assistAdsLeft: number`（缺省 = `ASSIST_AD_DAILY_LIMIT`）。
    - `BeadsGame` 扩展 `_adKind` 增 `'bot-assist'`，注入 `setAssistAdHandlers({ getAdsLeft, consumeAd })`：暂停页点托管在 `assist === 'off'` 且注入句柄时，校验 `assistAdsLeft > 0` → 拉取 `BEADS_AD_PLACEMENTS.botAssist` 激励视频 → 领奖回调扣 1 次日限、记 `iaa:rewarded`、重置插屏冷却、激活 `setAssist('bot')`、锁定当前星级截止线并**自动恢复 `PLAYING`**；点托管在 `assist === 'bot'` 时直接关闭托管（免费）；次数为 0 时弹轻提示「今日托管次数已用完」不拉广告；单测未注入句柄的独立 `BeadsGame` 实例保留兼容开关或直接触发。
  - `games/beads/src/bot/driver.ts`、`games/beads/src/game/beads-shell.ts`：
    - `BotDriverOptions` 增可选 `starGuarantee?: boolean`（`demo.ts` 保持缺省 `false` 零影响，`BeadsShell` 活托管传 `true`）。
    - 开启 `starGuarantee` 时，在托管启动瞬间锁定当前所处星级截止秒 `targetDeadlineSec`（3★ 倒计时内锁 `T3`、2★ 内锁 `T2`、否则锁 `1★/剩余时限`），每拍依据剩余安全时间与剩余待放豆估算命令数动态压缩步间（上限 `BOT_STEP_INTERVAL_MS = 450ms`，极紧倒计时允许单拍批处理 `1..16` 步直至稳过当前星级截止线；若禅意模式无倒计时则保持默认 `450ms` 悠闲节拍）。
- **D. 视觉登记、回归单测、干净树金样官采与镜像同步**：
  - `docs/architecture/ui-architecture-beads.md §12` 追加 `WXG-T-1248` 视觉变更登记。
  - 干净隔离 worktree（K-246/K-248）官方重抓 `wxg-t-298-ui-golden.json`：**仅 `pause` 一态更新**，其余 **10 态** `sha` 逐字节零漂移！
  - 新增 `games/beads/tests/detail-pause-assist.test.ts` 并执行 `pnpm run framework:sync`。

## 3. 接口、数据与数值契约

> ⛔ 不改 `systems-index.md §3` 冻结常量与 `view/palette.ts` 色表锁；`view/` 严禁裸 hex/`rgba()`（`§20-2`）；热路径零分配；全量过 `frameX/frameY/frameLen/frameFont`（K-186）；4 枚 P01 切图均经 `menuBitmapReady` 门控并带程序化降级腿（K-253）。

### 3.1 M01 关卡详情对齐（`level-detail.ts` / `meta-level-detail-page.ts`）

- `LEVEL_DETAIL_GEO.stars`：`{ x: 279, yDown: 858, size: 48, h: 45, gap: 10, count: 3 }`（合宽 `164`，居中于 `band.cx`）。
- `LEVEL_DETAIL_CONTENT_BAND`：`thumbRise: 190`（不动，珠面稳落托盘）、`captionRise: 174`、`starsRise: 146`、`infoRise: 123`、`itemsRise: 92`（`stars` 占 `101..146`，距玻璃底缘 `154.5` 留 `8.5px`，距道具顶 `92` 留 `9px`，零重叠）。
- **三星视觉等大且零 `check:assets` 死登记**：`meta-level-detail-page.ts` 若切用 `LEVEL_SELECT_TEXTURES.starFilled/Empty` 会导致 `LEVEL_DETAIL_TEXTURES.starFilled/Empty` 在 `check:assets` 报死登记 ⇒ **保持绘 `LEVEL_DETAIL_TEXTURES.starFilled/Empty`**，并可在绘制时对 `starEmpty` 做等比补偿或统一按 `48×45` 居中（或若执行端确认两张 `ui_detail_star_*` 差异源于内边距，可在保持同 id 同路径下仅以 `band.cx` 等大 `48×45` 绘制并加单测断言 3 颗星 `w/h` 完全相等、居中误差 `= 0`、星底 `> itemsTop`）。

### 3.2 `DIALOG_CONTENT_TEXTURES` 追加 3 键（`games/beads/src/config/tuning/dialog.ts`）

```ts
  pauseResumeBg: 'bitmap__ui_pause_resume_bg',
  pauseAssistBg: 'bitmap__ui_pause_assist_bg',
  pausePlayIcon: 'bitmap__ui_pause_play_icon',
```
- 投放映射（`cocos-ready/` → `games/beads/cocos/assets/textures/detail/`，3 枚合计 **32.0 KB**；托管左侧广告标直接复用 `DIALOG_CONTENT_TEXTURES.adIcon`）：
  - `pauseResumeBg` → `detail/ui_pause_resume_bg`（@1x `456×112`）
  - `pauseAssistBg` → `detail/ui_pause_assist_bg`（@1x `456×112`）
  - `pausePlayIcon` → `detail/ui_pause_play_icon`（@1x `34×42`）

### 3.3 P01 暂停页方案 A 绘制与文案契约（`view-model.ts` / `pause-panel.ts`）

- 按钮尺寸：`PAUSE_BTN.resume = { w: 456, h: 112 }`、`PAUSE_BTN.assist = { w: 456, h: 112 }`、间距 `22`，垂直居中于 `medium` 内容区 `456×292`（上留 `23px`、下留 `23px`）；底部双钮「重玩本关 / 回主菜单」与木牌/标题 100% 不动。
- **继续主钮**：`menuBitmapReady(DIALOG_CONTENT_TEXTURES.pauseResumeBg)` 为真走 `blit`，缺图腿走暖琥珀木质圆角药丸（`WOOD_CONTROL_INK.amberTabTop`/`confirmHiStroke`）；居中左放 `36×44` `pausePlayIcon`（缺图腿画程序化象牙白三角 `polygon`）+ 右放 `'继续'`（`UI_FONT.pauseResume`，奶油白 + 深棕软投影）。
- **托管按钮**：`menuBitmapReady(DIALOG_CONTENT_TEXTURES.pauseAssistBg)` 为真走 `blit`（`assistAdsLeft <= 0 && snap.assist !== 'bot'` 时以 `alpha: 0.55` 弱化），缺图腿走奶油枫木金边圆角药丸（`WOOD_CONTROL_INK.linenBg` + `WOOD_CONTROL_INK.amberTabBorder` 2.5px）；左放 `60×60` 统一 **`DIALOG_CONTENT_TEXTURES.adIcon`**（`x = bx + frameLen(geo, 44)`，缺图腿绘程序化暖木胶片播放小标）；右侧两行左对齐（`x = bx + frameLen(geo, 118)`）：
  - 主行：`panelLabel('toggle-assist', snap)`（默认 `'托管'`，托管中显示 `'托管中（点此关闭）'` 或保持主行 `'托管'` + 副行区分——为守 `pause-settings.test.ts:838` `panelLabel('toggle-assist') === '托管'` 既有断言，主行恒取 `panelLabel('toggle-assist', snap) === '托管'`！）
  - 副行（单源纯函数 `pauseAssistSubLabel(assist, assistAdsLeft)`）：
    - `assist === 'bot'` ⇒ `'托管运行中 · 点击关闭托管'`
    - `assistAdsLeft > 0` ⇒ `` `看广告启动托管，今日还有 ${assistAdsLeft} 次` ``
    - `assistAdsLeft <= 0` ⇒ `'今日托管次数已用完'`

### 3.4 托管广告与动态保星过关契约

- `ASSIST_AD_DAILY_LIMIT = 3`（`config/tuning/gameplay.ts`）；`BEADS_AD_PLACEMENTS.botAssist = 'bot-assist'`（`config/ad-placements.ts`）。
- `BeadsMeta` 新增扁平字段 `assistAdToday: number`、`assistAdDate: string`（默认值 `0` / `''`，`normalizeBeadsMeta` 钳 `[0, ASSIST_AD_DAILY_LIMIT]`，不升 `META_SAVE_VERSION`）。
- `MetaState` 新增 `assistAdsLeft` / `canWatchAssistAd` / `consumeAssistAd()`；`cloud-sync.ts` 同步合并当日最大已用次数。
- `BotDriver` 动态保星节拍（`starGuarantee: true`）：
  - 在 `assist` 由 `'off'` 切为 `'bot'`（或 `reset()` 后首拍）时按当前 `elapsed` 锁定目标星级截止时间 `deadlineSec`：
    - `mode === 'zen'` ⇒ 无截止线，走常规 `BOT_STEP_INTERVAL_MS`（450ms）。
    - `mode === 'normal' || mode === 'daily'`：未续时且 `elapsed <= tierSecondsFor(level.time, 3, level.starTierK)` ⇒ 锁 `T3`；否则未续时且 `elapsed <= T2` ⇒ 锁 `T2`；否则锁 `elapsed + remainingTime`（1★ 截止）。
  - 每拍根据 `remBeads` 估算剩余命令数 `estCmds = Math.max(2, remBeads * 2 + 8)` 与安全余量 `safeRemMs = Math.max(80, (deadlineSec - elapsed - 1.5) * 1000)` 动态计算 `stepMs = Math.min(this._intervalMs, safeRemMs / estCmds)`；当 `stepMs < dtMs` 时，同拍执行 `1..16` 条命令（遇到通关 / `stuck` / `exhausted` 立即中止），确保在 `deadlineSec` 到期前稳过当前星级！

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/cocos/assets/textures/detail/ui_pause_resume_bg.png`（从 `proposals/dialog-content-20261211/cocos-ready/` 拷贝）
- `games/beads/cocos/assets/textures/detail/ui_pause_assist_bg.png`（同上）
- `games/beads/cocos/assets/textures/detail/ui_pause_play_icon.png`（同上）
- `games/beads/tests/detail-pause-assist.test.ts`（定向回归测试）

### 允许修改
- `games/beads/src/config/ad-placements.ts`
- `games/beads/src/config/tuning/gameplay.ts`
- `games/beads/src/config/tuning/level-detail.ts`
- `games/beads/src/config/tuning/menu.ts`
- `games/beads/src/config/tuning/dialog.ts`（仅追加 4 个 P01 纹理键，⛔ 禁改 `DIALOG_PRESETS` / `DIALOG_BUTTON_ROW`）
- `games/beads/src/bot/driver.ts`
- `games/beads/src/game/meta-save-schema.ts`
- `games/beads/src/game/meta-state.ts`
- `games/beads/src/game/cloud-sync.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/src/systems/pause-panel.ts`
- `games/beads/src/view/meta-level-detail-page.ts`
- `games/beads/src/view/view-model.ts`（仅 `drawPauseContentLeg` 与 `pauseAssistSubLabel`）
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（仅增 4 条 `DIALOG_CONTENT_TEXTURES` 登记）
- `dev/harness/main.ts`（仅增 4 条 `DIALOG_CONTENT_TEXTURES` 登记）
- `games/beads/cocos/assets/scripts/game/**`（仅由 `pnpm run framework:sync` 自动镜像同步，禁止手改）
- `docs/architecture/ui-architecture-beads.md`（仅 `§12` 视觉变更登记）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅在干净隔离树用官方 `ui-golden-capture.ts --dump` 重抓，⛔ 禁手改）
- 关联既有测试文件（仅适配新 `456×112` 钮几何与新副文案，⛔ 不削弱语义）：`games/beads/tests/{level-detail-showcase,meta-level-detail,pause-settings,pause-modal,bot-replay,meta-state,cloud-sync}.test.ts`

### 严禁触碰
- ⛔ `games/beads/src/view/dialog-template.ts`、`dialog-shell.ts`、`wood-controls.ts`、`DIALOG_PRESETS`、`DIALOG_BUTTON_ROW`（通用外壳 100% 不动！）
- ⛔ `games/beads/src/view/palette.ts`（色表锁零触碰！）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/design/gdd/systems-index.md`（零 §3 冻结值改动）
- ⛔ 工作树预存脏件：`games/beads/cocos/assets/scripts/game/config/{arcs,levels-data,tuning/level-detail}.ts`、`games/beads/package.json`

## 5. Out of Scope

- 不改任何弹窗木牌背板、标题、右上叉、底部通用按钮。
- 不改 `demo.ts` 机器人演示录制的固定 `450ms` 步长。
- 不手写 `.meta`；全部 11 枚新增切图（包 1 4 枚 + 包 2 3 枚 + 本包 4 枚 = 151.7 KB）在三包均盲审 PASS 后统一由 Cocos Creator 导入并按 K-255 核验 `type: "sprite-frame"`，随后 `build:cocos` 真机扫码验收。

## 6. Verification Plan

- **Scenario 1（M01 详情几何门）**：`detail-pause-assist.test.ts` 断言 3 颗星 `w === 48 && h === 45` 完全等大、合宽水平中心 `=== band.cx`、星底 `> band.itemsTop`（净空 ≥ 8px）、珠面底缘 `=== band.trayY`。
- **Scenario 2（P01 方案 A UI 与动态文案）**：验证 `menuBitmapReady = true/false` 双腿下继续/托管按钮均为 `456×112` 且左右对齐底双钮；验证 `assist='off' & left=3` 显示 `'看广告启动托管，今日还有 3 次'`、`left=0` 显示 `'今日托管次数已用完'`、`assist='bot'` 显示 `'托管运行中 · 点击关闭托管'`；确认无 `'保证1星'` 残留；`check:assets` 报 `孤儿 0 | 断链 0 | 死登记 0`。
- **Scenario 3（托管广告 + 每日 3 次 + 跨日归零 + 动态保星过关）**：单测验证：① 点托管触发 `bot-assist` 激励广告，广告关闭未完不扣次不开托管，广告领奖后扣次（3→2）、激活 `assist='bot'` 并自动回到 `playing`；② 连用 3 次后第 4 次拒拉广告且轻提示；③ 跨日自动恢复 3 次、存档归一化兼容旧档且 `META_SAVE_VERSION` 不变；④ 在 3★ 倒计时仅剩 8s 的实关上启动托管，`BotDriver(starGuarantee=true)` 加速在 3★ 截止前过关并真实拿到 **3★**；在 1★ 倒计时剩余 8s 时启动托管同样在超时前稳拿 **1★**！
- **Scenario 4（干净树金样与全量门禁）**：干净隔离树官采仅更新 `pause` 1 态，其余 **10 态** `sha` 逐字节零漂移；`typecheck`、`check:arch`、`check:assets`、`check:es5spread`、`framework:sync:check`、`verify` 全绿。
