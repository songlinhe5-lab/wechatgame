# 《拼豆》提示体系美术规格（Wave 2 · D1=B / D2=C / D3=A / D4=A）

> Task ID：`WXG-T-1423` ｜ 交接单：`production/specs/beads-hint-art-ux-wave2/spec.md`
> Figma 设计稿：[`PBIK3RbfGlfzFsAnd97ZsP` · 页 `hint-wave2-20261224` (`944:71`)](https://www.figma.com/design/PBIK3RbfGlfzFsAnd97ZsP/Game?node-id=944-71)
> **本包只产 Figma 组件/分镜、切图 PNG 与规格文档；业务代码施工另开下游执行包（建议号 `WXG-T-1424+`）。**

## 1. 坐标系、层级与色彩令牌基线

- **设计画布**：`750×1334`；RenderModel 为 `y-up`（左下原点），Figma 为 `y-down` ⇒ `Y_figma = 1334 − Y_code`（例：`TOAST_CENTER_Y = 236` ⇒ Figma `y = 1098`）。
- **四级提示层级**：
  - **L0 常驻徽标 / 按钮**：`#17` 托管中徽标、`#18` 心流连击胶囊
  - **L1 局内局部引导**：`#1/#4` 挡路豆纯动效、`#5–#8` 定位环家族、`#16` 飞钟 `+Xs`
  - **L2 全局 Toast / 通知泡**：`#19–#22` 四 tone Toast、`#24` 猫爪通知泡、`#13/#14` 9-slice 气泡/小标
  - **L3 相位横幅 / 弹窗**：`#23` 过关→烫豆仪式分镜（Wave 4）、`#32` 结算页信息架构重排（Wave 4）
- **D1=B 边界**：**仅棋盘/局内操作提示去文字**（`#1/#4`、`#5–#8`）；**局内引导泡 `#13` 与开局小标 `#14` 保留文字**，改用 9-slice 切图 + 动态宽 + 光学居中 + 字号 `≥28px`。
- **色彩令牌（零裸 hex · 全部引用代码真源）**：

| 语义角色 | Hex | 代码真源键 | 用途 |
|---|---|---|---|
| 引导主蓝 | `#3D7BF5` | `palette.hintBlue` | 定位环主环、折线、双折符 |
| 暖纸白衬 | `#FFFCF6` | `palette.panel` | E2 夹心环外衬、光迹、Toast 描边衬 |
| 暖可可深墨 | `#3D2E1E` | `palette.shadowInk` | E2 夹心环分界墨、投影、托管徽标文字 |
| 木面/木缘/受光/字 | `#8A5B34` / `#5E3B1E` / `#B98A5C` / `#FFF6E8` | `palette.wood*` | 气泡与开局小标木质结构 |
| Toast 深胡桃底 | `#4B2810` | `WOOD_TOAST_INK.bgMid` | Toast / 锁定胶囊底面 |
| 黄铜铆钉/默认金边 | `#D9A24E` | `PLAY_PLAN_D_TOKENS.brassRivet` / `WOOD_TOAST_INK.borderDefault` | info/warning Toast 描边、飞钟边框 |
| 成功/错误描边 | `#74D688` / `#FF7C6B` | `WOOD_TOAST_INK.borderSuccess` / `borderError` | success/error Toast 描边与角标 |
| 暖金强调 | `#FFD65A` | `WOOD_CONTROL_INK.goldAccent` | 飞钟 `+Xs`、心流粒子、新纪录徽标 |
| 告急珊瑚红 | `#FF3B30` | `PLAY_PLAN_D_TOKENS.urgentGlow` | U1 告急红晕（不靠近定位蓝环） |

- **红线约束**：常驻与教学字号 `≥28px`（`accessibility.md` E1 地板）；文本对比 `≥4.5:1`、图形 `≥3:1`；动效频率 `≤3Hz`、零位移震屏；`reduceMotion=true` 必给静态可辨帧。

## 2. D1=B 去文字动效：`#1/#4` 挡路豆（E3 `kind=2`）

- **撤除项**：深胡桃木胶囊底板与「先移开露洞」文字（下游落点：`games/beads/src/view/play-page/draw-grid/overlays-locate.ts`）。
- **分镜图**：`games/beads/design/art/proposals/hint-wave2-20261224/blocker-bead-storyboard.png`（Figma `945:168`）
- **5 帧时序（总周期 `600ms`，≈1.67Hz ≤ 3Hz）**：

| 帧 | 时窗 | 缓动 | 视觉动作 | 零文字可辨语义 |
|---|---|---|---|---|
| 1 | `0–140ms` | ease-out | 挡路豆微抬 `−4px`，投影扩 `2px` | 表明该豆是可拿起的实体对象 |
| 2 | `140–280ms` | ease-out | 再抬 `−10px`，四角 `shadowInk`+`hintBlue` 虚线折角亮起 | 表达“此格被挡住、先搬离” |
| 3 | `280–440ms` | linear | `palette.panel` 白光迹沿上方向短弧轻引出格 | 指向移出方向 |
| 4 | `440–600ms` | ease-in-out | 格顶双折光符 `⌃⌃`（`α 0.45→0.90`）轻闪 1 次 | 强化“移开露洞”动作意图 |
| 5 | 静态帧 | `reduceMotion` | 无位移无脉冲，保留折角 + 静态双折符 | 静态环境下仍可清晰辨认挡路豆 |

## 3. 定位提示家族（`#5/#6/#7/#8`）

- **状态图**：`games/beads/design/art/proposals/hint-wave2-20261224/locate-family.png`（Figma `945:231`）
- **统一钳位**：Wave 1 `ringFitSize` 已锁外缘半径 `≤ 格距/2 − 2px`（设计稿与实现一律不得越界，确保相邻格之间有可见空隙，解决 `#2` 粘连）。
- **四成员规范**：
  1. **`#5` 空落点双环（`kind=1`）**：实线圆角框（三层夹心：`panel` 厚衬 + `shadowInk` 分界 + `hintBlue` 主环）+ 中心钉板空心圆珠孔呼吸虚影（`α 0.24↔0.42`，`reduceMotion` 静态 `0.33`）。
  2. **`#6` E2 三层夹心收拢环（`source=1|2`）**：线宽经 `sandwichRingWidths(gridCell)` 双钳位（`halo [2.8,6.5]` / `ink [1.0,1.5]` / `main [1.8,3.5]`）；严禁金色靠近珠面。
  3. **`#7` `source=0` 收口 → `source=3` smart 细环**：`source=3` 仅 `320ms` 轻细环（`1.6px`，无驻留无字）；旧 `source=0` 单环保留兼容 1 个小版本后统一迁入 `source=2/3`。
  4. **`#8` 错位珠夹心锁框（`holdProgress>0`）**：`1.2s` 驻留三层圆角方框，邻格净空 `≥4px`。

## 4. 9-slice 切图与动态宽规范（`#13/#14/#17/#29/#30`）

| 文件（`games/beads/design/art/final/assets/`） | 来源节点 | 实测 @2x 像素（字节） | 9-slice inset（设计 px） | 字号 / 最小内容框 | 对比度与状态 |
|---|---|---|---|---|---|
| `play/play_hint_bubble_9s@2x.png` | Flare `947:71` | `444×144`（`65.4 KiB`） | `L/R=36, T/B=24` | `≥28px` / `MIN_W=220, MAX_W=620` | 暖木框 + 奶油平滑内底 + `#452408` 深胡桃字（`>11:1`） |
| `play/play_opening_tag_9s@2x.png` | Flare `947:72` | `376×120`（`45.0 KiB`） | `L/R=32, T/B=20` | `≥28px` / `MIN_W=220, MAX_W=560` | 暖纸浅底 + 细枫木边 + `#452408` 字（`>11:1`） |
| `play/play_assist_badge_9s@2x.png` | Flare `947:73` | `321×112`（`38.9 KiB`） | `L/R=30, T/B=18` | `≥28px` / `MIN_W=180` | 暖琥珀纸底 + `#3D2E1E` 字（`>10:1`），循环呼吸 `≤0.83Hz` |
| `menu/ui_locked_capsule_9s@2x.png` | Flare `947:74` | `321×112`（`37.8 KiB`） | `L/R=30, T/B=18` | `≥28px` / `MIN_W=180` | 深胡桃 `#4B2810` + 金边 + `#FFFAED` 字（`>11:1`，修复旧 `4.12:1`） |

> 注：用户 2026-12-24 拍板采纳 `gpt-image-2.5-flare` 候选转正；已完成紧裁（`alpha>=8` + `8px` 余量）、低 α 去噪与 `max=255` 归整（K-208 / K-231），`alpha==0` 占 `9.2%–11.7%`、`alpha==255` 占 `75.3%–79.5%`。

### 4.1 Figma AI 生图来源登记（`wxgame-image-gen §2.5` · `gpt-image-2.5-flare`）

> 完整 Prompt、节点 ID、计费口径与转正配方见 [`proposals/hint-wave2-20261224/generation-record.txt`](../proposals/hint-wave2-20261224/generation-record.txt)。原始未裁全分辨率图（`1536×864`）留档于 `proposals/hint-wave2-20261224/*-flare.png`。

- **光学居中与长文策略**：`宽 = clamp(内容宽 + 左右留白, MIN_W, MAX_W)`，文字 `align='center', baseline='middle'`；超 `MAX_W` 允许最多 2 行自动换行（行高 `1.25`），超过 2 行以省略号截断；#13 与 #14 共用同源 9-slice 体系与字号地板。

## 5. 局内浮层与全局表现（`#16/#18/#19–#22/#23/#24/#32`）

- **`#16` 飞钟 `+Xs`**（`time-fly-storyboard.png`，Figma `945:291`）：
  - 微牌尺寸 `46×26 → 76×42`（`1.65×`），字号 `18 → 28px`；飞行时长 `450ms → 900ms`；**仅在飞达闹钟处才触发 `+Xs` 数值跳变与闹钟 `1.0→1.16→1.0` 落钟弹跳**；亮金 `#FFD65A` 对深胡桃 `>7:1`；`reduceMotion` 直接闹钟旁静态闪现 `1.0s`。
- **`#17` 托管中徽标**（`play_assist_badge_9s@2x.png`，Figma `945:285`）：专属暖纸 9-slice 底图 + 轻呼吸循环（`1200ms` ≈0.83Hz ≤ 3Hz）；`reduceMotion` 静态。
- **`#18` 心流连击胶囊**（`flow-combo-fx.png`，Figma `945:319`）：暴击瞬间 `scale 1.00→1.18→1.00`（`180ms` ease-out）；进度条头沿 `±35°` 喷出 `6–8` 枚暖金粒子（`360ms`，**预分配模块级 `Float32Array` 池、零分配**）；`reduceMotion` 静态瞬跳高亮 `200ms`。
- **`#19–#22` 四 tone Toast**（`toast-and-guide.png`，Figma `945:351`）：固定底部居中 `TOAST_CENTER_Y=236`（Figma `y=1098`），`TOAST_PILL_H=56`（大字 `64`），`TOAST_MIN_W=200 / MAX_W=670`；描边与圆标严格消费 `WOOD_TOAST_INK.*`；进场 `180ms` / 退场 `220ms`；时长公式见 `hint-feedback-ux-spec.md §3`。
- **`#23` 过关→烫豆→结算统一分镜**（`clear-seal-storyboard.png`，Figma `945:389`，Wave 4）：5 帧 `0–2000ms`（满盘定格 → 烫纸斜铺 → 熔融蒸汽 → 揭纸扫光 → 成品缩入木牌落章）；预留切图位 `play_clear_seal_*@2x.png`（Wave 4 定稿细化）。
- **`#24` 猫爪通知泡**（`toast-and-guide.png`，Figma `945:351`）：方案 A（推荐）带指向尾部箭头指向目标钮、零全屏遮罩；方案 B 首次解锁挖洞高亮。
- **`#29/#30` 锁定/未收藏胶囊与展厅未解锁提示**（`clear-panel-layout.png`，Figma `945:422`）：字号 `22px → ≥28px`，改用 `ui_locked_capsule_9s@2x.png`（深木底 + 金边 + `#FFFAED` 字，对比度 `>11:1`，修复旧锁态 `4.12:1`）。
- **`#32` 结算页信息架构重排**（`clear-panel-layout.png`，Figma `945:422`，Wave 4）：549×586 木牌五层精简——① 第一焦点得分 `38px` + 新纪录印章；② 第二焦点 `+N 豆` `32–38px`；③ 单行辅助提示 `24px`（去冗余难度倍率）；④ `2× 领豆 / 回放本局` 居中并列；⑤ 底主钮行左重主 CTA「下一关」。

## 6. 确认清单 27 项 opt + 5 项 keep 覆盖账

| 编号 | 状态 | 本包产出 / 依据 | 下游代码落点（另立 `WXG-T-1424+`） |
|---|---|---|---|
| 1 / 4 | 已覆盖 | `blocker-bead-storyboard.png`（D1=B 纯动效） | `overlays-locate.ts` |
| 2 / 3 / 9 / 10 / 11 / 12 / 27 | 已落 | Wave 1（`WXG-T-1422`），本包基线对齐 | — |
| 5 / 6 / 7 / 8 | 已覆盖 | `locate-family.png` + `source=0` 收口 | `overlays-locate.ts` / `locate-vfx.ts` / `apprentice-track.ts` / `motion-flight.ts` |
| 13 / 14 | 已覆盖 | `play_hint_bubble_9s@2x.png` / `play_opening_tag_9s@2x.png` | `locate-vfx.ts` / `draw-hud.ts` |
| 16 | 已覆盖 | `time-fly-storyboard.png` | `draw-combo-vfx.ts` / `draw-hud.ts` / `motion-flight.ts` |
| 17 | 已覆盖 | `play_assist_badge_9s@2x.png` | `draw-hud.ts` |
| 18 | 已覆盖 | `flow-combo-fx.png` | `draw-combo-vfx.ts` |
| 19 / 20 / 21 / 22 | 已覆盖 | `toast-and-guide.png`（D3=A） | `toast-view.ts` |
| 23 | 已覆盖 | `clear-seal-storyboard.png`（Wave 4） | `clear-panel.ts` / `view-model.ts` |
| 24 | 已覆盖 | `toast-and-guide.png`（A/B 方案） | `progressive-ui.ts` |
| 29 / 30 | 已覆盖 | `ui_locked_capsule_9s@2x.png` + `clear-panel-layout.png` | `signin-content.ts` / `gallery-view.ts` |
| 32 | 已覆盖 | `clear-panel-layout.png`（Wave 4） | `clear-panel.ts` / `view-model.ts` |
| 15 / 25 / 26 / 28 / 31 | keep（零改动） | 用户选 keep，本包零变更 | — |

## 7. v3 提示与动效美术定稿与 5 枚 9-slice 切图（`WXG-T-1427`）

> 交接单：`production/specs/beads-hint-v3-art-assets/spec.md` ｜ 下游代码包：`WXG-T-1428`
> Figma 设计稿：[`PBIK3RbfGlfzFsAnd97ZsP` · 页 `hint-v3-assets-20261225` (`969:71`) · 对照板 (`970:71`)](https://www.figma.com/design/PBIK3RbfGlfzFsAnd97ZsP/Game?node-id=969-71)
> 溯源与原图：[`proposals/hint-v3-20261225/generation-record.txt`](../proposals/hint-v3-20261225/generation-record.txt) ｜ 组合对照板：[`v3-comparison-board.png`](../proposals/hint-v3-20261225/v3-comparison-board.png)

### 7.1 5 枚 `@2x` 9-slice 切图契约（`gpt-image-2.5-flare` · 5 次调用 / 0 浪费）

| 文件（`games/beads/design/art/final/assets/`） | 下游纹理键（`WXG-T-1428`） | 节点 | 实测 @2x（RGBA / 体积） | 9-slice inset（设计 px；源 px=×2） | α==0 / α==255 / 漏边(1..6) | 实测中心对比度与造型区分 |
|---|---|---|---|---|---|---|
| `play/ui_combo_plaque_lv1_wood_9s@2x.png` | `DIALOG_CONTENT_TEXTURES.comboPlaqueLv1Wood` | `969:72` | `320×112`（`43.7 KiB`） | `L/R=28, T/B=20`（源 `56, 40`） | `9.9%` / `81.4%` / `0` | **Lv1 暖橡木**：无金属浮雕，奶油细边，`#763B11` vs `#FFF6E8` = **`8.07:1`** |
| `play/ui_combo_plaque_lv2_bronze_9s@2x.png` | `DIALOG_CONTENT_TEXTURES.comboPlaqueLv2Bronze` | `969:73` | `360×120`（`50.5 KiB`） | `L/R=32, T/B=22`（源 `64, 44`） | `8.1%` / `82.7%` / `0` | **Lv2 古铜锈棕**：深褐哑铜 + **四角青绿铜锈铆钉**（`#6FB5A0` 族），`#311E12` vs `#FFF6E8` = **`14.65:1`** |
| `play/ui_combo_plaque_lv3_gold_9s@2x.png` | `DIALOG_CONTENT_TEXTURES.comboPlaqueLv3Gold` | `969:74` | `420×132`（`58.5 KiB`） | `L/R=36, T/B=24`（源 `72, 48`） | `13.2%` / `84.7%` / `0` | **Lv3 纯净耀金**：高明度香槟亮金 + 象牙白内细边，`#FBD95C` vs `#4A2606` = **`9.71:1`** |
| `play/ui_combo_plaque_lv4_molten_9s@2x.png` | `DIALOG_CONTENT_TEXTURES.comboPlaqueLv4Molten` | `969:75` | `496×168`（`62.6 KiB`） | `L/R=44, T/B=32`（源 `88, 64`） | `38.4%` / `59.0%` / `0` | **Lv4 熔金炽焰皇冠**：赤金朱砂熔核 + 左右火焰卷纹 + 顶缘中轴小皇冠（双侧 30%/70% 平带裁切保形），`#B02E08` vs `#FFF6E8` = **`6.02:1`** |
| `menu/ui_cat_paw_bubble_9s@2x.png` | `MENU_TEXTURES.catPawBubble9s` | `969:76` | `380×128`（`53.3 KiB`） | `L/R=40, T/B=24`（源 `80, 48`） | `5.5%` / `92.5%` / `0` | **外框猫爪雕花通知泡**：深胡桃内底 + 暖金外框，左上/右下角缘雕刻暖金猫爪浮雕，文案区纯净无箭头，`#4E1F04` vs `#FFFAED` = **`13.15:1`** |

- **合计体积**：`275,042 B`（`268.6 KiB` ≤ `300 KiB`），单张均 `≤ 65 KiB`，全部真 `RGBA` 无内嵌文字；均按 `K-208 / K-231` 执行紧裁（`alpha>=8` + `8px` pad）、低 α 去噪（`<=6→0`, `>=250→255`）与 `Image.LANCZOS` 缩放后复归整。
- **Lv4 皇冠拉伸避让与文字安全框**：9-slice 横向拉伸须避开皇冠中轴装饰，或按 `v3-comparison-board.png` 在皇冠正下方留出 `T_offset ≈ +14px`（`@2x`）作为视觉居中基线；猫爪通知泡在 `200 / 320 / 480 dp` 动态宽下角缘猫爪零变形，四方向箭头由代码层按目标方位动态绘制于外框外缘。

### 7.2 v3 非贴图视觉口径（供 `WXG-T-1428` 零依赖矢量/粒子池对齐）

- **单色圆弧挡路框**：挡路豆提示统一采用单色高对比圆弧折角框，保持与棋盘暖木基调及珠面分离清晰，零文字胶囊。
- **全圆形定位环**：定位提示家族统一采用全圆形三层夹心环/呼吸虚影轮廓，严格受 `ringFitSize`（外缘 `≤ 格距/2 − 2px`）钳位，确保相邻格留可见间隙。
- **同频告急闹钟**：告急态闹钟脉冲与红晕晕光同频同步（频率 `≤3Hz`，`reduceMotion` 退化为静态高亮红框与稳态数字）。
- **空中烟花与火星粒子**：v3 烟花与连击火星粒子确定走纯 2D 零依赖预分配对象池（`Float32Array` 零 GC），不额外新增贴图资产。
