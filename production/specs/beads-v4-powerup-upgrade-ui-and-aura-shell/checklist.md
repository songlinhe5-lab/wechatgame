# WXG-T-1362 · Wave 5-B 验收清单

## §1 机械红线核查（L1–L5 & 仓规）

- [x] **L1**：零手工编辑 `.scene` / `.prefab` / `.meta`（未跟踪 `.meta` 9 个一律不 add，留待编辑器签发）
- [x] **L2 / L3**：未触碰 `packages/framework/**`；`games/beads/src/**` 无 `import 'cc'`
- [x] **L4**：新代码无 `Math.random()` / `Date.now()`（单测时钟固定 `clock: () => NOW`）
- [x] **L5**：视图层只读消费 `MetaViewData` 与 `BeadsSnapshot`（`powerupLevels` 逐 4 键零分配抄写）
- [x] **白名单**：100% 改动落在 `spec.md §1.1–1.2`；零碰 `view/palette.ts`、`systems-index.md`、`tests/fixtures/**`
- [x] **K-045 隔离**：未触碰/暂存并发脏件（`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`）及所有未跟踪 `.meta`
- [x] **ES5 & 热路径**：`check:es5spread` PASS（324 files）；零逐帧新建对象/数组

## §2 功能与视觉红线核查

- [x] 兼容门 `powerupUpgradeEnabled` 默认 `false`；仅 `BeadsBootstrap.ts`、`dev/harness/main.ts` 与专项单测显式 `true`
- [x] 门关保旧 3 页签、`ui-golden` **15/15** 与 `bead-style-seal` **12/12** 逐字节零漂移
- [x] 门开装扮馆 4 页签「珠面｜台面垫｜光效｜道具」，2×2 陈列 4 道具零翻页，保留 `skinsTabBoxes` / `skins3TabBoxes` 不动
- [x] `layoutCacheKey` 维度积 `13,589,544,960 << 2^53`，枚举 77,760 键两两唯一；门开/关 × 5 档 confirm × 4 档 tab 无碰撞
- [x] `'upgrade-powerup'` 确认页二钮无试用、无 S12 9 折券行、纵向几何非重叠；余额不足**不关窗**；满阶拒弹轻提示
- [x] 盘缘 5 级单通道互斥 `M2 > U1 > Lv4 Fever > Lv3 Burst > 毕业灵光光韵`（含四腿否定断言）；`2400ms`、`α ∈ [0.10, 0.22]`（实测触 0.22 / 0.10）、`rm` 静态 `0.14`
- [x] 4 槽道具卡 `Lv2 / Lv3` 左上角标严格落在 `beginContainer('powerupBadge') ... endContainer()` 容器内；`Lv1` 零绘制
- [x] 灵光激活局 `openingTag` 文案准确（未毕业 `灵光心流 · 手感升阶` / 毕业 `灵光心流 · 赏豆加持`）
- [x] 普通关 `level:cleared` 调 `meta.settleFlowAuraOnClear`、同步 `setFlowAuraActive`、发赏豆 / 充满轻 Toast；`onMetaApplied` 同步等级与灵光态
- [x] `check:assets` **95/95** 零孤儿/断链/死登记
- [x] `[T-Fix-01]` 道具升级卡 `LvX` 暖金胶囊不再压在 `64×64` 图标内部：移至图标右缘外侧净空（`badgeX = iconCx + iconSize/2 + 8`、`badgeY = iconCy − badgeH/2`），避真机同容器 `BlitLayerUI > Graphics` 吞底框

## §3 `[R]` 真机 / 编辑器待测项

> 本批无编辑器/真机环境（无 Cocos Creator GUI、无 AppID+密钥），4 项均留空待人工复核。
> `[WXG-T-1363]` 2026-12-22：本节真机项已并入统一总卡 `production/qa/beads/device/v4.6-progression-wave-device-acceptance.md`（对应 `V4-07` / `V4-08` / `V4-11`），后续真机回测以总卡为准。

- [ ] `[R]` 真机目检装扮馆 4 页签「珠面｜台面垫｜光效｜道具」字号清晰度与 2×2 卡片排布
- [ ] `[R]` 真机目检 4 槽道具卡 `Lv2/Lv3` 左上角标与 `powerupCard9s` 木牌层序（无遮挡）
- [ ] `[R]` 真机目检毕业灵光盘框 `2400ms` 呼吸观感及与 `M2 / U1 / Fever / Burst` 的让位切换
- [x] `[R]` 核对 Cocos Creator 3.8.8 GUI 已自动签发 `flow-aura.ts.meta`、`powerup-upgrade.ts.meta`、`vfx-themes.ts.meta`（L1）——`[WXG-T-1363]` 2026-12-22 已入库并核：三份均 `importer: typescript` · `ver: 4.0.24` · uuid `50c9953b…` / `d4e9d5b5…` / `69326bc4…`，`cocos:check` + `check:assets` 绿（非真机项，就地关闭）。

## §4 实测门禁工具调用报告（执行端回填）

| 检查项 | 命令 | 实测结果 | 备注 |
|---|---|---|---|
| 专项单测 | `pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-ui-and-aura-shell.test.ts` | **23/23 PASS**（1 file；首轮 22 + T-Fix-01 新增 1） | 7 大场景全覆盖；场景 5 盘缘几何按 `drawBoardHalo` 实测值对齐 |
| 道具与核心回归 | `pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-and-flow-aura.test.ts tests/powerup-bar-m2-ui-and-shell.test.ts` | **37/37 PASS**（29 + 8） | Wave 5-A 纯引擎零漂移 |
| 装扮馆回归 | `pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-and-tray-skins.test.ts tests/skins-dual-tab.test.ts` | **42/42 PASS**（33 + 9） | 含 S12 9 折券三类确认页腿 |
| 壳层与视图回归 | `pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/progressive-ui-and-shell.test.ts tests/play-page.test.ts` | **74/74 PASS**（32 + 26 + 16） | 存量壳层默认门关 |
| 金样与封箱 | `pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/bead-style-seal.test.ts` | **15/15 & 12/12 PASS** | 逐字节零漂移 |
| 资产门 | `node tools/scripts/check-assets.mjs` | **95/95**，无孤儿 / 无断链 / 无死登记 | 0 新资产（满足 §0 资产约束） |
| 冻结常量 | `node tools/scripts/check-frozen-values.mjs --game=beads` | `STATUS: OK` | 未改 GDD §3 |
| 镜像校验 | `pnpm run framework:sync` + `pnpm run framework:sync:check` | sync：写入 **12** / 未变 **297** / 删除 **0**；sync:check **PASS** | `check:arch` OK（1 条既有 L1 WARN：编辑器产物目录项） |
| 全仓门禁 | `pnpm run verify` | **26 PASS / 1 FAIL**（27 项逐项执行未短路） | 唯一红项 `check:cocos-mask`：本地 `games/beads/cocos/build/wechatgame`（12-18 15:07）为旧构建产物，报 `ui_btn_side_wood_normal` / `ui_btn_dialog_close` **不进包**；与本批改动无关，按 **K-243 只报不修**（需 Cocos 编辑器重构建，本机无编辑器） |

### §4.1 一轮盲审返工（T-Fix-01）实测回填

| 检查项 | 命令 | 实测结果 | 备注 |
|---|---|---|---|
| 返工专项 | `pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-ui-and-aura-shell.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/skins-dual-tab.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts` | **92/92 PASS**（5 files：23 + 33 + 9 + 15 + 12） | 场景 2 新增腿：四卡 goldAccent 胶囊左缘 = 图标右缘 + 8、垂直居中图标中线、距卡内右界 ≥ 14 |
| 镜像同步 | `pnpm run framework:sync` + `pnpm run framework:sync:check` | sync：写入 **1** / 未变 **308** / 删除 **0**；sync:check **PASS** | 仅 `cocos/.../view/skins-content.ts` 镜像变更；未造 `.meta` |
| 全仓门禁复跑 | `pnpm run verify` | **26 PASS / 1 FAIL**（与首轮逐项一致） | 唯一红项仍为 `check:cocos-mask` 同一存量两项不进包（K-243 只报不修）；`test` 项 39s PASS |
| typecheck | `pnpm run typecheck` | 3 projects Done | — |
| 二次盲审复核 | `10 套件 203/203` + `check:assets 95/95` + `check-frozen-values OK` + `framework:sync:check PASS` + `verify 26/27 (K-243)` | **PASS（零缺陷，T-Fix-01 清结）** | 审阅 `ed2560614..6f81b31bf`；`kb:sync`：活跃 `265` / 归档 `0` / 本次新补号 `0` / `nextId` `269`；`§3` `[R]` 4 项留空待真机/编辑器；正式闭合 **Wave 5 / v4.6 全量工程交付** |

> `[WXG-T-1363]` 2026-12-22 追记：上表的 `verify 26/27` 为当时快照（不改写历史）。唯一红项 `check:cocos-mask` 已按用户令**实际修复**——非沙箱 `build:cocos` 重构建（release · 引擎分离，产物 `v1.0.308`）后现 **PASS 27｜WARN 0｜SKIP 0｜FAIL 0**。
