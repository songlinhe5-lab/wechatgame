# Tasks: 一期双主题 GPU 光效分包交付（vfx-classic + vfx-sakura）（M2-1/M2-2）

> 关联：`spec.md` ｜ `checklist.md` ｜ Task ID：`WXG-T-1457`

## 1. 确定性资产生成器
- [x] 编写 `tools/scripts/gen-vfx-theme-assets.mjs`（零 `Math.random()`，程序化绘制 2×2 `atlas_256.png` 与输出 `theme-manifest.json` + 6 份 `.plist`）

## 2. M2-1 `vfx-classic`（经典原木，≤ 35 KB）
- [x] 生成 `games/beads/cocos/assets/bundles/vfx-classic/atlas_256.png`、`theme-manifest.json` 与 6 份 `particles/*.plist`
- [x] 验证总包体 **26.34 KB**（26,968 B ≤ 35 KB）且 4 象限边缘无串色

## 3. M2-2 `vfx-sakura`（晴窗樱落，≤ 50 KB）
- [x] 生成 `games/beads/cocos/assets/bundles/vfx-sakura/atlas_256.png`、`theme-manifest.json` 与 6 份 `particles/*.plist`
- [x] 验证总包体 **28.58 KB**（29,271 B ≤ 50 KB）且双姿态樱瓣 + `ambient-rain` 曲线完整

## 4. 静态门禁测试
- [x] 新增 `games/beads/tests/vfx-dual-themes-static.test.ts` 并运行定向 `vitest` 全绿（5 文件 / 29 用例）
