# Checklist: 《千面拼豆》午后工坊 VfxLab 黄金样板升级 (`beads-vfx-workshop-classic-lab`)

- **Task ID**: `WXG-T-1460`
- **Review Mode**: 零信任独立盲审 + `[R]` Cocos Creator 实机视觉门禁

---

## 1. 规格范围与白名单防越界审查（含 K-045）
- [x] 核心业务变更严格落在 `spec.md §4` 范围内，未修改 M3 目录（`beads-vfx-gpu-m3-full-cutover`）或无关主玩法脚本。
  - **待规划端追认（白名单配套披露）**：开工实查工作树时，5 个预乘 `.effect`、`noise_perlin_128.png`、`bake-vfx-atlas.py`、`vfx-theme-manifest.ts` 已就位并原样复用，但 `games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts` 仍为旧版（缺少 `vfx-glaze-sheen` 7 材质构建、8 格图集加载、`catPaw` 加载、`frameForSlot`/`selectMaterial`/`setLegacyAdditiveMode`）。按执行 SOP 未自行改写 `spec.md`，已作为必要前置配套升级 `vfx-theme-loader.ts`（275 行 ≤ 280 行上限）并在本项显式披露。
- [x] 工作树中前置已就位的 5 个预乘 Shader、`noise_perlin_128.png`、`bake-vfx-atlas.py`、`vfx-theme-manifest.ts` 均原样复用，未被重写或回退。
- [x] 提交暂存严格按文件显式 `git add`，未执行 `git add -A` / `git add .`（严守 K-045）。
- [x] `production/TASKS.md` 与 `TASKS-DETAIL.md` 已完成 `WXG-T-1460` 登册与状态同步。

## 2. 核心架构、红线与零分配审查（L1–L5）
- [x] **L1**：未手工创建或篡改任何 `.scene`、`.prefab`、`.meta` 文件；新贴图 `.meta` 留待 Cocos Creator 编辑器自动签发。
- [x] **L2 / L3**：`games/beads/src/` 中未新增任何改动；`games/beads/cocos/assets/scripts/vfx/` 下所有相对 `import` 均无 `.js` 后缀。
- [x] **L4**：`vfx-pool-runner.ts`、`powerup-gpu-fx.ts`、`vfx-director.ts`、`vfx-lab-controller.ts`、`vfx-theme-loader.ts` 中零 `Math.random()` 调用，统一使用确定性 PRNG。
- [x] **零热路径分配**：`update(dt)` / `tick(dtMs)` 及高频 `spawn` / 丝带发射路径复用成员变量（`_tmpColor` / `_tmpStart` / `_tmpEnd` / `_flowVec`），无热路径 `new Vec3` / `new Color` 分配。
- [x] **固定尺寸极坐标环**：`vfx-pool-runner.ts` 与 `powerup-gpu-fx.ts` 已彻底移除 `setScale(1.4 → 9.6)` 类暴力拉伸扩散环逻辑，改由固定尺寸节点 + Shader `u_progress` 驱动。

## 3. 资源包体、烘焙质量与 D1–D3 决策落地
- [x] **D1（8 格合图与预算）**：
  - `atlas_classic_512x256.png` 为 `512×256` 有效 PNG（`22,634 B`），`atlas_256.png` 为 `256×256` RGBA8888 兼容 PNG（`7,870 B`）；
  - `cat_paw_64.png` 为 `64×64` 且体积 `1,958 B`（`≤ 2,560 B`）；
  - `games/beads/cocos/assets/bundles/vfx-classic/` 运行资源总包体 **`43,361 B`（`42.34 KB`）**（`≤ 48 KB`，硬顶 `< 60 KB`）。
- [x] **浅底对比度预检**：`bake-vfx-atlas.py` 生成的 `preview_3bg.png` 经视觉检查在 `#F1E8D8` 暖米棉纸底上无白边/黑边溢色，全部 9 格 `ΔE ≥ 14`（`softGlow 83.9`, `primarySprite 123.9`, `secondarySprite 176.3`, `sparkle 64.3`, `steamPuff 17.7`, `ribbonBrush 75.6`, `frostCrystal 82.1`, `foilRibbon 155.2`, `catPaw 144.9`）。
- [x] **D2（通关高潮 = 选项 1 装裱仪式）**：`victory-finale` 呈现暖黄射灯光锥 + `vfx-glaze-sheen` 釉面扫光 + 双侧 3D 翻滚 `foilRibbon`/`primarySprite` + 丁达尔浮尘，**零礼花特效**。
- [x] **D3（三花店猫微彩蛋）**：Lv4 Fever 爆发（280ms）与 `victory-finale`（360ms）挂载暖橘 `catPaw` 微光印记；关闭开关或启用 `reduceMotion` 时跳过。

## 4. 契约、性能降级与自动化测试审查
- [x] **24 槽贝塞尔丝带池**：`VFX_RIBBON_POOL_CAP = 24` 预分配、复用 `ribbonBrush` 与 `matParticle` 同图集合批，供扫豆刷 3 束麦穗弧扫、沙漏青瓷彗星与落豆飞线复用。
- [x] **四道具三拍完整**：熨贴片（热压+扫光+水彩蒸汽）、抖豆筛（双波竹金环+樱木金箔翻滚）、扫豆刷（3 束麦穗丝带+星芒）、定格沙漏（青瓷彗星+Worley 冰裂环+霜纹流光+冰晶悬停）全部按三拍落地。
- [x] **画质降级与兼容**：T3 → T2 → T1（自动回落 `vfx-ring-lite`）→ T0 与 `reduceMotion` 切换完整；4 格主题清单回退加载无贴图缺失。
- [x] **自动化门禁全绿（本任务范围）**：
  - `games/beads/tests/vfx-workshop-classic-lab.test.ts`（136 行 `≤ 400` 行）4/4 通过；
  - 全部 9 套 GPU VFX 单测（`vfx-workshop-classic-lab`、`vfx-dual-themes-static`、`vfx-theme-manifest`、`vfx-gpu-foundation-static`、`vfx-quality-governor`、`vfx-m3-full-cutover`、`powerup-gpu-vfx-events`、`powerup-v2-aiming-and-smart-vfx`、`vfx-theme-phase1-effects`）**9/9 文件 58/58 用例全绿**（`vfx-director` 248L / `vfx-theme-loader` 275L / `vfx-pool-runner` 305L 全在红线内）；
  - `npx tsc -p games/beads/tsconfig.json --noEmit` **0 报错**；
  - `node tools/scripts/check-es5-spread.mjs` **OK（452 files）**；
  - 注：工作树中其他并发任务导致的 `tests/vfx-theme-and-tray-skins.test.ts`（5 项失败）及 `check-architecture.mjs` 中 `games/beads/src/` 的既有越线与本任务无关，按 K-045 未触碰。

## 5. `[R]` Cocos Creator 编辑器与 VfxLab 实机视觉门禁
- [x] `[R]` **`.meta` 签发核查**：Cocos Creator 3.8.8 已自动签发 `atlas_classic_512x256.png.meta`（2,926 B）与 `cat_paw_64.png.meta`（2,852 B）。
- [ ] `[R]` **浅底显色门**：VfxLab 启动默认即为 `#F1E8D8` 暖米棉纸底；触发 4 件道具与落豆连击，金箔、樱木花瓣、水彩热汽与青瓷冰晶清晰立体，无惨白糊片。
- [ ] `[R]` **0.25x 慢放质感门**：切至 `0.25x` 慢放，核验扩散环边缘平滑溶解无锯齿拉伸、丝带弧扫连贯、金箔/礼带 3D 翻滚自然、陶瓷扫光柔和不过曝。
- [ ] `[R]` **A/B 优劣对照门**：同屏点击「旧版 Additive ⇄ 新版午后工坊」，确认新版在 `#F1E8D8` 浅底上的显色层次、器物质感显著优于旧版。
- [ ] `[R]` **高频稳帧门**：以约 12 次/秒高频连点触发落豆与连击，观察 Profiler 确认 VFX 新增 DrawCall `≤ 3`、帧率平稳无 GC 尖刺。
- [ ] `[R]` **三剧本 + 珠面联动 + 彩蛋门**：依次跑通 `剧本 A · 手作日常`、`剧本 B · 四器连展`、`剧本 C · 装裱高潮`，切换 4 款珠面材质（`facet-4`/`jelly`/`pearl`/`celadon-crackle`）与 `CatPaw ON/OFF`，确认全部符合预期。
