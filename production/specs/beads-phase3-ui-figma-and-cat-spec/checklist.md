# Checklist: Beads Phase 3 UI Figma & Shop Cat Spec

> 关联：`production/specs/beads-phase3-ui-figma-and-cat-spec/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1329`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零改动 `src/**` 与 `.scene/.prefab/.meta`）
- [ ] Figma 4 屏交互与 `spec.md §3.1` 完全一致（装扮馆双页签分页 / 签到&备料双页签 / 展厅&印章双页签 / 咪豆 4 场景锚点）
- [ ] `shop-cat-spec.md` 6 姿态枚举与 `ShopCatPose` 一致，且未触碰 `spec.md §5` Out of Scope

## 2. 美术规格与世界观红线
- [ ] 严守 `worldview-bible.md §3` 四层材质宪法（焦糖木 / 低饱和静台面 / 彩豆 / 生机点缀）与 `§8.2` 五问护栏
- [ ] 主界面咪豆热区与既有 12 个按钮热区零重叠、不遮挡中心豆画，热区 ≥ 88×88 dp
- [ ] 明确 `PLAYING` / `PAUSED` 对局态咪豆 0 节点硬守卫、气泡 ≤ 12 字且每会话 ≤ 1 次
- [ ] 分包预算核算：总帧数 ≤ 18 帧、量化 PNG 总体积 ≤ 300 KB，明确落 `subpackages/textures`（禁进主包）与未加载零漂移降级

## 3. 自动化门禁与截图证据
- [ ] 已保留 Figma `PBIK3RbfGlfzFsAnd97ZsP` 页 `阶段3-留存与经济UI规范` 4 屏 `get_screenshot` 证据及 `node-id`
- [ ] `pnpm run check:links` 与 `pnpm run check:tasks` 通过
- [ ] `pnpm run kb:check` 与 `check-context-budget.mjs --staged` 通过

## 4. 收尾闭环（评审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1329` 完成状态（并解锁 `P3-A2` / `P3-B1`）
- [ ] `pnpm run kb:sync -- --task=WXG-T-1329` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
