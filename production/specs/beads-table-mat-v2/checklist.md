# Checklist: 《千面拼豆》台面垫 V2.1 主题重构、UI 染色统一与交互式微呼吸

> 关联：`production/specs/beads-table-mat-v2/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1472`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动 `K-045`）
- [x] `spec.md` 文首含「上下文读取预算声明」（总 ≈ 28.8k tok，`beads-blit-carrier.ts` / `BeadsBootstrap.ts` 按行区间分段读）
- [x] 9 枚静底色表、8 键 `SkinUiTintTokens`（含 `progressFillTint`）、18 枚 V2.1 纹理 ID、4 槽可见区（`tl/tr/wl/wr`）与呼吸脉冲纯函数签名与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改 `packages/framework/src/**`、未改 `.meta`、未碰台面垫试用 1 局）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（新增 `back-ambient-controller.ts` 的 `.ts.meta` 留 `[R]` 待编辑器签发）
- [x] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src/**` 无 `import 'cc'`
- [x] L4/L5：全链路零 `Math.random()`（含 `BackAmbientController`）；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 性能与棘轮：`table-mat-surface.ts = 497L ≤ 500L`、`draw-tray.ts = 626L ≤ 702L`（`check:arch` 0 违规）、`settings-content.ts = 418L ≤ 566L`、`back-ambient-controller.ts = 235L ≤ 350L`；热路径零分配（K-258 复用槽全字段覆写）；`BackAmbient` 禁加色混合、30 FPS 降频、`BeadsBootstrap.update(dt)` 独立驱动不受 `dirtyGate` 冻结、离局/弹窗立即 `active = false`、接入 `VfxQualityGovernor` 与 `reduceMotion` 熔断

## 3. 测试覆盖与自动化门禁
- [x] 测试真实覆盖 `spec.md §6` 全部 S1–S6（色表 HSV 与 AA 门禁、16:9/19.5:9/4:3 避让、零 `clip` 预览、脉冲衰减、泡泡禁旋转、居中本地系换算、海报离屏 `blitResolver` + 微信宽高写入、缺图降级、旧档容错）
- [x] 新增聚焦单测 `games/beads/tests/table-mat-v2-breathing.test.ts = 301L ≤ 400L`，未向千行大测堆砌
- [x] `games/beads/src` 修改文件直连 `config/tuning/<subfile>.js`，零新增 `config/tuning.js` barrel 导入
- [x] `pnpm run cocos:check` 通过（`beads` + `breakout` 0 错，检查 2、跳过 0、失败 0）
- [ ] `pnpm run typecheck` 通过（白名单内 0 错；全仓仅剩 1 项并发 WIP 存量错误：`tests/table-mat-phase1-closeout.test.ts(36,10): TS6133 'parseAlpha'`）
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过（✅ `check:es5spread` 453 文件 OK；✅ 本单全部白名单文件含 `draw-tray.ts` 在 `check:arch` 零违规；⚠ 其余违规属并发 WIP 存量）
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过（✅ `check:links`、`check:tasks` OK；⚠ `check:frozen-values` 存量 `AUDIO_CLIP_TOTAL` 35 vs 38，与本单无关）
- [x] 定向 `vitest` 套件（✅ V2.1 5 套件 **50/50 全绿**：`table-mat-v2-breathing` 12/12、`table-mats` 14/14、`ui-theme-tint` 5/5、`table-mat-abc-variants` 8/8、`table-mat-phase1-upgrade` 11/11；⚠ 并发 WIP 导致 `pause-settings` 14/15 `smartAutoSelect`、`poster-share` 21/22 `facet-4-holeless`、`vfx-theme-and-tray-skins` S3 扩容/S5/S6 为旧并发断言）
- [ ] `pnpm run verify` 全量门禁通过（本单引入项已全绿；并发 WIP 与 Wave 2 缺图存量按 `K-243` 如实披露）

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [x] 默认暖纸（`warm-paper`）在 `ui-golden` 与对局进度条下零漂移；如因移除设置项/预览卡导致合法金样变动，已用官方脚本重抓（禁止手改夹具）
- [x] 已登记 `[R]` 人工核验项：① Cocos 编辑器签发 `back-ambient-controller.ts.meta`；② Wave 2 17 张新 PNG 入库与旧 109 张 PNG 清理后的真机 16:9 / 19.5:9 / 4:3 目检

## 5. 扩单清理追认（已闭环）
- 已按用户拍板扩单更新 `spec.md §4` 白名单纳入 `beads-game.ts`（仅摘除 `case 'cycle-mat-variant':`）、`meta-types.ts`、`meta-widgets.ts`，并连同 `settings-content-text.ts`、`pause-panel.ts`、`game-settings.ts`、`pause-settings.test.ts` 一次性删净 `'cycle-mat-variant'` 残留分支；`save-schema.ts` 旧档 `matVariant` 读取容错完整保留。

## 6. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1472` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1472` 已执行并记录沉淀统计（活跃 269 / 新补 0 / nextId K-273）
- [ ] 按白名单精确 `commit` + `push`（⚠ 阻塞：本单依赖工作树内未提交的前置 `WXG-T-1465` 改动 `packages/framework/src/contracts/render.ts` `BlitCommand.back` 与 `save-schema.ts` `matVariant`，单独提交会断编，待用户确认与前置 `WXG-T-1465` 合批或顺序提交）
