# Checklist — `WXG-T-1474`（`beads-vfx-v11-wave3c-colorwave-and-finale-polish`）

## 1. 契约与白名单自检
- [x] 所有改动严格落在 `spec.md §4` 白名单内，零新增 `src/`/`scripts/` `.ts` 文件，零手改 `.meta`/`.scene`/`.prefab`
- [x] 保留工作树内 `WXG-T-1470`/`1471`/`1473` 改动与 14 份 Cocos 自动刷新 `.meta`，未触碰仓内并发脏文件（K-045 / K-243）
- [x] `vfx-event-coords.ts` 已为 `color-wave` 实现零分配真实色块重心计算（注：`SnapshotCell` 实测字段为 `colorIdx`）；`vfx-pool-runner.ts` 已删除 `460×460` 孤立大圆环，保留柔和斜扫（`0.45α`）+ 6 枚星芒
- [x] `vfx-pool-runner.ts` `victory-finale` 粒子发射器已抬至顶拱 `(0, designH * 0.36)`（涵盖 `celebration-burst`），侧翼 Quad 内射程收窄为 `70+95` 不侵文字区（注：保留行内注释 `/* ambient-rain & celebration-burst */` 以守既有 `vfx-theme-manifest.test.ts:127`）
- [x] `view-model.ts` `drawBanners` 在 `gpuVfxActive && (waveProgress > 0 || subBanner !== '')` 时画暖胡桃木金边浮标（零 `snap.phase`、默认 `false` 逐字节兼容）
- [x] 双主题 `iron-steam.plist` 升级为 `56→132px / 0.52α / gravityy=120 / 预乘 1/771`；`vfx-pool-runner.ts` 升级蒸汽 `150×150 / 960ms / 0.56α`、Stage 3 香槟金 `0.45α` + 8 星 `56×56 / 560ms`、`impact` 珠色混环 `0.72α`；`vfx-ring-dissolve.effect` 压低内丝纯白权 `0.28 / 0.30`

## 2. 行数与自动化门禁（执行端实跑并贴真实退出码）
- [x] `vfx-pool-runner.ts = 318L (≤ 320L)`、新单测 `vfx-v11-wave3c-colorwave-and-finale-polish.test.ts = 209L (≤ 300L)`
- [x] `pnpm run framework:sync && pnpm run framework:sync:check`（退出码 `0`；beads 写入 2/1 后与源码一致）
- [x] `pnpm run check:es5spread`（`0`）、`pnpm run check:tasks`（`0`）、`pnpm run check:links`（`0`）、`pnpm run check:arch`（`1`，25 条均为既有基线违例，本单白名单 0 新增违例）
- [x] `pnpm run typecheck`（`2`，本单 0 报错；仅既有 `tests/table-mat-phase1-closeout.test.ts(36,10)` 与 `tests/table-mat-phase1-upgrade.test.ts(74,10)` TS6133 `'parseAlpha'`）
- [x] 全部 22 套定向 + 回归 Vitest 全绿（`22 passed (22)`，`181 passed (181)`，退出码 `0`）

## 3. 真机实拍人工目检 `[R]`（真机录屏 `SVID_20261229_201923_1.mp4` 已核验）
- [x] `[R]` 单色正位（`color-wave`）：屏幕中央不再凭空出现孤立大光圈，色块自身脉冲 + 重心处 6 枚珠色星芒与柔和釉光自然贴合（`201923` 实拍已验）
- [x] `[R]` 烫豆 3 拍：最后一豆落定至起波零中屏灰条闪跳，顶部暖胡桃木「过关！」胶囊连贯自然；蒸汽呈柔和升腾云团无“白灯珠”、第 3 拍香槟金不过曝且 8 枚暖金星芒清晰可见（`201923` 实拍已验，3 项 P2 由 `WXG-T-1475` 续精修）
- [x] `[R]` 过关结算弹窗：礼花从顶拱与木牌两侧外圈环抱飘落，绝不横穿遮挡 `+35 豆` 等文字区（`201923` 实拍已验）
- [x] `[R]` 日常落点 `impact`：深红/深棕豆面上的波纹环自然融入珠色，无刺眼白圈感（`201923` 实拍已验）
