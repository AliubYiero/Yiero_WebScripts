import {
    DOCK_LABEL,
    findActiveTab,
    findDockTab,
    readDockBadge,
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
    const tab = findDockTab(label);
    if (tab === null) return false;
    return hit(tab, NAV_COOLDOWN);
};

/**
 * 读取市场标签上角标的数字
 *
 * @returns 角标数量, 读不到时按 0 处理
 */
export const readBadge = (): number => readDockBadge();

/**
 * 取当前处于激活状态的导航标签
 *
 * @returns 没有激活标签时返回 null
 */
export const getActiveTab = (): HTMLElement | null => findActiveTab();

/**
 * 当前激活的导航标签是否属于指定文案
 *
 * @param label 标签文案, 如「主页」「市场」
 */
export const isActiveTab = (label: string): boolean => {
    const active = getActiveTab();
    if (active === null) return false;
    return (active.textContent ?? '').includes(label);
};

/**
 * 当前是否停在主页标签
 */
export const isOnHomeTab = (): boolean =>
    isActiveTab(DOCK_LABEL.home);
