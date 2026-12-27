/**
 * UiRoot — UI 组合根（ADR-0032 §6，UI-25 / UI-50）。
 *
 * 职责只有三件：持有 {@link Navigator}、自下而上画可见路由、最后画调试层。
 * UI-50 起本根是**唯一绘制入口**（壳的 `buildRenderModel` 只调这里）：基础页路由的
 * `draw` 绑到既有视图函数（`buildMetaView` / `play-binding::renderPlayPage`），覆盖层内容
 * 仍由基础页的 View 分支画（见 `phase-route-binder.ts` 头注边界 ①）。
 *
 * 热路径零分配：可见集写进调用方持有数组；调试数据由宿主复用同一对象。
 */
import { Navigator, UI_DEBUG_SCOPE_ID, clamp01, type Route } from '@wxgame/framework';
import type { RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_W, liveDesignHeight } from '../config/tuning/layout.js';

import { drawPerfOverlay } from '../view/debug-layer.js';
import { drawToast } from '../view/toast-view.js';
import { UI_SCRIM, scrimFill, type UiScrimRgb } from '../view/ui-theme.js';
import type { BeadsPalette } from '../view/palette.js';
import type { UiHost } from './ui-host.js';

/**
 * 可绘制路由：`draw` 只读 ViewModel，与 `Scene` 生命周期正交。
 *
 * `[WXG-T-440 / ADR-0033 边界②]` 有了 `presenter` 之后，`modal` 路由同时是**命中单元**：
 * 「哪个面板该响应哪颗钮」与「哪个面板画在哪一层」出自**同一张路由表**，⛔ 不再两处真源。
 */
export interface UiRoute extends Route {
    draw(builder: RenderModelBuilder): void;
    /** 命中并派发（`true` = 已消费）。仅 `modal` 路由需要；缺省 = 不参与命中链。 */
    presenter?(x: number, y: number): boolean;
    /**
     * `[WXG-T-1029]` **显式声明才由 UiRoot 注入蒙版**（平级前置容器 `{name}:scrim`；容器禁止
     * 嵌套 DEC-8①；T-1028 通道翻转后蒙版若留在弹窗容器 Graphics 会抬到背板位图之上罩暗弹窗）。
     * `[WXG-T-1097]` 相位面板的「无容器内位图腿」前提已被位图木牌推翻（fail 木牌九宫格 /
     * clear 结算板皆为 blit ⇒ 容器 Graphics 内联蒙版罩暗位图，用户真机报「蒙版在上层」）⇒
     * 有位图腿的相位路由（fail/clear）改声明本字段并撤视图内联蒙版；全矢量面板
     * （pause/sprint-settle/finish）同通道按绘制序自洽，仍不声明防双份。
     */
    scrimAlpha?: number;
    /**
     * `[WXG-T-1097]` 蒙版 rgb 族（缺省 = `UI_SCRIM.overlay`，meta 弹窗档）。相位面板历史用
     * `UI_SCRIM.canvas` ⇒ 声明路由须同参声明本字段，视觉逐字节不变（金样色键可证）。
     */
    scrimRgb?: UiScrimRgb;
    /**
     * `[WXG-T-1217]` 遮罩动态进度（`DialogTemplate` 路由注入，`dialogRouteScrim` 产出）：
     * `UiRoot.draw` 发蒙版前乘 `clamp01(scrimProgress())` ⇒ 弹窗淡入淡出期遮罩同比渐变。
     * 缺省恒 `1`（既有路由零变）；`<= 0` 跳过整个 `{name}:scrim` 容器。
     */
    scrimProgress?: () => number;
}

export class UiRoot {
    readonly nav = new Navigator();
    /** 可见集复用数组（`visibleRoutes` 写入，不新建）。 */
    private readonly _visible: UiRoute[] = [];

    constructor(private readonly _host: UiHost) { }

    push(route: UiRoute): void {
        this.nav.push(route);
    }

    pop(): UiRoute | undefined {
        return this.nav.pop() as UiRoute | undefined;
    }

    /** 推进路由生命周期（`SceneStack.update` 只跑栈顶）。 */
    update(dt: number): void {
        this.nav.update(dt);
    }

    /**
     * `[WXG-T-440 / ADR-0033 边界②]` 命中链：从**栈顶向下**找带 `presenter` 的路由。
     *
     * 屏障语义（`input-control §2.3`「面板相位仅面板按钮」）：只要栈上存在 `modal` 路由，
     * **空点也算消费** —— 面板外点击零响应，且绝不漏给底下的页面命中。
     *
     * @returns `true` = 本次点击已由栈上面板接管（调用方不得再派发）。
     */
    hitTest(x: number, y: number): boolean {
        const routes = this.nav.routes;
        for (let i = routes.length - 1; i >= 0; i -= 1) {
            const route = routes[i] as UiRoute;
            if (route.presenter) route.presenter(x, y);
            if (route.kind === 'modal') return true; // 屏障：modal 在场 ⇒ 一律消费
        }
        return false;
    }

    /** 自下而上画可见路由，最后画调试层（盖住所有路由）。 */
    draw(builder: RenderModelBuilder, palette: BeadsPalette): void {
        const routes = this.nav.visibleRoutes(this._visible) as UiRoute[];
        // `[WXG-T-601]` 弹窗可叠（`levels → level-detail` / `settings → skins`）；弹窗 = 整屏遮罩 + 居中纸面板
        // ⇒ 底下那张被**完全覆盖**，多画只会多压一层遮罩（画面偏黑）。只画栈顶一张（⛔ 不再逐张调 `modal`）。
        let topModal = -1;
        for (let i = routes.length - 1; i >= 0; i -= 1) {
            if (routes[i]!.kind === 'modal') {
                topModal = i;
                break;
            }
        }
        for (let i = 0; i < routes.length; i++) {
            const route = routes[i]!;
            if (route.kind === 'modal' && i !== topModal) continue;
            // `[UI-60 P1 / ADR-0033 DEC-1]` **弹窗 = 独立渲染容器**：容器自带 Graphics /
            // BlitLayerUI / Labels 三条通道，整棵排在页面命令之上 ⇒ 遮罩（Graphics）连同面板
            // 文字、位图腿一起压住底页（WXG-T-325 真机「设置页不在最上面」的修法）。
            // 页面路由仍走默认层：默认五通道恒在容器树之下 ⇒ 等价于 DEC-9② 的「合一个容器」降级杆，
            // 且菜单页的 19 处位图腿归属（`BlitLayerUI`）与裁切蒙版逐字不变。
            if (route.kind === 'modal') {
                // `[WXG-T-1029]` 蒙版平级前置容器（先出现 ⇒ 内核懒建序 ⇒ 整棵在弹窗容器之下）：
                // 压得住底页（容器树在全局 UiContainers 末位）、又压不住弹窗位图（T-1028 起
                // 位图通道在 Graphics 之前）。仅 route 显式声明 scrimAlpha 才发（相位面板自带
                // 伸缩蒙版，⛔ 防双份）；容器禁止嵌套（DEC-8①）⇒ ⛔ 不得放进弹窗容器内发。
                if (route.scrimAlpha !== undefined) {
                    // `[WXG-T-1217]` 动态遮罩：缺省恒 1（既有路由逐字节不变）；`<=0` 整容器跳过。
                    const p = route.scrimProgress !== undefined ? clamp01(route.scrimProgress()) : 1;
                    const alpha = route.scrimAlpha * p;
                    if (alpha > 0) {
                        builder.beginContainer(`${route.name}:scrim`);
                        builder.rect(-1500, 0, DESIGN_W + 3000, liveDesignHeight(), {
                            fill: scrimFill(route.scrimRgb ?? UI_SCRIM.overlay, alpha),
                        });
                        builder.endContainer();
                    }
                }
                builder.beginContainer(route.name);
                route.draw(builder);
                builder.endContainer();
            } else {
                route.draw(builder);
            }
        }
        const toast = this._host.toastState?.();
        if (toast !== undefined && toast.text !== '' && toast.alpha > 0.01) {
            builder.beginContainer('toast');
            drawToast(builder, toast.text, toast.tone, toast.alpha, toast.dy, toast.largeText);
            builder.endContainer();
        }
        const d = this._host.debugState();
        // `[ADR-0033 §S1]` 调试层走**恒置顶容器**（`bindings.ts` 把它登记为 `topMost`）⇒
        // 弹窗容器再怎么新建也压不住它。关掉时一条命令都不发（生产零开销、金样本零漂移）。
        if (d.enabled) builder.beginContainer(UI_DEBUG_SCOPE_ID);
        drawPerfOverlay(builder, palette, d.enabled, d.frameMs, d.phase, d.level, d.detail, d.drawMs, d.paintCalls, d.commands, d.breakdown, d.tickMs, d.engineDrawMs, d.idleMs, d.expanded, d.debugFlags, d.heapUsedBytes ?? 0, d.heapTotalBytes ?? 0);
        if (d.enabled) builder.endContainer();
    }
}
