#!/usr/bin/env node
/**
 * 局内 L2 多主题纹理离线灰阶去色脚本（基于仓库已安装的 `sharp`）。
 *
 * 边界约定：
 * - 仅处理局内对局页专用的 8 件 L2 纹理；
 * - 局外与弹窗通用的 `ui_btn_confirm_9s.png` / `ui_btn_cancel_9s.png` / `ui_content_box_9s.png`
 *   严禁原地覆写，保持原版烘焙彩色；其中局内按钮 `ui_play_btn_9s.png` 由 `ui_btn_confirm_9s.png`
 *   只读派生为独立灰阶文件；
 * - 严格保留原始宽高与 alpha 通道，绝不触碰任何 `.meta` / `.scene` / `.prefab`；
 * - 对不透明像素（alpha >= 16）采用 Rec.709 亮度并按 p2..p98 稳健分位线性映射至目标明度区间
 *   （深木/主钮底纹 175–238，浅亚麻胶囊底纹 185–240），避免暗部死黑与高光过曝；
 * - 已是中性灰阶的原地文件自动跳过（避免重复量化损耗），`--force` 可强制重编。
 *
 * 用法：node tools/scripts/convert-l2-ui-grayscale.mjs [--dry-run] [--force]
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');
const TEX_DIR = path.join(REPO_ROOT, 'games/beads/cocos/assets/textures');
const DRY_RUN = process.argv.includes('--dry-run');
const FORCE = process.argv.includes('--force');

/** 仅限局内 L2 专用资产清单（8 件）；弹窗/局外/L1 资产严禁入表。 */
const L2_TARGETS = [
    // 深木/内槽/局内专用木钮族（目标亮度 175–238）
    { src: 'detail/ui_tray_outer_9s.png', dst: 'detail/ui_tray_outer_9s.png', lo: 175, hi: 238 },
    { src: 'detail/ui_tray_inner_9s.png', dst: 'detail/ui_tray_inner_9s.png', lo: 175, hi: 238 },
    { src: 'detail/ui_powerup_card_9s.png', dst: 'detail/ui_powerup_card_9s.png', lo: 175, hi: 238 },
    { src: 'detail/ui_hud_timer_wood.png', dst: 'detail/ui_hud_timer_wood.png', lo: 175, hi: 238 },
    // 独立派生：从原版烘焙彩色 ui_btn_confirm_9s.png 只读生成局内专用灰阶 ui_play_btn_9s.png
    { src: 'detail/ui_btn_confirm_9s.png', dst: 'detail/ui_play_btn_9s.png', lo: 175, hi: 238 },
    // 浅亚麻胶囊族（目标亮度 185–240）
    { src: 'play_opening_tag_9s.png', dst: 'play_opening_tag_9s.png', lo: 185, hi: 240 },
    { src: 'play_assist_badge_9s.png', dst: 'play_assist_badge_9s.png', lo: 185, hi: 240 },
    { src: 'play_hint_bubble_9s.png', dst: 'play_hint_bubble_9s.png', lo: 185, hi: 240 },
];

async function convertOne({ src, dst, lo, hi }) {
    const srcAbs = path.join(TEX_DIR, src);
    const dstAbs = path.join(TEX_DIR, dst);
    if (!fs.existsSync(srcAbs)) {
        throw new Error(`Missing source texture: ${src}`);
    }
    const beforeSize = fs.existsSync(dstAbs) ? fs.statSync(dstAbs).size : 0;
    const { data, info } = await sharp(srcAbs)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

    const pixelCount = info.width * info.height;
    let maxChroma = 0;
    const lumas = [];
    for (let i = 0; i < pixelCount; i++) {
        const off = i * 4;
        const a = data[off + 3];
        if (a < 16) continue;
        const r = data[off];
        const g = data[off + 1];
        const b = data[off + 2];
        const chroma = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
        if (chroma > maxChroma) maxChroma = chroma;
        lumas.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
    }

    if (!FORCE && src === dst && maxChroma <= 2) {
        console.log(`[SKIP gray] ${dst.padEnd(32)} ${info.width}x${info.height}  ${beforeSize}B`);
        return { beforeSize, afterSize: beforeSize };
    }

    lumas.sort((a, b) => a - b);
    const pLo = lumas.length > 0 ? lumas[Math.floor(lumas.length * 0.02)] : 0;
    const pHi = lumas.length > 0 ? lumas[Math.min(lumas.length - 1, Math.floor(lumas.length * 0.98))] : 255;
    const span = Math.max(1, pHi - pLo);

    const out = Buffer.from(data);
    let minOut = 255;
    let maxOut = 0;
    for (let i = 0; i < pixelCount; i++) {
        const off = i * 4;
        const a = out[off + 3];
        if (a === 0) {
            out[off] = 0;
            out[off + 1] = 0;
            out[off + 2] = 0;
            continue;
        }
        const l = 0.2126 * out[off] + 0.7152 * out[off + 1] + 0.0722 * out[off + 2];
        const t = Math.max(0, Math.min(1, (l - pLo) / span));
        const mapped = Math.round(lo + t * (hi - lo));
        out[off] = mapped;
        out[off + 1] = mapped;
        out[off + 2] = mapped;
        if (a >= 16) {
            if (mapped < minOut) minOut = mapped;
            if (mapped > maxOut) maxOut = mapped;
        }
    }

    const encoded = await sharp(out, {
        raw: { width: info.width, height: info.height, channels: 4 },
    })
        .png({ palette: true, quality: 95, compressionLevel: 9 })
        .toBuffer();

    if (!DRY_RUN) {
        fs.writeFileSync(dstAbs, encoded);
    }

    const delta = encoded.length - beforeSize;
    console.log(
        `${DRY_RUN ? '[DRY] ' : ''}${dst.padEnd(34)} ${info.width}x${info.height}  ` +
        `src[${pLo.toFixed(0)}..${pHi.toFixed(0)}] -> gray[${minOut}..${maxOut}]  ` +
        `${beforeSize}B -> ${encoded.length}B (${delta >= 0 ? '+' : ''}${delta}B)`,
    );
    return { beforeSize, afterSize: encoded.length };
}

let totalBefore = 0;
let totalAfter = 0;
for (const item of L2_TARGETS) {
    const r = await convertOne(item);
    totalBefore += r.beforeSize;
    totalAfter += r.afterSize;
}
const diff = totalAfter - totalBefore;
console.log(
    `Total (${L2_TARGETS.length} files): ${totalBefore}B -> ${totalAfter}B (${diff >= 0 ? '+' : ''}${diff}B)`,
);
