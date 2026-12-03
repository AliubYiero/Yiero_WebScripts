import { SEL } from '../const/selector.ts';
import { UI_INTERVAL } from '../const/timing.ts';
import { autoOpener } from '../core/autoOpener.ts';
import { countClaimable } from '../market/claim.ts';
import { runtimeState } from '../store/runtimeState.ts';
import { injectUiStyle } from './uiStyle.ts';

/** 领取按钮的 class */
const CLAIM_BUTTON_CLASS = 'laplace-100bv-claim';

/** 市场页的领取按钮 */
let claimBtn: HTMLButtonElement | null = null;

/** UI 刷新定时器 */
let uiTimer: ReturnType<typeof setInterval> | null = null;

/** 创建领取按钮并挂到市场 section 的 header 上 */
const ensureClaimButton = (section: Element): HTMLButtonElement => {
    if (claimBtn?.isConnected) return claimBtn;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = CLAIM_BUTTON_CLASS;
    button.addEventListener('click', () => {
        void autoOpener.claimAll();
    });

    (section.querySelector('header') ?? section).appendChild(button);
    claimBtn = button;

    return button;
};

/**
 * 刷新市场页的「一键领取」按钮
 *
 * 只在市场页存在商品卡片时注入; 按钮文案带当前可领取数量。
 */
export const maintainClaimButton = (): void => {
    const section = document
        .querySelector(SEL.offer)
        ?.closest('section');

    if (!section) {
        claimBtn = null;
        return;
    }

    const button = ensureClaimButton(section);
    const claiming = runtimeState.isClaiming;
    const count = countClaimable();

    button.disabled = claiming || count === 0;
    button.style.opacity = button.disabled ? '.5' : '.9';
    button.textContent = claiming
        ? '领取中…'
        : `一键领取（${count}）`;
};

/** 启动「一键领取」按钮的定时刷新 */
export const startClaimAllButton = (): void => {
    stopClaimAllButton();
    injectUiStyle();
    maintainClaimButton();
    uiTimer = setInterval(maintainClaimButton, UI_INTERVAL);
};

/** 停止「一键领取」按钮的定时刷新 */
export const stopClaimAllButton = (): void => {
    if (uiTimer === null) return;
    clearInterval(uiTimer);
    uiTimer = null;
};
