# Tasks: RC2 真机封版构建、预览码与提审文书刷新

> 关联 Spec：`production/specs/beads-prelaunch-rc2-build-and-release-docs/spec.md` ｜ Task ID：`WXG-T-1418`

## 执行端启动指令（复制到非沙箱执行端 IDE：Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 和 `my-skills/wxgame-minigame-bridge/SKILL.md`，严格按 SOP 执行任务 `production/specs/beads-prelaunch-rc2-build-and-release-docs/`：
1. 完整阅读 `production/specs/beads-prelaunch-rc2-build-and-release-docs/{spec,tasks,checklist}.md`、`production/plans/2026-12-24-beads-prelaunch-master-plan.md`、`knowledge/lessons/engine-cocos-build.md`（K-108/111/120/260/269）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 硬白名单（零源码改动、禁手写 `.meta` 仅允许 CLI 自动签发 `label-font-bucket.ts.meta`、禁改 `RC-01..RC-10` 与 `V4-01..V4-13` 的 `[待实测]`）；`build:cocos` 必须**非沙箱**执行并过 `K-260` 双指标判真。
4. ⚠️ `cli upload` 属高影响动作（`control-manifest §15`）：完成 Task 2.1 `cli preview` 后，**必须停步**呈报 build 号 / 拟填开发版号 / 上传描述 / 平台包体读数，获用户明确确认后才执行 Task 2.2 `cli upload`。
5. 完成后跑 `pnpm run verify`（或说明沙箱 `test` 阻塞并单独补跑）、`pnpm run preflight:wechat -- --strict --scheme-a --check-dist`、`pnpm run check:tasks && pnpm run check:links && pnpm run check:secrets`，回填 `checklist.md` 并输出完整工具调用清单（禁回显 `.env.local` 敏感原文）。
```

## Tasks

- [x] Task 1: 前置核对、非沙箱 RC2 真构建与 `.meta` 自动签发核验
  - [x] SubTask 1.1: 确认工作树干净并跑通镜像/云网关/方案 A 静态预检
    - **目标文件**：无改动（纯验证）
    - **具体改法**：检查 `git status -s` 干净、`pgrep -fl 'CocosCreator --project'` 无残留，依次运行镜像核对、云函数自检与方案 A 预检
    - **验证命令**：`git status -s && pnpm run framework:sync:check && node tools/scripts/build-cloud-gateway.mjs --check && pnpm run preflight:wechat -- --strict --scheme-a --check-dist`
  - [x] SubTask 1.2: 非沙箱执行 `build:cocos`（release 默认档）并完成 `K-260` 双指标判真
    - **目标文件**：`games/beads/package.json`（仅 `version` 由脚本递增）、`games/beads/cocos/assets/scripts/framework/adapters/cocos/label-font-bucket.ts.meta`（CLI 自动签发）
    - **具体改法**：记录当前时间戳后在非沙箱环境执行 `COCOS_NO_SANDBOX=1 pnpm --filter @wxgame/beads run build:cocos`（禁 `--debug`）；核对 `assets/main/index.js` mtime ≥ 启动时刻 **且** 当日 `cli-build-wechatgame-release.log` ≥ 100 KB 且无启动层崩溃；核对产物 `version_label` 含新 build 号且「演示版」出现 0 次
    - **验证命令**：`pnpm run check:size && pnpm run check:assets && pnpm run check:cocos-mask`
  - [x] SubTask 1.3: 核验 `label-font-bucket.ts.meta` 合法性与全 `cocos/assets/` 零缺失 `.ts.meta`
    - **目标文件**：无改动（纯核查）
    - **具体改法**：确认新 `.meta` 为 Cocos Creator 3.8.8 CLI 生成（`importer: "typescript"`、`ver` 为 `4.0.x`、UUID 唯一），并扫描 `games/beads/cocos/assets/` 确认缺失 `.ts.meta` 归 0
    - **验证命令**：`node -e 'const fs=require("fs"),path=require("path");function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(e.name.endsWith(".ts")&&!fs.existsSync(p+".meta"))console.log("MISSING:",p);}}walk("games/beads/cocos/assets");'`

- [ ] Task 2: 产出 RC2 真机预览码与 `cli upload` 人工确认闸
  - [x] SubTask 2.1: 生成微信开发者工具 `cli preview` 二维码与包体读数
    - **目标文件**：`temp/wxg-t-1418-rc2-preview-qr.png`、`temp/wxg-t-1418-rc2-preview-info.json`（gitignore 本地产物）
    - **具体改法**：使用绝对路径调用 `/Applications/wechatwebdevtools.app/Contents/MacOS/cli preview --project "$PWD/games/beads/cocos/build/wechatgame" --qr-format image --qr-output "$PWD/temp/wxg-t-1418-rc2-preview-qr.png" --info-output "$PWD/temp/wxg-t-1418-rc2-preview-info.json"`；记录二维码大小与 `info.json` 平台包体读数
    - **验证命令**：确认二维码非空且 `info.json` 可解析
  - [ ] SubTask 2.2: **【人工确认闸】** 呈报待上传清单（仅获用户明确确认后才执行 `cli upload`）
    - **目标文件**：无改动
    - **具体改法**：停步向用户呈报「新 build 号 / 拟填微信开发版号 / 上传描述 / 平台包体读数」；获明确同意后经 VPS 固定 IP 代理上传，否则保留待确认状态继续 Task 3
    - **验证命令**：若获授权上传，记录 `✔ upload` 返回；未获授权则标注「待用户确认」
    - **当前状态**：预览码已就绪，已停步呈报，**待用户确认**（未执行 `cli upload`）

- [x] Task 3: 同步刷新 6 份发布/验收/总控文书
  - [x] SubTask 3.1: 覆写自审报告版本号并更新发布清单与变更日志
    - **目标文件**：`production/release/beads/self-audit-report-draft.md`、`production/release/beads/release-checklist.md`、`production/release/beads/changelog.md`
    - **具体改法**：按 `spec.md §3.4` 覆写自审报告 `L21`/`L71` 与核查表版本号行；发布清单升 `v1.20` 置顶新包体表（旧表留档，守 `K-053`）、`§7` 保持 `NO-GO`、`§9` 补行；变更日志补录 v4.6、`WXG-T-1416/1417` 与最新 build 号/包体
    - **验证命令**：`git diff production/release/beads/`
  - [x] SubTask 3.2: 仅刷新双真机总卡 `§0` 与总控计划已闭合项
    - **目标文件**：`production/qa/beads/device/phase1-rc-master-acceptance.md`、`production/qa/beads/device/v4.6-progression-wave-device-acceptance.md`、`production/plans/2026-12-24-beads-prelaunch-master-plan.md`
    - **具体改法**：仅更新 RC 总卡 `§0` 五门与新二维码路径、v4.6 总卡 `§0` 第 1–2 行；总控计划勾选 `D1/D2/E1–E4` 并刷新文首 build/包体/预览码路径；⛔ 严禁动 `RC-01..RC-10` 与 `V4-01..V4-13`
    - **验证命令**：`git diff production/qa/beads/device/ production/plans/2026-12-24-beads-prelaunch-master-plan.md`

- [x] Task 4: 全量门禁复验与收尾回报
  - [x] SubTask 4.1: 运行全量门禁与白名单检查并回填 `checklist.md`
    - **目标文件**：`production/specs/beads-prelaunch-rc2-build-and-release-docs/{tasks,checklist}.md`
    - **具体改法**：跑全量门禁、核对 `git status -s` 严守白名单、回填实测数据与工具调用清单（勿回显敏感原文）
    - **验证命令**：`pnpm run verify && pnpm run preflight:wechat -- --strict --scheme-a --check-dist && pnpm run check:tasks && pnpm run check:links && pnpm run check:secrets && git status -s`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1（可与 Task 2.2 等待确认并行，但须用 Task 2.1 预览码路径）
- Task 4 depends on Task 2 & Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
