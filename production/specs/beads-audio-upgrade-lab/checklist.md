# Checklist: beads-audio-upgrade-lab（WXG-T-1195）

## 1. 范围
- [x] 零 `games/beads/src/` 改动、零框架改动、零镜像同步、零 L0 契约改动（纯实验室层）
- [x] 方案正本落档 `production/specs/beads-audio-upgrade-lab/spec.md`（5 方案切换矩阵 + U1 录制规格 + 拍板后接入路径）

## 2. 交付与验证
- [x] `gen-sfx.mjs --scheme=dspplus`：软饱和 + 1.0ms 假双轨 + 暖噪纹理（mulberry32 确定性，L4 合规）；`--no-assets` 不覆写现役 `audioAssets.ts`
- [x] [WXG-T-1195 追加] 拟音层叠：Kenney CC0 真采样纹理入库（`tex_wood_light`/`tex_glass_light`），11 条旋律类 clip 混入真采样起音瞬态（`FOLEY_LAYERS` 表，混入点在全局低通前 ⇒ S8 门仍覆盖）；统计行「拟音层叠 = x/2」防缺料
- [x] `temp/sfx-clips-dspplus/` 22 条试听 MP3 产出，时长与 base 逐条一致
- [x] 试听页 5 档切换器（V0 / DSP+ / U1 缺料置灰 / U2-a 行为模拟 / U3 行为模拟），切换即时生效
- [x] U2-a 轮转表确定性复验（连播 5 次后回首档）；U3 批落 1 记、告急前段 −4dB
- [x] base 配方与现役资产零漂移：`audio-asmr-assets.test.ts` 17/17 绿（含 S8 声学门槛）

## 3. 待用户
- [ ] 试听页 5 方案 A/B 对比后拍板（可组合：音色档 V0/DSP+/U1 × 行为档 U2-a/U3）
- [ ] U1 素材录入 `games/beads/audio/sfx-raw/`（规格见 spec §6；不录则 U1 档保持置灰）
- [ ] 拍板后另立执行批接入游戏侧（spec §8）
