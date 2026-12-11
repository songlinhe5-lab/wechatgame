# Tasks: 对话框中间内容区重设计 · 包 1（菜单侧 6 弹窗内容样式升级）

> 关联 Spec：`production/specs/beads-dialog-content-menu/spec.md` ｜ Task ID：`WXG-T-1246`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-dialog-content-menu/`：
1. 完整阅读 `production/specs/beads-dialog-content-menu/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训（尤其 K-045/K-186/K-243/K-253/K-255）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与硬约束：只改中间内容区，严禁触碰木牌底板/标题/右上叉/底部按钮、`palette.ts`、任何 `.meta`（L1）及工作树预存脏件；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:assets`、`pnpm run check:es5spread`、`pnpm run framework:sync`、`pnpm run framework:sync:check`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 木面内容色 token 扩展 + 4 枚菜单装饰切图投放与宿主注册
  - [x] SubTask 1.1: 扩展 `WOOD_CONTROL_INK`、定义 `DIALOG_CONTENT_TEXTURES`（5 键含 `adIcon`）并增可选按钮前置图标槽
    - **目标文件**：`games/beads/src/config/wood-palette.ts`、`games/beads/src/config/tuning/dialog.ts`、`games/beads/src/view/dialog-template.ts`、`games/beads/src/view/dialog-shell.ts`、`games/beads/src/view/wood-controls.ts`
    - **具体改法**：① 在 `WOOD_CONTROL_INK` 追加 `spec.md §3.1` 所列 13 个木面内容色 token（不动 `view/palette.ts`）；② 在 `tuning/dialog.ts` 导出冻结表 `DIALOG_CONTENT_TEXTURES`（`memorialSeal` / `dailyPouch` / `staminaHeartEmpty` / `rankEmptyCat` / `adIcon` 5 键）；③ 仅增可选 `leadingIcon`/`leadingIconSize` 透传（缺省 `undefined` 时逐字节零变动）。
    - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/bead-render.test.ts tests/dialog-template.test.ts` ✅（bead-render 69 绿；dialog-template 2 红为 HEAD 存量红，stash 复证）
  - [x] SubTask 1.2: 投放 5 枚 Cocos pal-256 切图并在 harness / Cocos carrier 注册
    - **目标文件**：`games/beads/cocos/assets/textures/detail/ui_{memorial_seal,daily_pouch,stamina_heart_empty,rank_empty_cat,icon_ad}.png`、`dev/harness/main.ts`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
    - **具体改法**：从 `games/beads/design/art/proposals/dialog-content-20261211/cocos-ready/` 拷贝对应 5 枚 PNG（合计 69.0 KB，⛔ 不建 `.meta`）；在 `dev/harness/main.ts` 的 `MENU_FILE` 与 `beads-blit-carrier.ts` 的 `BITMAP_ASSETS` 登记该 5 键（路径见 `spec.md §3.2`）。
    - **验证命令**：`pnpm run typecheck` ✅（`check:assets` 在 Task 2–4 全部消费 5 键后统一验收 0 死登记）

- [x] Task 2: M08 拼豆展厅与 M09 完成纪念卡内容区升级
  - [x] SubTask 2.1: 升级 `M08` 展厅顶栏凹槽条 + 3×3 亚麻展陈槽与未藏凹槽
    - **目标文件**：`games/beads/src/config/tuning/gallery.ts`、`games/beads/src/view/gallery-view.ts`
    - **具体改法**：按 `spec.md §3.3-1` 重绘 `drawGalleryContentLeg`：顶栏加暗胡桃木凹槽条、章名改 `goldAccent` 高对比色、已藏格加暖亚麻展陈内衬 `linenBg/linenBorder`、未藏格用暗胡桃木凹槽；热区与 `layout.buttons` 保持 100% 同引用，全量过 `frameX/frameY/frameLen/frameFont`，零帧内分配。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts` ✅ 12/12
  - [x] SubTask 2.2: 升级 `M09` 纪念卡画框装裱 + 木质材质胶囊 + 火漆纪念章
    - **目标文件**：`games/beads/src/config/tuning/gallery.ts`、`games/beads/src/view/gallery-view.ts`
    - **具体改法**：按 `spec.md §3.3-2` 重绘 `drawCardContentLeg`：副标题改 `goldAccent`、珠面外包 `drawWoodContentFrame` + `linenBg` 画芯、4 材质胶囊切琥珀选中/胡桃未选木质档、档案卡三行统一高对比色并在右下角接入 `DIALOG_CONTENT_TEXTURES.memorialSeal`（`menuBitmapReady` 门控 + 程序化圆章降级腿）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/gallery.test.ts tests/poster-share.test.ts tests/zen-mode.test.ts` ✅ 42/42

- [x] Task 3: M10 每日挑战与 M06 体力不足内容区升级
  - [x] SubTask 3.1: 升级 `M10` 每日挑战日期难度条 + 展台装裱 + 豆袋里程碑 + 底部状态卡
    - **目标文件**：`games/beads/src/config/tuning/daily-challenge.ts`、`games/beads/src/view/daily-challenge-view.ts`
    - **具体改法**：按 `spec.md §3.3-3` 重绘 `drawDailyContentLeg`：顶条加暗胡桃木凹槽与高对比色、224² 珠面外包木框 + `linenBg` 亚麻底、7 日连胜第 3/7 天接入 `DIALOG_CONTENT_TEXTURES.dailyPouch`（`menuBitmapReady` 门控 + 程序化降级）、状态与加赠提示收进底部暗胡桃木卡内，总高严守 `≤ 694`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/daily-challenge.test.ts` ✅ 27/27
  - [x] SubTask 3.2: 升级 `M06` 体力不足左右英雄布局 + 空心拼豆徽章（并核验 M05a 零溢）
    - **目标文件**：`games/beads/src/view/skins-content.ts`
    - **具体改法**：按 `spec.md §3.3-4` 重绘 `drawStaminaContentLeg`：上半区左绘 `DIALOG_CONTENT_TEXTURES.staminaHeartEmpty`（`menuBitmapReady` 门控 + 程序化空心徽章降级）、右绘高对比珊瑚红大号心数与消耗说明；中置 `walnutDivider` 分隔线；下半区为暖金/奶油广告恢复与倒计时说明；为 M06「领 N 体力」与 M05a「试用1局」接入可选 `leadingIcon: DIALOG_CONTENT_TEXTURES.adIcon`（`30px`/`24px`，缺图腿回退原文字），核验 `drawSkinConfirmContentLeg` 在 `292` 高下零溢出。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/arc-stamina-refill.test.ts tests/skin-system.test.ts` ✅ 25 绿 + 1 skip（既有设备档跳过项）

- [x] Task 4: M11a/b 好友榜内容区木质化升级（撤白纸板 + 三花猫空态插画）
  - [x] SubTask 4.1: 升级好友榜木质双 Tab、暗木规则条与三花猫暖木空态卡
    - **目标文件**：`games/beads/src/config/tuning/rank-panel.ts`、`games/beads/src/view/rank-view.ts`
    - **具体改法**：按 `spec.md §3.3-5` 重绘 `drawRankContentLeg`：① 双 Tab 替换 `pal.panel` 白纸为暖琥珀激活/暗胡桃未选木质 Tab（命中热区直读 `layout.buttons` 不变）；② 规则三行加暗胡桃木凹槽衬底；③ 非 `ready` 且非画布宿主空态卡改 `drawWoodContentFrame` + 居中 `DIALOG_CONTENT_TEXTURES.rankEmptyCat`（`menuBitmapReady` 门控 + 程序化占位徽标）+ 高对比奶油文案；画布宿主 `RANK_OPEN_DATA_TEXTURE` 坐标零改动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/rank-panel.test.ts tests/dialog-center.test.ts` ✅ 31/31

- [x] Task 5: 定向回归测试、§12 登记、镜像同步与全量门禁验收
  - [x] SubTask 5.1: 新增 `dialog-content-menu.test.ts` 覆盖双腿渲染、K-186 缩放与无白板回归
    - **目标文件**：`games/beads/tests/dialog-content-menu.test.ts`（及必要时同步 `spec.md §4` 既有测试）
    - **具体改法**：覆盖 `spec.md §6` Scenario 1–3（5 键纹理一致性、4 枚装饰图 `menuBitmapReady` 真/假双腿、M11a/b 零 `pal.panel` 填充、`progress=0.5` 缩放换算不越界、外壳冻结零改动）；执行中修正一处 K-186 双重换算（`rank-view` 规则条横向改直用已换算 `content` 盒）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-content-menu.test.ts tests/dialog-template-menu.test.ts tests/ui-golden.test.ts` ✅ 58/58（金样 13/13 零漂移）
  - [x] SubTask 5.2: 登记 `ui-architecture-beads.md §12`、`framework:sync` 与全量门禁
    - **目标文件**：`docs/architecture/ui-architecture-beads.md`、`games/beads/cocos/assets/scripts/game/**`
    - **具体改法**：在 `ui-architecture-beads.md §12` 追加 `WXG-T-1246` 视觉变更登记（明确 11 态金样零漂移）；运行 `pnpm run framework:sync` 及全部门禁脚本并回填 `checklist.md`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:assets && pnpm run check:es5spread && pnpm run framework:sync:check && pnpm run verify` ✅（verify PASS 25 / FAIL 1 = `test` 聚合 8 红全部为 HEAD 存量红，stash 复证同名单；白名单外按 K-243 只报不修）

## Task Dependencies

- Task 2, Task 3, Task 4 depend on Task 1
- Task 5 depends on Task 2, Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

（当前为空）
