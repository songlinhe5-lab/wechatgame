# Tasks: Phase 4 Wave 2 清残留与 RC1 体验包构建上传准备

> 关联 Spec：`production/specs/beads-phase4-rc1-experience-build/spec.md` ｜ Task ID：`WXG-T-1340`

## 执行端启动指令（复制到非沙箱执行端 IDE：Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 和 `my-skills/wxgame-minigame-bridge/SKILL.md`，严格按 SOP 执行任务 `production/specs/beads-phase4-rc1-experience-build/`：
1. 完整阅读 `production/specs/beads-phase4-rc1-experience-build/{spec,tasks,checklist}.md`、`production/qa/beads/device/phase1-rc-master-acceptance.md §0/§4`、`memory/MEMORY.md §已知限制` 及 `K-035/K-111/K-142/K-156/K-243/K-251/K-260`。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 硬白名单（零源码改动、零 `.scene/.prefab/.meta`、零改 `self-audit-report-draft.md`、零预填 `phase1-rc-master-acceptance.md §2`）；注意 `build:cocos` 必须**非沙箱**执行并过 K-260 双指标判真。
4. ⚠️ `cli upload` 属高影响动作（`control-manifest §15`）：完成 Task 3.1 `cli preview` 后，**必须停步**列出 build 版本号、拟填开发版号、描述与包体读数，获用户明确确认后再执行 Task 3.2 `cli upload`！
5. 完成后跑 `pnpm run check:tasks && pnpm run check:links && pnpm run check:secrets`，更新 `checklist.md` 并输出工具调用清单（勿回显 `.env.local` 敏感原文）。
```

## Tasks

- [ ] Task 1: 处置工作树 2 处历史残留
  - [ ] SubTask 1.1: 还原 `wxg-t-298-ui-golden.json` 元数据噪声并校验金样
    - **目标文件**：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`
    - **具体改法**：执行 `git checkout -- games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`；保留 `games/beads/package.json`（`1.0.295`）不动等待构建单调递增
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts`

- [ ] Task 2: 跑通 §0 五门预检与非沙箱 RC1 构建
  - [ ] SubTask 2.1: 运行门 1–3 预检与镜像一致校验
    - **目标文件**：无改动（纯验证）
    - **具体改法**：依次跑全量门禁、云函数产物自检、方案 A 静态预检与框架镜像核对
    - **验证命令**：`pnpm run verify && node tools/scripts/build-cloud-gateway.mjs --check && pnpm run preflight:wechat -- --strict --scheme-a --check-dist && pnpm run framework:sync:check`
  - [ ] SubTask 2.2: 非沙箱执行 `build:cocos`（release 默认档）并完成 `K-260` 双指标判真 + 门 5 核验
    - **目标文件**：`games/beads/package.json`（由脚本自动递增 `version` 字段）
    - **具体改法**：先 `pgrep -fl 'CocosCreator --project'` 清残留编辑器；记录当前时间戳后在**非沙箱环境**跑 `pnpm --filter @wxgame/beads run build:cocos`（禁 `--debug`）；核实 `assets/main/index.js` mtime 更新且当日 `cli-build-wechatgame-release.log` 为 MB 级；确认 `version_label` 含新 build 号且「演示版」为 0 次
    - **验证命令**：`pnpm run check:size && pnpm run check:assets && pnpm run check:cocos-mask`

- [ ] Task 3: 出真机预览二维码 & 人工确认后上传开发版
  - [ ] SubTask 3.1: 产出微信开发者工具 `cli preview` 二维码（无需密钥）
    - **目标文件**：`temp/wxg-t-1340-rc1-preview-qr.png`、`temp/wxg-t-1340-rc1-preview-info.json`（gitignore 本地产物）
    - **具体改法**：调用 `/Applications/wechatwebdevtools.app/Contents/MacOS/cli preview --project "$PWD/games/beads/cocos/build/wechatgame" --qr-format image --qr-output "$PWD/temp/wxg-t-1340-rc1-preview-qr.png" --info-output "$PWD/temp/wxg-t-1340-rc1-preview-info.json"`；如工具未登录或报错如实记录阻塞
    - **验证命令**：检查二维码文件非空且记录 `info.json` 包体读数
  - [ ] SubTask 3.2: **【人工确认闸】** 用户确认后经 VPS 固定 IP 执行 `cli upload` 上传开发版
    - **目标文件**：无改动
    - **具体改法**：先向用户呈报「build 号 / 拟填开发版号 / 上传描述 / 主包与总包 KB」，**获明确同意后**才执行上传；完成后提示用户在微信后台将其设为体验版
    - **验证命令**：确认 CLI 返回 `✔ upload`（或如实记录阻塞/待用户确认）

- [ ] Task 4: 回填总卡 §0 与门禁收口
  - [ ] SubTask 4.1: 仅回填 `phase1-rc-master-acceptance.md §0` 五门实测结果并自验门禁
    - **目标文件**：`production/qa/beads/device/phase1-rc-master-acceptance.md`、`production/specs/beads-phase4-rc1-experience-build/{tasks,checklist}.md`
    - **具体改法**：将门 1–5 的实测值（版本、包体、mtime、日志大小）回填至 `§0`；**绝不动 `§2 RC-01..RC-10` 的 `[待实测]`**；更新 `checklist.md`
    - **验证命令**：`pnpm run check:tasks && pnpm run check:links && pnpm run check:secrets && git status -s`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
