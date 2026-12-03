import { afterEach, describe, expect, it } from 'vitest';
import {
    clickTab,
    getActiveTab,
    isActiveTab,
    isOnHomeTab,
    readBadge,
} from '../src/dom/dock.ts';

/** 造一个导航栏, 传入的标签文案会被渲染成按钮 */
const mountDock = (labels: string[]): HTMLButtonElement[] => {
    const nav = document.createElement('nav');
    nav.className = 'Tnmroa_dock';

    const buttons = labels.map((label) => {
        const button = document.createElement('button');
        button.className = 'Tnmroa_dockTab';
        button.textContent = label;
        nav.appendChild(button);
        return button;
    });

    document.body.appendChild(nav);
    return buttons;
};

afterEach(() => {
    document.body.innerHTML = '';
});

describe('clickTab', () => {
    it('点击文案匹配的标签', () => {
        const [home, market] = mountDock(['主页', '市场']);
        const hits: string[] = [];
        home.addEventListener('click', () => hits.push('home'));
        market.addEventListener('click', () => hits.push('market'));

        clickTab('市场');

        expect(hits).toEqual(['market']);
    });

    it('文案不存在时什么都不点', () => {
        const [home] = mountDock(['主页']);
        let clicked = 0;
        home.addEventListener('click', () => {
            clicked++;
        });

        clickTab('市场');

        expect(clicked).toBe(0);
    });

    it('在导航冷却内不会重复点同一个标签', () => {
        const [, market] = mountDock(['主页', '市场']);
        let clicked = 0;
        market.addEventListener('click', () => {
            clicked++;
        });

        clickTab('市场');
        clickTab('市场');

        expect(clicked).toBe(1);
    });
});

describe('readBadge', () => {
    it('没有角标时返回 0', () => {
        expect(readBadge()).toBe(0);
    });

    it('读取角标上的数字', () => {
        const badge = document.createElement('span');
        badge.className = 'Tnmroa_dockBadge';
        badge.textContent = '12';
        document.body.appendChild(badge);

        expect(readBadge()).toBe(12);
    });

    it('角标里混有非数字字符时只取数字', () => {
        const badge = document.createElement('span');
        badge.className = 'Tnmroa_dockBadge';
        badge.textContent = '99+';
        document.body.appendChild(badge);

        expect(readBadge()).toBe(99);
    });

    it('角标没有数字时返回 0', () => {
        const badge = document.createElement('span');
        badge.className = 'Tnmroa_dockBadge';
        badge.textContent = '';
        document.body.appendChild(badge);

        expect(readBadge()).toBe(0);
    });
});

describe('isActiveTab', () => {
    it('激活标签与文案一致时返回真', () => {
        const [, market] = mountDock(['主页', '市场']);
        market.setAttribute('aria-current', 'page');

        expect(isActiveTab('市场')).toBe(true);
        expect(isActiveTab('主页')).toBe(false);
    });

    it('没有激活标签时一律为假', () => {
        mountDock(['主页', '市场']);

        expect(isActiveTab('市场')).toBe(false);
        expect(isActiveTab('主页')).toBe(false);
    });
});

describe('getActiveTab / isOnHomeTab', () => {
    it('没有激活标签时返回 null 且不算在主页', () => {
        mountDock(['主页', '市场']);

        expect(getActiveTab()).toBeNull();
        expect(isOnHomeTab()).toBe(false);
    });

    it('激活的是主页标签时算在主页', () => {
        const [home] = mountDock(['主页', '市场']);
        home.setAttribute('aria-current', 'page');

        expect(getActiveTab()).toBe(home);
        expect(isOnHomeTab()).toBe(true);
    });

    it('激活的是市场标签时不算在主页', () => {
        const [, market] = mountDock(['主页', '市场']);
        market.setAttribute('aria-current', 'page');

        expect(isOnHomeTab()).toBe(false);
    });
});
