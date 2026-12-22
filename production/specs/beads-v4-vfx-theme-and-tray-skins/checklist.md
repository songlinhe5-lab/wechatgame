# WXG-T-1357 验收核对单（Wave 4 · 程序化 `VfxTheme` 与托盘皮肤 + S12 良工 9 折券）

- **Base Commit**：`a25796d87a3e09314a59351dffde8105c2fe27a7`
- **Task ID**：`WXG-T-1357`
- **规格正本**：[spec.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/specs/beads-v4-vfx-theme-and-tray-skins/spec.md)
- **任务拆分**：[tasks.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/specs/beads-v4-vfx-theme-and-tray-skins/tasks.md)

---

## 1. 文件白名单核验
- [x] 新建 `games/beads/src/config/vfx-themes.ts`
- [x] 新建 `games/beads/tests/vfx-theme-and-tray-skins.test.ts`
- [x] 修改 `games/beads/src/config/tuning/menu.ts`（`tuning.ts` 已 `export *`，无需改动）
- [x] 修改 `games/beads/src/game/{save-schema,meta-save-schema,cloud-sync,meta-state,beads-game-types,beads-game,state,beads-shell}.ts`
- [x] 修改 `games/beads/src/game/beads-game/{game-settings,snapshot-projection}.ts`
- [x] 修改 `games/beads/src/view/{meta-types,skins-geometry,wood-controls,meta-layout,skins-content,play-page}.ts`
- [x] `pnpm run framework:sync` 自动更新 `games/beads/cocos/assets/scripts/game/**` 镜像（写入 20 件；修 `unlockStamps` 后二次 sync 写入 1 件）
- [x] **零改动确认**：`packages/framework/**`、`games/beads/src/view/palette.ts`、`games/beads/design/gdd/systems-index.md`、任何 PNG/音频/`.scene`/`.prefab`/`.meta`、`ui-golden`/`bead-style-seal` 基准夹具均未触碰
- [x] **K-045 并发脏件零触碰**：`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md` 与 6 个未跟踪 `.meta` 未触碰、未暂存
- [x] **用户授权扩单（共 3 处 +1 行，均有 AskUserQuestion 授权记录）**：
  - `games/beads/src/game/snapshot-shards.ts`：`MENU_SHARD_FIELDS` 追加 `'vfxThemeId'`（+1 行）
  - `games/beads/src/ui/meta-binding.ts`：L15 re-export 追加 `setVfxThemeOwnedResolver`（+1 行）
  - `games/beads/tests/{save-schema,pause-settings,bead-style-settings}.test.ts`：仅加法式夹具补 `vfxThemeId: 'classic'`（verify 暴露 16 条旧 12 字段字面量全等失败，经用户授权后补齐；零断言口径改动）

## 2. 铁律与静态红线
- [x] L1：无手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2 / L3：`games/beads/src/**` 无 `import 'cc'`（专项测试静态门扫描 15 个源文件去注释后通过）
- [x] L4：无 `Math.random()`（星尘纯黄金角确定性；静态门去注释扫描通过）
- [x] L5：视图不持状态，`skins-content.ts` / `play-page.ts` 只读渲染
- [x] 热路径零分配：绘制与 `layoutCacheKey` 无 `new` / `map` / `filter` / 字符串模板 key
- [x] K-186：`drawWoodTripleTabs`、`drawVfxThemeCard`、确认页全部走 `frame*` 缩放（静态门 `expectK186` 覆盖）
- [x] 零裸 hex：`view/` 与 `game/` 未新增裸 hex（全住 `config/vfx-themes.ts`；专项测试静态门 + 阳性对照通过）
- [x] `skinsTabBoxes` 2-tuple 签名与行为一字未动（S5 几何断言 + `skins-dual-tab.test.ts` 9/9 全绿）
- [x] `SAVE_VERSION === 7`、`META_SAVE_VERSION === 3`（零升版，S7 断言）

## 3. 8 组验收场景逐条核对
- [x] **S1**：5 档注册表齐全；4 套内槽 `S_hsv ≤ 0.12`、`vfxAccent S_hsv ≤ 0.60`、`CR(ink, trayInnerWell) ≥ 4.5:1`；定价 `350/500/700/900`（总池 `2450`）
- [x] **S2**：`ui-golden` **15/15**、`bead-style-seal` **12/12**；`classic` 态对局命令流零多余图元
- [x] **S3**：非默认 4 套托盘皮肤程序化外框/哑光内槽/深墨细槽环（`alpha 0.28`）、0 PNG blit、扩容动画兼容
- [x] **S4**：`VfxTheme` 染色正确；`M2 青瓷 > U1 告急红` 优先级绝不被覆盖；`gold-stardust` 严格仅在烫熨拍 4（`270ms`）与清色光带 `≤300ms` 闪耀，`>300ms` 与 `reduceMotion=true` 均 0 星尘
- [x] **S5**：装扮馆 3 页签切换正常、`skins-dual-tab.test.ts` 全绿；「光效托盘」第 0 页 4 卡、第 1 页 1 卡无幽灵槽；`buy-vfx` 2 钮无试用幽灵槽；买断穿戴持久化
- [x] **S6**：S12 良工 9 折券第 7 章不发、第 8 章原子发 1 张且幂等、老档 ≥8 章启动补发；券余额 `>0` 时三类装扮确认页均显 9 折实付价并按 `Math.floor(price * 0.90)` 原子扣豆扣券；券余额 `0` 完全隐藏且原价扣豆；余额不足零扣豆零扣券
- [x] **S7**：非法 `vfxThemeId` 回落 `'classic'`；CRDT `ownedVfxThemeIds` 并集保底 `'classic'`、`stampCraftsmanTierGranted` 单调 `||`、`stampDiscountTickets` 钳 `[0, 99]`
- [x] **S8**：定向 10 套件 Vitest、`framework:sync:check`、`check:frozen-values`、`check:assets` 与 `pnpm run verify` 全绿（**27/27 PASS，0 WARN / 0 SKIP / 0 FAIL**；本轮 `check:cocos-mask` 实际 PASS，未触发 K-243 陈旧旧构建披露条件）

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
| `pnpm run framework:sync` | PASS | beads 写入 20 / 未变 287 / 删除 0；breakout 写入 0。修 `meta-state.ts` 原子发券后二次 sync：写入 1 / 未变 306 | 镜像 `games/beads/cocos/assets/scripts/game/**` 20 修改 + 1 新建（`vfx-themes.ts`） |
| 定向 10 套件 Vitest | PASS | **10 passed / 191 tests passed**：meta-state 27、table-mats 14、stamps-and-daily-prep 21、play-page 16、bead-style-seal 12、cloud-sync 13、skins-dual-tab 9、vfx-theme-and-tray-skins 32、ui-golden 15、beads-shell 32 | 初跑 `stamps-and-daily-prep` 1 败（`unlockStamps` 二次写盘致 `writes()===1`）；改 `unlockStamps` 将发券并入同一次 patch 原子落盘后全绿（未改既有夹具） |
| 授权扩单 3 测试夹具回归 Vitest | PASS | 4 files / **142 tests passed**：save-schema 55、pause-settings 15、bead-style-settings 40、vfx-theme-and-tray-skins 32 | 仅补 `vfxThemeId: 'classic'` 到既有期望/对照臂字面量 |
| `pnpm run framework:sync:check` | PASS | EXIT 0；beads（framework 128 + game 179）、breakout（framework 128 + game 16）拷贝件与源码一致 | — |
| `node tools/scripts/check-frozen-values.mjs --game=beads` | PASS | EXIT 0；`STATUS: OK`（§3 / 落码 / 下游文档三方零不一致；含既有 SKIP 项，非已验） | 未改 `systems-index.md §3` |
| `node tools/scripts/check-assets.mjs` | PASS | EXIT 0；`STATUS: OK`；beads 投放件 95 件 / 2060.8 KB；装载路径 95；孤儿 0 / 断链 0 / 死登记 0；自检 3 组 PASS | 0 PNG / 0 新音效 |
| `pnpm run verify` | PASS | **27/27 PASS**（PASS 27 / WARN 0 / SKIP 0 / FAIL 0，EXIT 0）：typecheck PASS；test PASS（framework 69 files / 802 tests；breakout 12 / 239；beads 211 files / 3346 passed + 7 skipped）；`check:cocos-mask` PASS | 首跑曾 25 PASS / 2 FAIL（typecheck 2 处新测试未用符号已删；test 16 条旧 settings 字面量夹具失败经用户授权扩单 3 测试文件后复跑全绿）；未触发 K-243 披露条件 |
| 返工 `pnpm run framework:sync` | PASS | beads 写入 3 / 未变 304 / 删除 0（`play-page.ts` / `skins-content.ts` / `beads-shell.ts` 镜像）；breakout 写入 0 | T-Fix-01..03 |
| 返工定向 Vitest 6 套件 | PASS | 6 files / **117 tests passed**：vfx-theme-and-tray-skins 33、beads-shell 32、play-page 16、ui-golden 15、bead-style-seal 12、skins-dual-tab 9 | S3 新增层序断言、S6 新增非重叠几何断言 |
| 返工定向 Vitest 其余 4 套件 | PASS | 4 files / **75 tests passed**：meta-state 27、stamps-and-daily-prep 21、table-mats 14、cloud-sync 13 | 10 套件合计 192 用例全绿 |
| 返工 `pnpm run framework:sync:check` | PASS | EXIT 0；beads（framework 128 + game 179）、breakout（framework 128 + game 16）拷贝件与源码一致 | — |
| 返工 `pnpm run typecheck` | PASS | 3 workspace projects 全通过（framework / beads / breakout） | T-Fix-01..03 |
| 二次独立盲审（Antigravity/Neon） | **PASS** | 定向 13 套件 **302/302 PASS**（`vfx-theme-and-tray-skins` 33、`skins-dual-tab` 9、`table-mats` 14、`stamps-and-daily-prep` 21、`meta-state` 27、`cloud-sync` 13、`beads-shell` 32、`play-page` 16、`ui-golden` 15、`bead-style-seal` 12、`save-schema` 55、`pause-settings` 15、`bead-style-settings` 40）；`framework:sync:check` PASS；`check:frozen-values` OK；`check:assets` 95/95；`check:tasks` / `check:links` PASS；`pnpm run verify` **26/27 PASS**（仅本机既有旧构建 `check:cocos-mask` 按 K-243 披露）；`kb:sync` 265/0/0/269 | 零 P0/P1/P2，`T-Fix-01..03` 全清，闭合 Wave 4 |

## 6. `[R]` 真机目检挂单（待物理机扫码复验）

> `[WXG-T-1363]` 2026-12-22：以下 4 项已并入统一总卡 `production/qa/beads/device/v4.6-progression-wave-device-acceptance.md`（对应 `V4-07` / `V4-09` / `V4-12` / `V4-10`），后续扫码一次跑完，不再逐单回测。
- [ ] `[R]` 真机目检装扮馆 3 页签「珠面 / 台面垫 / 光效托盘」宽度、中文换行与 2 页分页器
- [ ] `[R]` 真机目检 4 套非默认托盘皮肤（暖木原韵 / 晴窗樱落 / 青瓷水韵 / 金箔星尘）下纯白珠与深黑珠轮廓辨识度
- [ ] `[R]` 真机目检 `gold-stardust` 清色瞬时星尘与过关烫熨拍 4 观感（柔和不刺眼）
- [ ] `[R]` 真机目检 S12 良工 9 折券在三类装扮确认弹窗的排版与余券文案清晰度
