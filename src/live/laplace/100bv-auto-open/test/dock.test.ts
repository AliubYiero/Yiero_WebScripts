import { afterEach, describe, expect, it } from 'vitest';
import {
    clickTab,
    getActiveTab,
    isActiveTab,
    isOnHomeTab,
    readBadge,
} from '../src/dom/dock.ts';

/** 四个标签的文案, 与新版页面一致 */
const LABELS = ['主页', '图鉴', '奖杯', '市场'];

/**
 * 造一个新版导航栏
 *
 * 容器是 `nav[data-vt-dock]`, 标签按钮内部是「图标 + 文本 +
 * 可选 small 角标」; 传入的角标数字会拼在文案后面, 与真实页面一样
 * 读出来是 `市场7`。
 *
 * @param active 处于激活状态的标签文案
 * @param badge 市场角标数字, null 表示没有角标
 */
const mountDock = (
    active: string | null = null,
    badge: string | null = null,
): HTMLButtonElement[] => {
    const nav = document.createElement('nav');
    nav.setAttribute('data-vt-dock', '');
    nav.setAttribute('aria-label', '游戏导航');

    const buttons = LABELS.map((label) => {
        const button = document.createElement('button');
        button.type = 'button';

        const icon = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'svg',
        );
        icon.setAttribute('class', 'tabler-icon');
        button.appendChild(icon);
        button.appendChild(document.createTextNode(label));

        if (label === '市场' && badge !== null) {
            const small = document.createElement('small');
            small.textContent = badge;
            button.appendChild(small);
        }

        if (label === active) {
            button.setAttribute('aria-current', 'page');
        }
        nav.appendChild(button);
        return button;
    });

    document.body.appendChild(nav);
    return buttons;
};

/** 取导航栏上指定文案的标签 */
const getTab = (label: string): HTMLElement => {
    for (const tab of document.querySelectorAll<HTMLElement>(
        'nav button',
    )) {
        if ((tab.textContent ?? '').includes(label)) return tab;
    }
    throw new Error(`找不到标签: ${label}`);
};

afterEach(() => {
    document.body.innerHTML = '';
});

describe('clickTab', () => {
    it('点击文案匹配的标签', () => {
        const [, , , market] = mountDock();
        const hits: string[] = [];
        getTab('主页').addEventListener('click', () =>
            hits.push('home'),
        );
        market.addEventListener('click', () => hits.push('market'));

        clickTab('市场');

        expect(hits).toEqual(['market']);
    });

    it('文案不存在时什么都不点', () => {
        mountDock();
        const home = getTab('主页');
        let clicked = 0;
        home.addEventListener('click', () => {
            clicked++;
        });

        clickTab('不存在的标签');

        expect(clicked).toBe(0);
    });

    it('在导航冷却内不会重复点同一个标签', () => {
        mountDock();
        const market = getTab('市场');
        let clicked = 0;
        market.addEventListener('click', () => {
            clicked++;
        });

        clickTab('市场');
        clickTab('市场');

        expect(clicked).toBe(1);
    });

    it('带角标的「市场7」也能按文案点中', () => {
        mountDock(null, '7');
        const market = getTab('市场');
        const hits: string[] = [];
        market.addEventListener('click', () => hits.push('market'));

        clickTab('市场');

        expect(hits).toEqual(['market']);
    });

    it('正文里的「去市场领包」不会被当成市场标签', () => {
        mountDock();
        const goMarket = document.createElement('button');
        goMarket.textContent = '去市场领包';
        document.body.appendChild(goMarket);
        const hits: string[] = [];
        goMarket.addEventListener('click', () => hits.push('body'));

        clickTab('市场');

        expect(hits).toEqual([]);
    });
});

describe('readBadge', () => {
    it('没有角标时返回 0', () => {
        expect(readBadge()).toBe(0);
    });

    it('导航栏存在但没有角标时返回 0', () => {
        mountDock();

        expect(readBadge()).toBe(0);
    });

    it('读取市场按钮内 small 的数字', () => {
        mountDock(null, '12');

        expect(readBadge()).toBe(12);
    });

    it('角标里混有非数字字符时只取数字', () => {
        mountDock(null, '99+');

        expect(readBadge()).toBe(99);
    });

    it('角标没有数字时返回 0', () => {
        mountDock(null, '');

        expect(readBadge()).toBe(0);
    });
});

describe('isActiveTab', () => {
    it('激活标签与文案一致时返回真', () => {
        mountDock('市场');

        expect(isActiveTab('市场')).toBe(true);
        expect(isActiveTab('主页')).toBe(false);
    });

    it('没有激活标签时一律为假', () => {
        mountDock();

        expect(isActiveTab('市场')).toBe(false);
        expect(isActiveTab('主页')).toBe(false);
    });

    it('激活的市场标签带角标时仍算在市场', () => {
        mountDock('市场', '3');

        expect(isActiveTab('市场')).toBe(true);
        expect(isOnHomeTab()).toBe(false);
    });
});

describe('getActiveTab / isOnHomeTab', () => {
    it('没有激活标签时返回 null 且不算在主页', () => {
        mountDock();

        expect(getActiveTab()).toBeNull();
        expect(isOnHomeTab()).toBe(false);
    });

    it('激活的是主页标签时算在主页', () => {
        const [home] = mountDock('主页');

        expect(getActiveTab()).toBe(home);
        expect(isOnHomeTab()).toBe(true);
    });

    it('激活的是市场标签时不算在主页', () => {
        mountDock('市场');

        expect(isOnHomeTab()).toBe(false);
    });

    it('停在图鉴或奖杯页时不算在主页', () => {
        mountDock('图鉴');
        expect(isOnHomeTab()).toBe(false);

        document.body.innerHTML = '';
        mountDock('奖杯');
        expect(isOnHomeTab()).toBe(false);
    });
});
