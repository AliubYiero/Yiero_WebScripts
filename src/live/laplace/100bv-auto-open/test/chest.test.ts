import { afterEach, describe, expect, it } from 'vitest';
import { findChest } from '../src/chest/chest.ts';
import {
    BOX_SVG,
    chestButtonHtml,
    GOLD_CHEST_SVG,
    mountHtml,
    mountMarket,
    offerCardHtml,
    specialClaimHtml,
} from './fixtures/marketDom.ts';

afterEach(() => {
    document.body.innerHTML = '';
});

describe('findChest', () => {
    it('没有宝箱按钮时返回 null', () => {
        expect(findChest()).toBeNull();
    });

    it('找到「宝箱 17」并读出数量', () => {
        mountHtml(chestButtonHtml());

        const target = findChest();

        expect(target?.button.textContent).toContain('宝箱');
        expect(target?.count).toBe(17);
    });

    it('站点把图标换成内联 svg 后照样认得出', () => {
        mountHtml(chestButtonHtml('宝箱19'));

        const target = findChest();

        expect(target?.count).toBe(19);
    });

    it('老版 tabler 图标的宝箱也能认', () => {
        mountHtml(chestButtonHtml('宝箱 4', false, BOX_SVG));

        expect(findChest()?.count).toBe(4);
    });

    it('只有宝箱图标、没有按钮文案时返回 null', () => {
        mountHtml('<button>' + GOLD_CHEST_SVG + '</button>');

        expect(findChest()).toBeNull();
    });

    it('数量为 0 的宝箱会被忽略', () => {
        mountHtml(chestButtonHtml('宝箱 0'));

        expect(findChest()).toBeNull();
    });

    it('文案不以「宝箱」开头时忽略', () => {
        mountHtml(
            '<button>' + BOX_SVG + '<span>背包 3</span></button>',
        );

        expect(findChest()).toBeNull();
    });

    it('按钮被禁用时忽略', () => {
        mountHtml(chestButtonHtml('宝箱 3', true));

        expect(findChest()).toBeNull();
    });

    it('图标不在按钮里时返回 null', () => {
        mountHtml(BOX_SVG);

        expect(findChest()).toBeNull();
    });

    it('文本里没有数字时数量按 0 返回', () => {
        mountHtml(chestButtonHtml('宝箱'));

        const target = findChest();

        expect(target).not.toBeNull();
        expect(target?.count).toBe(0);
    });

    it('市场页上不会把别的按钮当成宝箱', () => {
        mountMarket(
            offerCardHtml({ taken: false }) + specialClaimHtml(),
        );

        expect(findChest()).toBeNull();
    });
});
