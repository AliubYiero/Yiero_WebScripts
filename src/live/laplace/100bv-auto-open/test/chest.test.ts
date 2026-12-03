import { afterEach, describe, expect, it } from 'vitest';
import { findChest } from '../src/chest/chest.ts';

/** 「宝箱」按钮的图标 class 与实际交付的 svg 一致 */
const CHEST_ICON = 'tabler-icon-box';

/** 造一个带宝箱图标的按钮 */
const createChestButton = (label: string): HTMLButtonElement => {
    const button = document.createElement('button');
    const icon = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'svg',
    );
    icon.setAttribute('class', CHEST_ICON);
    button.appendChild(icon);

    const text = document.createElement('span');
    text.textContent = label;
    button.appendChild(text);

    document.body.appendChild(button);
    return button;
};

afterEach(() => {
    document.body.innerHTML = '';
});

describe('findChest', () => {
    it('没有宝箱按钮时返回 null', () => {
        expect(findChest()).toBeNull();
    });

    it('找到「宝箱 3」并读出数量', () => {
        const button = createChestButton('宝箱 3');

        const target = findChest();

        expect(target?.button).toBe(button);
        expect(target?.count).toBe(3);
    });

    it('数量为 0 的宝箱会被忽略', () => {
        createChestButton('宝箱 0');

        expect(findChest()).toBeNull();
    });

    it('文案不以「宝箱」开头时忽略', () => {
        createChestButton('背包 3');

        expect(findChest()).toBeNull();
    });

    it('按钮被禁用时忽略', () => {
        const button = createChestButton('宝箱 3');
        button.disabled = true;

        expect(findChest()).toBeNull();
    });

    it('图标不在按钮里时返回 null', () => {
        const icon = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'svg',
        );
        icon.setAttribute('class', CHEST_ICON);
        document.body.appendChild(icon);

        expect(findChest()).toBeNull();
    });

    it('文本里没有数字时数量按 0 返回', () => {
        const button = createChestButton('宝箱');

        expect(findChest()?.button).toBe(button);
        expect(findChest()?.count).toBe(0);
    });
});
