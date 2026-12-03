import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import {
    claimAll,
    countClaimable,
    findSpecialClaim,
    firstClaimable,
} from '../src/market/claim.ts';
import { runtimeState } from '../src/store/runtimeState.ts';
import {
    countdownClaimHtml,
    homeGiftSectionHtml,
    lockedClaimHtml,
    mountHtml,
    mountMarket,
    offerCardHtml,
    specialClaimHtml,
} from './fixtures/marketDom.ts';

/** 取新挂上去的最后一个按钮 */
const lastButton = (label: string): HTMLButtonElement => {
    const buttons = document.querySelectorAll('button');
    for (const button of Array.from(buttons).reverse()) {
        if ((button.textContent || '').includes(label)) return button;
    }
    throw new Error(`找不到按钮: ${label}`);
};

beforeEach(() => {
    vi.useFakeTimers({
        toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'],
    });
});

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
    runtimeState.setClaiming(false);
});

describe('firstClaimable', () => {
    it('没有商品卡片时返回 null', () => {
        expect(firstClaimable()).toBeNull();
    });

    it('跳过已领取的卡片, 返回第一张可领取的', () => {
        mountMarket(
            offerCardHtml({ taken: true }) +
                offerCardHtml({ taken: false }),
        );
        const claimable = lastButton('领取');

        expect(firstClaimable()).toBe(claimable);
    });

    it('跳过 exclude 里的按钮', () => {
        mountMarket(
            offerCardHtml({ taken: false }) +
                offerCardHtml({ taken: false }),
        );
        const [first, second] = Array.from(
            document.querySelectorAll<HTMLButtonElement>(
                'article button',
            ),
        );

        expect(firstClaimable(new Set([first]))).toBe(second);
    });

    it('所有卡片都已领取时返回 null', () => {
        mountMarket(offerCardHtml({ taken: true }));

        expect(firstClaimable()).toBeNull();
    });

    it('卡片按钮被禁用时不算可领取', () => {
        mountMarket(offerCardHtml({ taken: false }));
        const button = lastButton('领取');
        button.disabled = true;

        expect(firstClaimable()).toBeNull();
    });

    it('没有市场 section 时不认卡片', () => {
        mountHtml(offerCardHtml({ taken: false }));

        expect(firstClaimable()).toBeNull();
    });
});

describe('findSpecialClaim', () => {
    it('没有礼物图标按钮时返回 null', () => {
        expect(findSpecialClaim()).toBeNull();
    });

    it('找到带礼物图标的特殊领取按钮', () => {
        mountMarket(specialClaimHtml());
        const special = lastButton('领取五个基础包');

        expect(findSpecialClaim()).toBe(special);
    });

    it('跳过商品卡片里的礼物图标按钮', () => {
        mountMarket(
            '<article data-taken="false" data-shelf="normal">' +
                specialClaimHtml('领取五个基础包') +
                '</article>',
        );

        expect(findSpecialClaim()).toBeNull();
    });

    it('跳过被禁用的特殊按钮 (等级未解锁)', () => {
        mountMarket(specialClaimHtml() + lockedClaimHtml());

        expect(
            (findSpecialClaim()?.textContent || '').includes(
                '领取五个基础包',
            ),
        ).toBe(true);
    });

    it('只有未解锁的按钮时返回 null', () => {
        mountMarket(lockedClaimHtml());

        expect(findSpecialClaim()).toBeNull();
    });

    it('倒计时中的按钮不被选中', () => {
        mountMarket(specialClaimHtml() + countdownClaimHtml());

        const button = findSpecialClaim();

        expect(button).not.toBeNull();
        expect(button?.textContent).not.toContain('后可再领');
        expect(button?.disabled).toBe(false);
    });

    it('只有倒计时按钮时返回 null', () => {
        mountMarket(countdownClaimHtml());

        expect(findSpecialClaim()).toBeNull();
    });

    it('跳过主页「我的卡包」里的兑换礼物码', () => {
        mountHtml(homeGiftSectionHtml());
        mountMarket(specialClaimHtml());
        const special = lastButton('领取五个基础包');

        expect(findSpecialClaim()).toBe(special);
        expect(findSpecialClaim()?.textContent).not.toContain(
            '兑换礼物码',
        );
    });

    it('只有主页的兑换礼物码时返回 null', () => {
        mountHtml(homeGiftSectionHtml());

        expect(findSpecialClaim()).toBeNull();
    });

    it('跳过 exclude 里的按钮', () => {
        mountMarket(
            specialClaimHtml() + specialClaimHtml('黄金真实主播包'),
        );
        const first = lastButton('领取五个基础包');
        const second = lastButton('黄金真实主播包');

        expect(findSpecialClaim(new Set([first]))).toBe(second);
    });
});

describe('countClaimable', () => {
    it('没有可领取项时返回 0', () => {
        expect(countClaimable()).toBe(0);
    });

    it('合并统计商品卡片与特殊按钮', () => {
        mountMarket(
            offerCardHtml({ taken: false }) +
                offerCardHtml({ taken: false }) +
                specialClaimHtml(),
        );

        expect(countClaimable()).toBe(3);
    });

    it('已领取的卡片不计入', () => {
        mountMarket(
            offerCardHtml({ taken: true }) +
                offerCardHtml({ taken: false }),
        );

        expect(countClaimable()).toBe(1);
    });

    it('倒计时与未解锁的按钮不计入', () => {
        mountMarket(
            countdownClaimHtml() +
                lockedClaimHtml() +
                specialClaimHtml(),
        );

        expect(countClaimable()).toBe(1);
    });
});

describe('claimAll', () => {
    it('依次点完所有可领取项并累计计数', async () => {
        mountMarket(
            offerCardHtml({ taken: false }) +
                offerCardHtml({ taken: false }) +
                specialClaimHtml(),
        );
        const buttons = [
            ...document.querySelectorAll<HTMLButtonElement>('button'),
        ].filter((button) => !button.disabled);

        const clicked: Element[] = [];
        for (const button of buttons) {
            button.addEventListener('click', () =>
                clicked.push(button),
            );
        }

        const before = runtimeState.snapshot.claimed;
        const task = claimAll();
        await vi.advanceTimersByTimeAsync(1000);
        await task;

        expect(clicked).toEqual(buttons);
        expect(runtimeState.snapshot.claimed).toBe(before + 3);
    });

    it('没有可领取项时直接结束, 不改变计数', async () => {
        const before = runtimeState.snapshot.claimed;

        await claimAll();

        expect(runtimeState.snapshot.claimed).toBe(before);
        expect(runtimeState.isClaiming).toBe(false);
    });

    it('正在领取时重复调用不会重入', async () => {
        mountMarket(offerCardHtml({ taken: false }));
        let clicked = 0;
        lastButton('领取').addEventListener('click', () => {
            clicked++;
        });

        const task = claimAll();
        const second = claimAll();
        await vi.advanceTimersByTimeAsync(1000);
        await Promise.all([task, second]);

        expect(clicked).toBe(1);
    });

    it('结束后重置领取状态', async () => {
        mountMarket(offerCardHtml({ taken: false }));

        const task = claimAll();
        expect(runtimeState.isClaiming).toBe(true);
        await vi.advanceTimersByTimeAsync(1000);
        await task;

        expect(runtimeState.isClaiming).toBe(false);
    });

    it('倒计时中的按钮不会被点击', async () => {
        mountMarket(countdownClaimHtml());
        const button = lastButton('后可再领');
        let clicked = 0;
        button.addEventListener('click', () => {
            clicked++;
        });

        const task = claimAll();
        await vi.advanceTimersByTimeAsync(1000);
        await task;

        expect(clicked).toBe(0);
    });
});
