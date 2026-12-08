/**
 * dialog-title-texture.test.ts — WXG-T-1210 包 D 标题纹理接线守卫（只读静态断言）
 *
 * 覆盖 `spec.md §6` Scenario 1（22 键 ↔ 22 图 ↔ 22 登记三方一致）与 Scenario 7-M2
 * （`NO_TRIM_TEXTURE_IDS` 齐全性 —— 缺本用例则 M2 变异不可能转红 = 假绿陷阱，K-144）。
 * 断言一律读**真实源文件 / carrier / harness 文本 / PNG 头**，⛔ 无自证式硬编码。
 *
 * 口径随 §7 拍板：③ `buyConfirm` 已静态化 ⇒ **22 键全量接线**（spec 原文「21 + buyConfirm
 * 零登记」为拍板前口径，规划端待随迁，见 checklist §0）。
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DIALOG_TITLE_TEXTURES,
  DIALOG_TITLE_BOX,
} from '../src/config/tuning/dialog.js';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const CARRIER = resolve(REPO, 'games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts');
const HARNESS = resolve(REPO, 'dev/harness/main.ts');
const SHIP_DIR = resolve(REPO, 'games/beads/cocos/assets/textures/detail');
const MASTER_DIR = resolve(REPO, 'games/beads/design/art/final/assets/detail/dialog-title');

/** spec §3.1 的 22 键（含 §7-②③ 拍板后静态文案；文案仅用于「像素宽 = 字数×64+32」几何校验）。 */
const KEYS: ReadonlyArray<{ key: string; snake: string; text: string }> = [
  { key: 'levelDetail', snake: 'level_detail', text: '关卡详情' },
  { key: 'levelSelect', snake: 'level_select', text: '选关' },
  { key: 'settings', snake: 'settings', text: '设置' },
  { key: 'skins', snake: 'skins', text: '装扮馆' },
  { key: 'skinConfirmBuy', snake: 'skin_confirm_buy', text: '确认解锁' },
  { key: 'skinConfirmEquip', snake: 'skin_confirm_equip', text: '确认穿戴' },
  { key: 'staminaEmpty', snake: 'stamina_empty', text: '体力不足' },
  { key: 'signin', snake: 'signin', text: '七日签到' },
  { key: 'gallery', snake: 'gallery', text: '拼豆展厅' },
  { key: 'memorialCard', snake: 'memorial_card', text: '完成纪念卡' },
  { key: 'dailyChallenge', snake: 'daily_challenge', text: '每日挑战' },
  { key: 'rank', snake: 'rank', text: '好友榜' },
  { key: 'pause', snake: 'pause', text: '暂停' },
  { key: 'failTimeout', snake: 'fail_timeout', text: '时间到' },
  { key: 'giveUpConfirm', snake: 'give_up_confirm', text: '确定放弃本关？' },
  { key: 'clear', snake: 'clear', text: '过关' },
  { key: 'clearZen', snake: 'clear_zen', text: '禅意完工' },
  { key: 'clearDaily', snake: 'clear_daily', text: '每日通关' },
  { key: 'finishAll', snake: 'finish_all', text: '全部通关' },
  { key: 'finishChapter', snake: 'finish_chapter', text: '本章通关' },
  { key: 'sprintSettle', snake: 'sprint_settle', text: '冲刺结束' },
  { key: 'buyConfirm', snake: 'buy_confirm', text: '再用一次？' },
];
const KEY_NAMES = KEYS.map((k) => k.key);

/** PNG IHDR：byte 16..24 = width / height（大端 u32）。 */
function pngSize(file: string): { w: number; h: number } {
  const b = readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

describe('WXG-T-1210 标题纹理接线守卫', () => {
  it('① TEXTURES / BOX 各 22 键且键集与 spec §3.1 一致', () => {
    const tex = DIALOG_TITLE_TEXTURES as unknown as Record<string, string>;
    const box = DIALOG_TITLE_BOX as unknown as Record<string, { w: number; h: number }>;
    expect(Object.keys(tex).sort()).toEqual([...KEY_NAMES].sort());
    expect(Object.keys(box).sort()).toEqual([...KEY_NAMES].sort());
  });

  it('② 22 条 textureId 非空且命名 = bitmap__dialog_title_<snake>；box 全 w>0 && h>0', () => {
    const tex = DIALOG_TITLE_TEXTURES as unknown as Record<string, string>;
    const box = DIALOG_TITLE_BOX as unknown as Record<string, { w: number; h: number }>;
    for (const { key, snake } of KEYS) {
      expect(tex[key], `TEXTURES.${key}`).toBe(`bitmap__dialog_title_${snake}`);
      expect(box[key].w, `BOX.${key}.w`).toBeGreaterThan(0);
      expect(box[key].h, `BOX.${key}.h`).toBeGreaterThan(0);
    }
  });

  it('③ BOX(1x) × 2 = 投放件与正本像素；正本 = 投放同名 @2x；宽 = 字数×64 + 2×16 留白', () => {
    const box = DIALOG_TITLE_BOX as unknown as Record<string, { w: number; h: number }>;
    for (const { key, snake, text } of KEYS) {
      const ship = resolve(SHIP_DIR, `ui_title_${snake}.png`);
      const master = resolve(MASTER_DIR, `ui_title_${snake}@2x.png`);
      expect(existsSync(ship), `投放件缺失 ui_title_${snake}.png`).toBe(true);
      expect(existsSync(master), `正本缺失 ui_title_${snake}@2x.png`).toBe(true);
      const s = pngSize(ship);
      const m = pngSize(master);
      expect(s.w, `${key} 投放宽`).toBe(box[key].w * 2);
      expect(s.h, `${key} 投放高`).toBe(box[key].h * 2);
      expect(m).toEqual(s); // 正本与投放像素完全相同（spec §3.2）
      expect(s.w).toBe(text.length * 64 * 2 + 16 * 2 * 2);
      expect(s.h).toBe(125 * 2);
    }
  });

  it('④ 目录计数恰 22（⛔ 无第 23 件、无漏件）', () => {
    expect(readdirSync(SHIP_DIR).filter((f) => /^ui_title_.*\.png$/.test(f)).length).toBe(22);
    expect(readdirSync(MASTER_DIR).filter((f) => /^ui_title_.*@2x\.png$/.test(f)).length).toBe(22);
  });

  it('⑤ carrier BITMAP_ASSETS：22 条字面登记且 path = detail/ui_title_<snake>（⛔ 无 fromEntries）', () => {
    const txt = readFileSync(CARRIER, 'utf8');
    const block = txt.match(/const BITMAP_ASSETS[\s\S]*?\n\};/);
    expect(block, 'BITMAP_ASSETS 定义未找到').not.toBeNull();
    // 剥行注释后再查（历史注释里有 fromEntries 退场说明，不算违规）。
    const code = block![0].replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(/Object\.fromEntries/);
    for (const { key, snake } of KEYS) {
      expect(
        code.includes(`[DIALOG_TITLE_TEXTURES.${key}]: { path: 'detail/ui_title_${snake}' }`),
        `BITMAP_ASSETS 缺字面条 ${key}`,
      ).toBe(true);
    }
  });

  it('⑥ carrier NO_TRIM_TEXTURE_IDS：22 条齐全（M2 变异判据）', () => {
    const txt = readFileSync(CARRIER, 'utf8');
    const m = txt.match(/const NO_TRIM_TEXTURE_IDS[\s\S]*?\]\);/);
    expect(m, 'NO_TRIM_TEXTURE_IDS 定义未找到').not.toBeNull();
    for (const { key } of KEYS) {
      expect(m![0].includes(`DIALOG_TITLE_TEXTURES.${key},`), `NO_TRIM 缺 ${key}`).toBe(true);
    }
  });

  it('⑦ harness MENU_FILE：22 条登记且路径 = /detail-assets/dialog-title/ui_title_<snake>@2x.png', () => {
    const txt = readFileSync(HARNESS, 'utf8');
    for (const { key, snake } of KEYS) {
      expect(
        txt.includes(
          `[DIALOG_TITLE_TEXTURES.${key}]: '/detail-assets/dialog-title/ui_title_${snake}@2x.png'`,
        ),
        `MENU_FILE 缺 ${key}`,
      ).toBe(true);
    }
  });
});
