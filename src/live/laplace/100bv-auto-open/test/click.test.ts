import { afterEach, describe, expect, it } from 'vitest';
import { canClick, tap } from '../src/dom/click.ts';
import { autoOpenConfig } from '../src/store/userConfigStore.ts';

/** 造一个挂在文档里的按钮 */
const createButton = (): HTMLButtonElement => {
    const button = document.createElement('button');
    document.body.appendChild(button);
    return button;
};

afterEach(() => {
    document.body.innerHTML = '';
    autoOpenConfig.pointerEventsStore.set(false);
});

describe('canClick', () => {
    it('普通可用按钮可以点击', () => {
        expect(canClick(createButton())).toBe(true);
    });

    it('disabled 的按钮不能点击', () => {
        const button = createButton();
        button.disabled = true;
        expect(canClick(button)).toBe(false);
    });

    it('aria-disabled 为 true 时不能点击', () => {
        const button = createButton();
        button.setAttribute('aria-disabled', 'true');
        expect(canClick(button)).toBe(false);
    });

    it('没有布局矩形 (隐藏元素) 时不能点击', () => {
        const button = createButton();
        button.dataset.noRect = 'true';
        expect(canClick(button)).toBe(false);
    });

    it('不在文档里的按钮不能点击', () => {
        const button = document.createElement('button');
        expect(canClick(button)).toBe(false);
    });
});

describe('tap', () => {
    it('默认走 element.click()', () => {
        const button = createButton();
        let clicked = 0;
        button.addEventListener('click', () => {
            clicked++;
        });

        tap(button);

        expect(clicked).toBe(1);
    });

    it('打开指针事件后派发完整事件序列', () => {
        autoOpenConfig.pointerEventsStore.set(true);

        const button = createButton();
        const seen: string[] = [];
        for (const type of [
            'pointerdown',
            'mousedown',
            'pointerup',
            'mouseup',
            'click',
        ]) {
            button.addEventListener(type, () => {
                seen.push(type);
            });
        }

        tap(button);

        expect(seen).toEqual([
            'pointerdown',
            'mousedown',
            'pointerup',
            'mouseup',
            'click',
        ]);
    });
});
