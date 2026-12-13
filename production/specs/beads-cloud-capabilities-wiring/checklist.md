# Checklist · beads 云能力玩法侧接线

## 1. 范围与红线

- [ ] 全部改动落在 spec §4 白名单；越界即停回报
- [ ] L1–L5 零违反；热路径零分配；禁 `Math.random()`
- [ ] 零真实凭证入仓（`check:secrets` 绿）
- [ ] 不动 `contracts/**`、`framework/src/core/**`（能力层已收口）

## 2. 质量证据

- [ ] T1/T2/T3 定向 vitest 全绿（贴用例数）
- [ ] `pnpm run typecheck` / `check:arch` / `check:contracts` / `verify` 通过（存量红只报不修，K-243）
- [ ] harness 目测：公告面板样式与通用对话框规范一致（截图证据）

## 3. 真机复验（runbook 对应行）

- [ ] 1.4 msgSecCheck 放行 PASS（正常昵称保存成功）
- [ ] 1.5 msgSecCheck 拦截 PASS（违规样本拒绝、不崩、不落库）
- [ ] 1.2 UI 腿补证（改公告文档冷启动见新文案）
- [ ] 1.3 消费腿补证（关开关入口消失）

## 4. 收尾

- [ ] runbook §5 四行回填 + §1 缺口注记撤销
- [ ] 台账领号回填 + `kb:sync`
- [ ] 提交推送取证（`git ls-remote`）
