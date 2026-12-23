# Checklist: Wave F3a · `view/meta-layout.ts` 按锚定菜单与二级弹窗切片

> 关联：`production/specs/beads-refactor-wave-f3a-meta-layout-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1402`

## 1. 契约与白名单
- [x] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（2 个新子片 + `meta-layout.ts` + `tasks/checklist.md`）
- [x] **零修改 `games/beads/tests/**`**，19 项既有导出符号 100% 兼容
- [x] `meta-layout.ts` ≤500L / ≤7,000 tok，2 个新子片均 ≤450L / ≤6,500 tok
  - 实测（落码后差分复算，K-051）：宿主 **489L / 6,325 tok**；`menu-anchored.ts` **278L / 4,340 tok**；`secondary-overlays.ts` **432L / 5,694 tok**
  - ⚠ 偏差登记①：`secondary-overlays.ts` 432L 超 §2 设计预算 380L（§2 与「宿主 ≤500L」硬门互斥：纯 §3.1 清单迁出后宿主 ≈553L）⇒ 额外将 `settingsLayout` / `skinsLayout` 迁入子片；`levelsLayout` 留宿主（`levelsBand()` 单源免传参）。§6 验收口径（≤450L / ≤6,500 tok）满足。
  - ⚠ 偏差登记②：`menu-anchored.ts` 内 1 处注释原样含串值 `cycle-skin`，被 `tests/skin-system.test.ts` 静态门（白名单不含新子片、测试禁改）判红 ⇒ 该注释改为等义描述（**仅注释，零行为改动**）。
  - ✅ 盲审裁定（`db469e3ef` · P2 级不阻断）：偏差①判「超 §3.1 软线 ≤380L、满足 §6 硬验收 ≤450L / ≤6,500 tok」（审侧 433L 为行尾计数差，复测 432L 结论一致）；并发提交 `5f6d6515b`（F2 会话 ctx 陈旧豁免撤销）予以追认。
- [x] 新子片零同级互引、零反引 `../meta-layout.js`、零新增 `config/tuning.js` barrel 导入（tuning 一律直连子件：layout / board-tray / menu-wall / menu-showcase / menu-meta / menu-shop-cat / menu-textures / gallery / daily-challenge / level-detail / level-select / dialog）
- [x] `signinLayout`（含 `signinCellLayout(`）仍留在 `meta-layout.ts`（宿主内 ×2 命中）

## 2. 工程红线（L1–L5）
- [x] L1：未手工编辑或伪造 `.scene` / `.prefab` / `.meta`（镜像 `.ts` 由 `framework:sync` 产出，`.meta` 由编辑器签发、脚本永不触碰；本单镜像新目录的 3 件编辑器签发 `.meta` 已按用户拍板补签入库 = `f1be243bd`）
- [x] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex 色值

## 3. 测试覆盖与全仓门禁
- [x] 定向 10 套件全绿（146/146）且 `ui-golden` 15/15 零漂移
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread` 通过
- [x] `pnpm run verify` 全绿（**27 PASS / 1 WARN / 0 SKIP / 0 FAIL**）且 `meta-layout.ts` 退出 `check:split-candidates`
  - ⚠ 取证注（K-045 对偶面）：首轮 verify 曾现 `framework:sync:check` / `cocos:check` / `test` / `harness:build` 红——前三项为并发 F0 会话（WXG-T-1400，同工作树活跃）写镜像/在制品的瞬时态（单跑复现全绿）；`test` 的 1 红为本单真实问题（偏差登记②），修复后终轮 verify 27/1/0/0 全绿。

## 4. 提交纪律
- [x] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [x] 提交前核对 `git diff --cached --stat`，仅含白名单文件（`K-045`）
  - 提交链：施工 `afd693dd6`（9 件 = 白名单 8 件 + 钩子重建 `ctx/index.json`，零测试零他人件）→ 盲审 PASS `db469e3ef` → `.meta` 补签 `f1be243bd`（恰好 3 件，F2 的 `draw-grid*.meta` 未碰）；`git ls-remote` + `reflog` 双证齐全。
  - 插曲：补签首笔 commit-msg 被拦（scope `cocos` 不在对照表，路径属 `games/beads/**` ⇒ 改 `beads` 后过）。

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1402` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1402` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
