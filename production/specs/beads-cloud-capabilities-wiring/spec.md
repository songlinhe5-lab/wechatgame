# Spec · beads 云能力玩法侧接线（三缺口收口）

> 状态：**草案，待规划端（Antigravity/Neon `wxgame-handoff-plan`）审裁后转正式交接包**；单号待规划端领号（台账避让规则）。
> 触发：`WXG-T-1264` 施工期查实 + 真机验收（runbook §5 行 1.1–1.3、0.2）。

## 1. 背景与事实基线（已实证，勿重查）

- 能力层全绿：网关 `wechat.msgSecCheck` 路由 + `createWxSdkMsgSecChecker`、客户端
  `WeappPlatform.createWechatCloudExtension()`、公告/开关拉取（`cloud-sync.ts::_fetchRemoteConfigSafe`
  等，WXG-T-1202/1264）；云函数 `game-gateway` 已部署冒烟 PASS（fail-closed 拒绝路径真机+控制台双证）。
- 云环境已就绪：envId 只住本机 `.env.local`；5 集合已建、权限规则已套（`saves` 写入实证）。
- **三处同型缺口（玩法侧零消费）**：
  | # | 缺口 | 证据 |
  |---|---|---|
  | W1 | `checkContentSecurity` 无调用点 ⇒ runbook 1.4/1.5 无法真机触发 | grep `games/beads/src` 零命中 |
  | W2 | 公告数据快照有、面板渲染无（`beads-shell.ts` L714 裁定「渲染归独立批」）⇒ 1.2 UI 腿 | 同上 |
  | W3 | `remoteConfig` 快照有、无功能消费 ⇒ 1.3 消费腿 | 同上 |

## 2. 目标（Scope）

1. **W1**：玩家昵称/备注编辑入口（施工端先勘察现有改名 UI；若无入口则新增最小输入框）保存前调
   `checkContentSecurity(content, scene=2)`；`pass:false` → 通用对话框提示「包含违规内容」且**不落库**；
   云不可用/超时 → 放行 + 埋点（本地兜底策略需规划端裁决：fail-open vs fail-closed，建议 fail-open 保体验）。
2. **W2**：主菜单公告入口 + 面板：读 `shell.announcements`（空则隐藏入口）；面板复用通用对话框规范
   （9-sprites 木牌、标题槽、双按钮），条目按 `date` 倒序 ≤10 条。
3. **W3**：首个开关消费点：`features.announcements === false` 时隐藏公告入口（默认缺省 = 开）；
   消费逻辑只读快照，⛔ 不在 update/step 内轮询云。

## 3. 红线（不可违反）

- `AGENTS.md §3` L1–L5；热路径零分配（面板渲染走 `buildRenderModel()` 只读）；禁 `Math.random()`。
- 数值/文案令牌进 `tuning`/`palette`；`framework/src/core/**` 零改动（能力层已够，本单只动玩法侧）。
- 零真实凭证入仓（envId/AppID/adUnitId 一律脱敏或本机）。
- 新文件允许（`games/beads/src/ui/` 下公告面板件），但先问再写：路径变更需回报规划端。

## 4. 文件白名单（草案，规划端可增删）

- 改：`games/beads/src/game/beads-shell.ts`、`games/beads/src/game/cloud-sync.ts`（如需事件）、
  改名入口所在文件（勘察后定）、`games/beads/src/config/announcements.ts`（如需类型对齐）
- 增：`games/beads/src/ui/announcements-panel.ts`（或并入现有菜单弹窗件）
- 增/改测试：`games/beads/test/**`（定向 vitest）
- 文档：`production/release/beads/wechat-device-acceptance-runbook.md` §1/§5 回填、台账

## 5. Out of Scope

- 网关/框架能力层改动（已收口）；云存储 `uploadFile` 腿（1.6，无玩法场景）；
  广告位接线（等流量主）；好友榜（Pass 2 独立单）；`publish` 首上传（人工触发）。

## 6. 验收判据

- 单测：W1 mock 扩展 pass/fail/超时三分支；W2 空/非空公告列表渲染模型；W3 开关 true/false/缺省。
- 真机（runbook 复验）：1.4 正常文本放行、1.5 违规样本拒绝不崩、1.2 改文档冷启动见新公告、
  1.3 关开关公告入口消失。
- 门禁：`pnpm run typecheck`、`check:arch`、`check:contracts`、定向 vitest、`pnpm run verify`。

## 7. 权威来源

- `production/specs/beads-wechat-launch-preflight-and-cld06/`（能力层收口包）
- `production/release/beads/wechat-device-acceptance-runbook.md` §1/§5（实测证据）
- `games/beads/design/gdd/systems-index.md` §3（数值真源）
- 教训：K-035 / K-243 / K-251（真机证据纪律）、K-111（release 基线档）
