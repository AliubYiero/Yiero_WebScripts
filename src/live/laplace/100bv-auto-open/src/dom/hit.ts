import { debugLog } from '../util/logger.ts';
import { canClick, tap } from './click.ts';

/** 节点 → 上一次点击的时间戳 */
const lastHitAt = new WeakMap<Element, number>();

/**
 * 按冷却时间点击元素
 *
 * 元素不可点击、或还在冷却里时什么都不做。
 *
 * @param element 目标元素
 * @param cooldown 冷却时间 (ms), 传 0 表示不限
 * @returns 本次是否真的点了
 */
export const hit = (
    element: HTMLElement,
    cooldown: number,
): boolean => {
    if (!canClick(element)) return false;

    const now = performance.now();
    const previous = lastHitAt.get(element);
    if (
        cooldown &&
        previous !== undefined &&
        now - previous < cooldown
    ) {
        return false;
    }

    lastHitAt.set(element, now);
    tap(element);
    debugLog('hit', element);
    return true;
};

/**
 * 点击选择器命中的第一个元素
 *
 * @param selector 选择器
 * @param cooldown 冷却时间 (ms)
 * @param onHit 点击成功后的回调
 * @returns 选择器是否命中了可点击元素
 */
export const clickFirst = (
    selector: string,
    cooldown: number,
    onHit?: () => void,
): boolean => {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element || !canClick(element)) return false;

    if (hit(element, cooldown)) onHit?.();
    return true;
};
