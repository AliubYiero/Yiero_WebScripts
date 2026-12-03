import { autoOpenConfig } from '../store/userConfigStore.ts';

/**
 * 元素当前是否可以被点击
 *
 * 既要挂在文档上、没被 disabled, 也要真的占位 (排除隐藏元素)。
 *
 * @param element 目标元素
 */
export const canClick = (element: HTMLElement): boolean =>
    element.isConnected &&
    !(element as HTMLButtonElement).disabled &&
    element.getAttribute('aria-disabled') !== 'true' &&
    element.getClientRects().length > 0;

/**
 * 在元素上触发一次点击
 *
 * 默认直接用 `element.click()`; 打开「指针事件点击」配置后改为
 * 手动派发完整的指针 / 鼠标事件序列, 用于页面只监听底层事件的情况。
 *
 * @param element 目标元素
 */
export const tap = (element: HTMLElement): void => {
    if (!autoOpenConfig.pointerEventsStore.value) {
        element.click();
        return;
    }

    const rect = element.getBoundingClientRect();
    const mouseInit: MouseEventInit = {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
        button: 0,
    };
    const pointerInit: PointerEventInit = {
        ...mouseInit,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
    };

    element.dispatchEvent(
        new PointerEvent('pointerdown', {
            ...pointerInit,
            buttons: 1,
        }),
    );
    element.dispatchEvent(
        new MouseEvent('mousedown', { ...mouseInit, buttons: 1 }),
    );
    element.dispatchEvent(
        new PointerEvent('pointerup', { ...pointerInit, buttons: 0 }),
    );
    element.dispatchEvent(
        new MouseEvent('mouseup', { ...mouseInit, buttons: 0 }),
    );
    element.dispatchEvent(
        new MouseEvent('click', { ...mouseInit, buttons: 0 }),
    );
};
