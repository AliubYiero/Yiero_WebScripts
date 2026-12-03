import { afterEach, describe, expect, it } from 'vitest';
import {
    DOCK_LABEL,
    findActiveTab,
    findDock,
    findDockTab,
    readDockBadge,
} from '../src/const/selector.ts';

/**
 * 造一个新版导航栏
 *
 * 结构照 dom-facts.md 的实测 outerHTML: 容器是带 aria-label 的
 * `nav[data-vt-dock]`, 里面四个「图标 + 文本」按钮, 市场按钮后面
 * 可能跟一个 `small` 角标。
 *
 * @param active 处于激活状态的标签文案
 * @param badge 市场角标文本, null 表示没有角标
 */
const mountDock = (
    active: string | null = null,
    badge: string | null = null,
): void => {
    const nav = document.createElement('nav');
    nav.setAttribute('data-vt-dock', '');
    nav.setAttribute('aria-label', '游戏导航');

    for (const label of [
        DOCK_LABEL.home,
        DOCK_LABEL.guide,
        DOCK_LABEL.trophy,
        DOCK_LABEL.market,
    ]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.appendChild(document.createTextNode(label));

        if (label === DOCK_LABEL.market && badge !== null) {
            const small = document.createElement('small');
            small.textContent = badge;
            button.appendChild(small);
        }
        if (label === active) {
            button.setAttribute('aria-current', 'page');
        }
        nav.appendChild(button);
    }

    document.body.appendChild(nav);
};

afterEach(() => {
    document.body.innerHTML = '';
});

describe('findDock', () => {
    it('没有导航栏时返回 null', () => {
        expect(findDock()).toBeNull();
    });

    it('认带 aria-label 的容器', () => {
        mountDock();

        expect(findDock()?.getAttribute('aria-label')).toBe(
            '游戏导航',
        );
    });

    it('只有 data 属性时也能认出容器', () => {
        const nav = document.createElement('nav');
        nav.setAttribute('data-vt-dock', '');
        document.body.appendChild(nav);

        expect(findDock()).toBe(nav);
    });
});

describe('findDockTab', () => {
    it('没有导航栏时返回 null', () => {
        mountDock();
        document.body.innerHTML = '';

        expect(findDockTab(DOCK_LABEL.home)).toBeNull();
    });

    it('四个标签都能定位', () => {
        mountDock();

        for (const label of [
            DOCK_LABEL.home,
            DOCK_LABEL.guide,
            DOCK_LABEL.trophy,
            DOCK_LABEL.market,
        ]) {
            expect(findDockTab(label)?.textContent).toContain(label);
        }
    });

    it('文案后面拼了角标数字时仍能定位', () => {
        mountDock(null, '7');
        const market = findDockTab(DOCK_LABEL.market);

        expect(market?.textContent).toBe('市场7');
        expect(market?.querySelector('small')?.textContent).toBe('7');
    });

    it('不按位置索引, 调换顺序后仍按文案命中', () => {
        mountDock();
        const dock = findDock();
        if (dock === null) throw new Error('导航栏未挂载');
        const [first, ...rest] = dock.querySelectorAll('button');
        dock.appendChild(first);

        expect(findDockTab(DOCK_LABEL.market)).toBe(rest.at(-1));
        expect(findDockTab(DOCK_LABEL.home)).toBe(first);
    });

    it('正文里的同名按钮不会被当成标签', () => {
        mountDock();
        const goMarket = document.createElement('button');
        goMarket.textContent = '去市场领包';
        document.body.appendChild(goMarket);

        expect(findDockTab(DOCK_LABEL.market)?.textContent).toBe(
            '市场',
        );
    });

    it('空文案不返回任何东西', () => {
        mountDock();

        expect(findDockTab('')).toBeNull();
    });
});

describe('findActiveTab', () => {
    it('没有激活标签时返回 null', () => {
        mountDock();

        expect(findActiveTab()).toBeNull();
    });

    it('读出带 aria-current 的标签', () => {
        mountDock(DOCK_LABEL.guide);

        expect(findActiveTab()?.textContent).toBe('图鉴');
    });

    it('带角标的激活市场标签也能读出来', () => {
        mountDock(DOCK_LABEL.market, '3');

        expect(findActiveTab()?.textContent).toBe('市场3');
    });

    it('没有导航栏时返回 null', () => {
        expect(findActiveTab()).toBeNull();
    });
});

describe('readDockBadge', () => {
    it('没有导航栏时返回 0', () => {
        expect(readDockBadge()).toBe(0);
    });

    it('市场标签没有角标时返回 0', () => {
        mountDock();

        expect(readDockBadge()).toBe(0);
    });

    it('读出角标里的数字', () => {
        mountDock(null, '7');

        expect(readDockBadge()).toBe(7);
    });

    it('角标混有非数字字符时只取数字', () => {
        mountDock(null, '99+');

        expect(readDockBadge()).toBe(99);
    });

    it('角标为空文本时返回 0', () => {
        mountDock(null, '');

        expect(readDockBadge()).toBe(0);
    });

    it('角标挂在导航栏外面时不认', () => {
        mountDock();
        const stray = document.createElement('small');
        stray.textContent = '5';
        document.body.appendChild(stray);

        expect(readDockBadge()).toBe(0);
    });
});
