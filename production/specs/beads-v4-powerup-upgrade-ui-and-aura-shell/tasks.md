# WXG-T-1362 · Wave 5-B 执行任务拆解

> 严格遵守 [spec.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/specs/beads-v4-powerup-upgrade-ui-and-aura-shell/spec.md) §1 白名单与禁改红线。完成后由 `wxgame-handoff-review` 盲审。

## 任务列表

### T1 · `BeadsSnapshot` 零分配 `powerupLevels` 投影与灵光 `openingTag`
- **改动**：
  - `games/beads/src/game/state.ts`：预分配 `powerupLevels: { windowRestore: 1, randomRestore: 1, trayRestore: 1, hourglass: 1 }`。
  - `games/beads/src/game/snapshot-shards.ts`：`PLAY_SHARD_FIELDS` 追加 `'powerupLevels'`。
  - `games/beads/src/game/beads-game/snapshot-projection.ts`：`SnapshotSource` 增 `powerupLevels`，`projectPlayShard` 逐 4 键写标量值（热路径零分配）。
  - `games/beads/src/game/beads-game.ts`：暴露 `powerupLevels`；`_openingTagText()` 与 `_setupLevel` 在普通关且 `_flowAuraArmed === true` 时武装 `灵光心流 · 手感升阶`（未毕业）或 `灵光心流 · 赏豆加持`（毕业）。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-and-flow-aura.test.ts tests/play-page.test.ts`。

### T2 · 装扮馆 4 页签几何、热区与防溢出缓存键
- **改动**：
  - `games/beads/src/view/meta-types.ts`：扩展 `SkinsTabKind` / `SkinConfirmMode` / `MetaAction` / `MetaViewData`。
  - `games/beads/src/view/skins-geometry.ts`：保留 `skinsTabBoxes` / `skins3TabBoxes` 不动，新增 `skins4TabBoxes(content)`（`gap = 8`）；`skinsItemCount('powerup-upgrade')` 返回 `4`。
  - `games/beads/src/view/wood-controls.ts`：新增 `drawWoodQuadTabs`。
  - `games/beads/src/view/meta-layout.ts`：`metaLayout` / `hitTestMeta` / `skinsLayout` 增可选末参 `powerupUpgradeEnabled = false`；`SKIN_CONFIRM_MODE` / `SKIN_CONFIRM_MODE_INDEX` 增 `'upgrade-powerup'`；收敛 `SKINS_PAGE_KEY_STRIDE = 64`、`STAMPS_KEY_STRIDE = 256` 并编入 `powerupUpgradeEnabled`、5 档 confirmMode、4 档 skinsTab（最大键 `≈ 1.36e10 << 2^53`）。
  - `games/beads/src/view/meta-view.ts`：按需转发 `powerupUpgradeEnabled`。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/skins-dual-tab.test.ts tests/vfx-theme-and-tray-skins.test.ts`。

### T3 · `skins-content.ts` 4 页签道具升级卡与二钮确认页
- **改动**：`games/beads/src/view/skins-content.ts`：
  - `drawSkinsContentLeg` 在 `data.powerupUpgradeEnabled === true` 且命中 4 tab 时走 `drawWoodQuadTabs('珠面', '台面垫', '光效', '道具', ...)`，否则走既有 `drawWoodTripleTabs`。
  - 新增 `drawPowerupUpgradeCard` 2×2 陈列 4 件道具图标/矢量兜底、名称、等级徽章、当前效果短句与升级价 / `已满阶`。
  - `drawSkinConfirmPage` 新增 `'upgrade-powerup'` 二钮分支（取消 / 升级），展示 `LvX → LvY` 与效果对比、`消耗 400/800 豆（余额 N 豆）` 非重叠分行；**严禁渲染 S12 9 折券行**。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-and-tray-skins.test.ts tests/skins-dual-tab.test.ts`。

### T4 · `play-page.ts` 5 级盘缘毕业灵光光韵与道具卡 `Lv2/Lv3` 左上角标
- **改动**：`games/beads/src/view/play-page.ts`：
  - `drawComboVfx` 实现 5 级单通道盘缘互斥栈 `M2 > U1 > Lv4 Fever > Lv3 Burst > 毕业灵光光韵`（`2400ms`、`α ∈ [0.10, 0.22]`、`rm` 静态 `0.14`，色取 `haloGlow`）。
  - `drawPowerupBand` 对 `lv >= 2` 在卡面左上角（`beginContainer('powerupBadge') ... endContainer()` 内）绘紧凑暖金 `Lv2`/`Lv3` 胶囊；`Lv1` 零绘制。
- **禁改确认**：不碰 `games/beads/src/view/palette.ts`。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`。

### T5 · `BeadsShell` 兼容门总装与双端开启
- **改动**：
  - `games/beads/src/game/beads-shell.ts`：`BeadsShellOptions.powerupUpgradeEnabled?: boolean`（默认 `false`）；门开时冷启与 `onMetaApplied` 同步 `setPowerupLevels` / `setFlowAuraActive`；处理 `skins-tab-powerup`、道具卡点击（满阶 Toast 拒弹）、升级确认（余额不足**不关窗** + Toast，成功同步等级并关窗）；普通关 `level:cleared` 调 `meta.settleFlowAuraOnClear`、同步 `setFlowAuraActive`、赏豆/充满推轻 Toast；`_hitMetaGated` 与 `_viewData` 同源透传。
  - `dev/harness/main.ts`、`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`：显式传 `powerupUpgradeEnabled: true`。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/progressive-ui-and-shell.test.ts tests/powerup-bar-m2-ui-and-shell.test.ts`。

### T6 · 专项单测、`framework:sync` 与全量门禁自验
- 新建 `games/beads/tests/powerup-upgrade-ui-and-aura-shell.test.ts`，覆盖 7 大场景：
  1. 兼容门关（默认 `false`）：装扮馆仍 3 页签、零 `powerup-upgrade` 按钮、无灵光 Toast；
  2. 兼容门开：装扮馆 4 页签「道具」2×2 卡片命中与绘制（`drawWoodQuadTabs`、`skins4TabBoxes` 零重叠）；
  3. 升级确认页与壳层交易：`'upgrade-powerup'` 二钮无试用、无 9 折券行、纵向几何非重叠；余额不足不关窗、成功扣 400/800 豆并同步 `play.powerupLevels`、满阶拒弹轻提示；
  4. `layoutCacheKey` 防溢出与无碰撞（门开/关 × 5 档 confirmMode × 4 档 skinsTab × 多页码全唯一且 `< Number.MAX_SAFE_INTEGER`）；
  5. 盘缘 5 级单通道互斥否定断言（M2 / U1 / Fever / Burst 任一命中时均压制毕业灵光光韵；未毕业零绘制；`rm` 静态 `0.14`；`2400ms` 呼吸落在 `[0.10, 0.22]`）；
  6. 4 槽道具卡 `Lv2 / Lv3` 左上角标严格位于 `powerupBadge` 容器内、`Lv1` 零绘制；
  7. 灵光 `openingTag`（未毕业/毕业两文案）+ 普通关通关结算 `level:cleared` 赏豆/充满 Toast + `cloudSync.onMetaApplied` 同步刷新 + `daily/sprint/zen` 零触发。
- 执行 `pnpm run framework:sync && pnpm run framework:sync:check` 与 [checklist.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/specs/beads-v4-powerup-upgrade-ui-and-aura-shell/checklist.md) §4 全部门禁，回填实测数据后提交，**严禁暂存并发脏件与未跟踪 `.meta`（K-045 / L1）**。

---

## T-Fix 返工区（预留）

> 首轮施工完成后，仅当 `wxgame-handoff-review` 盲审检出问题时由审阅端追加 `T-Fix-*`。

## Review Fix Queue

### T-Fix-01 · 道具升级卡 `LvX` 暖金胶囊与图标位图重叠（真机被 `BlitLayerUI` 压盖）
- **级别**：P1（阻断）
- **目标文件**：
  - `games/beads/src/view/skins-content.ts:132-153`（`drawPowerupUpgradeCard`）
  - `games/beads/cocos/assets/scripts/game/view/skins-content.ts`（经 `pnpm run framework:sync` 自动镜像同步）
  - `games/beads/tests/powerup-upgrade-ui-and-aura-shell.test.ts`（场景 2 补非重叠几何断言）
- **具体修改要求**：
  1. 根因：`drawPowerupIcon` 位图就绪时调 `builder.blit(iconTex, ...)` 落入同容器 `BlitLayerUI` 通道，而紧随其后的 `LvX` 暖金胶囊 `builder.rect(badgeX, badgeY, ...)` 落入 `Graphics` 通道；当前 `badgeX = iconCx + iconSize / 2 - badgeW`、`badgeY = iconCy + iconSize / 2 - badgeH` 压在 `64×64` 图标右上角内部，Cocos 真机同容器 `BlitLayerUI > Graphics`（判例同 `play-page.ts:3014/4414`）会导致暖金胶囊底框沉在图标位图背后被吞掉，仅文字悬空。
  2. 卡片宽 `244.5px`、图标宽 `64px`，图标右侧至卡内右边有 `76px` 净空；将 `LvX` 徽章移至图标右侧独立净空位（像素级零重叠、无需新增容器）：
     ```ts
     const badgeW = frameLen(geo, 44);
     const badgeH = frameLen(geo, 24);
     const badgeX = iconCx + iconSize / 2 + frameLen(geo, 8);
     const badgeY = iconCy - badgeH / 2;
     ```
  3. 在 `games/beads/tests/powerup-upgrade-ui-and-aura-shell.test.ts` 场景 2 补几何非重叠断言：断言 4 张道具卡的 `LvX` 暖金 `rect` 均严格位于对应图标右缘外侧（`badge.x >= iconRight`）且不出卡内右界（`badge.x + badge.w <= card.x + card.w - 14`）。
  4. 执行 `pnpm run framework:sync` 同步 Cocos 镜像。
- **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-ui-and-aura-shell.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/skins-dual-tab.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts && pnpm run framework:sync:check`
