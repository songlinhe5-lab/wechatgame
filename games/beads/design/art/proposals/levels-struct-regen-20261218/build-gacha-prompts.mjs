#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const promptDir = join(here, '../levels-full-derange-regen-20261217/prompts');
const HARD = [
  '拼豆珠面专用：平涂高饱和色块插画，无照片感、无渐变、无描边、无文字。',
  '主色占比≤45%，物理分区整片双色，禁止细条纹/棋盘；点缀≥3珠簇或2×2块，禁止单点孤珠。',
  '纯黑#000000背景，主体居中76%×74%，四边≥12%留白不触边。',
].join(' ');

const LEVELS = [
  ['L00001', '爱心', 4], ['L00002', '小花', 4], ['L00004', '太阳帽', 4], ['L00022', '棕熊', 4], ['L00024', '兔子', 4],
  ['L00035', '海龟', 9], ['L00042', '孔雀', 4], ['L00051', '蜻蜓', 4], ['L00058', '甜甜圈', 5], ['L00064', '曲奇', 9],
  ['L00003', '星星', 6], ['L00017', '荷花', 10], ['L00028', '小狼', 9], ['L00030', '小鱼', 4], ['L00033', '章鱼', 4],
  ['L00044', '企鹅', 9], ['L00062', '马卡龙', 9], ['L00111', '小汽车', 5], ['L00126', '火箭', 8], ['L00168', '时钟', 5],
  ['L00133', '翼龙', 6, 'demo'], ['L00135', '迅猛龙', 8, 'demo'], ['L00144', '小龙', 8, 'demo'], ['L00188', '琥珀', 9], ['L00208', '拉面', 10],
];

function extractBase(uid, name, C, demo) {
  const md = join(promptDir, `${uid}.md`);
  if (existsSync(md)) {
    const t = readFileSync(md, 'utf8');
    const block = t.match(/## Figma AI 生图[\s\S]*?\n\n((?:>\s*.+\n)+)/);
    if (block) {
      const lines = block[1]
        .split('\n')
        .filter((l) => l.startsWith('>'))
        .map((l) => l.replace(/^>\s*/, ''))
        .join(' ')
        .replace(/平涂矢量插画/g, '平涂拼豆珠面插画')
        .replace(/主色 ≤35%/g, '主色 ≤45%')
        .replace(/禁止任何单色 >40%/g, '禁止任何单色 >45%')
        .trim();
      if (lines.length > 80) return lines;
    }
  }
  const demoNote = demo ? '使用 demo16 色板索引平涂，不写品牌色名。' : `整图${C}色 artkal-s 珠面色。`;
  return `正面居中卡通${name}，厚实色块、单连通轮廓，${demoNote} ${HARD}`;
}

const VARIANTS = {
  A: '构图变体A：正面均衡对称。',
  B: '构图变体B：略侧角度或配件布局不同，仍单连通。',
  C: '构图变体C：主配件位置对调或切半剖面紧贴，仍单连通。',
};

const jobs = [];
for (const row of LEVELS) {
  const [uid, name, C, demo] = row;
  const base = extractBase(uid, name, C, demo);
  for (const slot of ['A', 'B', 'C']) {
    jobs.push({ uid, name, slot, C, demo: !!demo, prompt: `${base} ${VARIANTS[slot]}` });
  }
}
const GACHA_MODEL = 'gpt-image-2.5-flare';
writeFileSync(join(here, 'gacha-prompts.json'), JSON.stringify({ model: GACHA_MODEL, jobs }, null, 2));
console.log('jobs', jobs.length);