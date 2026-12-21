# Checklist: Wave 2-B1 · v4.6 对局侧 E4–E6 寻珠三拍、局内 6 引导泡与道具栏显隐

> 关联：`production/specs/beads-v4-play-locate-and-guide-ui/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1359`

## 1. 白名单与工程铁律
- [ ] 全部改动严格落在 `spec.md §3` 白名单内（零触碰 `beads-shell.ts`、`meta-*.ts`、`gallery-view.ts`、`signin-content.ts`、`clear-panel.ts`、`palette.ts`、`systems-index.md` 与金样/封箱夹具）
- [ ] 未暂存或修改并发未提交文件（`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`）
- [ ] L1–L5 合规：零 `.scene/.prefab/.meta`、零 `import 'cc'`、零 `Math.random()` / `Date.now()`、热路径零分配（`locate-vfx.ts` 飞萤与徽章复用预分配缓冲）

## 2. 契约与视觉核对
- [ ] 仅 `source === 1`（主动寻珠）走 `1500ms` 并发时间轴（飞萤 `0→280ms` / 抠窗+收拢 `120→780ms` / 驻留 `780→1500ms`）；`LOCATE_PULSE_MS = 700` 与 `LOCATE_HOLD_MS = 1200` 未改
- [ ] 抠窗暗罩仅 4 矩形 `1.35×`（`α <= 0.15`），紧跟相机实算 `lx/ly`，点击/拖动/缩放即刻清除且零吞输入
- [ ] 多点残局（`idleHintCount > 1`）走 `back:true` 柔和亮晕，绝无全盘暗罩
- [ ] 屏外方向徽章为暖纸白圆 + 可可投影 + 珠色圆点 + 外缘指针，`ghostSymbol` 开启时叠色盲微型符号
- [ ] `powerupBarVisible === false` 时视图零 `powerupBadge` 容器且 `HudRouter` 零命中；默认 `true`
- [ ] `setInRunGuidesEnabled` 默认 `false`；开启后 6 类引导按 `InRunGuideGate` 互斥触发且点击即消
- [ ] 1 阶残局四角微发光角标、开局 `1500ms` 轻飘小标、暂停底缘 `rank > 0` 单行能力明细、D1 `reduceMotion` 退化均已单测覆盖

## 3. 门禁与收尾
- [ ] 定向测试（`e4-e6-locate-and-guide-ui` / `v4-urgent-hint-vfx-ui` / `flow-modifiers` / `apprentice-track` / `progressive-unlock` / `ui-golden` 15/15 / `bead-style-seal` 12/12）全绿零漂移
- [ ] `framework:sync` + `framework:sync:check` + `pnpm run verify` 如实记录实测结果（既有 `check:cocos-mask` 旧构建产物只报不修，K-243）
- [ ] `production/TASKS.md` 与 `TASKS-DETAIL.md` 已回填 `WXG-T-1359`
- [ ] `pnpm run kb:sync -- --task=WXG-T-1359` 已执行并摘录统计（无新增时还原 `knowledge/CHANGELOG.md`）
- [ ] 已 `commit` + `push` 并完成 `git ls-remote origin develop` + `git reflog show origin/develop` 取证
