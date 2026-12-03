import { SEL } from '../const/selector.ts';
import { canClick } from '../dom/click.ts';

/** 宝箱按钮及其数量 */
export interface ChestTarget {
    /** 宝箱按钮 */
    button: HTMLButtonElement;
    /** 按钮上显示的数量, 读不到时为 0 */
    count: number;
}

/**
 * 找右上角的「宝箱 N」按钮
 *
 * 按钮文字必须以「宝箱」开头, 数量为 0 的会被忽略。
 *
 * @returns 找不到可点击的宝箱按钮时返回 null
 */
export const findChest = (): ChestTarget | null => {
    const icons = document.querySelectorAll(SEL.chestIcon);
    for (const icon of icons) {
        const button = icon.closest('button');
        if (!button || !canClick(button)) continue;

        const text = (button.textContent || '').trim();
        if (!text.startsWith('宝箱')) continue;

        const count = Number.parseInt(text.replace(/\D/g, ''), 10);
        if (Number.isFinite(count) && count <= 0) continue;

        return {
            button,
            count: Number.isFinite(count) ? count : 0,
        };
    }
    return null;
};
