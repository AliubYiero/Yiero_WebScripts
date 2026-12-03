import { afterEach, describe, expect, it } from 'vitest';
import { clickFirst, hit } from '../src/dom/hit.ts';
import { autoOpenConfig } from '../src/store/userConfigStore.ts';

/** 造一个挂在文档里的按钮 */
const createButton = (): HTMLButtonElement => {
    const button = document.createElement('button');
    document.body.appendChild(button);
    return button;
};

/** 统计按钮被点击的次数 */
const countClicks = (button: HTMLElement): (() => number) => {
    let count = 0;
    button.addEventListener('click', () => {
        count++;
    });
    return () => count;
};

afterEach(() => {
    document.body.innerHTML = '';
    autoOpenConfig.pointerEventsStore.set(false);
});

describe('hit', () => {
    it('可点击时点一次并返回 true', () => {
        const button = createButton();
        const clicks = countClicks(button);

        expect(hit(button, 0)).toBe(true);
        expect(clicks()).toBe(1);
    });

    it('不可点击时不点并返回 false', () => {
        const button = createButton();
        button.disabled = true;
        const clicks = countClicks(button);

        expect(hit(button, 0)).toBe(false);
        expect(clicks()).toBe(0);
    });

    it('冷却以内的连点会被挡掉', () => {
        const button = createButton();
        const clicks = countClicks(button);

        expect(hit(button, 500)).toBe(true);
        expect(hit(button, 500)).toBe(false);
        expect(clicks()).toBe(1);
    });

    it('冷却为 0 时不限次数', () => {
        const button = createButton();
        const clicks = countClicks(button);

        hit(button, 0);
        hit(button, 0);

        expect(clicks()).toBe(2);
    });

    it('冷却只对同一个元素生效', () => {
        const first = createButton();
        const second = createButton();
        const firstClicks = countClicks(first);
        const secondClicks = countClicks(second);

        hit(first, 500);
        hit(second, 500);

        expect(firstClicks()).toBe(1);
        expect(secondClicks()).toBe(1);
    });
});

describe('clickFirst', () => {
    it('选择器没有命中时返回 false', () => {
        expect(clickFirst('.missing', 0)).toBe(false);
    });

    it('命中可点击元素时点击并触发回调', () => {
        const button = createButton();
        button.className = 'target';
        const clicks = countClicks(button);
        let called = 0;

        const result = clickFirst('.target', 0, () => {
            called++;
        });

        expect(result).toBe(true);
        expect(clicks()).toBe(1);
        expect(called).toBe(1);
    });

    it('元素不可点击时返回 false, 也不触发回调', () => {
        const button = createButton();
        button.className = 'target';
        button.disabled = true;
        let called = 0;

        const result = clickFirst('.target', 0, () => {
            called++;
        });

        expect(result).toBe(false);
        expect(called).toBe(0);
    });

    it('冷却未结束时返回 true 但不触发回调', () => {
        const button = createButton();
        button.className = 'target';
        let called = 0;
        const onHit = (): void => {
            called++;
        };

        clickFirst('.target', 500, onHit);
        const second = clickFirst('.target', 500, onHit);

        expect(second).toBe(true);
        expect(called).toBe(1);
    });
});
