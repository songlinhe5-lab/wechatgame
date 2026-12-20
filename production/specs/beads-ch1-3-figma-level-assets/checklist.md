# Checklist: 独立 Figma 关卡轨 · A00「初见集」与前 3 章 5+4 关重做

> 关联：`production/specs/beads-ch1-3-figma-level-assets/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1352`

## 1. 铁律与白名单
- [ ] 零改动 `game/**`、`systems/**`、`view/**`、`features/**`、`.scene`/`.prefab`/`.meta`、`games/beads/package.json`、`detail-tips.ts.meta`
- [ ] 严守禁换主题、禁跨章换位、禁改 `uid`
- [ ] `L00009` 历史 `starTierK [1,0.85,0.5305]` 已清除并回归 `[1,0.8,0.6]`
- [ ] 5 关减色均已保留 Figma 提案与精修过程图至 `ch1-3-rebalance-20261220/`

## 2. 质量与门禁
- [ ] 9 关全错位 `F=0`、`K-222` 颜色守恒、全库 `soloPat=0 / soloMis=0 / nonFull=0`
- [ ] 9 关 `beads-bot --patch` 全 `cleared=true / blockers=[]`，门禁⑦/⑩/⑫ 全绿
- [ ] `mandala.json` → `arcs.ts` / `levels-data.ts` 已同步「初见集」，5 份单测全绿，金样/S3 已官方重抓并登 `§12`
- [ ] `face-review.json` 9 关已置 `refined` 并生成审阅页待用户目视拍板
- [ ] `pnpm run levels:sync`、`levels:check`、`framework:sync:check`、`check:tasks`、`pnpm run verify` 全绿

## 3. 收尾闭环
- [ ] `TASKS.md` / `TASKS-DETAIL.md` 已回填 `WXG-T-1352` 实测数据与审阅页路径
- [ ] `pnpm run kb:sync -- --task=WXG-T-1352` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push` 并完成 `git ls-remote` + `git reflog show origin/develop` 取证
