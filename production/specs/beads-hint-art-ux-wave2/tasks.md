# Tasks: 提示体系美术/UX 重设计（Wave 2）

> 关联 Spec：`production/specs/beads-hint-art-ux-wave2/spec.md` ｜ Task ID：`WXG-T-1423`

## 执行端启动指令（复制到另一 IDE / Figma 会话）

```text
请先读取 `my-skills/wxgame-ux-spec/SKILL.md`、`my-skills/wxgame-art-spec-programmatic/SKILL.md`、`my-skills/wxgame-figma/SKILL.md` 与 `my-skills/wxgame-handoff-exec/SKILL.md`，严格按 `production/specs/beads-hint-art-ux-wave2/` 执行：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 Spec 列出的权威来源与 `K-0NN` 教训。
2. 优先检查文末 `## Review Fix Queue`：存在未勾选 `T-Fix-*` 时先修复。
3. 严守 `spec.md §4` 白名单：本包**只做 Figma 设计、切图导出与美术/UX 规格回写**，⛔ 不改 `games/beads/src/**`、测试夹具、Cocos 资源或 `.meta`；不触碰 `§5 Out of Scope`。
4. 每完成一项，跑对应验证命令并勾选 `[x]`；收尾更新 `checklist.md`，用 `wxgame-art-review` 自审一次并回报切图路径、Figma 链接/页面名与规格变更。
```

## Tasks

- [ ] Task 1: 提示视觉语法基线与 Figma 组件库（Wave 2 总底座）
  - [ ] SubTask 1.1: 建立 Figma 页 `hint-wave2-20261224`，落 L0–L3 四级提示的尺寸/字号/线宽/动效令牌（对照 `spec.md §3`），导出总览图到 `games/beads/design/art/proposals/hint-wave2-20261224/overview.png`
    - **目标文件**：`games/beads/design/art/proposals/hint-wave2-20261224/`、`games/beads/design/art/specs/hint-feedback-art-spec.md`
    - **具体改法**：令牌表逐项标注代码真源（`wood-palette.ts` 键、`tuning/motion-hint.ts` 常量、`accessibility.md` E1 28px 地板）；说明「棋盘/局内操作提示零文字 vs 引导泡保留 9-slice 文字」边界
    - **验证命令**：`pnpm run check:links`
  - [ ] SubTask 1.2: 重写 `ux-spec.md` 原则 3 边界 + 锁死 D3=A Toast 锚点/公式与 D2=C 触发可见度目标
    - **目标文件**：`games/beads/design/ux/ux-spec.md`、`games/beads/design/ux/hint-feedback-ux-spec.md`
    - **具体改法**：写清「0 文字教学」仅覆盖棋盘/局内操作提示；把 `spec.md §3.2` 的 Toast 时长公式与 `§3.5` 触发表抄为正文（单一真源留 `hint-feedback-ux-spec.md`）；补全 #5/#6/#8「何时出现」的触发说明
    - **验证命令**：`pnpm run check:links`

- [ ] Task 2: D1=B 去文字动效（#1/#4 挡路豆 + #5–#8 定位提示家族）
  - [ ] SubTask 2.1: 设计挡路豆（E3 `kind=2`）纯动效分镜 4–6 帧（轻抬预演 / 上浮拒绝感 / 光迹 / 双折光符），撤掉深胡桃木胶囊与「先移开露洞」文字；给出 reduceMotion 静态帧与 0 文字可辨性论证
    - **目标文件**：`games/beads/design/art/proposals/hint-wave2-20261224/blocker-bead-storyboard.png`、`games/beads/design/art/specs/hint-feedback-art-spec.md`
    - **具体改法**：颜色只引现有 `hintBlue / cueInkOf / shadowInk / palette.panel`；动效 ≤3Hz、无震屏；标注每帧时长与缓动；注明下游替换 `overlays-locate.ts` 胶囊段
    - **验证命令**：`pnpm run check:links`
  - [ ] SubTask 2.2: 统一定位提示家族（#5 空落点双环、#6 E2 三层夹心收拢环、#7 `source=0` 收拢环 / `source=3` 智能细环、#8 错位珠夹心锁框）的视觉语法，给出 Figma 状态图与 `source=0` 收口方案
    - **目标文件**：`games/beads/design/art/proposals/hint-wave2-20261224/locate-family.png`、`games/beads/design/art/specs/hint-feedback-art-spec.md`
    - **具体改法**：统一环半径/线宽/呼吸节奏与格心锚定；明确「外缘 ≤ 格距/2 − 2px」钳位（Wave 1 已落）；`source=0` 兼容分支在 UX 规格写明迁移策略
    - **验证命令**：`pnpm run check:links`
  - [ ] SubTask 2.3: 按 D2=C 在 `hint-feedback-ux-spec.md` 提高主动寻珠/引导触发频率并常驻可视化（给建议数值与状态机），与 `apprentice-track.ts` / `showLocateHint` 现状对齐
    - **目标文件**：`games/beads/design/ux/hint-feedback-ux-spec.md`
    - **具体改法**：列出「旧触发（闲置 5–10s / 错色 2 连 / 盲点 3 连）→ 新目标」对照与边界（不打断操作、冷却、reduceMotion）；数值标注「待下游执行包写 `tuning`」
    - **验证命令**：`pnpm run check:links`
  - [ ] SubTask 2.4: 回写 `production/specs/beads-v4-urgent-hint-vfx-ui/spec.md §3.3 / §6` 为纯动效 + 9-slice 引导口径
    - **目标文件**：`production/specs/beads-v4-urgent-hint-vfx-ui/spec.md`
    - **具体改法**：把「深胡桃木胶囊『先移开露洞』」替换为挡路豆动效验收描述；同步 `§6` WHEN/THEN
    - **验证命令**：`pnpm run check:links`

- [ ] Task 3: 9-slice 气泡与开局小标（#13/#14，保留文字）
  - [ ] SubTask 3.1: Figma 重做局内引导泡与开局小标：9-slice 木/纸气泡组件、动态宽（min/max）、文字上下左右光学居中、字号 ≥28px、外投影/描边规范
    - **目标文件**：`games/beads/design/art/final/assets/play/play_hint_bubble_9s@2x.png`、`games/beads/design/art/final/assets/play/play_opening_tag_9s@2x.png`、`games/beads/design/art/specs/hint-feedback-art-spec.md`
    - **具体改法**：标注四边 slice inset（设计 px）、最小/最大宽、字体与字影参数、长文换行/截断策略；在 `assets-spec.md` 登记切件卡
    - **验证命令**：`sips -g pixelWidth -g pixelHeight games/beads/design/art/final/assets/play/play_hint_bubble_9s@2x.png`、`pnpm run check:links`
  - [ ] SubTask 3.2: 在 UX 规格锁死动态宽公式与居中口径（含 Toast 位置答疑：固定底部居中 `y=236`，不随内容变）
    - **目标文件**：`games/beads/design/ux/hint-feedback-ux-spec.md`
    - **具体改法**：写出 `宽 = clamp(内容宽 + 左右留白, MIN_W, MAX_W)` 与文字中心锚点；#14 使用与 #13 同源的 9-slice 组件与字号
    - **验证命令**：`pnpm run check:links`

- [ ] Task 4: 局内浮层表现（#16 飞钟 / #17 托管徽标 / #18 心流胶囊）
  - [ ] SubTask 4.1: `#16` 飞钟 `+Xs` 微牌放大降速，到闹钟处才播放加时间落钟动画（分镜 + 尺寸/时长）
    - **目标文件**：`games/beads/design/art/proposals/hint-wave2-20261224/time-fly-storyboard.png`、`games/beads/design/art/specs/hint-feedback-art-spec.md`
    - **具体改法**：给出相对现值的尺寸倍率、飞行/落钟时长、到点触发 +time 动画描述；保持亮金对深木 >7:1
    - **验证命令**：`pnpm run check:links`
  - [ ] SubTask 4.2: `#17` 托管中徽标专属背景切图 + 简单循环动效（≤3Hz，reduceMotion 静态）
    - **目标文件**：`games/beads/design/art/final/assets/play/play_assist_badge_9s@2x.png`、`games/beads/design/art/specs/hint-feedback-art-spec.md`
    - **具体改法**：标注 slice inset/颜色令牌/循环周期；对比度保持深墨对暖纸 >10:1
    - **验证命令**：`sips -g pixelWidth -g pixelHeight games/beads/design/art/final/assets/play/play_assist_badge_9s@2x.png`
  - [ ] SubTask 4.3: `#18` 心流连击胶囊增量动效：每次暴击弹跳 + 进度条粒子效果（分镜参数，不改常驻结构）
    - **目标文件**：`games/beads/design/art/proposals/hint-wave2-20261224/flow-combo-fx.png`、`games/beads/design/art/specs/hint-feedback-art-spec.md`
    - **具体改法**：粒子数量/生命周期/弹跳曲线写清；标注零分配与热路径约束（留给执行包）
    - **验证命令**：`pnpm run check:links`

- [ ] Task 5: 全局 L2/相位（#19–#22 Toast 规范 / #23 过关结算 / #24 猫爪引导）
  - [ ] SubTask 5.1: Toast 四 tone 视觉规范 + 固定锚点 + 时长公式验收稿（D3=A）
    - **目标文件**：`games/beads/design/art/specs/hint-feedback-art-spec.md`、`games/beads/design/ux/hint-feedback-ux-spec.md`
    - **具体改法**：四个 tone 的描边/角标/文案示例同页对照；确认 `TOAST_CENTER_Y=236`（Figma y=1098）与 180/220ms 进出场；给出字数×tone 时长表
    - **验证命令**：`pnpm run check:links`
  - [ ] SubTask 5.2: `#23` 过关→结算与烫豆过程统一的美术分镜（Wave 4 范围锁定，不展开全部界面）
    - **目标文件**：`games/beads/design/art/proposals/hint-wave2-20261224/clear-seal-storyboard.png`、`games/beads/design/art/specs/hint-feedback-art-spec.md`
    - **具体改法**：给 4–6 关键帧与交接时序，标明与 `烫豆/熨烫` 仪式的衔接点；切图位先列命名约定
    - **验证命令**：`pnpm run check:links`
  - [ ] SubTask 5.3: `#24` 猫爪通知泡加目标箭头或首次引导方案（二选一给对比，含 Figma 分镜）
    - **目标文件**：`games/beads/design/art/proposals/hint-wave2-20261224/cat-paw-guide.png`、`games/beads/design/ux/hint-feedback-ux-spec.md`
    - **具体改法**：方案 A 气泡带指向尾部指向目标按钮；方案 B 首次引导遮罩/高亮联动；标注 9-slice/复用现有资产边界
    - **验证命令**：`pnpm run check:links`

- [ ] Task 6: 页面内与结算重排（#29 / #30 / #32）
  - [ ] SubTask 6.1: `#29` 锁定/未收藏胶囊、`#30` 展厅未解锁提示：字号 ≥28px、外框/背景/对比度修正（锁态 ≥4.5:1）
    - **目标文件**：`games/beads/design/art/final/assets/menu/ui_locked_capsule_*@2x.png`、`games/beads/design/art/specs/hint-feedback-art-spec.md`、`games/beads/design/art/specs/accessibility.md`
    - **具体改法**：给出前后字号/字色/底色/描边对照与实测对比度；新增切图按命名契约命名并在 `assets-spec.md` 登记
    - **验证命令**：`sips -g pixelWidth -g pixelHeight games/beads/design/art/final/assets/menu/ui_locked_capsule_*@2x.png`
  - [ ] SubTask 6.2: `#32` 结算页信息架构重排高保真（差距提示 / 新纪录徽标 / 按钮行层级）
    - **目标文件**：`games/beads/design/art/proposals/hint-wave2-20261224/clear-panel-layout.png`、`games/beads/design/art/specs/hint-feedback-art-spec.md`
    - **具体改法**：标注版式栅格、字号层级、信息优先级与可删除/合并项；不直接改代码
    - **验证命令**：`pnpm run check:links`

- [ ] Task 7: 文档回写与设计自验
  - [ ] SubTask 7.1: 汇总交付清单到 `hint-feedback-art-spec.md` / `hint-feedback-ux-spec.md`，补来源账与 `assets-spec.md` 切件卡
    - **目标文件**：`games/beads/design/art/specs/hint-feedback-art-spec.md`、`games/beads/design/ux/hint-feedback-ux-spec.md`、`games/beads/design/art/specs/assets-spec.md`
    - **具体改法**：逐项对照确认清单 27 opt 标「已覆盖/出图路径/下游执行包」；写清本包未改代码
    - **验证命令**：`pnpm run check:links && pnpm run check:tasks`
  - [ ] SubTask 7.2: 以 `wxgame-art-review` 做一次设计还原度/一致性自审并记录结论
    - **目标文件**：`production/specs/beads-hint-art-ux-wave2/checklist.md`
    - **具体改法**：补齐检查项勾选与偏差记录；⛔ 不代勾下游执行包项
    - **验证命令**：`pnpm run check:links`

## Task Dependencies

- Task 2–6 均依赖 Task 1（视觉语法与令牌基线）
- Task 3 同时依赖 Task 2.2（确认定位环钳位与留隙规范）
- Task 7 依赖 Task 1–6 全部 Design 交付

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
