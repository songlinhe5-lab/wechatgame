# Checklist: 《拼豆》提示与动效 v3 美术生图交接包

> 关联：`production/specs/beads-hint-v3-art-assets/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1427`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零改动 `src/**` / `tests/**`）；注：`cf0d567dd` 曾夹带 `cocos/settings/v2/packages/information.json`（已于 `T-Fix-01` 还原至 `d49916b54`）与 4 份 Wave 2 `.png.meta`（经核验 `textures/` 现 26/26 均为 `sprite-frame`、0 为 `texture`，属编辑器对 `WXG-T-1424` 四件的有效重导，保留不退回、但归属注明非本单产物）
- [x] `spec.md` 文首含「上下文读取预算声明」
- [x] 5 枚切图文件名、目录、像素与 9-slice inset 同 `spec.md §3.1` 完全一致
- [x] 未触碰 `spec.md §5` 列明的 Out of Scope 事项

## 2. 美术质量与红线（K-208 / K-231）
- [x] 5 张切图均为真 RGBA 透明底（无白底/棋盘格，`alpha<=6→0`, `alpha>=250→255`）
- [x] 5 张切图均无内嵌文字或数字
- [x] Lv1 暖木 / Lv2 古铜（绿铜铆钉）/ Lv3 耀金 / Lv4 熔金皇冠四档视觉色相、明度与剪影强区分，文字对比 ≥4.5:1
- [x] 猫爪通知泡猫爪浮雕位于外框角缘、文案区纯净、不含方向箭头，9-slice 拉伸不变形
- [x] 单张体积 ≤65 KiB，原始 `1536×864` 备份与 `generation-record.txt` 完整留档

## 3. 规格回写与文档门禁
- [x] `hint-feedback-art-spec.md`、`assets-spec.md`、`production/qa/asset-provenance.md` 已同步登记
- [x] 已按 `wxgame-art-review` 完成只读自审并目视确认对照板 PNG
- [x] `pnpm run ctx:build`、`pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 全绿

## 4. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1427` 完成状态与实测体积摘要
- [x] 已 `commit` + `push` 并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
