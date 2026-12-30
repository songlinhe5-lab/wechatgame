# Acceptance Checklist: beads-table-mat-phase1-abc-comparison (`WXG-T-1465` 规划稿)

## §1 设计与资产门禁
- [ ] 3 份无框轻盈对比稿已落档于 `games/beads/design/art/proposals/table-mat-20261228/p1-light-*.jpg`，且 `2026-12-27-table-mat-upgrade-design.md` 已更新至 v1.2。
- [ ] 9 套无缝底纹 + 对角透明角饰 PNG 全部登记在 `production/qa/asset-provenance.md`，且所有 `.meta` 均由 Cocos Creator 编辑器自动签发（零手写 `.meta`）。
- [ ] 9 套比选切图合入后，微信小游戏主包体积仍严格 `< 4096 KB`。

## §2 工程与功能不变量
- [ ] `BlitCommand.back?: boolean` 缺省态与旧版逐字节一致；`back: true` 贴图在 Harness 与 Cocos 双端均严格压在拼豆盘面与托盘之下。
- [ ] `warm-paper` 在任意 `matVariant` 下零新增纹理/边框/角饰，`ui-golden` 零漂移。
- [ ] 设置弹窗新增「台面垫款式（方案 A / B / C）」位于 `cycle-cat-style` 之后，初始 `scroll = 0` 金样零漂移，点击按 `a → b → c → a` 循环且单次写档恰 1 次。
- [ ] 3 款付费垫取消第二层矢量框架线，仅保留第一层纹理通铺 + 第二层边角贴花；无图测试环境安全降级零报错。
- [ ] **多屏尺寸适配验证**：单测与 Harness 覆盖 `16:9`（750×1334）、全面长屏 `19.5:9`（750×1624）与宽屏/平板 `4:3`（960×1334），确认无缝底纹铺满真实视口零白边、对角贴花锚定真实外角且零侵入中心 `PUZZLE_BAND` / `TRAY_BAND`。

## §3 自动化门禁（执行完成时回填证据）
- [ ] `pnpm run framework:sync:check`
- [ ] `pnpm run typecheck`
- [ ] `pnpm run check:es5spread`
- [ ] `pnpm --filter @wxgame/beads test -- tests/table-mat-abc-variants.test.ts tests/table-mats.test.ts tests/skin-system.test.ts`
- [ ] `pnpm run check:tasks` & `pnpm run check:links`

## §4 真机目检 `[R]`（不可自动化，需真机实测勾选）
- [ ] `[R]` 微信开发者工具 / 真机进入设置弹窗，验证「台面垫款式」A/B/C 切换流畅、重启读档保留当前档位。
- [ ] `[R]` 分别在 `16:9` 标准屏、`19.5:9` 全面长屏、`4:3` 宽屏/平板下切换 `冷紫灰` / `浅樱亚麻` / `青瓷素布` 的 A/B/C 共 9 套效果，确认无接缝、边角贴花不压盘面/HUD、16 色拼豆辨识度与 HUD 改色和谐。
- [ ] `[R]` 拍板每款最终线上方案，触发 Stage 4.2 裁剪落选贴图与临时切换开关。
