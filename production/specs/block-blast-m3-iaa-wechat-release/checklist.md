# Checklist: Block Blast M3（纯 IAA 商业化双态闭环、Banner 适配、构建收口与删 `platform/` 冗余）

> 关联：`production/specs/block-blast-m3-iaa-wechat-release/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1513`

## 1. 契约与白名单
- [ ] 全部新增、修改与删除文件严格落在 `spec.md §4` 白名单内（未触碰 `pnpm-lock.yaml`、其他游戏 `src/`）
- [ ] 零 L0 冻结契约改动：`packages/framework/src/contracts/**` 与 `contracts.lock.json` 未变更
- [ ] `games/block-blast/platform/AdAdapter.ts` 与 `StorageAdapter.ts`（及空目录）已删除，全仓零残余引用
- [ ] 零真实 AppID / adUnitId / 敏感密钥写入仓库
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未强开 `separateEngine`、无诱导分享文案）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑任何 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`games/block-blast/src/**` 无 `cc`/DOM/`wx`/`window`/`document`；`BlockBlastBootstrap.ts` 零裸 `wx.` 访问
- [ ] L4/L5：零 `Math.random()`；热路径 `update` / `buildRenderModel` 零不必要对象分配、零 `exportSave()`
- [ ] 安全区与防误触：收到真实 `Banner.onResize` 后 `bannerSafeGap >= 40px`；未收到时维持默认 100px

## 3. 测试覆盖与自动化门禁
- [ ] 新增 2 份聚焦单测（各 ≤ 400L）真实断言了 `spec.md §6` 全部 6 组场景（未削弱既有断言）
- [ ] `pnpm run check:contracts` 通过
- [ ] `./node_modules/.bin/tsc -p packages/framework/tsconfig.json --noEmit` 通过
- [ ] `./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit` 通过
- [ ] `./node_modules/.bin/tsc -p tsconfig.harness.json --noEmit` 通过
- [ ] `node tools/scripts/check-frozen-values.mjs --game=block-blast` 通过
- [ ] `node tools/scripts/check-architecture.mjs` 对 `games/block-blast/` 0 违规
- [ ] `pnpm run check:es5spread` 通过
- [ ] `pnpm --filter @wxgame/framework test` 全绿
- [ ] `pnpm --filter @wxgame/block-blast test` 全绿
- [ ] `pnpm run framework:sync` 后 `node tools/scripts/sync-framework-to-cocos.mjs --check` 通过
- [ ] `node tools/scripts/build-cocos.mjs --game=block-blast --no-build` 通过

## 4. `[R]` 人工真机与非沙箱发布构建验证（规避 K-260 / K-156）
- [ ] `[R]` 非沙箱执行 `pnpm --filter @wxgame/block-blast run build:cocos`（确认产物 mtime 为当日且日志完整）
- [ ] `[R]` 执行 `node tools/scripts/check-bundle-size.mjs games/block-blast/cocos/build/wechatgame`，确认主包 ≤ 2000 KB
- [ ] `[R]` iOS / 低端安卓真机冒烟：冷启动无 `adUnitId` 双免费降级无报错、灵动岛/小屏安卓无遮挡、杀后台续玩正常

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1513` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1513` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/block-blast/develop` 取证
