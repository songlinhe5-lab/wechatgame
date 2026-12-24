# Checklist: 提示体系美术/UX 重设计（Wave 2）

> 关联：`production/specs/beads-hint-art-ux-wave2/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1423`

## 1. 契约与白名单
- [x] 全部新增/修改文件严格落在 `spec.md §4` 白名单内（无业务代码、无测试夹具、无 Cocos 资源改动）
- [x] `spec.md` 文首含「上下文读取预算声明」（必读文件 tok 估算；>60k 已标 `#region` / 行区间分段读）
- [x] Figma 组件/切图参数与 `spec.md §3` 一致（750×1334 画布、y-up→Figma 换算、D1=B 零文字边界、D2=C 触发可见度、D3=A Toast 锚点 `y=236` 与时长公式、D4=A 承接范围）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程与美术红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：未改 `packages/framework/src/core/**` 与 `games/*/src`（本包只设计文档与切图）
- [x] L4/L5：未使用 `Math.random()`；不产出需要视图层持状态的设计（视图只读 RenderModel）
- [x] 字号/对比度：常驻与教学信息 ≥28px（E1 地板）；文本 ≥4.5:1（#29 锁态必须达标）、图形 ≥3:1；动效 ≤3Hz、无震屏、reduceMotion 静态可辨
- [x] 色彩只用既有配色令牌（`palette.ts` / `wood-palette.ts` / `tuning`）；新增裸 hex 必须在规格中登记 token 名并列入下游执行包

## 3. 设计交付覆盖
- [x] `#1/#4` 挡路豆纯动效分镜（轻抬预演/上浮/光迹/双折光符 + 静态帧），文字与胶囊撤除
- [x] `#5–#8` 定位提示家族统一状态图 + 触发条件说明表 + `source=0` 收口方案
- [x] `#13/#14` 9-slice 气泡组件与导出 PNG（含 slice inset / min·max 宽 / 28px 字 / 光学居中 / 长文策略）
- [x] `#16/#17/#18` 飞钟、托管徽标、心流胶囊动效参数与切图
- [x] `#19–#22` 四 tone Toast 视觉对照 + 固定底部锚点 + 字数×tone 时长公式/表
- [x] `#23/#32` 过关→结算统一分镜与结算页信息架构重排（Wave 4）
- [x] `#24` 猫爪通知泡指向/首次引导方案
- [x] `#29/#30` 锁定胶囊与展厅未解锁提示字号/对比度/外框修正
- [x] 确认清单 27 项 opt 全部有归属；5 项 keep（#15/#25/#26/#28/#31）零改动
- [x] 切图文件遵循 `{域}_{实体}_{变体}_{状态}@2x.png` 命名并登记 `assets-spec.md`；PNG 尺寸经核对

## 4. 文档回写与自动化门禁
- [x] `ux-spec.md` 原则 3、`accessibility.md`、`assets-spec.md`、`beads-v4-urgent-hint-vfx-ui/spec.md §3.3/§6` 已同步
- [x] `pnpm run check:links` 通过
- [x] `pnpm run check:tasks` 通过
- [x] `pnpm run ctx:check` 通过（如改被索引文档）
- [x] `wxgame-art-review` 自审完成并记录结论（本包未改代码，代码门禁于下游执行包运行）

## 5. 下游执行包交接（另开任务，本包不代勾）
- [ ] 在 `spec.md` 下游接口清单中给出代码落点与验收：`overlays-locate.ts` / `locate-vfx.ts` / `draw-tray.ts` / `draw-hud.ts` / `draw-combo-vfx.ts` / `toast-view.ts` / `progressive-ui.ts` / `signin-content.ts` / `gallery-view.ts` / `clear-panel.ts` / `view-model.ts` / `apprentice-track.ts` / `motion-flight.ts`
- [ ] 下游执行包需补测试、在干净 commit 锚重抓 `ui-golden` 与 `bead-style-seal`、跑 `framework:sync` 与 `verify`
- [ ] 下游完成后在 `docs/architecture/ui-architecture-beads.md §12` 追加视觉变更登记（含判据复核）

## 6. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1423` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1423` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
