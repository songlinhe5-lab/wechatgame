#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const LEVELS = [
  ['L00001', '爱心', 4], ['L00002', '小花', 4], ['L00004', '太阳帽', 4], ['L00022', '棕熊', 4], ['L00024', '兔子', 4],
  ['L00035', '海龟', 9], ['L00042', '孔雀', 4], ['L00051', '蜻蜓', 4], ['L00058', '甜甜圈', 5], ['L00064', '曲奇', 9],
  ['L00003', '星星', 6], ['L00017', '荷花', 10], ['L00028', '小狼', 9], ['L00030', '小鱼', 4], ['L00033', '章鱼', 4],
  ['L00044', '企鹅', 9], ['L00062', '马卡龙', 9], ['L00111', '小汽车', 5], ['L00126', '火箭', 8], ['L00168', '时钟', 5],
  ['L00133', '翼龙', 6], ['L00135', '迅猛龙', 8], ['L00144', '小龙', 8], ['L00188', '琥珀', 9], ['L00208', '拉面', 10],
];

const VARIANTS = {
  A: '构图变体A：正面均衡对称造型，各部位清晰分色拼块。',
  B: '构图变体B：略微侧身或动态姿势，主次部位用对比色块明显区分。',
  C: '构图变体C：双拼色块或主配件换位/剖面切分，各色块面积更均匀。',
};

function buildPrompt(name, C, slot) {
  return [
    `平涂拼豆珠面插画风格，卡通「${name}」像素/几何块面造型。`,
    `【色数与占比铁律】整图严格且仅使用 ${C} 种高对比度纯平涂颜色（不限具体色号，但色相/明度彼此区分明显）；`,
    `任何单一颜色的面积占比严格 ≤40%（绝对禁止任何单色 >45% 或整身单一纯色），请通过不同部位/区域物理分色拼块（如头、身、四肢、装饰、花纹各用不同色块）使 ${C} 种颜色面积均衡分布；`,
    `所有色块均为 ≥3 格厚实的实心块面，禁止细条纹、禁止棋盘格、禁止孤立单点碎色。`,
    `【构图与背景】纯黑 #000000 背景，主体居中占画面 76%×74%，四边各留 ≥12% 纯黑留白不触边；`,
    `所有部件直接相接成单一连通整体，严禁任何悬浮泡泡/星星/碎点；`,
    `纯平涂单色填充，无渐变、无描边、无阴影纹理、无高光、无 3D、无文字、无边框。`,
    VARIANTS[slot],
  ].join(' ');
}

const jobs = [];
for (const [uid, name, C] of LEVELS) {
  for (const slot of ['A', 'B', 'C']) {
    jobs.push({ uid, name, slot, C, prompt: buildPrompt(name, C, slot) });
  }
}

const GACHA_MODEL = 'gpt-image-2.5-flare';
writeFileSync(join(here, 'gacha-prompts.json'), JSON.stringify({ model: GACHA_MODEL, jobs }, null, 2));
console.log('jobs', jobs.length);
