# Checklist — `beads-vfx-v11-core-remake`（`WXG-T-1467` · Wave 1）

> **人工项规则**：带 `[R]` 标记的条目只能由用户/QA 在微信开发者工具模拟器或真机目检后勾选，执行端禁止代勾。

## 1. 契约与工程红线 `[A]`
- [x] `[A]` `draw-combo-vfx.ts` 中 `BOARD_TO_BOARD` 改为 `arcSign = 1`（真正 `+Y` 上拱），与 GPU `upArcOnly = true` 同源，`flight-fx.test.ts` 已同步通过
- [x] `[A]` `vfx-events.ts`（`≤ 500L`）导出 `normalizeVfxBeadColorHex`（黑豆提亮 `L≥0.35` / 白豆压边 `L≤0.78`）、8 珠面 4 光学族 `resolveFlightMaterialProfile`、`flightRibbonWakeDelayMs`、`flightRibbonSpatialScale`、`flightRibbonAgeScale`、`flightRibbonAgeAlpha` 及带 `dustCount` + `isBoardToBoard` 的 20 颗零抢占 `resolveFlightBatchPlan`
- [x] `[A]` `vfx-theme-manifest.ts` 恢复 `VFX_PARTICLE_POOL_CAPS.trail = 2` 及 `flight-trail.maxParticlesT3 = 12 / 14`
- [x] `[A]` `vfx-pool-runner.ts` 行数严格 **`≤ 320 行`**，零 `Math.random()`、零裸 `wx.`/`tt.`、零 `.js` 导入后缀、零主题 ID 硬编码
- [x] `[A]` `vfx-pool-runner.ts` 落地：`outQuad` 丝带唤醒 + 时间维彗星渐细 + 主尾 `≤ 260ms` + Quad 空气余韵微尘（`α ≤ 0.22`, `320–390ms`）+ 随弧粒子宽限 `+240ms` + `BOARD_TO_BOARD` 60% 分级 + `impact`（环 `190ms` / 屑 `≤ 240ms`）+ `color-wave` 亮度钳位
- [x] `[A]` 零新增 `src/`/`scripts/` `.ts` 文件，零编辑 `.scene`/`.prefab`/`.meta`/`.plist`/`.effect`/PNG
- [x] `[A]` 白名单隔离：仅改动 `spec.md §4` 列出文件，未触碰/暂存/还原仓内无关脏文件（K-045 / K-243）

## 2. 自动化门禁 `[A]`（执行端实跑并贴真实退出码）
- [x] `[A]` `pnpm run framework:sync` & `pnpm run framework:sync:check` 通过（Exit 0）
- [x] `[A]` `pnpm run check:es5spread` 通过（Exit 0）
- [x] `[A]` `pnpm run check:tasks` 通过（Exit 0）
- [x] `[A]` `pnpm run check:arch` 本单白名单文件 0 新增违例（含 `vfx-events.ts ≤ 500L / 7500 tok`）
- [x] `[A]` `pnpm run typecheck` 本单白名单文件 0 报错（若仓内存在既有无关脏文件报错须如实披露）
- [x] `[A]` 9 套定向 Vitest 全绿（含新建 `vfx-v11-core-remake.test.ts ≤ 400L`、`vfx-flight-start-polish.test.ts`、`vfx-theme-manifest.test.ts`、`vfx-m3-full-cutover.test.ts`、`vfx-workshop-classic-lab.test.ts`、`vfx-m4-wiring-and-sakura-atlas.test.ts`、`vfx-gpu-foundation-static.test.ts`、`vfx-dual-themes-static.test.ts`、`flight-fx.test.ts`）

## 3. 真机 / 模拟器视觉目检 `[R]`（执行端保留未勾）
- [ ] `[R]` **托→盘与盘→盘弧线对齐**：两种路径均呈自然向上拱起，实体豆与丝带/头光核全程零错位、零抢跑，拖尾呈“头宽尾尖”自然彗星收窄
- [ ] `[R]` **分层余韵与 `impact` 节奏**：主丝带在落格后迅速收净（`≤ 260ms` 不遮邻格），极淡微尘轻飘 `320–400ms` 保留午后工坊/樱花空气感；落点环与碎屑干脆利落
- [ ] `[R]` **20 颗满批齐飞**：前端 3 颗清晰起势 → 中后段合流成河 → 末端齐收，全程零半空断闪、不过曝成白块
- [ ] `[R]` **极端豆色与多材质验证**：黑豆拖尾与单色齐备不脏黑、白豆在暖纸/樱花浅底上轮廓清晰；哑光/果冻/珍珠/青瓷 4 光学材质族光感各具辨识度
