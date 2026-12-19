# Checklist — WXG-T-1337 beads-menu-side-btn-wood（终态重校 2026-12-19）

## 0. 基线与归属
- [x] Base Commit = `1d6a18111`；`git diff 1d6a18111..HEAD --name-only` 全部落在追认后的 `spec.md §4` 白名单内（零差集）
- [x] 工作树并发脏件（`games/beads/package.json`、金样夹具 `wxg-t-298-ui-golden.json`）未被本单裹挟提交（K-045）
- [x] 钩子自动生成件声明：`25d31e27c` 随提交由 pre-commit `build-context-index.mjs --staged-blobs` 自动重建 `memory/INDEX.md` 与 `ctx/{BUDGET.md,hot-files.md,index.json}`（非业务手改）

## 1. 契约白名单（spec §4 · 含用户追认 T-Fix-01/02/03）
- [x] 新增文件仅：`ui_btn_side_wood_normal@2x.png`、`ui_btn_dialog_close@2x.png`、Cocos 投放 PNG×2 + 编辑器签发 `.meta`×2、`tests/menu-side-btn-bitmap.test.ts`、交接包 `tasks.md`/`checklist.md`（孤儿 `ui_btn_side_wood_pressed@2x.png` 已删）
- [x] 修改文件仅：`tuning/menu.ts` / `ui-widgets.ts` / `dialog-shell.ts` / `meta-menu.ts` / `dev/harness/main.ts` / 4 镜像件 / `beads-blit-carrier.ts` / 台账 2 件（+ 钩子生成件见 §0）
- [x] `drawButton` 与 `drawDialogClose` 签名向后兼容：缺图 / 缺省 `tex` 时命令流逐字节不变

## 2. L1–L5 红线
- [x] L1：无手工 `.scene/.prefab/.meta`；2 份 `.meta` 均由 Cocos Creator 3.8.8 CLI 导入签发（`896849619`）
- [x] L2/L3：`ui-widgets.ts` / `dialog-shell.ts` / `meta-menu.ts` 无 `cc`/DOM/`wx` 新依赖；玩法层不 import `'cc'`
- [x] L4：无 `Math.random()`
- [x] L5：渲染不改游戏状态；tex 键均来自 `MENU_TEXTURES`
- [x] 热路径零分配：四侧钮直传 `MENU_TEXTURES.btnSideWood` 字符串常量（已删除 `SIDE_WOOD_BTN_TEX` 对象），绘制帧零新建对象字面量

## 3. 自动化门禁
- [x] `pnpm --filter beads exec vitest run tests/menu-side-btn-bitmap.test.ts` 绿（S1/S2/S3/S5，5/5）
- [x] `pnpm --filter beads exec vitest run tests/ui-golden.test.ts` **11 态零漂移**（13/13）
- [x] `tests/dialog-btn-variant.test.ts`（20/20）/ `tests/meta-menu-wall.test.ts`（32/32）绿
- [x] `pnpm run framework:sync:check` 镜像一致；`pnpm run check:assets` 94/94（2046.0 KB，0 孤儿 / 0 断链 / 0 死登记）
- [x] `pnpm run check:cocos-mask` 37/37 字节相同；`pnpm run check:size` beads 主包 `3165.4 KB ≤ 4096 KB`
- [x] `pnpm run verify` 全绿（复核端与本轮收口复验，见终态提交回传）

## 4. 视觉与资产
- [x] 母版：`ui_btn_side_wood_normal@2x.png`（320×216 RGBA）、`ui_btn_dialog_close@2x.png`（108×108 RGBA），偶数边长、无白边、阴影不被裁切、无位移烘焙（K-131 无损）
- [x] 孤儿母版 `ui_btn_side_wood_pressed@2x.png` 已删除（T-Fix-05）
- [x] 投放件：pal-256 `8,339 B` + `3,393 B` = `11.5 KB ≤ 25 KB`；已落 `subpackages/textures`，主包增量 = 0（K-108 产物级取证）
- [x] harness 浏览器目检（2026-12-19 复核端实帧补证）：CDP 等位图解码后截 `.screenshots/wxg-t-1337/main-menu.png`（`?game=beads&meta=menu`，registry `btnSideWood` 320×216 已解码；三侧钮厚木切图 + 粗体投影字 + 雕刻圆木翻页钮）与 `dialog-close-wood.png`（`?game=beads&dialogPreview=tall-0&chrome=0`，`btnDialogClose` 108×108 已解码；弹窗右上厚木关闭叉）。⚠ `.screenshots/` 为 gitignored 本地取证目录（不入库），复现：`pnpm run harness` 后访问上述两 URL 等位图解码再截
- [ ] 真机扫码目检 `[R]`（物理机另单，需微信开发者工具上传密钥）

## 5. 收尾闭环
- [x] 分笔独立 commit，全部署 `WXG-T-1337`，钩子零绕过
- [x] `git push` 后以 `git ls-remote origin develop` + `git reflog show origin/develop` 取证（K-142）
- [x] 台账：`TASKS.md` 1337 行 ✅ + `TASKS-DETAIL.md` 终态改写对齐 HEAD
- [x] 返工队列 `T-Fix-01..06` 全清，回传复核端再审
