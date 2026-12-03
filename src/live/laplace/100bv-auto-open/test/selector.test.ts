import { afterEach, describe, expect, it } from 'vitest';
import {
    findChestButton,
    findGoMarketButton,
    findMarketSection,
    findOfferClaimButton,
    findSpecialClaimButton,
    listOfferClaimButtons,
    listSpecialClaimButtons,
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

    it('货架上的卡片全部领完时依然能定位 (已领卡片留在 DOM)', () => {
        const section = mountMarket(
            offerCardHtml({ taken: true }) +
                offerCardHtml({ taken: true }),
            '',
        );

        expect(findMarketSection()).toBe(section);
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
        expect(buttons.every((button) => !button.disabled)).toBe(true);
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
    it('没有宝箱图标时返回 null', () => {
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
