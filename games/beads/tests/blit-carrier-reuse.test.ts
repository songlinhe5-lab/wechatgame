/**
 * WXG-T-1112 · blit 载体差分复用与热路径短路的**静态判据**。
 *
 * host 文件顶层 `import 'cc'`，Node 下不可导入（同 `blitdbg-switch.test.ts` 口径）⇒
 * 只能用源码门锁定改造形态。动机 = 真机分段读数 `位 10 ms` 为四段最大：旧实现
 * `beginFrame` 整池 `active=false` + `_borrow` 逐个 `=true` ⇒ 每渲染帧每珠 2 次完整
 * onEnable/onDisable 周期；稳态（拖动期 blit 数恒定）应零翻转。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOST = resolve(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    'cocos/assets/scripts/host/beads-blit-carrier.ts',
);

describe('WXG-T-1112 载体差分复用（静态门）', () => {
    const src = readFileSync(HOST, 'utf8');

    it('beginFrame 不再整池翻转：active=false 只允许出现在 endFrame 里', () => {
        const begin = src.slice(src.indexOf('beginFrame(): void'), src.indexOf('endFrame(): void'));
        expect(begin).not.toContain('node.active = false');
        // 尾段收尾契约：endFrame 存在且只关 [本帧, 上帧) 区间
        const end = src.slice(src.indexOf('endFrame(): void'));
        expect(end).toMatch(/for \(let i = this\._used; i < this\._usedPrev; i\+\+\)/);
        expect(end).toMatch(/if \(node\.active\) node\.active = false;/);
        // beginFrame 记录上帧量（差分基准）
        expect(begin).toContain('this._usedPrev = this._used;');
    });

    it('accept 热路径零 getComponent：组件引用改吃池位档案', () => {
        expect(src).toContain('private readonly _poolUiT: UITransform[] = [];');
        expect(src).toContain('private readonly _poolUiO: UIOpacity[] = [];');
        expect(src).toContain('const uiT = this._poolUiT[this._used - 1]!;');
        expect(src).toContain('const uiO = this._poolUiO[this._used - 1]!;');
        expect(src).not.toContain('getComponent(UITransform)!.setContentSize');
        expect(src).not.toContain('getComponent(UIOpacity)');
    });

    it('引擎无短路的写法必须本地加守卫：setPosition 与 getChildByName', () => {
        // 引擎 3.8.8 `Node.setPosition` 每次必走 invalidateChildren ⇒ 本地比较
        expect(src).toContain('if (lp.x !== px || lp.y !== py || lp.z !== 0) sp.node.setPosition(px, py, 0);');
        // 图集容器节点缓存，⛔ 每条 blit 一次 getChildByName
        expect(src).toContain('private _atlasNodeRef: Node | null = null;');
        expect(src).toContain('if (this._atlasNodeRef && this._atlasNodeRef.isValid) return this._atlasNodeRef;');
        // `[WXG-T-951 修订]` above 腿钉位改吃**池位钉位档案**（父节点 + 目标序都没变 ⇒ 零调用）。
        // 原写法「每帧先比 `getSiblingIndex` 再调」真机 `__BLITSTAT` 实测：详情页 921 条 blit 里
        // 908 条每帧都在重钉 ⇒ 每帧 ~80 万次数组搬移 = 「位」段 65ms（对局页同命令流 25 条 ⇒ 2ms）。
        expect(src).toContain('private readonly _poolPinParent: (Node | null)[] = [];');
        expect(src).toContain('private readonly _poolPinOrd: number[] = [];');
        // `[WXG-T-951 修订 · 钉位自愈]` 档案之外还吃「扰动帧 ⇒ 下帧全量重钉」旗标：档案只记本槽
        // 上次钉的（父, 序），**感知不到别人的钉位把自己挤动** ⇒ 第二次进同一页时全命中、零重钉
        // ⇒ 残留错序（用户 2026-12-11 实测「二进缺豆 + 没底色」）。旗标三处缺一不可。
        expect(src).toMatch(/if \(this\._pinSweep\s*\n\s*\|\| this\._poolPinParent\[slot\] !== parent \|\| this\._poolPinOrd\[slot\] !== sib\) \{/);
        expect(src).toContain('this._pinSweep = this._pinPerturbed;');
        expect(src).toContain('if (this._used !== this._usedPrev) this._pinPerturbed = true;');
        expect(src).toContain('if (!this._pinSweep) this._pinPerturbed = true;');
        expect(src).toContain('sp.node.setSiblingIndex(sib);');
        // ⛔ 旧形态（每帧先比 getSiblingIndex 再调）已退役
        expect(src).not.toContain('if (sp.node.getSiblingIndex() !== sib) sp.node.setSiblingIndex(sib);');
    });

    it('`[WXG-T-951 修订]` 图集新烘格帧末合批上传（⛔ 不得回到逐格 uploadData）', () => {
        // `Texture2D.uploadData` 是**整张重传**（本图集 1024×1536 ≈ 6.3 MB）⇒ 旧写法每烘一格传一次，
        // 首进详情页 `cells=12` = 同一帧同步上传 ~75 MB（用户报「第一次进去卡、第二次不卡」）。
        expect(src).toContain('private _atlasDirty = false;');
        expect(src).toContain('this._atlasDirty = true;');
        expect(src).toMatch(/if \(this\._atlasDirty && this\._atlasTex !== null\) \{[\s\S]{0,160}?this\._atlasTex\.uploadData\(this\._atlasCanvas as never\);/);
        // 整张图集上传全文件**只一处**（`_ensureAtlas` 传的是局部 `canvas`，不计）。
        expect((src.match(/uploadData\(this\._atlasCanvas as never\)/g) ?? []).length, '整张上传只能出现在帧末').toBe(1);
    });

    it('真机底 tile 压珠面：tile blit 走独立底层节点，⛔ 逐帧钉兄弟位（WXG-T-1122）', () => {
        expect(src).toContain('MASK_TILE_SUFFIX');
        expect(src).toContain('private _tileNodeRef: Node | null = null;');
        expect(src).toMatch(/const tileBlit = base !== undefined && cmd\.textureId\.endsWith\(MASK_TILE_SUFFIX\)/);
        // 逐帧 setSiblingIndex(0) 会让几百块 tile 触发父节点兄弟数组重排（真机 位 65ms）。
        expect(src).not.toMatch(/endsWith\(MASK_TILE_SUFFIX\)[\s\S]{0,260}setSiblingIndex\(0\)/);
    });

    it('setContentSize 必须按池位做等值门，⛔ 每条 blit 无条件写', () => {
        expect(src).toContain('private readonly _poolSizeW: number[] = [];');
        expect(src).toContain('private readonly _poolSizeH: number[] = [];');
        expect(src).toMatch(/this\._poolSizeW\.push\(0\)/);
        expect(src).toMatch(
            /if \(this\._poolSizeW\[slot\] !== drawW \|\| this\._poolSizeH\[slot\] !== drawH\) \{[\s\S]{0,160}?uiT\.setContentSize\(drawW, drawH\);[\s\S]{0,120}?this\._poolSizeW\[slot\] = drawW;/,
        );
        expect(src).not.toMatch(/^        uiT\.setContentSize\(drawW, drawH\);$/m);
    });

    it('_cell 命中不得拼字符串键：嵌套 Map + 容量上限口径不变', () => {
        expect(src).not.toContain('const key = `${maskId}|${base}`;');
        expect(src).toContain('private readonly _cells = new Map<string, Map<string, SpriteFrame>>();');
        expect(src).toContain('private _cellCount = 0;');
        expect(src).toContain('let byBase = this._cells.get(maskId);');
        expect(src).toContain('const hit = byBase?.get(base);');
        expect(src).toContain('if (this._cellCount >= ATLAS_COLS * ATLAS_ROWS)');
        expect(src).toContain('const idx = this._cellCount;');
        expect(src).toContain('this._cellCount++;');
        expect(src).toContain('cache.get(maskId, base)');
    });
});

/**
 * WXG-T-1172 · Focus Dim 真机腿（`Sprite.color` 乘暗）的**静态判据**（T-Fix-01）。
 *
 * spec §6 场景 4「真机池位不串味」：带 `dim` ⇒ RGB 同字节乘 `(1−dim)`、A=255、
 * `UIOpacity` 钉 255；读不到 `dim` ⇒ 颜色回白（跨帧复用不串味）。host 文件顶层
 * `import 'cc'` Node 下不可导入 ⇒ 沿用本文件既有源码门口径（WXG-T-1112/1122 先例）。
 */
describe('WXG-T-1172 Focus Dim 乘暗腿（静态门）', () => {
    const src = readFileSync(HOST, 'utf8');
    // accept 段边界：方法起点到下一个成员 `registerDynamicTexture`。
    const accept = src.slice(
        src.indexOf('accept(cmd: BlitCommand, x: number, y: number, blitParent?: unknown): void'),
        src.indexOf('registerDynamicTexture(textureId: string'),
    );

    it('池位 Color 终身复用：`new Color(255,255,255,255)` 只在创建段 push，accept 段 ⛔ new Color', () => {
        expect(src).toContain('private readonly _poolColor: Color[] = [];');
        expect(src).toContain('private readonly _poolTint: number[] = [];');
        expect(src).toContain('this._poolColor.push(new Color(255, 255, 255, 255));');
        expect(src).toContain('this._poolTint.push(255);');
        // 白值 Color 仅创建段两处（`[WXG-T-1257]` 扩容：常规池 `_borrow` + 世界池
        // `_acceptWorld` 懒建，各终身复用）；⛔ 每条 blit 上再构造。
        expect(src.match(/new Color\(255, 255, 255, 255\)/g)).toHaveLength(2);
        expect(accept).not.toContain('new Color(');
    });

    it('dim 读 + 等值短路：变更分支内 col.set(want,want,want,255) + sp.color = col', () => {
        expect(accept).toContain('const dim = tintFxDimRead(cmd.fx);');
        expect(accept).toContain('if (this._poolTint[slot] !== want) {');
        expect(accept).toMatch(
            /if \(this\._poolTint\[slot\] !== want\) \{[\s\S]{0,200}?col\.set\(want, want, want, 255\);[\s\S]{0,40}?sp\.color = col;/,
        );
    });

    it('无 dim ⇒ 白回位 255（跨帧复用不串味，spec §6 场景 4）', () => {
        expect(accept).toContain(
            'const want = dim !== undefined ? Math.max(0, Math.round((1 - dim) * 255)) : 255;',
        );
    });

    it('opacity 三元 dim ⇒ 255：⛔ dim 系数写入 UIOpacity（不透格底）', () => {
        expect(accept).toMatch(
            /const wantO = dim !== undefined\s*\?\s*255\s*:\s*cmd\.alpha === undefined \|\| cmd\.alpha === 1 \? 255 : Math\.round\(cmd\.alpha \* 255\);/,
        );
        // dim 腿的 UIOpacity 只允许钉死 255，⛔ 出现 (1 - dim) 系数。
        expect(accept).not.toMatch(/wantO[\s\S]{0,80}\(1 - dim\)/);
    });
});

/**
 * `[WXG-T-1257 · 方案 A]` 棋盘 GPU 节点级缩放（世界腿）的**静态判据**：
 * `setWorldTransform` 接线 + 等值门控、`sp.type` 等值短路、世界腿分流（先于 `_borrow`）、
 * `WorldKeyedSlotPool` / `WORLD_COORD_EPS` 接入、`endFrame` 世界池收口（K-256 零残留）、
 * 世界腿 ⛔ `setSiblingIndex`（K-230）。host 文件顶层 `import 'cc'` ⇒ 沿用源码门口径。
 */
describe('WXG-T-1257 棋盘世界腿（静态门）', () => {
    const src = readFileSync(HOST, 'utf8');
    // `_acceptWorld` 刻意声明在 `registerDynamicTexture` 之后（保 Focus Dim 切片边界）；
    // 方法体切片到下一个成员 `_cell`（⛔ 全文件切片会混入别处合法的 setSiblingIndex）。
    const accept = src.slice(
        src.indexOf('accept(cmd: BlitCommand, x: number, y: number, blitParent?: unknown): void'),
        src.indexOf('registerDynamicTexture(textureId: string'),
    );
    const world = src.slice(
        src.indexOf('private _acceptWorld(cmd: BlitCommand'),
        src.indexOf('private _cell(maskId: string'),
    );

    it('setWorldTransform 已实现：等值门控 setPosition/setScale，非法 scale 复位恒等', () => {
        expect(src).toContain('setWorldTransform(ox: number, oy: number, panX: number, panY: number, scale: number, active: boolean): void {');
        expect(src).toContain('const valid = active && Number.isFinite(scale) && scale > 0');
        // `[T-Fix-03]` panX/panY 有限性守卫：⛔ NaN/±Infinity 透传进 BlitLayer 节点位。
        expect(src).toContain('&& Number.isFinite(panX) && Number.isFinite(panY);');
        expect(src).toContain('this._layer.setPosition(wx, wy, 0);');
        expect(src).toContain('this._layer.setScale(ws, ws, 1);');
        // 非激活复位恒等态（spec §6 场景 4② / 场景 5）。
        expect(src).toContain('const wx = valid ? ox + panX : 0;');
        expect(src).toContain('const ws = valid ? scale : 1;');
    });

    it('sp.type 等值短路：wantType 比较，⛔ 无条件赋值', () => {
        expect(accept).toContain('const wantType = ns !== undefined ? Sprite.Type.SLICED : Sprite.Type.SIMPLE;');
        expect(accept).toContain('if (sp.type !== wantType) {');
        expect(accept).not.toMatch(/^        sp\.type = ns !== undefined/m);
    });

    it('世界腿分流先于 _borrow：worldActive && !clipOn && tint 腿 && 未容器化', () => {
        expect(accept).toContain(
            'if (this._worldActive && !this._clipOn && base !== undefined && unscooped) {',
        );
        expect(accept).toContain('return this._acceptWorld(cmd, frame, tileBlit);');
        // 分流必须在 `_borrow()` 之前（世界 blit 不借常规池）。
        expect(accept.indexOf('return this._acceptWorld')).toBeLessThan(accept.indexOf('const sp = this._borrow();'));
    });

    it('WorldKeyedSlotPool 与 WORLD_COORD_EPS 已接入；endFrame 含世界池收口（K-256）', () => {
        expect(src).toContain("from '../game/view/bead-tint-mask'");
        // `[WXG-T-1258]` 离屏滞后窗口接入：世界池以键表上限 + grace 窗口两参实例化
        //（快速缩放边缘格高频跨屏界 ⇒ ≤10 帧离屏零 active 翻转尖峰）。
        expect(src).toContain(
            'private readonly _worldPool = new WorldKeyedSlotPool(WORLD_POOL_KEY_CAP, WORLD_DEACTIVATE_GRACE_FRAMES);',
        );
        expect(src).toContain('WORLD_DEACTIVATE_GRACE_FRAMES');
        expect(world).toContain('mapWorldBlitToLocal(');
        expect(world).toContain('quantizeWorldSlotKey(');
        expect(world).toContain('> WORLD_COORD_EPS');
        expect(world).not.toContain('setSiblingIndex');
        expect(src).toContain('this._worldPool.beginFrame();');
        expect(src).toContain('if (this._worldActive) this._worldPool.endFrame(this._worldDeactivate, this._worldCanDefer);');
        expect(src).toContain('else this._worldPool.deactivateAll(this._worldDeactivate);');
    });

    it('`[T-Fix-01]` 屏内鬼影修复接线：_worldCanDefer 复用回调 + isWorldSlotOffscreen + 视口宽高缓存', () => {
        // 纯函数判据从 bead-tint-mask 共源导入（与 Node 单测同源，K-110）。
        expect(src).toContain('isWorldSlotOffscreen');
        // 判据回调 = 实例字段复用（⛔ 帧内建闭包 = 每帧一次分配）。
        expect(src).toContain('private readonly _worldCanDefer = (slot: number): boolean => {');
        // 吃池位档案：节点位置（局部中心）+ 尺寸档案 + 世界变换标量 + 视口宽高。
        expect(src).toMatch(/const p = sp\.node\.position;\s*\n\s*return isWorldSlotOffscreen\(/);
        expect(src).toContain('this._worldSizeW[slot]!, this._worldSizeH[slot]!,');
        expect(src).toContain('this._worldPanX, this._worldPanY, this._worldScale,');
        // 视口设计宽高在 setWorldTransform 缓存（|ox|×2 / |oy|×2），⛔ 每帧重算几何。
        expect(src).toContain('this._worldViewW = Math.abs(ox) * 2;');
        expect(src).toContain('this._worldViewH = Math.abs(oy) * 2;');
        // 读不到池位档案 ⇒ 安全回退 false（即帧停用，宁多停不鬼影）。
        expect(src).toContain('if (!sp) return false;');
    });
});

/**
 * `[WXG-T-1316]` 图集复用格清像素（静态门）。
 *
 * 病灶：溢出自愈 `beginFrame` 清空 `_cells` 并把 `_cellCount` 归零后，格号从 0 复用，而
 * `_cell` 只 `drawImage`（source-over）不先清格 ⇒ 新 sprite 的真透区（珠孔 / 槽心 / 圆角）
 * 透出上一轮旧像素 ⇒ 玩几关后「豆子全变不透明、底槽纹理串色」。
 */
describe('WXG-T-1316 图集复用格清像素（静态门）', () => {
    const src = readFileSync(HOST, 'utf8');
    const cell = src.slice(
        src.indexOf('private _cell(maskId: string'),
        src.indexOf('private _grayFrame('),
    );

    it('_cell 贴新 sprite 前必须按格清像素（clearRect 先于 drawImage，且用同一格矩形）', () => {
        expect(src).toContain('interface AtlasContext2DLike extends TintContext2DLike {');
        expect(src).toContain('clearRect(x: number, y: number, w: number, h: number): void;');
        expect(cell).toContain(
            'ctx.clearRect(dx, dy, MASK_CANONICAL_SIZE, MASK_CANONICAL_SIZE);\n        ctx.drawImage(sprite, dx, dy, MASK_CANONICAL_SIZE, MASK_CANONICAL_SIZE);',
        );
        expect(cell.indexOf('ctx.clearRect(')).toBeLessThan(cell.indexOf('ctx.drawImage(sprite'));
        // 图集只此一处贴新格；自愈清键路径仍在（清键 + 复用格清像素成对）。
        expect((src.match(/drawImage\(sprite, dx, dy, MASK_CANONICAL_SIZE, MASK_CANONICAL_SIZE\)/g) ?? []).length).toBe(1);
        expect(src).toContain('this._cells.clear();\n            this._cellCount = 0;');
    });

    /**
     * `[WXG-T-1316 同类排查收口]` 病灶只在「长驻画布 + 复用写入」这一组合上。载体全量核对结论：
     * 长驻离屏**只有图集一枚**（唯一写入点 = 已修的 `_cell`）；`_frostFrame` / `_bakeGrayFrame` /
     * `TintSpriteCache` 一律每次 `_createOffscreen` 现取现用（新建画布天然全透明 ⇒ 无残留），
     * 与 Canvas2D 侧 `bake-surface-impl` / `tint-blit-resolver` 同源。子域 `sharedCanvas` 宿主只
     * `uploadData` 不写像素，清屏由 `renderRank` 首笔全幅不透明底铺满保证（`opendata/render.test.ts`）。
     * 本门 = tripwire：将来若把某条腿改成复用 scratch 画布（托盘 / 金样缓存一类），必红。
     */
    it('长驻离屏只允许图集一枚，其余烘图腿一律每次新建画布（⛔ 复用不清的写法不得入场）', () => {
        expect(
            src.match(/private _\w*[Cc]anvas\w*:/g) ?? [],
            '新增长驻画布字段 ⇒ 该画布的每次写入都必须先按目标矩形 clearRect',
        ).toEqual(['private _atlasCanvas:']);
        // 两条烘图腿：缓存未命中才进来，画布现取现用。
        const frost = src.slice(src.indexOf('private _frostFrame('), src.indexOf('private _bakeGrayFrame('));
        const gray = src.slice(src.indexOf('private _bakeGrayFrame('), src.indexOf('private _ensureSliceBorder('));
        expect(frost).toContain('this._createOffscreen(');
        expect(gray).toContain('this._createOffscreen(');
        // `_createOffscreen` 必须是直通宿主新建（⛔ 内部尺寸缓存 / 池化 = 把 1316 病灶搬回框架腿）。
        expect(src).toContain(
            'private _createOffscreen(w: number, h: number): TintCanvasLike | null {\n        return createOffscreen(w, h, this._hostEnv);\n    }',
        );
    });
});
