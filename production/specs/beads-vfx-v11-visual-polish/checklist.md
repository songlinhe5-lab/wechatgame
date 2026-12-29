# Checklist — `beads-vfx-v11-visual-polish`（`WXG-T-1468`）

> **人工项规则**：带 `[R]` 标记的条目只能由用户/QA 在微信开发者工具模拟器或真机目检后勾选，执行端禁止代勾。

## 1. 契约与工程红线 `[A]`
- [x] `[A]` `atlas_classic_512x256.png` 仅原地更新 `ribbonBrush` 格（其余 7 格未改），与 `atlas_sakura_512x256.png` 均满足 `512×256`、有效厚度 `[48%, 68%]`、四周 `4px` 全透明，双分包在 `52KB / 50KB` 预算内
- [x] `[A]` `vfx-classic/theme-manifest.json` 与 `DEFAULT_CLASSIC_MANIFEST` 将 `flight-trail.slot8` 切换至 `'sparkle'`（Sakura 仍保持 `'secondarySprite'`），`vfx-pool-runner.ts` 微尘按 manifest 数据驱动
- [x] `[A]` `vfx-pool-runner.ts` 行数严格 **`≤ 320 行`**，`bw0` 回调至 `Math.min(34, Math.max(24, cell * 0.66))`，`combo` 环收敛至 `Math.round(cell * 3.1)` / `260ms` / `peakAlpha=0.62`，`impact` `softGlow` 柔化至 `cell * 1.12` / `75ms` / `peakAlpha=0.54`
- [x] `[A]` `_activateQuad` 首帧写入 `255 * peakAlpha`（清除盲审 P2），`clearActiveSlots` 同步复位 `s.peakAlpha = 1` / `s.upArcOnly = false`（K-258）
- [x] `[A]` 零新增 `src/`/`scripts/` `.ts` 文件、零修改 `.meta`/`.plist`/`.effect`、零 `Math.random()`、零硬编码主题 ID
- [x] `[A]` 白名单隔离：仅改动 `spec.md §4` 列出文件，未触碰仓内无关脏文件（K-045 / K-243）

## 2. 自动化门禁 `[A]`（执行端实跑并贴真实退出码）
- [x] `[A]` `pnpm run framework:sync` & `pnpm run framework:sync:check` 通过（Exit 0）
- [x] `[A]` `pnpm run check:es5spread` & `pnpm run check:tasks` 通过（Exit 0）
- [x] `[A]` `pnpm run check:arch` 本单白名单文件 0 新增违例
- [x] `[A]` `pnpm run typecheck` 本单白名单文件 0 报错（如实披露无关脏文件存量红）
- [x] `[A]` 10 套定向 Vitest 全绿（含新建 `vfx-v11-visual-polish.test.ts ≤ 300L`）

## 3. 真机 / 模拟器视觉目检 `[R]`（执行端保留未勾）
- [ ] `[R]` **丝带宽度与体量**：经典与樱花双主题丝带均从“2–4px 细针线”升级为饱满柔和的宽彗星光带（~18–22px 有效视觉宽），且无接缝硬边或 UV 渗色
- [ ] `[R]` **飞豆星尘剪影**：经典主题蓝豆/深色豆底上不再出现“白色小卷钩/小问号”，改为精致四角暖金星芒；樱花主题仍保持清晰樱瓣飘散
- [ ] `[R]` **连击牌可读性**：触发 `×19` 等高连击时，连击大金环不再遮糊木牌数字，牌面数字全程清晰可读
- [ ] `[R]` **落座通透度**：单豆/多豆落格瞬间不再被实心白圆盖死，珠体颜色与切面高光通透自然
