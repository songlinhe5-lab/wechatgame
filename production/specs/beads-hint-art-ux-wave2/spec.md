# 提示体系美术/UX 重设计（Wave 2）Spec

- **Feature**: `beads-hint-art-ux-wave2`
- **Task ID**: `WXG-T-1423`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（美术/UX 设计端 · 只产出 Figma 规范 / 切图 / UX 与美术规格文档；业务代码施工另立执行包）`
- **Base Commit**: `78efe22a5d876617484a9ae21ca4daa8a3418c12`
- **Authoritative Sources**:
  - 用户 2026-12-24《提示效果逐项确认清单》（27 项 opt / 5 项 keep）逐条备注
  - 用户 2026-12-24 拍板：**D1=B / D2=C / D3=A / D4=A**
  - `docs/architecture/ui-architecture-beads.md §12`（`WXG-T-1422` Wave 1 已落登记）
  - `production/specs/beads-v4-urgent-hint-vfx-ui/spec.md §3.3 / §6`（E1–E3 现行契约，D1=B 后须改写）
  - `games/beads/design/ux/ux-spec.md`（原则 3「反馈即语言 · 0 文字教学」）
  - `games/beads/design/art/specs/accessibility.md`（E1 最小字号 28px 地板、WCAG）
  - `games/beads/design/art/specs/art-bible.md`、`assets-spec.md`（切件命名/倍率/来源账）
  - `docs/architecture/control-manifest.md`（L1–L5）、`games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源）
  - `knowledge/lessons/`：`K-051` / `K-053` / `K-012` / `K-052` / `K-045` / `K-243`
- **上下文读取预算声明**：本包三件套（spec≈4.5k / tasks≈3.5k / checklist≈2k tok，合计≈10k）+ `ux-spec.md` 原则 3 段（≈1k）+ `accessibility.md` E1/对比度段（≈1.5k）+ `assets-spec.md` §4 命名/切件卡段（≈2k）+ `beads-v4-urgent-hint-vfx-ui/spec.md` §3.3/§6（≈2k）+ 用户确认清单全文（≈2.5k）≈ **总 19k tok**；逐件按章节锚点或行区间局部读，⛔ 整读大文件。

## 1. Why & Scope

`WXG-T-1422`（Wave 1）已落 4 组纯代码快速修正（#2 环钳位 / #3·#11·#12 扩展钮 / #9·#10 删 `tapHint` 死通道 / #27 签到提示降权），但确认清单 27 项 opt 中余下的美术表现与体验问题（去文字动效、定位提示家族、9-slice 气泡、飞钟、托管徽标、心流胶囊、Toast 定位与时长、过关仪式、猫爪引导、锁定字、结算页重排）需要 **Figma 设计与 UX 规格** 先行。本包只负责设计端交付三件事：① **Figma 组件/分镜与切图 PNG**；② **美术/UX 规格文档回写**；③ **下游代码执行包接口清单**（不改业务代码）。

## 2. 确认清单诉求 → 交付映射

| 编号 | 用户诉求摘要 | 本包交付 | 下游 |
|---|---|---|---|
| 1 / 4 | 挡路豆「先移开露洞」与全局风格格格不入；不要文字，用动画表达「先移开露洞」 | 纯动效分镜（轻抬预演 / 上浮拒绝感 / 光迹 / 双折光符）+ reduceMotion 静态帧；撤深胡桃胶囊 | D1=B |
| 5 / 6 / 7 / 8 | 空落点双环 / E2 夹心环 / source=0·3 环 / 错位锁框：没见过、位置对不上、不协调 | 定位提示家族统一视觉语法 + 触发条件说明表 + Figma 状态图；`source=0` 兼容分支收口 | D1=B / D2=C |
| 13 / 14 | 引导泡 / 开局小标：文字上下居中、两边动态适配长度、9-slice 图不用程序化；#14 问 Toast 位置口径 | 9-slice 气泡组件 + 导出图 + 动态宽/居中规范；字号升 28px 地板；Toast 位置见 D3=A | 保留文字 |
| 16 | 飞钟 `+Xs` 太小、太快；飞到闹钟处才显示加时间动画 | 尺寸/时长/到点落钟动画分镜 + 飞行路径规范 | L1 |
| 17 | 托管中徽标需专属背景 + 简单循环动效 | 徽标背景切图/9-slice + 循环动效参数 | L0 |
| 18 | 心流连击胶囊要有暴击弹跳动效 / 进度条粒子 | 增量动效（弹跳 + 粒子）参数与分镜 | L0 |
| 19–22 | 四 tone Toast 位置与消失时长 | 固定锚点 + 时长公式 + 四 tone 规范（D3=A） | L2 |
| 23 | 过关结算动画与烫豆过程统一，整体重做美术 | 过关→结算整套分镜（Wave 4） | L3 |
| 24 | 猫爪通知泡加箭头指向目标按钮，或首次引导在引导中展示 | 气泡指向/首次引导方案分镜 | L2 |
| 29 / 30 | 锁定/未收藏胶囊、展厅未解锁提示：字号放大、外框背景色调整 | 字号 ≥28px / 对比 ≥4.5:1 规格 + 新胶囊切图 | 页面内 |
| 32 | 结算页东西太多，需重排信息架构 | 结算页高保真重排（Wave 4） | L3 |
| 2 / 3 / 9 / 10 / 11 / 12 / 27 | Wave 1 已完成（`WXG-T-1422`） | 本包只做视觉基线对齐，不重复施工 | ✅ 已落 |
| 15 / 25 / 26 / 28 / 31 | 用户选 keep | ⛔ 不改视觉与口径 | — |

## 3. 接口、数据与数值契约（设计端）

### 3.1 坐标系与层级
- 设计画布 **750×1334**；代码 RenderModel 为 **y-up**（原点左下），Figma 为 y-down ⇒ 换算 `Y_figma = 1334 − Y_code`（例：`TOAST_CENTER_Y=236` ⇒ Figma y=1098）。
- 层级沿用 L0（常驻徽标/按钮）/ L1（局内局部引导）/ L2（全局 Toast/通知泡）/ L3（相位横幅/弹窗）。
- 确认清单中「多个提示 `y` 不固定」的旧印象来自图册假几何，已在 Wave 1 图册修正为真实对局快照（`gridLeft=280, gridTop=919, gridCell=30, gridPitch=32, 6×5`）；设计时以真实快照与真机截图为准。

### 3.2 已拍板决策（Hard Locked）
- **D1=B**：仅**棋盘/局内操作提示**去文字（`#1/#4` 挡路豆、`#5–#8` 定位提示家族）；**局内引导泡 `#13` 与开局小标 `#14` 保留文字**，但必须改为 9-slice 切图 + 动态宽 + 光学居中 + 字号 ≥28px。`ux-spec.md` 原则 3「0 文字教学」的边界须按此口径写清。
- **D2=C**：提高主动寻珠/引导触发频率，让定位提示成为常驻可见的视觉语言（不再只在 5–10s 闲置、错色 2 连、盲点 3 连才出现）；本包在 UX 规格锁定触发/冷却/常驻提示的设计目标与建议数值，落码由下游执行包写入 `tuning`。
- **D3=A**：Toast 固定**底部居中** `TOAST_CENTER_Y=236`（y-up，Figma y=1098），不按内容上下浮动；参数真源 `view/toast-view.ts`（`TOAST_PILL_H=56`、大字 `64`、`TOAST_MIN_W=200`、`TOAST_MAX_W=670`、圆角 `= pillH/2`）。时长由字数与 tone 决定，公式：
  - `ttl(text, tone) = clamp(charsBase[tone] + 45 × chars(text), minTtl[tone], maxTtl[tone])`
  - 建议初值（单位 ms）：`info` 1600 / 1800 / 3200；`success` 1600 / 1800 / 3000；`warning` 2000 / 2200 / 3600；`error` 2400 / 2600 / 4200；`chars` 按 Unicode 码点计；过渡沿用进场 180ms / 退场 220ms。
  - 若试读需调值，改动必须回写本节 + 下游执行包 `tuning`，⛔ 不得在渲染函数内散写魔法数字。
- **D4=A**：Wave 1 先行完成；本包按上表承接余项。
- **环钳位补丁归属（2026-12-24 用户裁定 B，Hard Locked）**：Wave 1 的 `ringFitSize` 只覆盖 `drawIdleHintRing` / `drawFocusTargetRing`；其余仍按 `snap.gridCell` 或 `locatePulseScreenRadius` 未钳位绘制的环/锁框通道（`games/beads/src/view/play-page/draw-grid/overlays-locate.ts:99`、`:104-106`、`:120-124`、`:128-146`；`games/beads/src/view/play-page/draw-grid/cell-filled-render.ts:179`、`:184`、`:189`、`:193`、`:199`；`games/beads/src/view/play-page/draw-grid/cell-empty-locked.ts:101`、`:176`、`:191`；`games/beads/src/view/play-page/draw-powerup-band.ts:192`）**不单独开 Wave 1.5 hotfix**，随本包定稿后的下游代码执行包（`WXG-T-1424+`）统一落码。下游必须按 §3.3 外缘 ≤ 格距/2 − 2px 一并钳位所有环/锁框通道（含 `source=0/3`、E2 夹心环、驻留锁框、onboarding hint 环、color-wave / denied 环），并重抓金样/封箱与 §12 登记。

### 3.3 字号、对比度与色彩
- 常驻/教学信息字号 **≥28px**（`accessibility.md` E1 地板）：#13/#14 由 22px→28px；#29/#30 由 22px `UI_FONT.cell` → ≥28px。违反会造成可读性门禁失败。
- 文本对比 **≥4.5:1**、图形元素 **≥3:1**；#29 锁定态现状 4.12:1 必须通过提亮/提 α/加底共同修正；#30 红字对深木须实算。
- 色彩只用既有色板键（`view/palette.ts`、`config/wood-palette.ts`、`config/tuning/*`）；Figma 交付须标注对应 token 名，⛔ 新裸 hex 若确需新增必须列入 `wood-palette.ts` 并在下游执行包登记。
- 定位蓝环间隙：Wave 1 `ringFitSize` 已锁外缘半径 ≤ 格距/2 − 2px（A 档主环 + B 档脉冲环）⇒ 设计稿环宽/外径不得突破该钳位；相邻格必须留可见空隙（用户 #2）。
- 动效红线：≤3Hz、无位移震屏、reduceMotion 必给静态可辨帧（`systems-index §3.8` 口径）。

### 3.4 切图与命名契约
- 文件名：`{域}_{实体}_{变体}_{状态}@2x.png`（全小写+下划线，`@2x` 紧贴扩展名），落 `games/beads/design/art/final/assets/<域>/`；@2x 源尺寸 = 设计 px × 2。
- 9-slice 切图必须同时交付：① `@2x` PNG；② 四边 slice inset（设计 px）；③ 最小内容框与字号。
- 本包预定切图位（可按 Figma 最终定稿增删，但新增件须登记 `assets-spec.md`）：
  - `games/beads/design/art/final/assets/play/play_hint_bubble_9s@2x.png`（#13 局内引导泡，可复用变体 #14 小标 `play_opening_tag_9s@2x.png`）
  - `games/beads/design/art/final/assets/play/play_assist_badge_9s@2x.png`（#17 托管中徽标，或单张烘焙位图）
  - `games/beads/design/art/final/assets/play/play_clear_seal_*@2x.png`（#23 过关→结算仪式，Wave 4 定稿后再列细目）
  - `games/beads/design/art/final/assets/menu/ui_locked_capsule_*@2x.png`、`ui_gallery_locked_*@2x.png`（#29/#30）
- 中间稿/分镜源：`games/beads/design/art/proposals/hint-wave2-20261224/`（含 Figma 导出 PNG 与尺寸说明）。

### 3.5 触发条件现状（UX 规格必须向玩家讲清）
- 闲置定位：选中颜色后闲置 5–10s 弹一次（`game/systems/apprentice-track.ts:123-160`）；目标为空列（kind=1）或挡路豆（kind=2）。
- 选中态错色拒填 2 连或盲点 3 连才补发（`game/beads-game/feedback-fx/motion-flight.ts:121-123`）。
- 智能续选 `source=3` 仅 320ms 细环；主动寻珠 `source=1` 依赖 `showLocateHint`（默认 `false`，旧寻珠钮已退役）。
- D2=C 需在 `hint-feedback-ux-spec.md` 给出新触发/冷却/常驻目标（示例基线：首次选中后 ≤2s 展示一次定位脉冲；连续无有效落子 3s 重复；`showLocateHint` 常驻态默认开启），并列出与 #5/#6/#8「从未见过」的对应解决方式。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增/修改以下路径；本包**不改业务代码**，任何 `src/**` 改动视为越界，须另开执行包。

### 允许新增
- `games/beads/design/art/proposals/hint-wave2-20261224/**`
- `games/beads/design/art/final/assets/play/hint_*@2x.png`、`play_hint_*@2x.png`、`play_opening_tag_*@2x.png`、`play_assist_badge_*@2x.png`、`play_clear_seal_*@2x.png`
- `games/beads/design/art/final/assets/menu/ui_locked_capsule_*@2x.png`、`ui_gallery_locked_*@2x.png`
- `games/beads/design/art/specs/hint-feedback-art-spec.md`
- `games/beads/design/ux/hint-feedback-ux-spec.md`

### 允许修改
- `games/beads/design/art/specs/assets-spec.md`（登记新切件卡与来源）
- `games/beads/design/art/specs/accessibility.md`（E1 28px 地板与 #29/#30 对比度口径）
- `games/beads/design/ux/ux-spec.md`（原则 3 与提示层级/触发/Toast 锚点描述）
- `production/specs/beads-v4-urgent-hint-vfx-ui/spec.md`（§3.3 / §6 改写为 D1=B 纯动效口径）
- `production/specs/beads-hint-art-ux-wave2/tasks.md`、`checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/src/**`、`packages/framework/src/**`、`dev/harness/**`、`games/beads/tests/**`（含金样/封箱夹具）
- ⛔ 任何 `.scene` / `.prefab` / `.meta`、`games/beads/cocos/**`
- ⛔ `games/beads/design/gdd/systems-index.md §3` 冻结常量、其他游戏目录
- ⛔ `production/qa/**` 既有判据与历史台账（需要登记由下游执行包处理）

## 5. Out of Scope（明确不做）
- ❌ 不写业务代码、不改 `tuning` 实际数值、不改测试、不重抓金样本/封箱基准、不同步 Cocos 镜像（另开下游执行包，建议号 `WXG-T-1424+`）。
- ❌ 不重新设计已选 keep 的 #15 / #25 / #26 / #28 / #31，不回退 Wave 1 已落项（#2/#3/#9/#10/#11/#12/#27）。
- ❌ 不新增音效、不改玩法/数值/关卡、不改 `systems-index §3`。
- ❌ 不单独为环重叠开 Wave 1.5 hotfix（2026-12-24 用户裁定 B）；剩余未钳位环通道须在下游执行包 `WXG-T-1424+` 接线时统一覆盖（清单见 §3.2）。

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径
- **WHEN** 设计端在 Figma 完成 `hint-wave2-20261224` 组件集并导出白名单内 PNG + 三份规格文档。
- **THEN** 用户确认清单 27 项 opt 每一项在本包 `tasks.md` 都有唯一归属（设计图/规格/下游清单），且 #13/#14 出 9-slice 图与动态宽规范、#19–#22 有固定锚点与时长公式、#1/#4 与 #5–#8 有零文字动效分镜与 reduceMotion 静态帧。

### Scenario: 边界 / 空状态 / 越界输入
- **WHEN** 动态文案极短（1 字）或极长（≥20 字）进入 #13/#14 气泡，或 Toast 文本超 `TOAST_MAX_W=670`。
- **THEN** 9-slice 气泡按规范在最小/最大宽度间伸缩、文字换行或截断策略明确且光学居中；Toast 宽度封顶、时长按 D3=A 公式在 `[minTtl, maxTtl]` 内；相邻格定位环外缘不越半格距 −2px。

### Scenario: 异常 / 不兼容状态
- **WHEN** 低对比背景（深木/米白珠面）、reduceMotion 开启、或旧 `source=0` 兼容分支仍有调用。
- **THEN** 所有提示在深/浅底均满足文本 ≥4.5:1、图形 ≥3:1；reduceMotion 下零文字提示仍有静态可辨帧；`source=0` 收口方案在 UX/美术规格中写明迁移与回退。
