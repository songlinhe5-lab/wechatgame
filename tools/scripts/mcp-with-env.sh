#!/usr/bin/env bash
# mcp-with-env.sh — 拉起 MCP 服务前注入仓库 .env.local（值不入库），再 exec 真命令。
#
# WHY：IDE 直接 spawn MCP 进程，只继承 IDE 自己的环境，不会读仓库根 `.env.local`
#      ⇒ 微信真机预览 / 上传所需的 WECHAT_APPID、WECHAT_PRIVATE_KEY_PATH 到不了
#      miniprogram-ci，`real_device_preview` 恒返回 configMissing。
#      注入点在正本 my-mcp/servers.json 的 command/args 里（包 spec 仍单独成项，
#      否则 check:plugins 的锚定校验取不到版本号）。
#
# 前提：IDE 以仓库根为 cwd 启动 MCP（本机实证：lsof -a -d cwd 读数 = 仓库根）。
#       仓库根由本文件位置回推，故 .env.local 的查找不受 cwd 影响；但正本 args 里的脚本
#       路径是相对项 —— cwd 不是仓库根时 bash 报 127、该 server 起不来（此时把正本改回直连
#       npx，或改用各机绝对路径的入口）。
# 用法：/bin/bash tools/scripts/mcp-with-env.sh npx -y <pkg>@<x.y.z>
set -a
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
[ -f "$root/.env.local" ] && . "$root/.env.local"
set +a
exec "$@"
