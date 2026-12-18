# Tasks: Beads Phase 3 UI Figma & Shop Cat Spec

> 关联 Spec：`production/specs/beads-phase3-ui-figma-and-cat-spec/spec.md` ｜ Task ID：`WXG-T-1329`（收编 `WXG-T-1224`）

## 执行端启动指令（Antigravity 独占 · 阶段 3 轨 A 首包）

```text
请严格按 `production/specs/beads-phase3-ui-figma-and-cat-spec/` 执行包 P3-A1（WXG-T-1329）：
1. 必读前置技能：`~/.gemini/config/plugins/figma/skills/figma-use/SKILL.md`（调用 `use_figma` 前强制）与 `my-skills/wxgame-art-spec-programmatic/SKILL.md`；并阅读 `spec.md` 所列权威来源（`worldview-bible.md`、`meta-layout.ts`、`dialog-template.ts`）。
2. 严守 `spec.md §4` 硬白名单：仅操作 Figma 文件 `PBIK3RbfGlfzFsAnd97ZsP` 与新增 `games/beads/design/art/specs/shop-cat-spec.md`，禁止修改任何 `src/**` 或 `.scene/.prefab/.meta`。
3. 按 Tasks 完成 Figma 4 屏规范画板（750×1334）与 `shop-cat-spec.md`（≤300KB 分包预算 + 五问护栏），调用 `get_screenshot` 回传截图供用户目视确认，跑通 `pnpm run check:links`、`pnpm run check:tasks` 与索引刷新后提交推送。
```

## Tasks

- [x] Task 1: 在 Figma `PBIK3RbfGlfzFsAnd97ZsP` 搭建阶段 3 UI 规范页
  - [x] SubTask 1.1: 读取 `games/beads/src/view/meta-layout.ts` 与 `dialog-template.ts` 的 `tall` 模版尺寸及主界面 12 按钮热区坐标
    - **目标文件**：Figma `PBIK3RbfGlfzFsAnd97ZsP`（新建页 `阶段3-留存与经济UI规范`）
    - **具体改法**：先加载 `figma-use` 技能，用 `use_figma` 复用既有暖木弹窗规范组件，建立 4 张 750×1334 画板
    - **验证命令**：`get_screenshot` 检查画板层级与布局完整性
  - [x] SubTask 1.2: 绘制 4 屏核心规范稿（装扮馆双页签+`◀ 1/2 ▶`分页 / 工坊日历&每日备料单双页签 / 展厅&16枚手艺印章册双页签 / 咪豆 4 场景锚点与主界面零重叠标定）
    - **目标文件**：Figma `PBIK3RbfGlfzFsAnd97ZsP` 页 `阶段3-留存与经济UI规范`（`907:444`：组件库 `908:83` + 画面 `907:445` / `910:357` / `907:521` / `907:597` / `910:679`）
    - **具体改法**：按 `spec.md §3.1` 锁定样式、色值与热区（按钮 ≥ 88×88），标注无广告期备料单换任务钮隐藏态与红点克制规则
    - **验证命令**：4 屏均通过 `get_screenshot` 目视核查（无压字、无遮挡豆画、主界面 12 热区无交集）

- [x] Task 2: 落盘镇店三花猫「咪豆」美术规格正本
  - [x] SubTask 2.1: 按 `wxgame-art-spec-programmatic` 编写 `shop-cat-spec.md`
    - **目标文件**：`games/beads/design/art/specs/shop-cat-spec.md`
    - **具体改法**：写入 6 姿态（`sunbathe`/`nap`/`tilt_inspect`/`pounce_bead`/`celebrate`/`wait_door`）× 帧数（16 帧 ≤ 18 帧）、画布尺寸、4 场景精确锚点与热区、配饰挂点坐标、`subpackages/textures` ≤ 300 KB 预算分配表（~210 KB）、Flare→Sunburst→Nano Banana 3 管线与五问护栏自查表
    - **验证命令**：人工复核总预算 `<= 300 KB` 且所有 `ShopCatPose` 枚举与 `meta-types.ts` 一致

- [x] Task 3: 门禁校验与用户目视确认
  - [x] SubTask 3.1: 运行仓内文档与台账校验并提交 Figma 截图供用户拍板
    - **目标文件**：`production/specs/beads-phase3-ui-figma-and-cat-spec/checklist.md`
    - **具体改法**：检查白名单无越界、更新 `checklist.md` 勾选并附上 Figma `node-id` 列表
    - **验证命令**：`pnpm run check:links && pnpm run check:tasks && pnpm run kb:check`

## Task Dependencies

- Task 2 depends on Task 1（需锁定主界面及 3 个弹窗内的咪豆实际设计坐标锚点）
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
