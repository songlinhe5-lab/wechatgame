# Tasks · beads 云能力玩法侧接线

> 依赖顺序执行；每项跑通验证再勾。规划端审裁前⛔不得开工。

## Tasks

- [ ] **T0 勘察**：定位改名/备注现有入口（grep `nickname|昵称|改名`）与菜单弹窗挂载点；结论回写 spec §4 白名单确认
- [ ] **T1 W1 msgSecCheck 接线**：保存前调 `checkContentSecurity`；fail 拒绝 + 通用对话框提示；云不可用 fail-open + 埋点（策略以规划端裁决为准）
  - 验证：定向 vitest 三分支（pass/fail/超时）
- [ ] **T2 W2 公告面板**：主菜单入口（空列表隐藏）+ 面板渲染（通用对话框规范，date 倒序 ≤10）
  - 验证：vitest 渲染模型（空/非空）+ harness 目测截图
- [ ] **T3 W3 开关消费**：`features.announcements` 控入口显隐；缺省=开
  - 验证：vitest 三态（true/false/缺省）
- [ ] **T4 收口**：`framework:sync`（若触镜像）、`typecheck`、`check:arch`、`check:contracts`、定向 vitest、`verify`；runbook §1/§5 真机复验行更新；台账回填

## Review Fix Queue

（盲审后追加 `T-Fix-*`）
