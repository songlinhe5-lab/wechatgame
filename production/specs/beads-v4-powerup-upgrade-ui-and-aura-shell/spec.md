# WXG-T-1362 · Wave 5-B：道具 Lv1–3 升级 UI 入口、毕业灵光盘框光韵与壳层总装

| 字段 | 值 |
|---|---|
| **Task ID** | `WXG-T-1362` |
| **Feature** | `beads-v4-powerup-upgrade-ui-and-aura-shell` |
| **Wave** | Wave 5-B · 2B 期收官总装（UI 入口 + 对局视觉反馈 + `BeadsShell` 兼容门总装） |
| **Base Commit** | `07095042b1c44ed80333e6caf13ffb6a20545e7d`（`HEAD` = `origin/develop`） |
| **前置已闭合** | `WXG-T-1358`（Wave 5-A 纯核心引擎 + 207 关仿真，二次盲审 PASS 闭合于 `07095042b`） |
| **用户拍板** | `E1 = A` · `E2 = A` · `E3 = A`（2026-12-22） |
| **资产约束** | **0 Figma / 0 PNG / 0 新音效**（禁碰 `view/palette.ts`；金样 `ui-golden` **15/15** 与 `bead-style-seal` **12/12** 零漂移） |

---

## §0 背景与设计原则

1. **E1=A 装扮馆 4 页签「道具」**：复用既有装扮馆弹窗与 `skin-confirm` 二钮确认页，在 `powerupUpgradeEnabled === true` 时将顶栏扩展为 4 页签「珠面｜台面垫｜光效｜道具」；第 4 页签 2×2 刚好陈列 4 件道具零翻页。**S12 良工 9 折券严格不适用于道具升级**（守住 4,800 豆回收池）。
2. **E2=A 全套轻量程序化反馈**：
   - 毕业灵光盘框光韵纳入 `play-page.ts` 单通道盘缘优先级栈第 5 位（`M2 > U1 > Lv4 Fever > Lv3 Burst > 毕业灵光光韵`）；
   - 4 槽道具卡对 `Lv2 / Lv3` 在左上角经 `beginContainer('powerupBadge') ... endContainer()` 绘紧凑暖金角标（防 Cocos 真机被 `BlitLayerUI` 的 `powerupCard9s` 压盖），`Lv1` 零绘制；
   - 灵光激活局复用 `openingTag`（`1.5s` 自动淡出）展示开局轻飘小标；普通关通关结算发豆 / 充能满推轻 Toast。
3. **E3=A 壳层兼容门**：`BeadsShellOptions.powerupUpgradeEnabled?: boolean` 默认 `false`，保全部存量壳层单测、装扮馆 3 页签单测、`ui-golden` **15/15** 与 `bead-style-seal` **12/12** 逐字节零漂移；仅 `BeadsBootstrap.ts`、`dev/harness/main.ts` 与专项单测显式传 `true`。

---

## §1 范围与文件白名单（硬约束）

### 1.1 允许新建

| 路径 | 职责 |
|---|---|
| `games/beads/tests/powerup-upgrade-ui-and-aura-shell.test.ts` | 专项单测（覆盖 7 大核心场景） |

### 1.2 允许修改

| 路径 | 改动范围 |
|---|---|
| `games/beads/src/game/state.ts` | `BeadsSnapshot` 新增预分配 `powerupLevels: Record<AllPowerupType, PowerupLevel>`，默认全 `1` |
| `games/beads/src/game/snapshot-shards.ts` | `PLAY_SHARD_FIELDS` 最小追加 `'powerupLevels'` |
| `games/beads/src/game/beads-game/snapshot-projection.ts` | `SnapshotSource` 增 `powerupLevels`；逐 4 键零分配抄写（⛔ 不用 spread / 新建对象） |
| `games/beads/src/game/beads-game.ts` | 暴露 `powerupLevels` 给快照源；`_openingTagText()` 与 `_setupLevel` 叠加灵光激活局开局轻飘文案（默认 `_flowAuraArmed === false` 零漂移） |
| `games/beads/src/view/meta-types.ts` | 扩展 `SkinsTabKind` 增 `'powerup-upgrade'`、`SkinConfirmMode` 增 `'upgrade-powerup'`、`MetaAction` 增 `'skins-tab-powerup'`；`MetaViewData` 增可选只读字段 `powerupUpgradeEnabled?`、`powerupLevels?`、`powerupConfirmType?` |
| `games/beads/src/view/skins-geometry.ts` | 保留 `skinsTabBoxes` 2-tuple 与 `skins3TabBoxes` 3-tuple 不动；新增 `skins4TabBoxes(content)` 四等分 `gap = 8`；`skinsItemCount('powerup-upgrade')` 返回 `ALL_POWERUP_TYPES.length`（4） |
| `games/beads/src/view/wood-controls.ts` | 保留 `drawWoodDualTabs` / `drawWoodTripleTabs` 不动；新增 `drawWoodQuadTabs` |
| `games/beads/src/view/meta-layout.ts` | `metaLayout` / `hitTestMeta` / `skinsLayout` 支持可选末参 `powerupUpgradeEnabled = false`；`SKIN_CONFIRM_MODE` / `SKIN_CONFIRM_MODE_INDEX` 增 `'upgrade-powerup'`（2 钮 `skin-confirm-cancel` / `skin-confirm-ok`）；收敛 `SKINS_PAGE_KEY_STRIDE = 64`、`STAMPS_KEY_STRIDE = 256` 并编入 `powerupUpgradeEnabled`（×2）、5 档 confirmMode、4 档 skinsTab，防 `2^53` 溢出 |
| `games/beads/src/view/meta-view.ts` | `hitTestMeta` / `renderMetaView` 按需转发可选参数 `powerupUpgradeEnabled` |
| `games/beads/src/view/skins-content.ts` | `drawSkinsContentLeg` 在 `data.powerupUpgradeEnabled === true` 且命中 4 个 tab 钮时走 `drawWoodQuadTabs`，否则走既有 `drawWoodTripleTabs`；新增 `drawPowerupUpgradeCard`（2×2 卡片）；`drawSkinConfirmPage` 新增 `'upgrade-powerup'` 二钮分支（绝不展示 S12 9 折券行） |
| `games/beads/src/view/play-page.ts` | ① `drawComboVfx` 接入第 5 位毕业灵光盘框光韵（2400ms 柔呼吸、`α ∈ [0.10, 0.22]`、`rm` 静态 `0.14`）；② `drawPowerupBand` 对 `lv >= 2` 在左上角经 `beginContainer('powerupBadge') ... endContainer()` 绘 `Lv2/Lv3` 暖金胶囊（`Lv1` 零绘制） |
| `games/beads/src/game/beads-shell.ts` | `BeadsShellOptions` 新增 `powerupUpgradeEnabled?: boolean` 默认 `false`；冷启与 `onMetaApplied` 门开时注入 `setPowerupLevels` / `setFlowAuraActive`；处理 `skins-tab-powerup`、道具卡点击与升级确认；普通关 `level:cleared` 结算 `meta.settleFlowAuraOnClear`、同步 `play.setFlowAuraActive` 与轻 Toast；`_hitMetaGated` 与 `_viewData` 同源透传三可选字段 |
| `dev/harness/main.ts` | 显式传 `powerupUpgradeEnabled: true` |
| `games/beads/cocos/assets/scripts/BeadsBootstrap.ts` | 显式传 `powerupUpgradeEnabled: true` |
| `games/beads/cocos/assets/scripts/**` | **仅由 `pnpm run framework:sync` 自动镜像同步**，严禁手改或手造 `.meta` |

### 1.3 明确禁改红线

- ⛔ `packages/framework/**`
- ⛔ `games/beads/src/view/palette.ts`（色值全部取既有 `WOOD_CONTROL_INK` / `VfxTheme`）
- ⛔ `games/beads/design/gdd/systems-index.md`（不改 §3 冻结表）
- ⛔ `games/beads/tests/fixtures/**`（金样与封箱夹具零改动）
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）
- ⛔ 并发工作树脏件与未跟踪 `.meta`（K-045）

---

## §2 详细技术契约

### 2.1 装扮馆 4 页签几何、热区与 `layoutCacheKey` 防溢出

- `skins-geometry.ts`：
  - 保留 `skinsTabBoxes`（2-tuple）与 `skins3TabBoxes`（3-tuple）逐字不动。
  - 新增 `skins4TabBoxes(content)`：`gap = 8`，`w = (content.w - gap * 3) / 4`，`y = content.y + content.h - SKINS_TAB_TOP_PAD - SKINS_TAB_H`，返回 4-tuple。
  - `skinsItemCount('powerup-upgrade')` = `ALL_POWERUP_TYPES.length`（4），单页 2×2 刚好零翻页。
- `meta-layout.ts` `layoutCacheKey` 防 `2^53` 精度溢出：
  - `SKINS_PAGE_KEY_STRIDE = 64`（远大于实际页数）、`STAMPS_KEY_STRIDE = 256`（远大于 16 枚印章）。
  - 维度积：`2 (powerupUpgradeEnabled) × 5 (confirmMode) × 4 (skinsTab) × 64 (page) × 3 (signinTab) × 9 (swap) × 3 (galleryTab) × 256 (stampsPage) × 256 (stampsTotal)` = **`13,589,544,960`（`≈ 1.36e10 << 2^53 = 9.0e15`）**，绝对无碰撞、无字符串拼接。
  - 门关（`powerupUpgradeEnabled = false`）时 `skinsLayout` 仍严格走 `skins3TabBoxes` 与 3 个 tab 钮，保证旧 3 页签单测与 `ui-golden` 零变化。
- 变参行数腿：`rowKey = rows * LAYOUT_KEY_SPAN + cacheKey` 同样远小于 `2^53`。

### 2.2 道具升级卡（2×2）与 `'upgrade-powerup'` 二钮确认页

- 四件道具中文短句（单源复用，卡片与确认页一致）：
  | 道具 | Lv1 | Lv2 | Lv3 |
  |---|---|---|---|
  | 熨贴片 `windowRestore` | `6×6 密集窗` | `6×6 选色加权` | `7×7 选色加权` |
  | 抖豆筛 `randomRestore` | `随机归 12 颗` | `随机归 15 颗` | `随机归 18 颗` |
  | 扫豆刷 `trayRestore` | `清托盘+避选色` | `双避让+直归1珠` | `双避让+直归2珠` |
  | 定格沙漏 `hourglass` | `冻结 12–24 秒` | `冻结 14–26 秒` | `冻结 16–28 秒` |
- **2×2 卡片（`drawPowerupUpgradeCard`）**：
  - 复用 `ALL_POWERUP_TILE_TEXTURES[type]`（未就绪走暖木矢量兜底，0 PNG 新增）；
  - 显示道具名、当前等级徽章（`Lv1 / Lv2 / Lv3`）、当前效果短句；
  - 底部状态行：未满阶 `升级 400 豆` / `升级 800 豆`，满阶 `已满阶`。
- **`'upgrade-powerup'` 二钮确认页（`drawSkinConfirmPage`）**：
  - 2 钮：`取消`（`skin-confirm-cancel`）/ `升级`（`skin-confirm-ok`），**零试用钮**；
  - 纵向锚位清晰分行、零重叠：图标 → 道具名与 `LvX → LvY` → 当前/下阶效果对比两行 → `消耗 400/800 豆（余额 N 豆）`；
  - **S12 良工 9 折券严格不适用**：绝不渲染 9 折行、绝不扣券（`meta.upgradePowerup(type)` 本身按全价 `400/800` 扣豆）。
- **交互约束（`beads-shell.ts`）**：
  - 点击已满阶（`Lv3`）卡：不弹确认窗，发轻 Toast `已升至满阶`。
  - 点击确认升级：`meta.upgradePowerup(type)` 返回 `ok: false`（余额不足）⇒ **不关确认窗**，发轻 Toast `豆子不足，暂无法升级`；成功 ⇒ `play.setPowerupLevels(meta.powerupLevels)`、关窗并轻 Toast `已升至 LvX`。

### 2.3 对局侧轻量程序化视觉反馈（E2=A）

1. **5 级单通道盘缘互斥栈（`play-page.ts` `drawComboVfx`）**：
   - 优先级：`M2 青瓷冻结 > U1 告急珊瑚红 > Lv4 Fever 熔金 > Lv3 Burst 灯晕 > 毕业灵光光韵`。
   - `const burstRimOn = snap.comboVfxKind === 'burst' && snap.comboVfxProgress > 0;`
   - `const auraRimOn = burstRimAllowed && !burstRimOn && snap.flowAuraGraduated;`
   - 仅当 `auraRimOn === true` 绘制双层柔光框：
     - 周期 `FLOW_AURA_RIM_PERIOD_MS = 2400`（`0.417Hz ≤ 3Hz §3.8`）
     - `alpha = rm ? 0.14 : 0.16 + 0.06 * Math.sin((snap.phaseElapsed * 1000 / 2400) * Math.PI * 2)`（严格 `α ∈ [0.10, 0.22]`）
     - 颜色复用既有 `haloGlow`（经典态 `WOOD_CONTROL_INK.goldAccent`，非经典态随 `VfxTheme.vfxGlow`）
   - 未毕业（`flowAuraGraduated === false`）或高优先级命中时**零额外命令**。
2. **4 槽道具卡 `Lv2 / Lv3` 左上角标（`play-page.ts` `drawPowerupBand`）**：
   - 读取 `const lv = snap.powerupLevels[type] ?? 1;`；`lv <= 1` **零绘制**（金样与新档逐字节零漂移）。
   - `lv >= 2` 时在卡面左上角（对称于右上角库存角标，内缩同 `POWERUP_BADGE_INSET + 4`），**必须包入 `builder.beginContainer('powerupBadge') ... builder.endContainer()`**（确保 Cocos 真机置于 `BlitLayerUI` 的 `powerupCard9s` 木牌之上！），绘紧凑暖金圆角胶囊（底 `WOOD_CONTROL_INK.goldAccent` / 边 `WOOD_CONTROL_INK.contentBorder` / 字 `Lv2` 或 `Lv3`）。
3. **灵光开局轻飘小标（`beads-game.ts`）**：
   - 复用既有 `openingTag`（`1.5s` 自动淡出，零新增渲染通道）。
   - 普通关且 `this._flowAuraArmed === true` 时：
     - 未毕业（`this._apprenticeRank < 4`）：`灵光心流 · 手感升阶`
     - 毕业（`this._apprenticeRank >= 4`）：`灵光心流 · 赏豆加持`
   - 若同时满足学徒阶 `openingTag` 与灵光激活，灵光文案优先（单行短句 ≤ 10 字）。
   - 默认 `_flowAuraArmed === false` 时原逻辑一字不动（金样零漂移）。
4. **热路径零分配**：
   - `BeadsSnapshot.powerupLevels` 在 `createPlayShard` 预分配 `{ windowRestore: 1, randomRestore: 1, trayRestore: 1, hourglass: 1 }`，`projectPlayShard` 逐 4 键写标量值，零对象新建。

### 2.4 `BeadsShell` 兼容门 `powerupUpgradeEnabled` 总装

- `BeadsShellOptions.powerupUpgradeEnabled?: boolean`（默认 `false`）。
- 仅在 `this._powerupUpgradeEnabled === true` 时：
  1. 启动 `init()` 载入 `meta` 后，调 `this.play.setPowerupLevels(this.meta.powerupLevels)` 与 `this.play.setFlowAuraActive(this.meta.flowAuraState.armed)`。
  2. `cloudSync.onMetaApplied` 回调同步刷新 `setPowerupLevels` 与 `setFlowAuraActive`。
  3. 普通关 `level:cleared` 事件内调用 `meta.settleFlowAuraOnClear({ mode: this.play.mode, maxComboTier: p?.maxComboTier ?? 0, wasAuraActive: this.play.flowAuraActive, isGraduated: this.play.apprenticeRank >= 4, today: todayKey })`：
     - 同步 `this.play.setFlowAuraActive(outcome.state.armed)`；
     - `outcome.bonusCoins > 0` ⇒ 推轻 Toast `` `灵光心流 +${outcome.bonusCoins} 豆` ``；
     - `outcome.armedNow === true` ⇒ 推轻 Toast `'灵光充能满 · 下局生效'`。
  4. `_viewData` 与 `_hitMetaGated` 同源透传 `powerupUpgradeEnabled: true`、`powerupLevels: this.meta?.powerupLevels`、`powerupConfirmType`。
- 门关（`false`）：不注等级/灵光、不增第 4 页签、不发灵光 Toast，保证存量测试与金样 100% 零影响。
- `dev/harness/main.ts` 与 `games/beads/cocos/assets/scripts/BeadsBootstrap.ts` 显式传 `powerupUpgradeEnabled: true`。

### 2.5 ES5 与工程铁律

- 避开对象展开 `{ ...obj }`（`check:es5spread`）；全部色值取 `WOOD_CONTROL_INK` / `VfxTheme`；零 `Math.random()` / `Date.now()`（日期键复用壳层现有日期工具 `localDateKey` / 注入时钟）。

---

## §3 验收与门禁标准

1. **定向 Vitest 全绿（零 skip 退化）**：
   - `powerup-upgrade-ui-and-aura-shell.test.ts`（新建专项：7 大场景）
   - `powerup-upgrade-and-flow-aura.test.ts`（29 例零回归）
   - `vfx-theme-and-tray-skins.test.ts`、`skins-dual-tab.test.ts`
   - `powerup-bar-m2-ui-and-shell.test.ts`、`progressive-ui-and-shell.test.ts`
   - `beads-shell.test.ts`、`play-page.test.ts`
   - `ui-golden.test.ts`（**15/15 逐字节零漂移**）
   - `bead-style-seal.test.ts`（**12/12 逐字节零漂移**）
2. **工程门禁**：
   - `node tools/scripts/check-assets.mjs`（95/95 零孤儿/断链/死登记）
   - `node tools/scripts/check-frozen-values.mjs --game=beads`（`STATUS: OK`）
   - `pnpm run framework:sync` + `pnpm run framework:sync:check` PASS
   - `pnpm run verify` 全过（若主仓陈旧 `build/wechatgame` 触发 `check:cocos-mask`，按 K-243 如实披露）
3. **`[R]` 真机目检项**（留待物理机扫码验收，不阻断代码盲审）。
