import {
    ARIA_CURRENT_SELECTOR,
    DOCK_LABEL,
    SEL,
} from '../const/selector.ts';
import { NAV_COOLDOWN } from '../const/timing.ts';
import { hit } from './hit.ts';

/**
 * 点击底部导航栏中带指定文案的标签
 *
 * @param label 标签文案, 如「主页」「市场」
 * @returns 是否真的发出了点击 (找不到标签或还在冷却时为 false)
 */
export const clickTab = (label: string): boolean => {
    const tabs = document.querySelectorAll<HTMLElement>(SEL.dockTab);
    for (const tab of tabs) {
        if ((tab.textContent || '').includes(label)) {
            return hit(tab, NAV_COOLDOWN);
        }
    }
    return false;
};

/**
 * 读取导航栏上未读角标的数字
 *
 * @returns 角标数量, 读不到时按 0 处理
 */
export const readBadge = (): number => {
    const badge = document.querySelector(SEL.dockBadge);
    const count = Number.parseInt(
        (badge?.textContent || '').replace(/\D/g, ''),
        10,
    );
    return Number.isFinite(count) ? count : 0;
};

/**
 * 取当前处于激活状态的导航标签
 *
 * @returns 没有激活标签时返回 null
 */
export const getActiveTab = (): HTMLElement | null =>
    document.querySelector<HTMLElement>(
        SEL.dockTab + ARIA_CURRENT_SELECTOR,
    );

/**
 * 当前激活的导航标签是否属于指定文案
 *
 * @param label 标签文案, 如「主页」「市场」
 */
export const isActiveTab = (label: string): boolean => {
    const active = getActiveTab();
    if (!active) return false;
    return (active.textContent || '').includes(label);
};

/**
 * 当前是否停在主页标签
 */
export const isOnHomeTab = (): boolean =>
    isActiveTab(DOCK_LABEL.home);
