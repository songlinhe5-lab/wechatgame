# Checklist: Block Blast M3（纯 IAA 商业化双态闭环、Banner 适配、构建收口与删 `platform/` 冗余）

> 关联：`production/specs/block-blast-m3-iaa-wechat-release/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1513`

## 1. 契约与白名单
- [x] 全部新增、修改与删除文件严格落在 `spec.md §4` 白名单内（未触碰 `pnpm-lock.yaml`、其他游戏 `src/`）
- [x] 零 L0 冻结契约改动：`packages/framework/src/contracts/**` 与 `contracts.lock.json` 未变更
- [x] `games/block-blast/platform/AdAdapter.ts` 与 `StorageAdapter.ts`（及空目录）已删除，全仓零残余引用
- [x] 零真实 AppID / adUnitId / 敏感密钥写入仓库
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未强开 `separateEngine`、无诱导分享文案）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑任何 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/block-blast/src/**` 无 `cc`/DOM/`wx`/`window`/`document`；`BlockBlastBootstrap.ts` 零裸 `wx.` 访问
- [x] L4/L5：零 `Math.random()`；热路径 `update` / `buildRenderModel` 零不必要对象分配、零 `exportSave()`
- [x] 安全区与防误触：收到真实 `Banner.onResize` 后 `bannerSafeGap >= 40px`；未收到时维持默认 100px

## 3. 测试覆盖与自动化门禁
- [x] 新增 2 份聚焦单测（各 ≤ 400L）真实断言了 `spec.md §6` 全部 6 组场景（未削弱既有断言）
- [ ] `pnpm run check:contracts` 通过
- [x] `./node_modules/.bin/tsc -p packages/framework/tsconfig.json --noEmit` 通过
- [x] `./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit` 通过
- [x] `./node_modules/.bin/tsc -p tsconfig.harness.json --noEmit` 通过
- [x] `node tools/scripts/check-frozen-values.mjs --game=block-blast` 通过
- [x] `node tools/scripts/check-architecture.mjs` 对 `games/block-blast/` 0 违规
- [x] `pnpm run check:es5spread` 通过
- [x] `pnpm --filter @wxgame/framework test` 全绿
- [x] `pnpm --filter @wxgame/block-blast test` 全绿
- [x] `pnpm run framework:sync` 后 `node tools/scripts/sync-framework-to-cocos.mjs --check` 通过
- [x] `node tools/scripts/build-cocos.mjs --game=block-blast --no-build` 通过

## 4. `[R]` 人工真机与非沙箱发布构建验证（规避 K-260 / K-156）
- [ ] `[R]` 非沙箱执行 `pnpm --filter @wxgame/block-blast run build:cocos`（确认产物 mtime 为当日且日志完整）
- [ ] `[R]` 执行 `node tools/scripts/check-bundle-size.mjs games/block-blast/cocos/build/wechatgame`，确认主包 ≤ 2000 KB
- [ ] `[R]` iOS / 低端安卓真机冒烟：冷启动无 `adUnitId` 双免费降级无报错、灵动岛/小屏安卓无遮挡、杀后台续玩正常

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1513` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1513` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/block-blast/develop` 取证

## 8. 执行端偏差与阻塞登记（待规划端追认）

- **[阻塞·基线既有] `pnpm run check:contracts` 在 Base Commit 前的既有提交上已 FAIL**：报
  `[L0-contract-freeze] 已冻结契约被修改 "render.ts"（sha256 23d23e278b0f != 锁 aeef5c95f1a8）`。
  溯源：`0827d8d26`（`feat(beads): 收口台面垫 V2.1...`）给 `packages/framework/src/contracts/render.ts`
  增加 `BlitOptions.back` / `BlitCommand.back` 后未同步更新 `packages/framework/contracts.lock.json`；
  本次 M3 工作树对 `packages/framework/src/contracts/**` 与 `contracts.lock.json` 均为 0 改动
  （`git diff HEAD -- packages/framework/src/contracts packages/framework/contracts.lock.json` 为空）。
  两文件均在 `spec.md §4` Hard Denylist，执行端未擅自改动；需规划端在独立变更中重新冻结或裁决。
  对应 `checklist §3` 第 2 项保持未勾选。
- **[既有观察] `node tools/scripts/check-architecture.mjs` 全仓 5 处 FAIL 均位于 `games/beads/`**
  （1 处 `BeadsBootstrap.ts` L2-channel-leak + 4 处 R-7 体量棘轮，均为既有问题，未触碰）；
  对 `games/block-blast/` 及本次修改文件 0 违规。
- **[实现偏差·接口受限] `BlockBlastBootstrap.createGame()` 读取平台以创建 Banner**：`packages/framework/src/adapters/cocos/bindings.ts` 仅暴露
  `getHostEnv(): EngineHostEnv`（不含平台实例），`_platform` 为 TS `private` 且 `bindings.ts` / `host-env.ts`
  不在本次白名单。实现为：先调 `this.getHostEnv()` 完成平台初始化与缓存，再以最小结构视图读取
  `(this as unknown as { _platform?: { createBannerAdPort?(id?: string): BannerAdPort } })._platform`
  调 `createBannerAdPort(resolveBlockBlastBannerUnitId(raw))`（运行时为 `WeappPlatform`/`MiniGamePlatform` 子类），
  零裸 `wx.` 访问、未触碰框架适配层；若规划端后续开放受保护平台访问器，可移除该类型断言。
- **[API 口径] 代码中广告能力位于 `services.capabilities.ads`**（`GameServices.capabilities.ads`，非 GDD 文字中的 `capabilities.ad`），
  M3 实现按真实 L0 契约 `CapabilityPorts.ads` 接入。
- **门禁实测**：framework `830/830` 通过；block-blast `70/70` 通过（新增 `m3-iaa-banner-share` 10 项）；
  `check-secrets` OK（22 处既有 WARN 均在旧文档）；`check-architecture` 对 block-blast 0 违规。
