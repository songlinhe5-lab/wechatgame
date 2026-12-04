# 备选优化提案 · 正位静止格按需动态合图烘焙（2 blit → 1 blit）

- 日期：2026-12-04 · 提出人：用户 · 整理归档：Antigravity
- 状态：**备选提案 · 暂不立项 / 零落码**（待后续真机大盘性能归因命中后触发调研与立项）
- 关联前序与架构依据：`WXG-T-220` / `WXG-T-221` / `WXG-T-254` / `WXG-T-1111` / `WXG-T-1112` / `WXG-T-1119`、`ADR-0028` / `ADR-0029` / `ADR-0030`、知识条目 `K-091` / `K-100` / `K-104`
- 数值真源引用：`games/beads/design/gdd/systems-index.md §3.2`（`BEAD_COLOR_MAX = 16`）、`games/beads/src/config/tuning/`（`BEAD_PITCH` / `BEAD_CELL` / `BEAD_DRAW_INSET` / `TILE_BLEED`）

---

## §1 提案缘起（用户思路留档）

> 现行珠面渲染对每个格子采用多层叠加绘制；当格子内的珠子已经**正位**（珠色等于目标色且处于静止态）时，可否在需要时按颜色**动态烘焙**「底槽 + 珠面」的合并格子纹理，直接用单次纹理绘制替代动态叠加，减少运行时逐格叠加开销。

本提案将上述思路结合现役 `tint` 渲染链路做可行性拆解、约束锁定与触发门槛定义，作为后续「对症下药」的备选性能方案留档。

---

## §2 现役渲染基线纠偏

核对 `games/beads/src/view/play-page.ts`（L1211–1259）与 `games/beads/src/view/bead-render.ts`（L522–542、L896–928），现役 `tint` 臂对**已填充格子**的真实绘制层数如下：

1. **B0 底色 + 格槽已合并**：`drawTargetTile` 命中 `tintRuntime.getTileMaskId` 后，通过 `1` 条 `blit`（`mask__grid__*__tile` + `fx.base = targetColor`）同时画出 B0 底色与格槽，随后直接跳过 `drawEmptySocket`（`WXG-T-254`）。
2. **投影仅在错位抬起时绘制**：`drawLiftShadowOn` 受 `if (groupLift > 0 && !hideBeads)` 门控，**正位静止格 `groupLift === 0`，零投影绘制开销**。
3. **珠面叠加**：`drawFilledBead` 再提交 `1` 条 `blit`（`mask__bead__*` + `fx.base = beadColor`）。

因此，现役 `tint` 臂下**正位静止格的实际开销是 `2 条 blit`（底槽 tile + 珠面）**；本提案的优化目标即为将符合条件的正位静止格从 **`2 blit → 1 blit`**。

---

## §3 核心技术方案（四项硬约束）

### 1. 单张动态图集（合批红线，避免负优化）
- **禁止一色一张独立 `Texture2D`**：若为每色单独创建 `Texture2D`，相邻不同色格子会打断 Cocos 自动合批，导致 Draw Call 从数条暴涨至数百条（也是 `WXG-T-221` 冻结旧版 `BakeLru` 按色烘焙路线的主因之一）。
- **单图集槽位设计**：分配 **1 张 `512×512` RGBA8888 动态图集**（4×4 = **16 槽** × `128×128`，显存约 **1 MB**），恰好覆盖冻结常量 `BEAD_COLOR_MAX = 16`（`systems-index.md §3.2`）。全部正位静止格共享该 1 张纹理，通过 UV / `SpriteFrame` 区域引用，保持 **合批 1 Draw Call**。

### 2. CPU 按需懒烘焙 + `uploadData`
- **合成机制**：关卡内首次渲染某颜色的正位静止格时，利用宿主启动时已加载的 `grid` mask 与 `bead` mask 像素数据，在 CPU 端完成 `128×128` 槽位内的着色（`fx.base`）与 alpha-over 合成，写入 `512×512` `Uint8Array` 缓冲对应槽位，并调用一次 `Texture2D.uploadData` 刷新图集。
- **技术选型理由**：相比 GPU `RenderTexture` 方案，CPU 像素合成无微信小游戏切后台 WebGL 上下文 / FBO 丢失风险，且 Canvas2D 与 Cocos 两端像素结果完全一致、可测试。
- **失效与重烘时机**：换关（色板变更）、切换珠面皮肤（`beadStyle`）或豆径档位（`beadSize`：`holed` / `holeless`）时，清空槽位映射表并按需重烘。

### 3. 几何对齐 `TILE_BLEED`（防 1px AA 亮缝）
- `drawTargetTile` 的实际绘制边长为 `gridPitch + 2 × TILE_BLEED`（外扩 `0.5px` 用于消除相邻格抗锯齿漏白缝，见 `K-091`），而 `drawFilledBead` 绘制尺寸为 `gridCell` 并内缩 `BEAD_DRAW_INSET`。
- 动态合图时必须以 **`tile` 的画布框（含 `TILE_BLEED` 出血）** 为基准底框，居中按同比例（`BEAD_CELL / (BEAD_PITCH + 2 × TILE_BLEED)` 与 `BEAD_DRAW_INSET`）将 `bead` mask 合成上去；确保正位合并格与相邻空格/错位格的 `0.5px` 外扩无缝拼接。

### 4. 动态态自动回退门（零侵入表现层）
- 仅当格子同时满足以下**全部条件**时才允许走 1-blit 合并纹理：
  1. 已正位：`beadColorIdx === colorIdx`
  2. 无珠体独立动画：`popProgress === 0 && !isWave && deniedP === 0 && !glHidden && !flightHidden && groupLift === 0`
  3. 允许 tint 路径：`tintRuntime.allowTint?.() !== false`
- 任意瞬态动画期（落座回弹、过关波浪/融合成型、轻压、飞行在途）自动回退原 2-blit 路径，动画结束静止后自动切回 1-blit。
- **Focus Dim（`dimMix > 0`）**：因底槽本身为不透明，后续立项时可按实测选择「整格合并纹理直接走 `alpha` 调制」或「保守回退 2-blit」。
- **零扰动底线**：无 `tintRuntime`（Node 单元测试 / 矢量回退路径）零改动，不扰动 `bead-style-seal` 与默认金样本。

---

## §4 预期收益与代价账

- **理论收益（以正位率 80% 估算）**：
  - **32×32（1,024 格）**：减少约 **820 条 `blit` 命令与 `Sprite` 节点**（总格内 blit 降幅约 40%+）；
  - **48×48（2,304 格）**：减少约 **1,840 条 `blit` 命令与 `Sprite` 节点**；
  - 同步削减 `CocosBlitCarrierLike.accept()` 循环耗时、Batcher 顶点提交与片元过绘制。
- **代价与风险**：
  - 新增约 **1 MB** 常驻图集显存（`512×512` RGBA8888）；
  - 单关生命周期内至多 **16 次** `128×128` 一次性 CPU 合成开销（摊薄到首次出现帧，单槽微秒至亚毫秒级）；
  - 需额外维护动态图集槽位管理与 UV 对齐，增加宿主 carrier 复杂度。

---

## §5 触发门槛与后续推进路径（对症下药 Playbook）

1. **第一步：真机上界归因（先量后改，不猜瓶颈）**
   - 在真机大盘（32×32 / 48×48）下开启 `[WXG-T-1111]` 分段计时（关注 `blitMs` 与 `engineDrawMs`）并配合 `[WXG-T-1119]` 归因开关（`DBG_HIDE_BOARD` / `DBG_HIDE_BEADS`），实测「减半 `blit` 与过绘制」的真实上界收益（遵循 `K-100` / `K-104`）。
2. **第二步：达标立项（新立 ADR，不复活旧 `BeadBakeRuntime`）**
   - 仅当实测 `blitMs + engineDrawMs` 可通过减半 blit 获得可观下降（如 ≥ 2–3 ms/帧或明确缓解低端机掉帧）时，才立项推进。
   - 在 `BeadTintRuntime` / `BeadsBlitCarrier` 体系下新立 ADR 扩展合并格图集槽位接口，**不解冻/不复活** `WXG-T-221` 已归档的旧 `BeadBakeRuntime`。
3. **第三步：落地验收闭环**
   - 必过 **「合并 1-blit vs 原 2-blit」逐像素 A/B 对拍**（验证色准、边缘 `TILE_BLEED` 无 1px 亮缝、Focus Dim 一致性）；
   - 必过 **真机 Draw Call 与帧耗时前后对比**，确认未因图集管理引入卡顿尖峰或合批打断。

---

## §6 范围声明

本文件仅作技术方案备选归档，**未对 `src/**`、`tests/**`、`games/beads/design/gdd/systems-index.md §3` 及现役任务台账做任何代码或数值修改**。
