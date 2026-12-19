# Checklist: Phase 4 P4-C 1 期 RC 统一真机验收总卡与提审 Runbook

> 关联：`production/specs/beads-phase4-rc-device-acceptance/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1339`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零代码改动、未触碰 `games/beads/package.json` 与 `wxg-t-298-ui-golden.json`）
- [ ] 3 份旧真机文档仅补文首指针与 runbook §0 说明校正，零删改历史实测行或旧判据表
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 真机总卡质量红线（`K-035` / `K-044` / `K-251` / `K-260`）
- [ ] 完整覆盖 `RC-01..RC-10`（含阶段 3 咪豆/台垫/4 珠面/印章/备料单、`WXG-T-1336/1337`、`JV-2`、`1185/1188`、`TODO-SOC-06`、`D-96..105`、`TODO-DEV-01..03`、`WCA-01`）
- [ ] 全部未实测结果格均为 `[待实测]`，零预填 `PASS` 或模拟数据
- [ ] 已包含 L-A 鸿蒙 `hdc` base64 `.jpeg` 截图配方与非沙箱 `build:cocos` 双指标判真说明
- [ ] `phase1-rc-master-acceptance.md` 体量 ≤ 6,500 tokens（远离 B 门 8,000 上限）

## 3. 工程红线与自动化门禁
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] `pnpm run check:links` 通过
- [ ] `pnpm run check:tasks` 通过
- [ ] `ctx` 预算校验通过（无超限红灯）

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1339` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1339` 已执行并记录沉淀统计
- [ ] 已精确 `git add` + `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
