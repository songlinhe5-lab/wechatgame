/**
 * `[WXG-T-614]` 倒计时结束弹窗 **ViewModel**（`ui-architecture-beads §5`）。
 *
 * 契约：只含展示所需字段；View 侧类型 `readonly`；⛔ 不含可被 View 回写的权威状态，
 * ⛔ View 不 import 快照 / shell / 任何游戏对象。本弹窗属**持续型**（`pressedButton` /
 * `watchingAd` / `failHint` 逐帧可变）⇒ 宿主把快照投影进**同一个预分配对象**，热路径零分配。
 *
 * 投影边界：布局 / 命中同源的 `PanelRect` **直接引用** `failPanelLayout()` 的缓存对象
 * （不复制坐标、不新建框）；文案一律取 `systems/fail-panel` 的常量与纯函数 ⇒ 与命中侧同源。
 */
import type { BeadsSnapshot } from '../game/state.js';
import type { ModalPhase } from '@wxgame/framework';
import { reviveBonusFor } from '../config/tuning/gameplay-timer.js';

import {
    FAIL_CALM_BTN_HINT,
    FAIL_CONFIRM_NO,
    FAIL_CONFIRM_TITLE,
    FAIL_CONFIRM_YES,
    FAIL_CONFIRM_MSG,
    FAIL_PANEL_TITLE,
    failConfirmLayout,
    failPanelHint,
    failPanelLabel,
    failPanelLayout,
    type FailConfirmAction,
    type FailPanelAction,
} from '../systems/fail-panel.js';
import type { PanelRect } from '../systems/pause-panel.js';
import { pressOffset } from './ui-theme.js';

/** 单枚钮的展示数据（4 个预分配槽，逐帧覆写：revive / calm-retry / retry / menu）。 */
export interface TimeoutButtonViewModel {
    readonly id: FailPanelAction;
    /** 绘制与命中共用的框（引用 `failPanelLayout` 缓存，⛔ 不复制）。 */
    readonly rect: PanelRect;
    /** 主行文案（「继续本关」/「重试本关」/「回主菜单」）。 */
    readonly label: string;
    /** 副行文案（仅续时钮；`''` = 不画）。 */
    readonly hint: string;
    /** 广告在播 ⇒ 主钮禁用态（可点性消失双通道：面 `woodFaceDisabled` + 字 60%）。 */
    readonly disabled: boolean;
    /** 是否处于按下态（模版底双钮在 `reduceMotion` 下仍需按下视觉反馈）。 */
    readonly pressed: boolean;
    /** 按下态 y 位移（投影时按 `reduceMotion` 算好，View 不再读全局设置）。 */
    readonly pressDy: number;
}

/** 整窗展示数据。 */
export interface TimeoutViewModel {
    /** 木牌框（含逐机 `dialogShiftY()` 位移；两档牌高不同）。 */
    readonly plate: PanelRect;
    /** `[WXG-T-1222]` 包 3：档位（`true` = medium 可续时 / `false` = short 仅重试，模版选档单源）。 */
    readonly reviveAvailable: boolean;
    /** `[WXG-T-1270]` 「从容一局」钮可见门（`true` = medium 含 calm 大钮，模版选档单源）。 */
    readonly calmOfferAvailable: boolean;
    /** `[WXG-T-1222]` 包 3：Q 弹动效相位/进度（`BeadsGame._failModal` 快照投影，恒名 `modalState` §20-3）。 */
    readonly modalState: ModalPhase;
    readonly modalProgress: number;
    readonly title: string;
    /** 仅重试档的说明行（`''` = 不画）。 */
    readonly subtitle: string;
    /** 副标中心 y（引用 `failPanelLayout` 单源）。 */
    readonly subtitleY: number;
    /** 一次性提示行中心 y（牌底留白带中线，引用布局单源）。 */
    readonly hintY: number;
    /** 一次性提示（广告不可用等；`''` = 不画）。 */
    readonly hint: string;
    readonly largeText: boolean;
    /** 预分配 4 槽，但只画 `buttonCount` 个（⛔ 不把陈旧槽画出来）。 */
    readonly buttonCount: number;
    readonly buttons: readonly TimeoutButtonViewModel[];
    /** dismiss ✕ 按下态。 */
    readonly dismissPressed: boolean;
    /** 在放弃确认态：Fail 弹窗 + confirm dialog 叠加显示。 */
    readonly confirming: boolean;
    readonly confirmPlate: PanelRect;
    readonly confirmTitle: string;
    readonly confirmMsg: string;
    /** 标题/说明文字锚（引用 `failConfirmLayout` 单源，⛔ View 不得私抄 tuning）。 */
    readonly confirmTitleY: number;
    readonly confirmMsgY: number;
    readonly confirmYesLabel: string;
    readonly confirmNoLabel: string;
    /** `[WXG-T-1222]` 包 3：放弃确认右上叉按下态（`pressedButton === 'confirm-close'`）。 */
    readonly confirmClosePressed: boolean;
    /** `[WXG-T-1209]` 减弱动效（木面族按下位移用；投影自快照，View 不读全局设置）。 */
    readonly reduceMotion: boolean;
    /** confirm 两按钮：左取消 / 右确定。`pressed` = `[WXG-T-1209]` 双钮按下态（同 `dismissPressed` 族）。 */
    readonly confirmButtons: readonly { id: FailConfirmAction; rect: PanelRect; label: string; pressed: boolean; }[];
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** 空框占位（模块级一份；首帧投影前的槽位引用，⛔ 不每帧新建）。 */
const EMPTY_RECT: PanelRect = { xMin: 0, yMin: 0, xMax: 0, yMax: 0 };

/** 预分配一张 VM（模块级一次；⛔ 每帧不得新建）。 */
export function createTimeoutViewModel(): Mutable<TimeoutViewModel> {
    const buttons: Mutable<TimeoutButtonViewModel>[] = [];
    for (let i = 0; i < 4; i += 1) {
        buttons.push({ id: 'retry', rect: EMPTY_RECT, label: '', hint: '', disabled: false, pressed: false, pressDy: 0 });
    }
    return {
        plate: EMPTY_RECT, reviveAvailable: false, calmOfferAvailable: false, modalState: 'closed', modalProgress: 0,
        title: '', subtitle: '', subtitleY: 0, hintY: 0, hint: '',
        largeText: false, buttonCount: 0, buttons,
        dismissPressed: false,
        confirming: false,
        confirmPlate: EMPTY_RECT,
        confirmTitle: FAIL_CONFIRM_TITLE,
        confirmMsg: FAIL_CONFIRM_MSG,
        confirmTitleY: 0,
        confirmMsgY: 0,
        confirmYesLabel: FAIL_CONFIRM_YES,
        confirmNoLabel: FAIL_CONFIRM_NO,
        confirmClosePressed: false,
        reduceMotion: false,
        confirmButtons: [
            { id: 'confirm-no', rect: EMPTY_RECT, label: FAIL_CONFIRM_NO, pressed: false },
            { id: 'confirm-yes', rect: EMPTY_RECT, label: FAIL_CONFIRM_YES, pressed: false },
        ],
    };
}

/**
 * 每帧把快照投影进**同一张** VM。零数组分配、零字符串分配
 * （文案全是模块级常量或同一引用；`pressOffset` 返回数）。
 */
export function updateTimeoutViewModel(vm: Mutable<TimeoutViewModel>, snap: BeadsSnapshot): void {
    const layout = failPanelLayout(snap.reviveAvailable, snap.calmOfferAvailable);
    vm.plate = layout.panel;
    vm.reviveAvailable = snap.reviveAvailable;
    vm.calmOfferAvailable = snap.calmOfferAvailable;
    // `[WXG-T-1222]` 包 3：Q 弹动效同源投影（`BeadsGame._failModal`；confirm 态共用同一时钟）。
    vm.modalState = snap.failModalState;
    vm.modalProgress = snap.failProgress;
    vm.dismissPressed = snap.pressedButton === 'dismiss';
    vm.title = FAIL_PANEL_TITLE;
    // 「本关已续时」仅在确实续过时（revived=true）时显示；未开广告能力导致的不可续时不得误显。
    vm.subtitle = snap.revived ? layout.subtitle : '';
    vm.subtitleY = layout.subtitleY;
    vm.hintY = layout.hintY;
    vm.hint = snap.failHint;
    vm.largeText = snap.largeText;
    vm.buttonCount = layout.buttons.length;
    for (let i = 0; i < layout.buttons.length; i += 1) {
        const b = layout.buttons[i]!;
        const slot = vm.buttons[i]! as Mutable<TimeoutButtonViewModel>;
        slot.id = b.id;
        slot.rect = b.rect;
        slot.label = failPanelLabel(b.id);
        slot.hint = b.id === 'revive'
            ? failPanelHint(reviveBonusFor(snap.timeTotal))
            : b.id === 'calm-retry' ? FAIL_CALM_BTN_HINT : '';
        slot.disabled = b.id === 'revive' && snap.watchingAd;
        slot.pressed = snap.pressedButton === b.id;
        slot.pressDy = pressOffset(slot.pressed, snap.reduceMotion);
    }
    // confirm 状态（从快照读 failConfirming）。
    vm.confirming = snap.failConfirming === true;
    vm.reduceMotion = snap.reduceMotion;
    if (vm.confirming) {
        const cl = failConfirmLayout();
        vm.confirmPlate = cl.plate;
        vm.confirmTitle = FAIL_CONFIRM_TITLE;
        vm.confirmMsg = FAIL_CONFIRM_MSG;
        vm.confirmTitleY = cl.titleY;
        vm.confirmMsgY = cl.msgY;
        vm.confirmClosePressed = snap.pressedButton === 'confirm-close';
        vm.confirmButtons[0]!.rect = cl.buttons[0]!.rect;
        vm.confirmButtons[1]!.rect = cl.buttons[1]!.rect;
        // `[WXG-T-1209]` 双钮按下态（绘制与命中同源 `pressedButton`，同 `dismissPressed` 族）。
        vm.confirmButtons[0]!.pressed = snap.pressedButton === 'confirm-no';
        vm.confirmButtons[1]!.pressed = snap.pressedButton === 'confirm-yes';
    }
}