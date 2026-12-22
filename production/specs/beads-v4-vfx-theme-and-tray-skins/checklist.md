# WXG-T-1357 验收核对单（Wave 4 · 程序化 `VfxTheme` 与托盘皮肤 + S12 良工 9 折券）

- **Base Commit**：`a25796d87a3e09314a59351dffde8105c2fe27a7`
- **Task ID**：`WXG-T-1357`
- **规格正本**：[spec.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/specs/beads-v4-vfx-theme-and-tray-skins/spec.md)
- **任务拆分**：[tasks.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/specs/beads-v4-vfx-theme-and-tray-skins/tasks.md)

---

## 1. 文件白名单核验
- [ ] 新建 `games/beads/src/config/vfx-themes.ts`
- [ ] 新建 `games/beads/tests/vfx-theme-and-tray-skins.test.ts`
- [ ] 修改 `games/beads/src/config/tuning/menu.ts`（及必要时 `tuning.ts` barrel）
- [ ] 修改 `games/beads/src/game/{save-schema,meta-save-schema,cloud-sync,meta-state,beads-game-types,beads-game,state,beads-shell}.ts`
- [ ] 修改 `games/beads/src/game/beads-game/{game-settings,snapshot-projection}.ts`
- [ ] 修改 `games/beads/src/view/{meta-types,skins-geometry,wood-controls,meta-layout,skins-content,play-page}.ts`
- [ ] `pnpm run framework:sync` 自动更新 `games/beads/cocos/assets/scripts/game/**` 镜像
- [ ] **零改动确认**：`packages/framework/**`、`games/beads/src/view/palette.ts`、`games/beads/design/gdd/systems-index.md`、任何 PNG/音频/`.scene`/`.prefab`/`.meta`、既有测试夹具
- [ ] **K-045 并发脏件零触碰**：`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md` 与 6 个未跟踪 `.meta`

## 2. 铁律与静态红线
- [ ] L1：无手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2 / L3：`games/beads/src/**` 无 `import 'cc'`
- [ ] L4：无 `Math.random()`（星尘纯黄金角确定性）
- [ ] L5：视图不持状态，`skins-content.ts` / `play-page.ts` 只读渲染
- [ ] 热路径零分配：绘制与 `layoutCacheKey` 无 `new` / `map` / `filter` / 字符串模板 key
- [ ] K-186：`drawWoodTripleTabs`、`drawVfxThemeCard`、确认页全部走 `frame*` 缩放
- [ ] 零裸 hex：`view/` 与 `game/` 未新增裸 hex（全住 `config/vfx-themes.ts`）
- [ ] `skinsTabBoxes` 2-tuple 签名与行为一字未动
- [ ] `SAVE_VERSION === 7`、`META_SAVE_VERSION === 3`（零升版）

## 3. 8 组验收场景逐条核对
- [ ] **S1**：5 档注册表齐全；4 套内槽 `S_hsv ≤ 0.12`、`vfxAccent S_hsv ≤ 0.60`、`CR(ink, trayInnerWell) ≥ 4.5:1`；定价 `350/500/700/900`（总池 `2450`）
- [ ] **S2**：`ui-golden` **15/15**、`bead-style-seal` **12/12**；`classic` 态对局命令流零多余图元
- [ ] **S3**：非默认 4 套托盘皮肤程序化外框/哑光内槽/深墨细槽环（`alpha 0.28`）、0 PNG blit、扩容动画兼容
- [ ] **S4**：`VfxTheme` 染色正确；`M2 青瓷 > U1 告急红` 优先级绝不被覆盖；`gold-stardust` 严格仅在烫熨拍 4（`270ms`）与清色光带 `≤300ms` 闪耀，`>300ms` 与 `reduceMotion=true` 均 0 星尘
- [ ] **S5**：装扮馆 3 页签切换正常、`skins-dual-tab.test.ts` 全绿；「光效托盘」第 0 页 4 卡、第 1 页 1 卡无幽灵槽；`buy-vfx` 2 钮无试用幽灵槽；买断穿戴持久化
- [ ] **S6**：S12 良工 9 折券第 7 章不发、第 8 章原子发 1 张且幂等、老档 ≥8 章启动补发；券余额 `>0` 时三类装扮确认页均显 9 折实付价并按 `Math.floor(price * 0.90)` 原子扣豆扣券；券余额 `0` 完全隐藏且原价扣豆；余额不足零扣豆零扣券
- [ ] **S7**：非法 `vfxThemeId` 回落 `'classic'`；CRDT `ownedVfxThemeIds` 并集保底 `'classic'`、`stampCraftsmanTierGranted` 单调 `||`、`stampDiscountTickets` 钳 `[0, 99]`
- [ ] **S8**：定向 10 套件 Vitest、`framework:sync:check`、`check:frozen-values`、`check:assets` 与 `pnpm run verify` 全绿（既有陈旧 `build/wechatgame` 的 `check:cocos-mask` 按 K-243 如实披露）

## 4. 建议执行验证命令
```bash
pnpm run framework:sync
pnpm --filter @wxgame/beads exec vitest run \
  tests/vfx-theme-and-tray-skins.test.ts \
  tests/skins-dual-tab.test.ts \
  tests/table-mats.test.ts \
  tests/stamps-and-daily-prep.test.ts \
  tests/meta-state.test.ts \
  tests/cloud-sync.test.ts \
  tests/beads-shell.test.ts \
  tests/play-page.test.ts \
  tests/ui-golden.test.ts \
  tests/bead-style-seal.test.ts
pnpm run framework:sync:check
node tools/scripts/check-frozen-values.mjs --game=beads
node tools/scripts/check-assets.mjs
pnpm run verify
```

## 5. 执行端回填：工具调用报告表
| 工具/命令 | 结果 | 关键读数 | 备注 |
|---|---|---|---|
| `pnpm run framework:sync` | 待填 | — | — |
| 定向 10 套件 Vitest | 待填 | — | — |
| `pnpm run framework:sync:check` | 待填 | — | — |
| `check-frozen-values.mjs --game=beads` | 待填 | — | — |
| `check-assets.mjs` | 待填 | — | — |
| `pnpm run verify` | 待填 | — | 如遇既有旧构建 `check:cocos-mask` 按 K-243 披露 |

## 6. `[R]` 真机目检挂单（待物理机扫码复验）
- [ ] `[R]` 真机目检装扮馆 3 页签「珠面 / 台面垫 / 光效托盘」宽度、中文换行与 2 页分页器
- [ ] `[R]` 真机目检 4 套非默认托盘皮肤（暖木原韵 / 晴窗樱落 / 青瓷水韵 / 金箔星尘）下纯白珠与深黑珠轮廓辨识度
- [ ] `[R]` 真机目检 `gold-stardust` 清色瞬时星尘与过关烫熨拍 4 观感（柔和不刺眼）
- [ ] `[R]` 真机目检 S12 良工 9 折券在三类装扮确认弹窗的排版与余券文案清晰度
