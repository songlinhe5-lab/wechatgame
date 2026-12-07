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
- [x] [WXG-T-1195b] 实录轨扩到 8/22：`denied`/`dissolve`/`panel_in`/`panel_out` 换 Kenney 柔和打击与布料/草地纹理（用户听检「4 条实录效果好、其余不行」后的首批扩覆盖）
- [x] [WXG-T-1195b] 采样乐器管线：`inst/marimba|celesta/<音符>.ogg|wav|mp3|m4a` → 变速移位 + 衰减包络渲染 10 条旋律类 clip（`INST_LAYERS`）；缺样本静默回落 DSP+ 拟音层叠；统计行「采样乐器 = x/10」
- [x] [WXG-T-1195b] 采样乐器机械自检：合成 G4 正弦样本 → combo_t1 输出基频 495.5/580.3 Hz（目标 B4 493.9 / D5 587.3），时长 190 ≤ 200 cap
- [x] [WXG-T-1195b] fun-music 自动生成单音路径实测不可用：HTTP 403 AccessDenied（key 无音频服务权限）
- [x] [WXG-T-1195b] 采样素材入库：University of Iowa MIS 马林巴（G4/B4/D5/E5/G5/A5/B5）→ `inst/marimba/`，`inst/celesta/` 复用同批（钟琴录音电平过低 0.008 RMS 且分音不谐和，已弃用）；D6 由 B5 移位
- [x] [WXG-T-1195b] `slice-inst.mjs` 色阶包切片工具：新颖度起音检测 + Goertzel 判音（conf ≥1.4），自相关被次谐波带偏的问题已修（G4→G4/6、E5→B5）
- [x] [WXG-T-1195b] 采样乐器实装验证：10/10 条旋律类走 inst 轨；>4kHz ≤1.0%、250–2kHz ≥91.5%、峰值 0.84 无削波；`audio-asmr-assets.test.ts` 17/17 绿
- [x] [WXG-T-1195c] E1 云端对照：ElevenLabs MCP 生成 22/22 条音效（免费额度；denied 首次近静音已换提示词重生成），打包 `temp/sfx-clips-eleven`，试听页 E1 档点亮；客观对比结论入 spec §3.2（旋律类与 DSP+ 同量级；star/steam/dissolve/panel 超 >4kHz 刺耳门）
- [x] base 配方与现役资产零漂移：`audio-asmr-assets.test.ts` 17/17 绿（含 S8 声学门槛）

## 3. 待用户
- [x] 试听页听检拍板：用户 2026-12-07 拍板 **E1 云端生成**（接入批 WXG-T-1197 当日落地）
- [x] 拍板后另立执行批接入游戏侧（spec §8）：WXG-T-1197 落地；截伤修复 WXG-T-1198（用户实测「音效消失」拍板方案 A：素材全长 + 22.05kHz + S9 截伤门，机验 21/21）当日跟进落地
- [ ] E1 现役音效真机听检（K-251 人工门）
