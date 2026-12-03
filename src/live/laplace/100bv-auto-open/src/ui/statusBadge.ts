import { UI_INTERVAL } from '../const/timing.ts';
import { readAnchorFailures } from '../core/anchorHealth.ts';
import { autoOpener } from '../core/autoOpener.ts';
import { runtimeState } from '../store/runtimeState.ts';
import { autoOpenConfig } from '../store/userConfigStore.ts';
import { injectUiStyle } from './uiStyle.ts';

/** 徽章元素的 class */
const BADGE_CLASS = 'laplace-100bv-badge';

/** 锚点失效时追加的 class */
const BADGE_BROKEN_CLASS = 'laplace-100bv-badge-broken';

/** 徽章元素 */
let badge: HTMLElement | null = null;

/** 上一次写入的文案, 避免每帧都写 DOM */
let badgeText = '';

/** UI 刷新定时器 */
let uiTimer: ReturnType<typeof setInterval> | null = null;

/** 创建徽章元素并挂到 body 上 */
const ensureBadge = (): HTMLElement => {
    if (badge?.isConnected) return badge;

    badge = document.createElement('div');
    badge.className = BADGE_CLASS;
    document.body.appendChild(badge);
    badgeText = '';

    return badge;
};

/**
 * 刷新右下角的状态徽章
 *
 * 关闭「显示状态徽章」配置时只隐藏, 不重建元素。
 */
export const renderBadge = (): void => {
    const element = ensureBadge();

    if (!autoOpenConfig.showBadgeStore.value) {
        element.style.display = 'none';
        return;
    }
    element.style.removeProperty('display');

    const failures = readAnchorFailures();
    element.classList.toggle(BADGE_BROKEN_CLASS, failures.length > 0);

    if (failures.length > 0) {
        // 失效时把计数让位给真正的原因: 用户看到红徽章才知道是
        // 选择器坏了, 而不是脚本在跑却没干活。
        const labels = failures
            .map((failure) => failure.label)
            .join('、');
        const text = `⚠ 锚点失效: ${labels} (选择器可能已过期)`;

        if (text === badgeText) return;
        badgeText = text;
        element.textContent = text;
        return;
    }

    const { packs, claimed, chests } = runtimeState.snapshot;
    const status = autoOpener.running ? '▶ 自动开包' : '⏸ 已暂停';
    const text = `${status} · 开 ${packs} · 领 ${claimed} · 箱 ${chests}`;

    if (text === badgeText) return;
    badgeText = text;
    element.textContent = text;
};

/** 启动状态徽章的定时刷新 */
export const startStatusBadge = (): void => {
    stopStatusBadge();
    injectUiStyle();
    renderBadge();
    uiTimer = setInterval(renderBadge, UI_INTERVAL);
};

/** 停止状态徽章的定时刷新 */
export const stopStatusBadge = (): void => {
    if (uiTimer === null) return;
    clearInterval(uiTimer);
    uiTimer = null;
};
