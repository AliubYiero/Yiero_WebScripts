import { afterEach, describe, expect, it } from 'vitest';
import {
    DOCK_LABEL,
    findActiveTab,
    findAvailablePackOption,
    findChestButton,
    findDock,
    findDockTab,
    findGoMarketButton,
    findKeepCardsButton,
    findMarketSection,
    findNextCardButton,
    findOfferClaimButton,
    findOpenButton,
    findSelectedPackOption,
    findSpecialClaimButton,
    findViewCardsButton,
    isPackExhausted,
    listOfferClaimButtons,
    listPackOptions,
    listSpecialClaimButtons,
    readDockBadge,
    readPackStock,
} from '../src/const/selector.ts';
import {
    chestButtonHtml,
    countdownClaimHtml,
    goMarketButtonHtml,
    homeGiftSectionHtml,
    lockedClaimHtml,
    mountHtml,
    mountMarket,
    offerCardHtml,
    specialClaimHtml,
} from './fixtures/marketDom.ts';
import {
    packOptionHtml,
    packRailHtml,
    pagerHtml,
    stageHtml,
} from './fixtures/openPackDom.ts';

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

/** 取页面上最后一个按钮, 用来和定位函数的结果比对 */
const lastButton = (): HTMLButtonElement => {
    const buttons = document.querySelectorAll('button');
    const button = buttons[buttons.length - 1];
    if (!button) throw new Error('页面上没有按钮');
    return button;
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

describe('findMarketSection', () => {
    it('没有商品卡时返回 null', () => {
        expect(findMarketSection()).toBeNull();
    });

    it('按「含商品卡的最近 section」定位, 不读 h2 文案', () => {
        const section = mountMarket(
            offerCardHtml({ taken: false }),
            '今日上架',
        );

        expect(findMarketSection()).toBe(section);
    });

    it('货架上的卡片全部领完时依然能定位 (已领留在 DOM)', () => {
        const section = mountMarket(
            offerCardHtml({ taken: true }) +
                offerCardHtml({ taken: true }),
            '',
        );

        expect(findMarketSection()).toBe(section);
    });

    it('一张商品卡都没有时按含「市场」标题的 section 兜底', () => {
        mountHtml(
            '<section><h2>市场</h2><p>暂时没有可领的卡</p></section>',
        );
        document.body.insertAdjacentHTML(
            'beforeend',
            '<section><h2>我的卡包</h2></section>',
        );

        expect(
            findMarketSection()?.querySelector('h2')?.textContent,
        ).toBe('市场');
    });

    it('卡片嵌在内层容器里时取最近的 section', () => {
        const section = mountMarket(
            '<div class="grid">' +
                offerCardHtml({ taken: false }) +
                '</div>',
        );

        expect(findMarketSection()).toBe(section);
    });

    it('主页的「我的卡包」section 不会被当成市场', () => {
        mountHtml(homeGiftSectionHtml());

        expect(findMarketSection()).toBeNull();
    });
});

describe('listOfferClaimButtons / findOfferClaimButton', () => {
    it('已领取的卡片不产生可领按钮', () => {
        mountMarket(offerCardHtml({ taken: true }));

        expect(listOfferClaimButtons()).toEqual([]);
        expect(findOfferClaimButton()).toBeNull();
    });

    it('列出的都是未领取且可点的按钮', () => {
        mountMarket(
            offerCardHtml({ taken: true }) +
                offerCardHtml({ taken: false }) +
                offerCardHtml({ taken: false }),
        );

        const buttons = listOfferClaimButtons();

        expect(buttons).toHaveLength(2);
        expect(buttons.every((button) => !button.disabled)).toBe(
            true,
        );
        expect(findOfferClaimButton()).toBe(buttons[0]);
    });

    it('exclude 里的按钮被跳过', () => {
        mountMarket(
            offerCardHtml({ taken: false }) +
                offerCardHtml({ taken: false }),
        );
        const [first, second] = listOfferClaimButtons();

        expect(findOfferClaimButton(new Set([first]))).toBe(second);
    });

    it('不在市场 section 里的卡片不算数', () => {
        mountHtml(offerCardHtml({ taken: false }));

        expect(listOfferClaimButtons()).toEqual([]);
    });
});

describe('listSpecialClaimButtons / findSpecialClaimButton', () => {
    it('找到市场里带礼物图标的可点按钮', () => {
        mountMarket(specialClaimHtml());
        const button = document.querySelector<HTMLButtonElement>(
            'section button:not([disabled])',
        );

        expect(findSpecialClaimButton()).toBe(button);
        expect(button?.textContent).toContain('领取五个基础包');
    });

    it('主页与市场同时存在礼物图标按钮时选中市场那个', () => {
        mountHtml(homeGiftSectionHtml());
        const market = mountMarket(specialClaimHtml());
        const marketButton =
            market.querySelector<HTMLButtonElement>('button');

        const found = findSpecialClaimButton();

        expect(found).toBe(marketButton);
        expect(found?.textContent).toContain('领取五个基础包');
        expect(found?.textContent).not.toContain('兑换礼物码');
    });

    it('只有主页的兑换礼物码时不返回它', () => {
        mountHtml(homeGiftSectionHtml());

        expect(findSpecialClaimButton()).toBeNull();
        expect(listSpecialClaimButtons()).toEqual([]);
    });

    it('商品卡里的礼物图标按钮不算特殊领取', () => {
        mountMarket(
            '<article data-taken="false" data-shelf="normal">' +
                specialClaimHtml() +
                '</article>',
        );

        expect(listSpecialClaimButtons()).toEqual([]);
    });

    it('倒计时中的按钮不算可领取', () => {
        mountMarket(specialClaimHtml() + countdownClaimHtml());

        const buttons = listSpecialClaimButtons();

        expect(buttons).toHaveLength(1);
        expect(buttons[0].textContent).toContain('领取五个基础包');
    });

    it('只有倒计时按钮时返回 null', () => {
        mountMarket(countdownClaimHtml());

        expect(findSpecialClaimButton()).toBeNull();
    });

    it('未解锁的按钮不算可领取', () => {
        mountMarket(lockedClaimHtml());

        expect(findSpecialClaimButton()).toBeNull();
    });

    it('没有礼物图标时不算特殊领取', () => {
        mountMarket('<button>领取五个基础包</button>');

        expect(findSpecialClaimButton()).toBeNull();
    });
});

describe('findChestButton', () => {
    it('只有图标没有「宝箱」文案时返回 null', () => {
        expect(findChestButton()).toBeNull();
    });

    it('读出「宝箱 17」的数量', () => {
        mountHtml(chestButtonHtml());

        const target = findChestButton();

        expect(target?.count).toBe(17);
        expect(target?.button).toBe(lastButton());
    });

    it('数量为 0 时返回 null', () => {
        mountHtml(chestButtonHtml('宝箱 0'));

        expect(findChestButton()).toBeNull();
    });

    it('disabled 的宝箱不返回', () => {
        mountHtml(chestButtonHtml('宝箱 5', true));

        expect(findChestButton()).toBeNull();
    });
});

describe('findViewCardsButton', () => {
    it('翻页条上有「查看卡片」时能认出来', () => {
        mountHtml(pagerHtml({ index: 1, total: 3 }));

        expect(findViewCardsButton()?.textContent?.trim()).toBe(
            '查看卡片',
        );
    });

    it('没有「查看卡片」时返回 null', () => {
        mountHtml(stageHtml({ name: '基础包' }));

        expect(findViewCardsButton()).toBeNull();
    });

    it('开包三步的定位函数都不会命中「查看卡片」', () => {
        mountHtml(pagerHtml({ index: 1, total: 3 }));
        const viewCards = findViewCardsButton();

        expect(findNextCardButton()).not.toBe(viewCards);
        expect(findKeepCardsButton()).not.toBe(viewCards);
        expect(findOpenButton()).toBeNull();
    });
});

describe('卡包轨货位的持有量', () => {
    it('从 aria-label 的 ×N 读出持有量', () => {
        mountHtml(
            packRailHtml(
                packOptionHtml({ key: 'basic:1', stock: 7 }),
            ),
        );
        const [option] = listPackOptions();
        if (!option) throw new Error('货位未挂载');

        expect(readPackStock(option)).toBe(7);
        expect(isPackExhausted(option)).toBe(false);
    });

    it('aria-label 不带 ×N 时退回按钮文案里的 <b>×N</b>', () => {
        mountHtml(
            '<button data-pack-key="super:1">超级包<b>×3</b></button>',
        );
        const [option] = listPackOptions();
        if (!option) throw new Error('货位未挂载');

        expect(readPackStock(option)).toBe(3);
    });

    it('持有量读不出来时按 0 记, 视为拆完', () => {
        mountHtml('<button data-pack-key="basic:1">基础包</button>');
        const [option] = listPackOptions();
        if (!option) throw new Error('货位未挂载');

        expect(readPackStock(option)).toBe(0);
        expect(isPackExhausted(option)).toBe(true);
    });

    it('findAvailablePackOption 跳过无货货位与 exclude', () => {
        mountHtml(
            packRailHtml(
                packOptionHtml({
                    key: 'basic:1',
                    stock: 0,
                    selected: true,
                }) +
                    packOptionHtml({ key: 'super:1', stock: 2 }) +
                    packOptionHtml({ key: 'goldReal:1', stock: 5 }),
            ),
        );
        const superOption = document.querySelector(
            '[data-pack-key="super:1"]',
        );
        if (!superOption) throw new Error('货位未挂载');

        expect(findAvailablePackOption()?.dataset.packKey).toBe(
            'super:1',
        );
        expect(
            findAvailablePackOption(new Set([superOption]))?.dataset
                .packKey,
        ).toBe('goldReal:1');
        expect(findSelectedPackOption()?.dataset.packKey).toBe(
            'basic:1',
        );
    });

    it('轨上一个有货货位都没有时返回 null', () => {
        mountHtml(
            packRailHtml(
                packOptionHtml({ key: 'basic:1', stock: 0 }),
            ),
        );

        expect(findAvailablePackOption()).toBeNull();
    });
});

describe('findGoMarketButton', () => {
    it('没有该按钮时返回 null', () => {
        expect(findGoMarketButton()).toBeNull();
    });

    it('按精确文案找到「去市场领包」', () => {
        mountHtml(goMarketButtonHtml());

        expect(findGoMarketButton()).toBe(lastButton());
    });

    it('disabled 时返回 null', () => {
        mountHtml(goMarketButtonHtml('去市场领包', true));

        expect(findGoMarketButton()).toBeNull();
    });

    it('文案不完全相等时不误认', () => {
        mountHtml('<button>去市场领包吧</button>');

        expect(findGoMarketButton()).toBeNull();
    });
});
