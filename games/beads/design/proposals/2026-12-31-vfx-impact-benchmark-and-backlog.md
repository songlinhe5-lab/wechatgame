# 《千面拼豆》落珠动效 / 光效 / 音效标杆封板与后续优化归档（WXG-T-1489）

> **状态**：✅ **已封板为标杆基线**（自评 **9.2 / 10**，2026-12-31）
> **最终实拍验收件**：`dev/harness/preview/vfx-compare-after/cocos-real-play-snap-macro-slow.mp4`（纯 Cocos 3.8.8 WebGL，1× 含音轨 + 0.25× 2.8× 微距慢放，25.83s，`1168×852`，`h264 + aac 44.1kHz mono`）

---

## 1. 封板提交链

| Commit | 里程碑 |
|---|---|
| `ba807bea5` | 微距光学卡扣落子光效三层重做（撤除冗余白雾与独立 ParticleSystem2D、补回斜阳双锋环、珠本体色透传、4 大材质族分化） |
| `b0e0f1b70` | 物理卡扣下压（`impactDetentDy`）+ 防共振四向邻珠轻震（`rippleTier`）+ 斜阳对比与光屑层级精修 |
| `e7fc3127e` | 真实 Z 轴压入凹槽运动（硬质珠 `0.89–0.92×` 下压、暗槽壁阴影、`26ms` 延迟释放外环与偏移边光星） |
| `22f7ecc0c` | 两拍入槽飞行（飞至 `15°` 悬停抬起位 + `drawLiftShadowOn` → 垂直加速落槽） |
| `81ab6c0c9` | 现役 `sfx_place.mp3` 切换为 `orig_clean_trim`（保留 34ms 双瞬态「咯哒」）；原版完整版与 `v2_take4` 归档至 `reserve/sfx/` |
| `cb92195c6` | 飞行星芒收细并在悬停位（`0.72 * durationMs`）停发清场；批量尾豆定音拉大层级（`1.12× / 185ms` 双环 + `0.84×` 旋星） |

---

## 2. 标杆四支柱规格快照（防回归对照）

1. **两拍入槽运动（物理按压感）**
   - 飞行珠先到达目标格上方 `15°` 抬起位并浮现抬升阴影，再垂直加速落入凹槽。
   - 触底阶段沿 Z 轴向内压入（硬质珠 `0.89–0.92×`）并叠加暗槽壁阴影，随后回弹锁平。
2. **三层微距光学卡扣（纯净度与材质分化）**
   - 压底后延迟 `26ms` 释放斜阳双锋环与微距光屑，确保先看清「按进槽」再散发光晕。
   - 覆盖 4 大光学材质族（高反切面 / 半透胶冻 / 温润釉光 / 哑光器物）与同色邻珠咬合微光。
   - 飞行星芒 `flight-trail.plist` 收细（classic `18→4 / 0.22s / 散布 16`，sakura `20→5 / 0.28s / 散布 18`），粉尘移至前半段弧线（`tm 0.15–0.63 / ds 9–12 / 200–245ms`），并在到达 `0.72 * durationMs` 悬停位即停发，让落槽瞬间 100% 干净零遮挡。
3. **连片落珠与尾豆定音（防鬼畜与乐句感）**
   - 防共振邻珠涟漪：单颗 `tier=1`，批量过程豆静默，大批量尾豆 `tier=2`。
   - 批量过程豆做减法（无散射微尘、`110ms` 轻环）；尾豆定音升级为 `1.12× / 185ms` 主环 + `0.78×` 嵌套双环（延迟 `50ms`、峰透明度 `0.96`）+ `0.84× cell` 旋星（`42°/s`、`185ms` 缓收）；降档态 `1.10× / 180ms / chipTarget: 3`。
4. **手机外放黄金频段落珠音效**
   - 现役：`games/beads/audio/sfx-raw/sfx_place.mp3`（`orig_clean_trim`，原版精裁 `125–255ms + 25ms` 淡出）。
   - 烘焙规格：`118.3ms / 2.4KB MP3 / 3.3KB b64 / 5.1KB PCM`，保留 `34ms` 双瞬态「咯哒」且无多余尾弹；`300–3.5kHz` 手机小喇叭黄金段占 **74.5%**，`>3.5kHz` 仅 **6.0%**。
   - 归档备选（均登记于 `games/beads/audio/reserve/MANIFEST.json` 的 `sfx_place_variants`）：
     - `games/beads/audio/reserve/sfx/sfx_place_orig.mp3`（原版完整版，含 `+165ms` 尾弹）
     - `games/beads/audio/reserve/sfx/sfx_place_v2_take4.mp3`（浑厚低沉暖木按压，`<300Hz` 占 72.6%，`>4kHz` 仅 0.1%）

---

## 3. 验证与工程避坑备忘

- **音频烘焙**：执行 `node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --asset-sr 22050`，**严禁加 `--raw-lowpass`**（会压低 `sfx_powerup_sieve` 响度至 `< -34 dBFS`，触发 S9 单测失败）。
- **视觉验收口径**：统一使用纯 Cocos 3.8.8 WebGL 构建实拍，不再以 Harness 画面代替 Cocos 验收。
- **音效筛选口径**：除电脑/耳机单听外，须核验 `300–3.5kHz` 手机小喇叭黄金频段占比（对标 K-250），防止 `<300Hz` 占比过高导致手机外放发闷、叠 BGM 后存在感丢失。
- **关键测试基线**：
  - 音频单测 3 文件 **84/84 全绿**（`audio-asmr-assets.test.ts`、`audio-cadence.test.ts`、`audio-dispatch.test.ts`）。
  - 落珠/飞行 VFX 相关 4 文件 **38/38 全绿**（`vfx-flight-start-polish.test.ts`、`vfx-impact-macro-snap.test.ts`、`vfx-v11-visual-polish.test.ts`、`vfx-v11-wave3-finale-and-assets.test.ts`）。
  - `pnpm --filter @wxgame/beads run typecheck` 通过；`COCOS_NO_SANDBOX=1 pnpm --filter @wxgame/beads run build:cocos:web` 构建成功。

---

## 4. 后续优化方向归档（Backlog）

| 编号 | 优先级 | 方向 | 现状与建议做法 |
|---|---|---|---|
| **OPT-1** | **P1** | **微信真机闭环验收** | 桌面 WebGL 已封板，后续拿真机实测「手指点按 + `wx.vibrateShort` 线性马达拍点 + 手机外放叠 BGM 响度 + 高频连落清晰度 + 中低端机帧时」。 |
| **OPT-2** | **P2** | **切面珠 `hole-seal` 首帧柔化** | 0.25× 慢放 `00:11.000` 可见 2D 收缩白圆线框在切面珠上略偏锐（1× 下几乎无感）；后续可改为更柔和的半透奶油金微光晕以进一步贴合珠面材质。 |
| **OPT-3** | **P2** | **装扮馆珠面差异化落珠音色** | 现役 8 款珠面视觉已分 4 大材质族但共用同一条 `sfx_place` 基音；后续可启用已归档的 `reserve/sfx/sfx_place_v2_take4.mp3`（真机需先补检 `<300Hz` 中频可闻度）为 `wood-lacquer` / `matte` / `jelly` 等高级珠面提供专属落珠音色映射。 |
| **OPT-4** | **P3** | **历史单测旧断言清理** | 对齐 `tests/vfx-v11-core-remake.test.ts:197`（旧断言期望 `0.18 + randFn() * 0.04`，现网为 `0.13 + randFn() * 0.04`）与 `tests/impact-and-flight-feel.test.ts` 中 4 条早期旧轨迹断言。 |
