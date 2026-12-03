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
 * 点击定位函数给出的目标
 *
 * 定位函数返回的是元素或 null, 所以这里直接收元素; 该元素当前可点
 * 即为「这一帧有活」, 即便实际点击被冷却挡下也算。
 *
 * @param element 定位函数的返回值
 * @param cooldown 冷却时间 (ms)
 * @param onHit 点击成功后的回调
 * @returns 目标是否存在且可点击
 */
export const hitTarget = (
    element: HTMLElement | null,
    cooldown: number,
    onHit?: () => void,
): boolean => {
    if (element === null || !canClick(element)) return false;

    if (hit(element, cooldown)) onHit?.();
    return true;
};
