# 《拼豆》提示与反馈 UX 规格（Wave 2 · 单一真源）

> Task ID：`WXG-T-1423` ｜ 交接单：`production/specs/beads-hint-art-ux-wave2/spec.md`
> 配套美术规格：[`games/beads/design/art/specs/hint-feedback-art-spec.md`](../art/specs/hint-feedback-art-spec.md)
> Figma 设计稿：[`hint-wave2-20261224` (`944:71`)](https://www.figma.com/design/PBIK3RbfGlfzFsAnd97ZsP/Game?node-id=944-71)

## 1. D1=B「0 文字教学」边界裁定

- **棋盘 / 局内操作提示**（`#1/#4` 挡路豆、`#5–#8` 定位环家族）：**严格零文字**，一律走动效（轻抬预演 / 弧形光迹 / 双折光符 / 三层夹心环）+ 音效双通道；`reduceMotion` 下提供静态可辨帧。
- **局内引导泡 `#13` 与开局小标 `#14`**：**保留短句文字**，但必须使用 9-slice 切图（`play_hint_bubble_9s@2x.png` / `play_opening_tag_9s@2x.png`）、动态宽、光学居中、字号 `≥28px`（E1 地板）。
- **按钮/面板标签/Toast**：不属“教学文字”，保持高对比清晰文案。

## 2. D2=C 定位提示触发频率与常驻可见度目标

### 2.1 旧触发现状 vs Wave 2 新目标（待下游执行包写入 `tuning`）

| 场景 | 旧实现现状（已实测） | Wave 2 新目标（D2=C） | 备注 / 解决的痛点 |
|---|---|---|---|
| 选中颜色后闲置提示 | `apprentice-track.ts` 闲置 `5–10s` 才弹一次 | **方案 A 定案（2026-12-25）：无选中闲置 `8s` / 选中首次 `6s` / 连续无有效落子 `8s` 重复 / 顺畅操作抑制 `<2.5s`** | 克制防骚扰，对齐现行 `tuning`（`IDLE_HINT_DELAY_MS` / `LOCATE_FIRST_SELECT_MS` / `LOCATE_SELECTED_REPEAT_MS` / `LOCATE_AUTO_SUPPRESS_GAP_MS`） |
| 错色拒填 / 盲点补发 | 错色 2 连或盲点 3 连（`motion-flight.ts`） | 维持即时补发（错色 1 次轻压 + 2 连必出定位环） | 降低玩家卡顿挫败 |
| 智能续选 `source=3` | 仅 `320ms` 细环，容易忽略 | 保留轻细环并同步与 `source=1|2` 视觉语法对齐 | 统一 `#7` |
| `source=0` 旧兼容分支 | `overlays-locate.ts` 保留旧单环 | **保留 1 个小版本兼容后迁入 `source=2/3`，禁止新调用传入 `0`** | 消除双轨不一致 |
| 主动寻珠 `showLocateHint` | 默认 `false`（旧寻珠钮已退役） | **目标设为常驻态默认开启**（受冷却控制，不打断点击，不代落子） | 玩家随时有路可循 |

### 2.2 触发防骚扰与 `reduceMotion` 规则
- 同色连续操作顺畅时（间隔 `<1.5s`）抑制主动脉冲，不抢视线；
- 单一时刻棋盘只允许 1 组活跃夹心环（高优 `active > idle > smart`）；
- `reduceMotion=true` 时取消收拢与呼吸动画，改为静态高对比夹心框/环。

## 3. D3=A 全局 Toast 固定锚点与时长公式（#19–#22）

- **固定锚点**：水平居中，竖向固定底部 **`TOAST_CENTER_Y = 236`**（y-up 设计 px；Figma `y = 1098`），**不随文案长短或内容上下浮动**（直接回答 `#14` 位置疑问）。
- **尺寸与字号真源**：`view/toast-view.ts`（`TOAST_PILL_H = 56` / 大字 `64`、`TOAST_MIN_W = 200`、`TOAST_MAX_W = 670`、圆角 `= pillH / 2`）；进场 `180ms` ease-out、退场 `220ms` ease-in。
- **动态时长公式**：
  $$\text{ttl}(\text{text}, \text{tone}) = \operatorname{clamp}(\text{charsBase}[\text{tone}] + 45 \times \text{chars}(\text{text}), \text{minTtl}[\text{tone}], \text{maxTtl}[\text{tone}])$$
  （`chars` 按 Unicode 码点计数，单位 ms）

| Tone | `charsBase` | `minTtl` | `maxTtl` | 4 字示例 | 10 字示例 | 20 字示例 |
|---|---|---|---|---|---|---|
| `info` | `1600` | `1800` | `3200` | `1800ms` | `2050ms` | `2500ms` |
| `success` | `1600` | `1800` | `3000` | `1800ms` | `2050ms` | `2500ms` |
| `warning` | `2000` | `2200` | `3600` | `2200ms` | `2450ms` | `2900ms` |
| `error` | `2400` | `2600` | `4200` | `2600ms` | `2850ms` | `3300ms` |

- 超 `TOAST_MAX_W=670` 时允许单行省略号截断，保证宽度封顶不越安全区。

## 4. 9-slice 动态气泡宽公式与光学居中（`#13/#14`）

- `宽 = clamp(内容宽 + 左右留白, MIN_W, MAX_W)`
  - `#13` 局内引导泡：`MIN_W = 220`, `MAX_W = 620`, 左右留白 `36×2 = 72px`, 字号 `≥28px`
  - `#14` 开局小标：`MIN_W = 220`, `MAX_W = 560`, 左右留白 `32×2 = 64px`, 字号 `≥28px`
- 文字锚点恒为气泡几何中心（`align='center'`, `baseline='middle'`）；极短文案（1 字）触发 `MIN_W` 不塌缩，超长文案（≥20 字）在 `MAX_W` 内折为最多 2 行并整体垂直居中，超 2 行末尾省略号截断。

## 5. `#24` 猫爪通知泡交互方案对比

- **方案 A（推荐）· 气泡带指向尾部箭头**：复用 9-slice 气泡组件，在底缘/顶缘按目标按钮中心锚定三角尾针；零全屏遮罩、不阻断玩家操作，点击任意处或 5s 自动收起。
- **方案 B · 首次引导高亮联动**：仅在功能首次解锁时弹 1 次，暗罩仅挖洞高亮目标按钮，任意点击关闭并记已读。
- 推荐 **方案 A**（与 L2 非阻塞原则一致，开发与包体成本最低）。

## 6. 下游代码执行包接口清单（不属本包修改范围）

| 下游文件 | 承接项 | 验收要点 |
|---|---|---|
| `view/play-page/draw-grid/overlays-locate.ts` | `#1/#4/#5–#8` | 撤深胡桃胶囊「先移开露洞」；落地 5 帧纯动效 + `source=0` 收口 |
| `view/locate-vfx.ts` | `#13` | 接 `play_hint_bubble_9s@2x.png`、动态宽、`≥28px` 光学居中 |
| `view/play-page/draw-hud.ts` | `#14/#16/#17` | 接 `play_opening_tag_9s@2x.png`、`play_assist_badge_9s@2x.png`、落钟后再跳数字 |
| `view/play-page/draw-combo-vfx.ts` | `#16/#18` | 飞钟放大降速（`76×42` / `900ms`）；心流暴击弹跳 + 零分配 8 槽粒子池 |
| `view/toast-view.ts` | `#19–#22` | 接入 D3=A 动态时长公式，锁定 `TOAST_CENTER_Y=236` |
| `view/progressive-ui.ts` | `#24` | 落地猫爪通知泡指向尾针 |
| `view/signin-content.ts` / `gallery-view.ts` | `#29/#30` | 接 `ui_locked_capsule_9s@2x.png`，字号 `≥28px`、对比 `≥4.5:1` |
| `view/view-model/clear-panel.ts` / `systems/clear-panel.ts` | `#23/#32` | Wave 4 统一烫豆结算分镜与 549×586 五层信息架构重排 |
| `systems/apprentice-track.ts` / `motion-flight.ts` | D2=C | 更新触发频率常量至 `tuning`，并重抓 `ui-golden` / `bead-style-seal` |
