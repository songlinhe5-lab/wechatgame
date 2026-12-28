# Tasks: 《千面拼豆》午后工坊 VfxLab 黄金样板升级 (`beads-vfx-workshop-classic-lab`)

- **Task ID**: `WXG-T-1460`
- **Spec**: `production/specs/beads-vfx-workshop-classic-lab/spec.md`
- **Checklist**: `production/specs/beads-vfx-workshop-classic-lab/checklist.md`

## 执行端启动指令（复制到执行端首条消息）

> 请先阅读 `my-skills/wxgame-handoff-exec/SKILL.md`，然后按顺序通读本任务契约三件套：
> 1. `production/specs/beads-vfx-workshop-classic-lab/spec.md`
> 2. `production/specs/beads-vfx-workshop-classic-lab/tasks.md`
> 3. `production/specs/beads-vfx-workshop-classic-lab/checklist.md`
>
> **严守 K-045 与工作树前置说明**：工作树中已有 5 个预乘 Shader、`noise_perlin_128.png`、`bake-vfx-atlas.py`、`vfx-theme-manifest.ts`、`vfx-theme-loader.ts` 已就位，**直接复用，严禁重写或回退**；严禁 `git add -A`，严禁修改 `.scene`/`.prefab`/`.meta` 或无关并发文件。按 Task 1 → Task 5 顺序逐项施工并回填自验命令结果。

---

## [x] Task 1（Step 1A）：AI 源图出图、离线烘焙与 `vfx-classic/theme-manifest.json` 更新
- **前置依赖**：无（复用已就位的 `tools/scripts/bake-vfx-atlas.py`）
- **目标文件**：
  - 新增：`games/beads/design/art/vfx-src/classic/{luminous_2x2.png, craft_2x2.png, cat_paw.png, preview_3bg.png}`
  - 新增：`games/beads/cocos/assets/bundles/vfx-classic/{atlas_classic_512x256.png, cat_paw_64.png}`
  - 修改：`games/beads/cocos/assets/bundles/vfx-classic/atlas_256.png`、`games/beads/cocos/assets/bundles/vfx-classic/theme-manifest.json`
- **核心动作**：
  - [x] 按 `2026-12-28-vfx-workshop-classic-upgrade-design.md §3.2` 的美术口径与 2×2 象限规范产出 `luminous_2x2.png`、`craft_2x2.png`、`cat_paw.png`。
  - [x] 执行离线烘焙与三底色预检（`bake-vfx-atlas.py`），生成 `atlas_classic_512x256.png`（22,634 B）、`atlas_256.png`（7,870 B，RGBA8888 兼容）、`cat_paw_64.png`（1,958 B ≤ 2.5 KB）与 `preview_3bg.png`。
  - [x] 核验包体与 `#F1E8D8` 对比度：`vfx-classic` 总包体 **43,361 B (42.34 KB)**（≤ 48 KB）；全 9 格 `ΔE` 均 ≥ 14（17.7–176.3）。
  - [x] 更新 `games/beads/cocos/assets/bundles/vfx-classic/theme-manifest.json`，补齐 `atlas8Path`、`catPawPath` 与浅底深金配色（`#D99438` / `#D98E34` / `#FFF6E2`）。
- **验收**：`preview_3bg.png` 视觉无黑边/白边溢色，`tests/vfx-dual-themes-static.test.ts` 2/2 通过。

---

## [x] Task 2（Step 1B-1）：升级 `vfx-pool-runner.ts`（8 格、固定尺寸极坐标环、24 槽丝带池与三拍演出）
- **前置依赖**：Task 1（注：实查工作树中 `vfx-theme-loader.ts` 尚未升级至 8 格/7 材质/A-B 切换，已同步作为前置配套补齐至 275L，详见 `checklist.md` 待规划端追认说明）
- **目标文件**：
  - 修改：`games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（317 行 ≤ 320 行上限）
  - 配套补齐：`games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`（275 行 ≤ 280 行上限）
- **核心动作**：
  - [x] 槽位类型升级为 `VfxAtlas8Slot | 'catPaw' | 'white'`，统一经 `loader.frameForSlot()` 获取贴图帧（保留 4 格回退）。
  - [x] 重构扩散环池为固定节点尺寸 + 极坐标 UV 驱动，支持 `ring` / `ringFrost` / `matLite`。
  - [x] 新增预分配 24 槽贝塞尔丝带拖尾池（`VFX_RIBBON_POOL_CAP = 24`），复用 `ribbonBrush` + `matParticle` 同图集合批。
  - [x] 粒子池补齐缓动阻尼、自转角速度、3D 翻滚投影，全程确定性 PRNG。
  - [x] 升级全 8 事件编排，落地珠面微联动、D2 选项 1 装裱高潮（零礼花）、D3 三花猫爪微光印记（Lv4 280ms / 通关 360ms）。
  - [x] 暴露 `setCatPawEasterEggEnabled`、`setBeadStyle` 与 HUD 计数方法（`getRibbonInUse` / `getRingInUse` / `countInUse`）。
- **验收**：单文件 317L、零 `Math.random(`、零热路径 `new`、相对导入无 `.js` 后缀。

---

## [x] Task 3（Step 1B-2）：升级 `powerup-gpu-fx.ts` 四道具三拍器物化与 `vfx-director.ts` 控制接口
- **前置依赖**：Task 2
- **目标文件**：
  - 修改：`games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`（293 行）
  - 修改：`games/beads/cocos/assets/scripts/vfx/vfx-director.ts`（248 行 ≤ 260 行上限）
- **核心动作**：
  - [x] `powerup-gpu-fx.ts` 对齐 `VfxSlotMatKind` 并接入 `RibbonPool`（`spawnRibbonArc`）。
  - [x] 4 件道具全部按三拍器物化重构（熨贴片热波+烤釉扫光+水彩蒸汽、抖豆筛竹金双波+樱木金箔 3D 翻滚、扫豆刷 3 束麦穗贝塞尔丝带+星芒、定格沙漏青瓷彗星+Worley 冰裂环+霜纹流光+冰晶悬停），彻底移除 `endScale > 2.0` 暴力拉伸。
  - [x] `vfx-director.ts` 新增 `setLegacyAdditiveMode` / `legacyAdditiveMode`、`setCatPawEasterEggEnabled` / `catPawEasterEggEnabled`、`setBeadStyle` / `beadStyle`，透传可选 `beadStyle` 且保持向后兼容。
- **验收**：4 件道具无暴力扩散环拉伸，全部走固定尺寸极坐标环 / `sheen` / `RibbonPool`。

---

## [x] Task 4（Step 1C）：升级 `vfx-lab-controller.ts` 为 VfxLab v2 黄金样板验收台
- **前置依赖**：Task 3
- **目标文件**：
  - 修改：`games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`（480 行）
- **核心动作**：
  - [x] 默认画布背景切为 `#F1E8D8` `(241, 232, 216)`，新增三底色循环切换（暖米棉纸 / 冷紫灰 / 深木工坊）。
  - [x] 新增 4 款珠面材质选择器（`facet-4` / `jelly` / `pearl` / `celadon-crackle`）与落豆样本珠挤压回弹 + `beadStyle` 特效联动。
  - [x] 新增「旧版 Additive ⇄ 新版午后工坊」一键 A/B 对照按钮与 `CatPaw: ON / OFF` 开关。
  - [x] 新增 3 套沉浸连播剧本（`SCRIPT_A_DAILY` / `SCRIPT_B_POWERUPS` / `SCRIPT_C_FINALE`），支持打断重启与倍速联动。
  - [x] 升级顶部 HUD 状态栏（底色、渲染模式、画质档、倍速、CatPaw、珠面材质、活跃粒子/丝带/环计数）。
- **验收**：保留快捷键与画质/倍速控制，竖屏 750×1334 下不遮挡中央演示区。

---

## [/] Task 5（Step 1D）：契约单测、自动化门禁与 `[R]` 编辑器实机验收
- **前置依赖**：Task 1–4
- **目标文件**：
  - 新增：`games/beads/tests/vfx-workshop-classic-lab.test.ts`（136 行 ≤ 400 行）
- **核心动作**：
  - [x] 编写 `games/beads/tests/vfx-workshop-classic-lab.test.ts` 覆盖 PNG 尺寸/包体预算、清单配色、4 份运行时脚本红线、丝带池、固定尺寸环与 VfxLab v2 验收台契约。
  - [x] 自动化门禁通过：8 套 GPU VFX 单测 **8/8 文件 45/45 用例全绿**、`tsc -p games/beads/tsconfig.json --noEmit` **0 报错**、`node tools/scripts/check-es5-spread.mjs` **OK (452 files)**。
  - [ ] **`[R]` 人工编辑器验收（Cocos Creator）**：待用户在 Cocos Creator 编辑器刷新签发 `atlas_classic_512x256.png.meta` / `cat_paw_64.png.meta` 并在 `VfxLab` 场景完成 `checklist.md §5` 视觉与稳帧签收。

---

## Task Dependencies

```text
Task 1 (Step 1A: AI 源图 + 烘焙 + manifest)
   └─▶ Task 2 (Step 1B-1: vfx-pool-runner.ts 8 格/极坐标环/24 槽丝带池/三拍)
          └─▶ Task 3 (Step 1B-2: powerup-gpu-fx.ts 四道具三拍 + vfx-director.ts 接口)
                 └─▶ Task 4 (Step 1C: vfx-lab-controller.ts VfxLab v2)
                        └─▶ Task 5 (Step 1D: 契约单测 + 全量门禁 + [R] 编辑器验收)
```

---

## Review Fix Queue

| ID | 来源 | 问题描述 | 涉及文件 | 状态 |
| --- | --- | --- | --- | --- |
| — | — | 暂无（待独立盲审阶段回填） | — | — |
