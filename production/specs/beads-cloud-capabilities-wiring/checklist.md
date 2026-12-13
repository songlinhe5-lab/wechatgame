# Checklist: beads 云能力玩法侧接线（W1 昵称内容安全 + W2 公告面板 + W3 远端开关）

> 关联：`production/specs/beads-cloud-capabilities-wiring/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1265`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未夹带工作树既有 `games/beads/package.json` 改动）
- [ ] 导出符号、类型签名、事件名、常量与 `spec.md §3` 完全一致
- [ ] 零改动 `packages/framework/src/**`、`cloud/**`、`systems-index.md §3`、`wxg-t-298-ui-golden.json`、`wechat-device-acceptance-runbook.md`
- [ ] 零新增 `games/beads/src/` 下 `.ts` 文件（公告与提示弹窗视图并入 `signin-content.ts`，零 `.ts.meta` 债）
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta` 文件
- [ ] L2/L3：`games/beads/src/**` 无 `import 'cc'`，无直接访问未注入的 `wx` / `window` / `document`
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [ ] `check:arch §20-1..§20-5`：公告与提示弹窗整版走 `drawDialogTemplate`（零直调四件套）、零裸 hex/rgba、路由注册进 `PhaseRouteBinder`、命中与绘制同源
- [ ] 性能与零泄漏：`update` / `step` / `buildRenderModel` 热路径零新分配、零云轮询；`secCheckTimeoutMs` 计时器与 `wx.onKeyboard*` 回调均严格释放；`check:secrets` 绿

## 3. 测试覆盖与自动化门禁
- [ ] `games/beads/tests/cloud-capabilities-wiring.test.ts` 完整覆盖 Scenario 1–6（W1 pass/reject/timeout/offline/error/sanitize/concurrency/CRDT；W2 空表隐藏/非空渲染/10 条保序上限；W3 true/false/缺省/脏值/热关闭）
- [ ] `games/beads/tests/ui-golden.test.ts` **13/13 全绿零漂移**（未改夹具）
- [ ] 定向 `vitest` 6 套件全绿（`cloud-capabilities-wiring`、`cloud-sync`、`beads-shell`、`settings-content`、`dialog-shell`、`ui-golden`）
- [ ] `pnpm run typecheck` 通过（3 包全绿）
- [ ] `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:contracts`、`pnpm run check:frozen-values`、`pnpm run check:secrets`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `pnpm run framework:sync` 已执行且 `pnpm run framework:sync:check` 通过（无新增未跟踪 `.ts` / `.meta`）
- [ ] `pnpm run verify` 全量门禁已跑并贴出逐项结论（存量/环境红按 `K-243` 如实标注不越界修）

## 4. 真机复验留档（`[R]`，代码盲审 PASS 后于物理机扫码执行，⛔ 施工端不预填）
- [ ] `[R]` runbook 1.4：真机设置页修改正常昵称 ⇒ `wechat.msgSecCheck` 放行并保存
- [ ] `[R]` runbook 1.5：真机输入微信违规样本 ⇒ 拦截不落库、弹通用提示弹窗不崩溃
- [ ] `[R]` runbook 1.2 UI 腿：云控制台改 `announcements` 文档冷启动 ⇒ 主菜单现「公告」钮且见新文案
- [ ] `[R]` runbook 1.3 消费腿：云控制台 `config::global` 设 `features.announcements = false` 冷启动 ⇒ 公告入口隐藏

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1265` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1265` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
