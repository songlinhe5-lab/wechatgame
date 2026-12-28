# Checklist: 一期双主题 GPU 光效分包交付（vfx-classic + vfx-sakura）（M2-1/M2-2）

> 关联：`spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1457`

## 1. 契约与白名单
- [x] 全部新增/修改文件严格落在 `spec.md §4` 白名单内，**零改动任何 `.ts` 运行时逻辑代码**
- [x] L1：未手工编辑任何 `.scene` / `.prefab` / `.meta`
- [x] `gen-vfx-theme-assets.mjs` 零 `Math.random()`，重复运行输出字节确定一致

## 2. 资产与包体红线
- [x] `vfx-classic` 总包体 **26.34 KB**（≤ 35 KB）；`vfx-sakura` 总包体 **28.58 KB**（≤ 50 KB，均远低于 60 KB 硬上限）
- [x] 两张 `atlas_256.png` 均为合法 256×256 RGBA8888 PNG，严格对齐 Q0–Q3 象限
- [x] 12 份 `.plist` 均为合法 XML 且不包含 base64 `textureImageData`
- [x] 两份 `theme-manifest.json` 均通过 `validateVfxThemeManifest` 校验

## 3. 自动化门禁
- [x] `vfx-dual-themes-static.test.ts` 全绿（5 套件 / 29 用例全绿）
- [x] `pnpm run typecheck` 通过

## 4. Cocos Creator 编辑器手工装配与视觉验收（`[R]` 人工门）
- [x] `[R]` 打开 Cocos Creator 3.8.8 刷新资源库，自动签发 `vfx-classic` 与 `vfx-sakura` 全部资产 `.meta`
- [x] `[R]` 分别选中 `assets/bundles/vfx-classic` 与 `assets/bundles/vfx-sakura` 勾选 **Is Bundle**（Bundle Name 与目录名一致，配置为小游戏分包）
- [x] `[R]` 运行 `VfxLab.scene`：0.25x 慢放审视两套主题 8 类事件与通关高潮，确认「第一眼可区分」、T3–T0 退化自然、12 次/秒雪崩压测 DrawCall ≤ 3（用户已确认按本版落地，后续资产层可持续优化打磨）
