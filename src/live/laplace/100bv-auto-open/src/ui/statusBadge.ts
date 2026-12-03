import { UI_INTERVAL } from '../const/timing.ts';
import { autoOpener } from '../core/autoOpener.ts';
import { runtimeState } from '../store/runtimeState.ts';
import { autoOpenConfig } from '../store/userConfigStore.ts';
import { injectUiStyle } from './uiStyle.ts';

/** 徽章元素的 class */
const BADGE_CLASS = 'laplace-100bv-badge';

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
