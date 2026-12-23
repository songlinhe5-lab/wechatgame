# Checklist: Wave F5b · `game/beads-shell.ts` 构造装配与视图数据切片

> 关联：`production/specs/beads-refactor-wave-f5b-beads-shell-wiring-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1409`

## 1. 契约与白名单
- [x] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（3 子片 + 宿主 + 镜像 `.ts` + `tasks/checklist.md`）
- [x] **上下文读取预算声明**已列明（≈ 27k tok）
- [x] **零修改 `games/beads/tests/**`**；`BeadsShell` 公共成员与构造签名 100% 向后兼容
- [x] 宿主 ≤899L / ≤15,000 tok（实测：**897L / 14,997 tok**）；`view-data` / `play-wiring` / `coordinator-wiring` 均 ≤ §3.1 上限（实测：**view-data 219L/3,434｜play-wiring 218L/3,714｜coordinator-wiring 276L/3,825｜细分件 coordinator-wiring-init.ts 282L/4,216**，均 ≤ 新件门 500L/7,500）
- [x] `_viewData` 与构造装配均已离开宿主；`_bindPlayRoutes()` 留宿主
- [x] 宿主仍含 `btn.slot`、`buildMetaView(` 恰 1 次、`renderPlayPage(this.play, b)` 恰 1 次、`applySettingsAction(` 恰 1 次、`this._uiRoot.draw(builder, this.play.palette);`（另：`new PhaseRouteBinder` 在 `buildMetaView(` 之前，`as unknown as` 全文恰 1 处）
- [x] 子片零同级 runtime 互引、零反引宿主、直连 `config/tuning/<subfile>.js`（零新增 barrel）

**偏差登记（执行端，2026-12-23）**：
1. `play-wiring.ts` 除 spec §3.1 的原 L557–680 外，一并迁出原构造 L681–712 的 `MenuProjection` / PowerupSystem 免费额度 / `UiRoot` 三项构造配置（`buildProjectionConfig` / `applyPowerupFreeUsed` / `buildUiRootConfig`）——宿主 ≤899L 预算要求构造区整体离开，`new` 赋值仍留宿主（§3.3.3 口径不变）。
2. `coordinator-wiring.ts` 按 spec §4「超限细分」追加同目录件 `coordinator-wiring-init.ts`（原 L901–1021 四域 host 字面量）：单件 563L 超 spec §3.1 coordinator-wiring 420L 上限与新件 500L 门，故拆二。
3. 宿主 `init()` 末新增 `void [...]` 接线自证（77 个仅被装配切片经窄接口读写的 private 成员，tsc `noUnusedLocals` 不可见其跨文件引用 ⇒ 误报 TS6133）：⚠️ 必须留 init 末而非构造内——`_pacer` 为懒构造 getter，构造期求值会以空星账预建频控器（positive-iaa 判红实证）；init 末 shellInit 已预建 pacer ⇒ 读缓存零副作用、零公共面变化（§3.4 兼容不破）。

## 2. 工程红线（L1–L5 与热路径零分配）
- [x] L1：未手工编辑、伪造或暂存 `.scene` / `.prefab` / `.meta`
- [x] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex
- [x] `_viewData` 仍为构造期一次分配的单实例；`buildRenderModel` 热路径零新增分配

## 3. 测试覆盖与全仓门禁
- [x] 定向 10 套件全绿（270/270，`ui-golden` 15/15 零漂移）；beads 全包 214 套件亦全绿（3460 passed / 7 skipped / 0 failed）——均在 `HEAD 基 a98540cab + 白名单` 隔离快照（`/tmp/f5b-snap`）执行，未受 F5a 在途 `beads-game*` 污染
- [x] `typecheck`、`check:arch`、`check:es5spread`、`framework:sync:check` 通过（快照全绿）
- [x] `check:split-candidates`：`beads-shell.ts` 已退出候选（897L < 1000L 门）。主树 `pnpm run verify` = 21 PASS / 1 WARN / 6 FAIL：6 FAIL（typecheck、framework:sync:check、cocos:check、test、harness:build、harness:smoke）全部由 F5a 在途 `beads-game*`/`beads-game/wiring/*` 中间态引入（tsc 报错文件与 sync 漂移文件均落在该族）；余 WARN = `beads-game.ts` 2075L（F5a 目标）+ breakout 登记不动，与本包无关
- [x] 白名单外存量/环境红只报不修（`K-243`）：① F5a 在途 `beads-game*` 红；② 本机数据卷 100% 满（<2Gi 余）致 `git worktree add` 检出失败，验证改走 `git archive` 快照；盲审端复跑 `pnpm run verify` 需待 F5a 落定且磁盘释放

## 4. 提交纪律
- [x] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [x] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + 镜像 `.ts`（`K-045`，零他单文件）——`39d938cc7` 恰 12 文件（+hook 自动补 `ctx/index.json` 属设计内）；已 push，`git ls-remote` 取证一致

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1409` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1409` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
