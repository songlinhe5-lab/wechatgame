#!/usr/bin/env node
/**
 * Figma 拍板后执行：读 gacha-selection.json（chosenSlot + nodeId 非空）→ REST 导出 PNG → figma-to-bead 链
 * 用法：node gacha-run-pipeline.mjs [gacha-selection.json]
 */
import { readFileSync, mkdirSync, renameSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../../');
const selPath = resolve(process.argv[2] ?? join(here, 'gacha-selection.json'));
const progress = JSON.parse(readFileSync(join(here, 'gacha-progress.json'), 'utf8'));
const sel = JSON.parse(readFileSync(selPath, 'utf8'));
const figma = join(root, 'my-skills/wxgame-figma/scripts/figma.mjs');
const py = join(root, 'games/beads/design/ai-workflows/figma-to-bead.py');
const exportDir = join(here, 'gacha/exported');
mkdirSync(exportDir, { recursive: true });

const prompts = JSON.parse(readFileSync(join(here, 'gacha-prompts.json'), 'utf8'));
const colorsByUid = new Map(prompts.jobs.map((j) => [j.uid, j.C]));
const byUidSlot = new Map(progress.entries.map((e) => [`${e.uid}:${e.slot}`, e]));

for (const row of sel.levels) {
  if (!row.chosenSlot || !row.nodeId) {
    console.log('skip', row.uid, '(未拍板)');
    continue;
  }
  const ent = byUidSlot.get(`${row.uid}:${row.chosenSlot}`);
  if (ent && ent.nodeId !== row.nodeId) {
    console.warn('warn', row.uid, 'selection', row.nodeId, 'progress', ent.nodeId);
  }

  const single = JSON.parse(
    readFileSync(join(root, 'games/beads/design/levels/singles', `${row.uid}.json`), 'utf8'),
  );
  const tier = single.pricing?.tier ?? 0;
  const base = single.pricing?.baseCap ?? 24;
  const colors = colorsByUid.get(row.uid) ?? single.paletteCodes?.length ?? 4;
  const targetN = single.pricing?.beadCount ?? single.beadCount;
  if (!targetN) throw new Error(`no beadCount for ${row.uid}`);

  const variant = `flare-${row.chosenSlot.toLowerCase()}`;
  const nodeSlug = row.nodeId.replace(':', '-');
  const url = `https://www.figma.com/design/${sel.fileKey}/?node-id=${nodeSlug}`;

  execSync(`node "${figma}" img "${url}" --out "${exportDir}" --format png --scale 1`, {
    stdio: 'inherit',
  });
  const dumped = join(exportDir, `${nodeSlug}.png`);
  const outPng = join(exportDir, `${row.uid}-${variant}.png`);
  if (!existsSync(dumped)) throw new Error(`export missing: ${dumped}`);
  renameSync(dumped, outPng);

  const stats = join(exportDir, `${row.uid}-${variant}.stats.json`);
  const beadPng = join(exportDir, `${row.uid}-${variant}-bead.png`);
  execSync(
    `python3 "${py}" "${outPng}" --tier ${tier} --base ${base} --colors ${colors} --target-n ${targetN} --out-json "${stats}" --out-preview "${beadPng}"`,
    { stdio: 'inherit' },
  );
  execSync(
    `node "${join(here, 'enrich-stats.mjs')}" "${stats}" ${row.uid} ${variant} ${targetN} ${colors} ${base} ${row.nodeId}`,
    { stdio: 'inherit' },
  );
  try {
    execSync(`node "${join(here, 'stage-d-assert.mjs')}" "${stats}"`, { stdio: 'inherit' });
    console.log('done', row.uid, variant, '→ PASS');
  } catch {
    console.log('done', row.uid, variant, '→ FAIL (继续下一关)');
  }
}