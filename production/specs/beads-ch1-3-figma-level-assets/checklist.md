# Checklist: 独立 Figma 关卡轨 · A00「初见集」与前 3 章 5+4 关重做

> 关联：`production/specs/beads-ch1-3-figma-level-assets/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1352`

## 1. 铁律与白名单
- [x] 零改动 `game/**`、`systems/**`、`view/**`、`features/**`、`.scene`/`.prefab`/`.meta`、`games/beads/package.json`、`detail-tips.ts.meta`
- [x] 严守禁换主题、禁跨章换位、禁改 `uid`
- [x] `L00009` 历史 `starTierK [1,0.85,0.5305]` 已清除并回归 `[1,0.8,0.6]`
- [x] 5 关减色均已保留 Figma 提案与精修过程图至 `ch1-3-rebalance-20261220/`

## 2. 质量与门禁
- [x] 9 关全错位 `F=0`、`K-222` 颜色守恒、全库 `soloPat=0 / soloMis=0 / nonFull=0`（本批 9 关实测全 0）
- [x] 9 关 `beads-bot --patch` 全 `cleared=true / blockers=[]`，门禁⑦/⑩/⑫ 全绿（硬闸 0 违例）
- [x] `mandala.json` → `arcs.ts` / `levels-data.ts` 已同步「初见集」，5 份章名断言 + 4 份旧契约断言（`difficulty` / `level-flow-quality` / `tuning` / `powerups-account`）已全部同步转绿，`s3` 封箱（12/12）与 `ui-golden` 13 帧金样（15/15）已官方重抓并登 `§12`
- [x] `face-review.json` 9 关经用户目视复核确认并由 `refined` 置 `confirmed`
- [x] `pnpm run levels:check`、`check:assets`、`check:frozen-values`、`check:links`、`check:tasks`、`ctx:check` 及 11 套定向单测（172 passed / 4 skipped / 0 fail）全绿（注：全局 `verify` 受并发在制 `WXG-T-1349` 编译中间态 `beads-game.ts:1107` 隔离，待 `1349` 收口后合跑）

## 3. 收尾闭环
- [x] `TASKS.md` / `TASKS-DETAIL.md` 已回填 `WXG-T-1352` 实测数据与审阅页路径
- [x] `pnpm run kb:sync -- --task=WXG-T-1352` 已执行（活跃 265 / 归档 0 / 新 0 / `nextId` 269）
- [x] 待随本批定向 `commit` + `push` 并完成 `git ls-remote` + `git reflog show origin/develop` 取证
