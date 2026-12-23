# Checklist: Wave F2 · `view/play-page/draw-grid.ts` 按绘制层正交切片（v1.1 · 6 子片）

> 关联：`production/specs/beads-refactor-wave-f2-draw-grid-split/spec.md`（v1.1）｜ `tasks.md` ｜ Task ID：`WXG-T-1401`

## 1. 契约与白名单
- [x] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（6 个新子片 + `draw-grid.ts` + `ux03-render-baseline.test.ts` L540–556 + `tasks/checklist.md`）
- [x] `draw-grid.ts` ≤320L / ≤5,500 tok，6 个新子片均 ≤500L 且 ≤7,500 tok（留安全余量）——实测：宿主 241L/4,650；子片 208–427L / 3,201–6,412 tok（`cell-filled-draft` 427L 超 §3.1 估算 27L、硬顶内，已在 `tasks.md` 施工回报登记 K-051）
- [x] 6 个新子片零同级 runtime 互引（仅允许 `import type`）、零反引 `../draw-grid.js`、零新增 `config/tuning.js` barrel 导入（宿主亦已改直连 tuning 子文件）
- [x] `drawGrid` 签名与渲染命令序 100% 不变，未触碰 `spec.md §5` Out of Scope

## 2. 工程红线（L1–L5 与热路径零分配）
- [x] L1：未手工编辑或伪造 `.scene` / `.prefab` / `.meta`（镜像 `.ts` 由 `framework:sync` 生成，`.meta` 留待编辑器 reimport）
- [x] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex 色值
- [x] 格循环内零新增对象/数组分配，`cell-filled-draft.ts` 保留模块级 `beadDraft` 与 `const draft = beadDraft;`（ux03-S6 新锚实测通过）

## 3. 测试覆盖与全仓门禁
- [x] 定向 6 套件（`ux03-render-baseline`、`play-page`、`ui-golden` 15/15、`bead-style-seal` 12/12、`iron-finale`、`v4-urgent-hint-vfx-ui`）全绿且零漂移（128/128，夹具零重录）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread` 通过
- [x] `pnpm run verify` 全绿（**27 PASS / 1 WARN / 0 SKIP / 0 FAIL**）且 `draw-grid.ts` 退出 `check:split-candidates`

## 4. 提交纪律
- [x] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [x] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + `framework:sync` 镜像 `.ts`（Wave C1 `619eb095c` 先例；`K-045`）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1401` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1401` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
