# WXG-T-1362 · Wave 5-B 验收清单

## §1 机械红线核查（L1–L5 & 仓规）

- [ ] **L1**：零手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] **L2 / L3**：未触碰 `packages/framework/**`；`games/beads/src/**` 无 `import 'cc'`
- [ ] **L4**：新代码无 `Math.random()` / `Date.now()`
- [ ] **L5**：视图层只读消费 `MetaViewData` 与 `BeadsSnapshot`（`powerupLevels` 逐 4 键零分配抄写）
- [ ] **白名单**：100% 改动落在 `spec.md §1.1–1.2`；零碰 `view/palette.ts`、`systems-index.md`、`tests/fixtures/**`
- [ ] **K-045 隔离**：未触碰/暂存并发脏件（`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`）及所有未跟踪 `.meta`
- [ ] **ES5 & 热路径**：`check:es5spread` PASS；零逐帧新建对象/数组

## §2 功能与视觉红线核查

- [ ] 兼容门 `powerupUpgradeEnabled` 默认 `false`；仅 `BeadsBootstrap.ts`、`dev/harness/main.ts` 与专项单测显式 `true`
- [ ] 门关保旧 3 页签、`ui-golden` **15/15** 与 `bead-style-seal` **12/12** 逐字节零漂移
- [ ] 门开装扮馆 4 页签「珠面｜台面垫｜光效｜道具」，2×2 陈列 4 道具零翻页，保留 `skinsTabBoxes` / `skins3TabBoxes` 不动
- [ ] `layoutCacheKey` 维度积 `<< 2^53`，门开/关 × 5 档 confirm × 4 档 tab 无碰撞
- [ ] `'upgrade-powerup'` 确认页二钮无试用、无 S12 9 折券行、纵向几何非重叠；余额不足**不关窗**；满阶拒弹轻提示
- [ ] 盘缘 5 级单通道互斥 `M2 > U1 > Lv4 Fever > Lv3 Burst > 毕业灵光光韵`（含否定断言）；`2400ms`、`α ∈ [0.10, 0.22]`、`rm` 静态 `0.14`
- [ ] 4 槽道具卡 `Lv2 / Lv3` 左上角标严格落在 `beginContainer('powerupBadge') ... endContainer()` 容器内；`Lv1` 零绘制
- [ ] 灵光激活局 `openingTag` 文案准确（未毕业 `灵光心流 · 手感升阶` / 毕业 `灵光心流 · 赏豆加持`）
- [ ] 普通关 `level:cleared` 调 `meta.settleFlowAuraOnClear`、同步 `setFlowAuraActive`、发赏豆 / 充满轻 Toast；`onMetaApplied` 同步等级与灵光态
- [ ] `check:assets` **95/95** 零孤儿/断链/死登记

## §3 `[R]` 真机 / 编辑器待测项

- [ ] `[R]` 真机目检装扮馆 4 页签「珠面｜台面垫｜光效｜道具」字号清晰度与 2×2 卡片排布
- [ ] `[R]` 真机目检 4 槽道具卡 `Lv2/Lv3` 左上角标与 `powerupCard9s` 木牌层序（无遮挡）
- [ ] `[R]` 真机目检毕业灵光盘框 `2400ms` 呼吸观感及与 `M2 / U1 / Fever / Burst` 的让位切换
- [ ] `[R]` 核对 Cocos Creator 3.8.8 GUI 已自动签发 `flow-aura.ts.meta`、`powerup-upgrade.ts.meta`、`vfx-themes.ts.meta`（L1）

## §4 实测门禁工具调用报告（执行端回填）

| 检查项 | 命令 | 实测结果 | 备注 |
|---|---|---|---|
| 专项单测 | `pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-ui-and-aura-shell.test.ts` | 待回填 | 7 大场景 |
| 道具与核心回归 | `pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-and-flow-aura.test.ts tests/powerup-bar-m2-ui-and-shell.test.ts` | 待回填 | |
| 装扮馆回归 | `pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-and-tray-skins.test.ts tests/skins-dual-tab.test.ts` | 待回填 | |
| 壳层与视图回归 | `pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/progressive-ui-and-shell.test.ts tests/play-page.test.ts` | 待回填 | |
| 金样与封箱 | `pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/bead-style-seal.test.ts` | 待回填 | 期望 15/15 & 12/12 |
| 资产门 | `node tools/scripts/check-assets.mjs` | 待回填 | 期望 95/95 |
| 冻结常量 | `node tools/scripts/check-frozen-values.mjs --game=beads` | 待回填 | 期望 `STATUS: OK` |
| 镜像校验 | `pnpm run framework:sync:check` | 待回填 | 期望 PASS |
| 全仓门禁 | `pnpm run verify` | 待回填 | 若 `check:cocos-mask` 旧构建产物红，按 K-243 披露 |
