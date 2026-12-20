# Checklist: 独立 Figma 切图轨 · 2A「定格沙漏」图标与 3 期装扮参考板

> 关联：`production/specs/beads-hourglass-and-tray-figma-assets/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1354`

## 1. 铁律与白名单
- [x] 全部改动严格落在 `spec.md §4` 白名单内（零触碰 `src/**`、`cocos/assets/**`、`.meta`、`games/beads/package.json`、`detail-tips.ts.meta`）
- [x] 暖木手作材质合规（暖胡桃木+淡青瓷+暖金细沙，无冷冰蓝/科幻感/文字/外投影）
- [x] 已在 `provenance.json` 记录 Figma node-id、模型、尺寸与压缩体积

## 2. 质量与门禁
- [x] `final` 与 `cocos-ready` 均为真 RGBA（四角 `alpha === 0`、无白边/黑底，严防 `WXG-T-1299`）
- [x] `cocos-ready/ui_powerup_hourglass.png` 体积 `<= 25 KB`（实测 `15247 B` / `14.89 KB`）
- [x] 3 期 4 套配色参考板已留档 `proposals/v4-hourglass-icon-20261220/`（注明默认程序化 0 PNG）
- [x] `pnpm run check:assets` 零新增孤儿/断链/死登记
- [x] `pnpm run check:links`、`pnpm run check:tasks` 全绿

## 3. 收尾闭环
- [x] `TASKS.md` / `TASKS-DETAIL.md` 已回填 `WXG-T-1354`（注明供 `WXG-T-1356` 2A 期上架并由编辑器签发 `sprite-frame` `.meta`）
- [x] `pnpm run kb:sync -- --task=WXG-T-1354` 已执行（活跃 265 / 归档 0 / 新 0 / `nextId` 269）
- [x] 待随本批定向 `commit` + `push` 并完成 `git ls-remote` + `git reflog show origin/develop` 取证
