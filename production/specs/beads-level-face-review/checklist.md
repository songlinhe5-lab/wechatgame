# Checklist: 关卡豆面确认与单关精修流水线

> 关联：`production/specs/beads-level-face-review/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1322`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未触碰任何关卡 JSON / 游戏源码 / `.meta`）
- [x] `loadFaceReviewModel` / `renderReviewHtml` / `runFaceReviewCli` 签名与 `FaceReviewModel` / `FaceReviewLedger` 字段与 `spec.md §3` 完全一致
- [x] 色值解析与游戏侧同口径：品牌关走 `art/specs/<slug>.json`（`paletteCodes` → `codes.indexOf` → `palette`）、demo 关走 `palette.json`、缺失色号兜底 `#33333D`；无新增裸 hex 色表
- [x] HTML 单文件自包含、`file://` 可开、零外部 URL/依赖；导出 JSON 含全部 207 uid 升序且 2 空格 + 换行
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改关卡数据、未做批修、未接 studio、未跑 harness）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：未改动 `packages/framework/src/core/**` 与 `games/*/src`（本单无游戏侧代码）
- [x] L4/L5：生成器不含非确定性随机；HTML 只读账本/写 localStorage，不向外部发请求
- [x] 数据驱动：T1–T7 判定直接复用 `pattern-legibility.mjs`，未复制/篡改门限与判据；未调 T1–T7 凑绿（K-012）

## 3. 测试覆盖与自动化门禁
- [x] 测试文件真实断言了正常路径（207 关/色值/台账预载）、边界（台账缺失、未知/缺失 uid、非法 status/note、缺失色号）与异常（非法 JSON、未知参数）（未削弱既有断言）
- [x] 根 `package.json` `test` 脚本已包含 `tools/scripts/level-face-review.test.mjs`，`pnpm run test` 通过
- [x] `pnpm run check:links` 与 `pnpm run check:tasks` 通过
- [x] `pnpm run verify` 全量门禁通过（逐项 PASS，`SKIP` 项已核实原因）
- [x] 运行 `node tools/scripts/level-face-review.mjs` 生成 `temp/level-face-review/index.html` 并回报绝对路径

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [x] 本单为工程审阅工具，不改游戏 UI 几何/颜色/渲染流 ⇒ 无需 `ui-golden-capture.ts` / `framework:sync`（若执行中误改游戏侧文件则视为越界并回退）
- [x] 审阅页 canvas 逻辑色块渲染已人工打开确认：目标豆面、展开错位盘、状态筛选/导出/导入可用

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1322` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1322` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
