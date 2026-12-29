# Checklist — `WXG-T-1471`（`beads-vfx-v11-wave3-finale-and-assets` · Wave 3）

## 1. 契约与白名单自检
- [x] 所有改动严格落在 `spec.md §4` 白名单内，零新增 `src/`/`scripts/` `.ts` 文件，零手改 `.meta`/`.scene`/`.prefab`
- [x] 保留工作树中已盲审 PASS 的 `WXG-T-1470` 改动，未触碰仓内无关脏文件（K-045 / K-243）
- [x] `vfx-glaze-sheen.effect` 已移除双白激光并升级为单道宽柔丝绒热浪+椭圆/圆角柔边；`vfx-ring-dissolve.effect` 已柔化为有机工坊波纹
- [x] 双主题 8 格合图（`512×256`）全格 4px 全透明安全边、无同心色带与青色断缝；`lut_ramp_64x4.png` 已刷新；12 份 `.plist` 全部统一预乘 `blendFuncSource=1 / blendFuncDestination=771` 且 `iron-steam` 为膨大上升蒸汽
- [x] `vfx-pool-runner.ts`（≤ 320L）已删除过关巨型 `softGlow` 煎蛋与压弹窗双 `sheen`/`rim`，落地外圈礼花+顶拱星芒+爽感 3 拍烫豆+放开放大态飞豆带宽+单色齐备星芒+收敛连击环
- [x] `vfx-event-coords.ts` 已在 `snap.waveProgress > 0` 期间豁免 `VFX_LC_CAMERA_FADE`；`overlays-finale.ts` 已在 GPU 激活时退让 2D `ironBandQuad` 褐色斜棍并轻量化助烫纸；`draw-combo-vfx.ts` 已升级跳分 22px + 深色投影
- [x] `vfx-lab-controller.ts` 已接入 3 极端豆色切换与 §8 3 套验收剧本

## 2. 预算、行数与自动化门禁（执行端实跑并贴真实退出码）
- [x] `vfx-classic` 整包 `≤ 52 KB`（实测：41852 B / 40.87 KB，Bayer 4×4 单次量化）、`vfx-sakura` 整包 `≤ 50 KB`（实测：44543 B / 43.50 KB，Bayer 4×4 `tile*9.0` / `colors=240` 单次量化）
- [x] `vfx-pool-runner.ts ≤ 320L`（实测：318 L / split=319 L）、新单测 `≤ 400L`（实测：320 L）
- [x] `pnpm run framework:sync && pnpm run framework:sync:check`（退出码 0）
- [x] `pnpm run check:es5spread`、`pnpm run check:tasks`、`pnpm run check:arch`（本单 0 新增违例；es5=0 / tasks=0 / arch=1 存量 26 项）
- [x] `pnpm run typecheck`（本单 0 报错；退出码 2 仅既有无关 `tests/table-mat-phase1-closeout.test.ts(36,10): error TS6133`）
- [x] 17 套定向 Vitest 全绿（含 T-Fix-01 补充的 `flow-combo-score-and-tray-fix.test.ts` 与 `flight-fx.test.ts`：17/17 passed，139/139 tests，退出码 0）

## 3. 真机与 VfxLab 人工目检 `[R]`（真机实拍 `191228`/`201923` 已验前 3 项，VfxLab 留待编辑器）
- [x] `[R]` 过关烫豆 3 拍实机录屏：无死白方框/褐色斜棍/白激光，暖金热浪推进 + 蓬松上升白蒸汽 + 揭纸金星闪耀完整呈现（不被回全景相机缩放误杀）（经 `1473`/`1474` 联合收口，`201923` 实拍通过）
- [x] `[R]` 过关结算弹窗实机录屏：无顶部橙红煎蛋、无激光劈文字，外圈彩带礼花与顶拱星芒清爽衬托木牌，点下一关/重玩/回厅瞬清零残影（`201923` 实拍通过）
- [x] `[R]` 日常对局实机录屏：放大态飞豆丝带饱满流畅无白灯珠、落点环温润不死白、连击环不套木牌文字、单色齐备清晰可感、`+分` 在深色豆上清晰可读（`201923` 实拍通过）
- [ ] `[R]` `VfxLab` 3 底色（暖纸/冷紫/樱花）× 3 极端豆色（纯黑/纯白/饱和红）× 3 剧本走查通过
