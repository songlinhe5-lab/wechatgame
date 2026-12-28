# 《千面拼豆》GPU 原生光效主题系统架构设计方案（v2）

> 日期：2026-12-27 ｜ 状态：待确认（取代原程序化方案 `2026-12-27-vfx-theme-system-design.md`）
> 目标载体：Cocos Creator 3.8.8 + 微信小游戏（中低端机 60fps 稳帧、主包轻量、次顶级~顶级视觉）

---

## 1. 核心架构决策（已锁定）

1. **彻底抛弃程序化矢量特效**：下线现有基于 `RenderModel`（`Graphics` / Canvas2D）绘制的落子圆环、连击星芒/灯晕、道具扫光、加时飞钟与通关彩带礼花路径；**默认主题（`classic` 经典原木）与新主题（`window-sakura` 晴窗樱落）100% 走同一套 Cocos 原生 GPU 粒子 + 自定义 Shader + 分包资源架构**，不再维护双轨渲染。
2. **深度优先（方案 A）**：一期仅交付 **1 套默认主题（经典原木）+ 1 套旗舰主题（晴窗樱落）**，装扮馆「光效」页签只上架已达到旗舰品质的主题，宁缺毋滥；二期按同一套分包规范逐套追加「青瓷水韵」「金箔星尘」等新主题。
3. **四条硬指标红线**：
   - **好调试**：专属 `VfxLab.scene` 调试工坊 + 编辑器所见即所得 + 慢放/一键触发/低端机模拟。
   - **轻包体**：主题资源走 Cocos Asset Bundle 分包，**主包增量仅 `particle-2d` 模块（~20 KB gzipped）**，单套主题分包严格控制在 **≤ 60 KB**。
   - **高视觉上限**：极简美术元素合图 + 自定义 `.effect` Shader（Additive 柔光发光、噪点溶解扩散环、UV 流光）+ 2D GPU 粒子，达到商业 2D 手游次顶级~顶级表现。
   - **极限性能**：对象池预热（局内 0 `instantiate`/0 GC）、单主题 1 张合图合批（1~2 DrawCall）、微信硬件分档自动降级、事件异步单向消费（零阻塞游戏输入）。

---

## 2. Spine 作为大招补充的专项评估

基于对 `games/beads/cocos/settings/v2/packages/engine.json` 的实测核查，当前引擎裁剪状态为：
- `particle-2d: false`（尚未开启）
- `spine: false`（`spine-3.8` / `spine-4.2` 均未开启）
- `2d / ui / custom-pipeline / gfx-webgl / gfx-webgl2: true`（已开启，且仓内已有 `bead-field.effect`、`tint-mask.effect` 自定义 Shader 先例）

### 量化对比：`ParticleSystem2D + 自定义 Shader` vs `引入 Spine`

| 评估维度 | 开启 `particle-2d` + 自定义 `.effect` | 额外引入 Spine（`spine-4.2`） |
| --- | --- | --- |
| **引擎运行时主包增量** | **~15–25 KB**（纯 JS，零 WASM） | **~300–500 KB**（`spine.wasm` + JS 胶水，除非配置 `LOAD_SPINE_MANUALLY` 放分包） |
| **低端机启动与内存开销** | 极低（无 WASM 编译峰值） | 偏高（WASM 实例初始化耗时 + 常驻堆内存） |
| **单套主题美术资产包体** | **30–60 KB**（1 张 256×256 合图 + `.plist`/材质文本） | **40–80 KB**（`.skel` 二进制 + 图集） |
| **制作与调试成本** | AI 可直接生成 `.effect`、`.plist` 与合图；Cocos 编辑器直接拖参数所见即所得 | 需 **Spine Pro（$389，含网格变形）** 授权与专业动画师制作 `.skel`，AI 无法直接手写/微调二进制骨骼 |
| **适用特效类型** | 飞珠拖尾、落子爆发/溶解环、连击粒子、盘缘流光、单色齐备波纹、烫熨高光、通关樱花雨/礼花（**覆盖 95% 场景**） | 强角色化/复杂网格变形演出（如猫老板全屏互动、复杂折纸/织锦形态变形大招） |

### 评估结论与触发阈值
- **一期结论：暂不引入 Spine**。仅靠 `ParticleSystem2D` + 自定义 `.effect`（噪点溶解环 + UV 流动光带 + Additive 柔光粒子）+ 轻量精灵缩放/旋转曲线，即可将大招（单色齐备、烫熨、通关）做到次顶级~顶级视觉，同时保住 **0 WASM、主包增量 < 25 KB** 的极致轻量。
- **二期/三期引入阈值**：仅当未来需要**角色级复杂变形演出**、已有专业美术产出 `.skel`、且确认采用 `LOAD_SPINE_MANUALLY` 将 Spine WASM 放分包时，再作为独立可选层挂入 `BeadsVfxDirector`（事件接口天然兼容，无需重构）。

---

## 3. 整体技术架构（严格遵守 L1–L5 分层）

```text
[games/beads/src/ 逻辑层 · 零 cc 依赖]
   BeadsGame 落子 / 飞珠 / 连击 / 齐备 / 烫熨 / 通关
          │  单向只读事件（零分配复用载荷）
          ▼  EventBus: 'vfx:emit' (VfxEmitEvent)
[games/beads/cocos/assets/scripts/vfx/ 壳层特效导演]
   BeadsVfxDirector
     ├── 1. CoordinateMapper（设计坐标 → Cocos VfxLayer 节点坐标）
     ├── 2. VfxBundleLoader（按穿戴主题异步加载/切换 Asset Bundle）
     ├── 3. VfxQualityTier（wx.getDeviceBenchmarkLevel + 帧时监控 → High/Mid/Low）
     ├── 4. VfxNodePool（预热固定容量对象池，局内 0 instantiate / 0 GC）
     └── 5. ShaderUniformDriver（驱动溶解环 / 盘缘流光 uniform 进度）
          │
          ▼  全 GPU 批量渲染（1~2 DrawCall）
[Cocos 节点树：VfxLayer_Board（盘面上层） / VfxLayer_Overlay（全屏高潮层）]
```

### 3.1 统一事件契约（`games/beads/src/`）
玩法层不再维护任何特效粒子数组或矢量绘制代码，仅在状态机关键节点派发统一只读事件（载荷对象复用，热路径零分配）：

| 事件类型 `kind` | 触发时机 | 关键参数 |
| --- | --- | --- |
| `flight-start` / `flight-end` | 珠子从托盘飞向棋盘格起/止 | `fromX, fromY, toX, toY, colorHex, durationMs` |
| `impact` | 落豆成功入格 | `x, y, cellSize, colorHex, tier (0/1/2)` |
| `combo` | 连击达标（粒子 / 爆发 / Fever 态） | `x, y, tier (1..4), boardRect` |
| `color-wave` | 单色齐备光波 | `colorHex, boardRect` |
| `powerup-sweep` | 道具触发扫光（锤子/魔棒/重排等） | `powerupKind, rect` |
| `iron-finale` | 满盘手作烫熨（4 拍热浪与收尾高光） | `stage (1..4), boardRect` |
| `victory-finale` | 通关庆祝高潮 | `boardRect` |

### 3.2 分包资源规划（Cocos Asset Bundle）

```text
games/beads/cocos/assets/bundles/
├── vfx-common/               # 公共底座包（~20 KB，进局预加载一次）
│   ├── effects/
│   │   ├── vfx-particle-add.effect    # Additive 发光粒子（柔边过曝辉光）
│   │   ├── vfx-ring-dissolve.effect   # 噪点溶解扩散环（单 Quad，1 DrawCall）
│   │   └── vfx-rim-flow.effect        # 盘缘 UV 流动光带（单 Quad，1 DrawCall）
│   └── textures/
│       └── noise_perlin_128.png       # 128×128 无缝灰度噪点图（~6 KB）
├── vfx-classic/              # 默认主题「经典原木」分包（~35 KB）
│   ├── atlas_classic_256.png          # 柔光核 + 琥珀微粒 + 温润木屑 + 暖金星点
│   ├── materials/                     # 实例化自 vfx-common Shader（仅改色/强度参数）
│   └── particles/                     # impact / trail / combo / finale .plist
└── vfx-sakura/               # 一期旗舰「晴窗樱落」分包（~50 KB）
    ├── atlas_sakura_256.png           # 2 姿态手绘柔边樱花瓣 + 柔粉花雾核 + 花蕊星点
    ├── materials/                     # 樱粉溶解环 + 晴窗流光材质
    └── particles/                     # 花瓣拖尾 / 花瓣绽放 / 樱瓣旋风 / 漫天樱雨 .plist
```

> **Cocos 3.8.8 Shader 避坑规范（复用本仓 `tint-mask.effect` 经验）**：所有自定义 `.effect` 显式声明 `uniform sampler2D mainTexture` 与 `noiseTexture`，不依赖 3.x 自定义材质下未绑定的 `cc_spriteTexture`；混合模式按需选用 `src_alpha + one`（Additive 发光）或预乘透明，确保零黑边。

---

## 4. 一期双主题视觉设计对比（确保“第一眼就能区分”）

| 交互节点 | 默认主题：`classic`（经典原木） | 旗舰主题：`window-sakura`（晴窗樱落） |
| --- | --- | --- |
| **飞珠轨迹** | 轻柔暖金微光细尾（短弧、克制、护眼） | 2~3 片手绘柔粉樱瓣随弧线轻旋飘落 + 淡粉光尘 |
| **落豆冲击** | 暖琥珀噪点溶解柔光环 + 少量温润金屑 | 柔粉水彩晕染波纹 + 4~6 片带重力与自旋的樱花瓣向外绽放 |
| **连击 / Fever** | 盘缘温润暖金流光呼吸（UV 流动 Shader） | 盘缘晴窗樱影流光 + 角落微风吹拂的斜向飘落樱瓣 |
| **单色齐备** | 暖白金光波扫过盘面 + 中心暖光核瞬间点亮 | 樱粉花雾波纹由中心溶解荡开 + 一阵花瓣轻旋 |
| **通关高潮** | 经典手作暖色礼花与温润纸屑（GPU 粒子升级版） | **漫天樱花雨**（多层次大小与景深流速的樱瓣飘落 + 暖晴光晕） |

---

## 5. 极致不卡顿：四档机型分级与双环防卡顿架构

为了同时实现**「旗舰机拉满顶级表现」**与**「中低端机绝不卡顿、不影响任何触控操作」**，初版仅靠 `wx.getDeviceBenchmarkLevel()` + 5 帧掉帧降级的方案存在 5 个真机隐患（iOS 返回 `-1`、Shader 首帧编译冻结、狂点雪崩、升降档闪烁抖动、低端机 GPU 像素填充率瓶颈）。升级为以下**五道硬防线**：

### 5.1 多信号静态定档（T3 极致 / T2 高质 / T1 标准 / T0 极速）

启动时综合 4 项硬件信号定初始档位（不依赖单一 `benchmarkLevel`）：
1. `wx.getDeviceInfo()`：`benchmarkLevel`、`platform`、`model`（针对 iOS 返回 `-1` 按机型代际映射）；
2. `wx.getWindowInfo()`：`pixelRatio` 与物理像素总量（高分屏对低端 GPU 填充率压力极大，须加权扣分）；
3. WebGL 能力探针：是否支持 WebGL2、`MAX_TEXTURE_SIZE`；
4. 设备历史记忆：若连续 2 局均触发运行时降级，持久化记为该设备推荐档，避免每次进局“先卡再降”。

| 档位 | 目标机型画像 | 粒子预算（发射率 / 同屏上限） | Shader 与渲染策略 | 视觉体验定位 |
| --- | --- | --- | --- | --- |
| **T3 · 极致（Ultra）** | iPhone 13 Pro+ / 骁龙 8 Gen2+ / 天玑 9200+ / `benchmark ≥ 40` | **100% / 160 粒** | 完整 `dissolve` 双纹理噪点溶解环 + `rim-flow` 盘缘流光 + 双层景深樱花雨 + 柔光辉晕拖尾 | **顶级旗舰效果**，层叠光影与丝滑花瓣全开 |
| **T2 · 高质（High）** | 近 3 年主流中高端机 / iPhone 11–13 / `benchmark 25–39` | **75% / 100 粒** | 完整溶解环 + 盘缘流光 + 单层高质量樱花雨；裁掉纯装饰性背景常驻微尘 | **次顶级完整体验**，核心主题辨识度 100% 保留 |
| **T1 · 标准（Mid）** | 主流千元机 / `benchmark 15–24` / 高分屏中端机 | **45% / 55 粒** | 溶解环切换为 **0 纹理采样极速版 `vfx-ring-lite.effect`**；盘缘降为低频轻呼吸；关闭背景常驻飘瓣 | **优雅退化**：保留花瓣落子与主题色氛围，大幅削减 GPU 带宽与填充率 |
| **T0 · 极速（Low）** | 老旧/低端机 / `benchmark < 15` / WebGL1 / 内存告警 | **20% / 24 粒** | **关闭全部全屏 Overdraw 叠层**（盘缘流光、全屏花雾、连续背景飘瓣）；落子仅保留 1 枚轻柔闪光 + 3~4 片花瓣；通关改短爆发 | **极致保帧**：特效层 GPU 耗时压在 `< 0.8ms`，操作 100% 跟手 |

> **设置页可选档位**：提供 `自动（推荐） / 极致 / 标准 / 省电`，默认「自动」；同时继续严格兼容无障碍 `reduceMotion`（开启时强制关闭散射粒子与高频流光）。

### 5.2 消除首帧卡顿：进局前隐形预热管线（Shader + 纹理 + 对象池）

微信小游戏 WebGL 首次渲染新 `.effect` 或首次上传贴图会触发同步 GLSL 编译，造成 **50~300ms 冻结**：
- 在进入对局前的亚麻卷帘转场期（`armLevelEnterCurtain`），完成主题分包加载后，将本主题全部材质挂载到**屏外 1×1 px 预热节点**强制渲染 1 帧，随后立即隐藏；
- 同步预创建全部对象池节点（`impact` 8 槽、`flightTrail` 4 槽、`combo/colorWave/finale` 各 1 槽），对局中 **0 `instantiate`、0 `destroy`、0 GC**；
- 确保玩家**第一手落豆即 0ms 掉帧**。

### 5.3 双环运行时防卡顿机制（瞬时防爆 + 迟滞降级）

1. **内环 · 瞬时预算与防雪崩闸门（0ms 零延迟生效）**：
   - **优先级抢占**：发射前 O(1) 检查当前活跃粒子数，达到本档上限时按 `通关/烫熨(P0) > 单色齐备/连击(P1) > 落豆(P2) > 飞珠拖尾/背景微尘(P3)` 静默跳过低优先级发射，绝不超载；
   - **狂点合并节流（Rate Limiter）**：80ms 内连续高速落豆时，第 2 次起粒子发射量自动折半并跳过次级柔光环，防止“连点雪崩”；
   - **全屏 Overdraw 互斥锁**：同一帧全屏大面积 Shader 最多允许 1 个（如单色齐备波纹触发时，盘缘流光自动让位 400ms）；
   - **触控绝对优先**：输入派发与棋盘逻辑永远先于特效执行；若单帧 `dt > 33ms`，本帧直接触发 `skipNonCriticalEmit`，把 CPU 全部让给游戏操作。
2. **外环 · 迟滞自适应降级（只降不抖）**：
   - 每 30 帧统计一次 **P90 帧耗时**（剔除微信推送/偶发 GC 单帧毛刺），并监听 `wx.onMemoryWarning`；
   - **自动降档**：连续 2 个窗口（≈ 1 秒）P90 > 22ms（< 45fps）或触发内存告警 ⇒ **无感下调 1 档**（T3→T2→T1→T0），仅作用于新发射特效与关闭次要层，不突兀清空在播粒子；
   - **防抖锁定**：**单局内只降不升**，杜绝画面在两档间反复横跳闪烁；回主菜单或开新局后才评估恢复。

### 5.4 Cocos 2D 粒子极致合批铁律

- 同一主题内所有 `ParticleSystem2D` 强制共享 **同一张 `atlas_256.png` + 同一份 `Material` 实例**，挂载于同一 `VfxLayer_Board` 父节点下，让 Cocos 2D Batcher 自动合批，整层严格压在 **1~3 个 DrawCall** 内。

---

## 6. 可视化特效调试工坊（`VfxLab.scene`）

为解决「看不到最终效果、调参慢、低端机难复现」的痛点，在 Cocos Creator 3.8.8 中建立独立调试场景 **`games/beads/cocos/assets/probe/VfxLab.scene`**（构建正式微信小游戏包时排除，0 包体成本）：

- **舞台区**：放置一张与真实对局等比例（750×1334）的棋盘+托盘参考底图，支持鼠标点击任意格子即时触发落豆与飞珠。
- **调试控制台（`VfxLabController.ts`）**：
  1. **主题秒切**：`经典原木` ⇄ `晴窗樱落`（实时验证分包加载、预热耗时与切换零卡顿）。
  2. **8 类事件一键触发**：落豆（普/中/大档）、飞珠、连击（1~4 档）、单色齐备、道具扫光、烫熨拍 1~4、通关高潮。
  3. **时间缩放**：`0.1x / 0.25x / 0.5x / 1.0x` 慢放与暂停单步，逐帧审视溶解边缘、花瓣旋转和消散节奏。
  4. **四档对比与极限压测**：一键切换 **`T3 极致 / T2 高质 / T1 标准 / T0 极速`** 直观对比旗舰效果与普通机退化观感；内置「狂点雪崩压测（12 次/秒 + 连击 + 通关叠加）」按钮，实时监控 `FPS / P90帧时 / DrawCall / 活跃粒子数 / 池水位`。

---

## 7. 分阶段落地计划（已细化至 M2-0 / M2-1 / M2-2 / M3）

| 里程碑 | Task ID | 交付内容 | 验收节点 |
| --- | --- | --- | --- |
| **M1 · 底座与调试工坊** | `WXG-T-1452`（✅ 已收口） | 开启 `particle-2d`、4 个公共 `.effect` Shader、`BeadsVfxDirector`（事件桥+对象池+四档双环防卡顿）、`VfxLabController`、`vfx-common` Bundle 与 `VfxLab.scene` | `VfxLab.scene` 预览、四档切换与雪崩压测通过 |
| **M2-0 · 固定框架拆分与真粒子池** | `WXG-T-1456` | 拆分 `vfx-director.ts`（`vfx-director` / `vfx-theme-loader` / `vfx-pool-runner`）、补齐 `ParticleSystem2D` 对象池、修复多环共享材质 `progress` 覆写（`v_color.a` 通道保 1 DrawCall）、冻结 2×2 `atlas_256.png` 与 `VfxThemeManifest` 契约 | 单测 + 静态门禁全绿，兼容 `WXG-T-1455` 四道具 GPU 爆发 |
| **M2-1/M2-2 · 一期双主题分包交付** | `WXG-T-1457` | 按统一清单分别交付 `vfx-classic`（≤ 35 KB，`burst-confetti`）与 `vfx-sakura`（≤ 50 KB，`ambient-rain`）分包（2×2 合图 + `theme-manifest.json` + 6 个 `.plist`） | `VfxLab.scene` 慢放调参确认双主题「第一眼可区分」且 DrawCall ≤ 3 |
| **M3 · 全事件接线与旧轨退场** | `WXG-T-1458`（规划） | 玩法层一次性切完 8 类 `vfx:emit` 事件、彻底下线旧程序化矢量特效（`WXG-T-1447` 绘制路径）、装扮馆光效页签收口为 2 张卡（`classic` / `window-sakura`），并对存量存档中旧 3 套主题 ID（`starlight` / `celadon` / `neon`）做无损回退映射至 `classic` | 微信开发者工具真机压测 60fps 稳帧，合入主干 |

---

## 8. 固定玩法光效框架与主题工业化规范（v2.1 增补）

为确保未来每新增一套主题只需「换资产 + 有限局部调参」而不改动玩法节奏与核心可读性，将光效系统拆分为 **80% 冻结玩法骨架 + 20% 有限局部重设计钩子**：

### 8.1 四条固定玩法反馈通道（80% 冻结，禁主题破坏）
1. **F1 落子手感通道**（`flight-start` / `flight-end` / `impact`）：严格保持「飞珠起止 → 瞬时落格冲击」的时长窗（≤ 360ms）与格心定位，不得用大面积遮挡粒子盖住目标珠子颜色。
2. **F2 节奏升级通道**（`combo` / Fever）：按 `tier (1..4)` 单调递增视觉强度；盘缘流光严格贴边，不侵入棋盘中央视线区。
3. **F3 道具与盘面事件通道**（`powerup-sweep` / `color-wave`）：保留玩法语义色红线——例如 `hourglass` 冰霜沙漏在任何主题下锁定青瓷语义色（由 `resolvePowerupGpuPalette` 保证），避免主题色覆盖功能识别。
4. **F4 高潮收尾通道**（`iron-finale` / `victory-finale`）：允许 600–900ms 全屏高潮演出，并受 `400ms` Overdraw 互斥锁与 T0 短爆发降级规则约束。

### 8.2 统一 2×2 标准合图规范（`atlas_256.png`，1 张图保合批）
每套主题分包仅允许 1 张 `256×256` RGBA8888 PNG（`atlas_256.png`），按 4 个 `128×128` 象限冻结语义，运行时切片为 4 个复用 `SpriteFrame`（共享同一 `Texture2D`，保证 1 DrawCall 合批）：

| 象限 | 像素区域 (`x, y, w, h`) | 语义角色 | `vfx-classic` 示例 | `vfx-sakura` 示例 |
| --- | --- | --- | --- | --- |
| **Q0（左上）** | `0, 0, 128, 128` | `softGlow` 柔光核 / 晕染底 | 暖琥珀柔光核 | 柔粉水彩花雾核 |
| **Q1（右上）** | `128, 0, 128, 128` | `primarySprite` 主特征粒 | 温润琥珀碎片 | 舒展樱花瓣（姿态 A） |
| **Q2（左下）** | `0, 128, 128, 128` | `secondarySprite` 次缀粒 | 细微原木金屑 | 侧翻樱花瓣（姿态 B） |
| **Q3（右下）** | `128, 128, 128, 128` | `sparkle` 高光星点 | 暖金星点 | 花蕊星尘 |

### 8.3 三个有限度局部重设计钩子（20% 差异化来源，驱动自 `theme-manifest.json`）
1. **运动预设钩子（`.plist`）**：每套主题在 `particles/` 下提供 6 个标准命名 `.plist`（`impact`、`flight-trail`、`combo-burst`、`color-wave`、`iron-steam`、`victory-finale`），自由定制重力、初速度、自旋角速度、生命周期与颜色渐变（如原木向心爆裂 vs 樱瓣低重力横风飘旋）。
2. **Shader 曲线钩子（`ringProfile` / `rimProfile`）**：通过 `theme-manifest.json` 注入 `ringWidth`、`softness`、`dissolveStrength`、`tintHex`、`secondaryHex`、`flowSpeed`，复用公共 4 个 `.effect`，零新增 Shader 编译开销。
3. **高潮编排模板钩子（`finaleTemplate`）**：仅开放 3 套引擎内置固定编排器，由清单声明选择，严禁为主题写定制代码分支：
   - `'burst-confetti'`（礼花向上喷射后重力下落，用于 `vfx-classic`）
   - `'ambient-rain'`（顶边多层景深斜向微风飘落，用于 `vfx-sakura`）
   - `'radial-bloom'`（中心径向绽放 + 慢速扩散光环，留作二期主题复用）

### 8.4 多环并发零覆写规范（保持 1 DrawCall）
`vfx-ring-dissolve.effect` 与 `vfx-ring-lite.effect` 约定：当 `ringParams.x < 0.0`（运行时合批模式）时，片段着色器从顶点色透明通道解码单实例进度 `progress = clamp(1.0 - v_color.a, 0.0, 1.0)`（并由内置 `fadeOut` 曲线负责消隐），彻底消除多槽共享同一 `Material` 时 `mat.setProperty('ringParams', ...)` 互相覆写 `progress` 的并发缺陷，同时保持整层 1 DrawCall 合批。
