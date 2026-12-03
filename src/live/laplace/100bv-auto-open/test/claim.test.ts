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
    setClaimWorkListener,
} from '../src/market/claim.ts';
import { runtimeState } from '../src/store/runtimeState.ts';

/** 造一张商品卡片 (article.Tnmroa_offer) */
const createOffer = (taken: boolean): HTMLButtonElement => {
    const article = document.createElement('article');
    article.className = 'Tnmroa_offer';
    article.dataset.taken = String(taken);

    const button = document.createElement('button');
    button.textContent = '领取';
    if (taken) button.disabled = true;
    article.appendChild(button);

    document.body.appendChild(article);
    return button;
};

/** 造一个带礼物图标的特殊领取按钮 */
const createSpecialButton = (
    label = '领取五个基础包',
): HTMLButtonElement => {
    const button = document.createElement('button');
    const icon = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'svg',
    );
    icon.setAttribute('class', 'tabler-icon-gift');
    button.appendChild(icon);

    const text = document.createElement('span');
    text.textContent = label;
    button.appendChild(text);

    document.body.appendChild(button);
    return button;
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
    setClaimWorkListener(null);
});

describe('firstClaimable', () => {
    it('没有商品卡片时返回 null', () => {
        expect(firstClaimable()).toBeNull();
    });

    it('跳过已领取的卡片, 返回第一张可领取的', () => {
        createOffer(true);
        const claimable = createOffer(false);

        expect(firstClaimable()).toBe(claimable);
    });

    it('跳过 exclude 里的按钮', () => {
        const first = createOffer(false);
        const second = createOffer(false);

        expect(firstClaimable(new Set([first]))).toBe(second);
    });

    it('所有卡片都已领取时返回 null', () => {
        createOffer(true);

        expect(firstClaimable()).toBeNull();
    });
});

describe('findSpecialClaim', () => {
    it('没有礼物图标按钮时返回 null', () => {
        expect(findSpecialClaim()).toBeNull();
    });

    it('找到带礼物图标的特殊领取按钮', () => {
        const special = createSpecialButton();

        expect(findSpecialClaim()).toBe(special);
    });

    it('跳过商品卡片里的礼物图标按钮', () => {
        const article = document.createElement('article');
        article.className = 'Tnmroa_offer';
        article.dataset.taken = 'false';
        const inOffer = document.createElement('button');
        const icon = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'svg',
        );
        icon.setAttribute('class', 'tabler-icon-gift');
        inOffer.appendChild(icon);
        article.appendChild(inOffer);
        document.body.appendChild(article);

        expect(findSpecialClaim()).toBeNull();
    });

    it('跳过被禁用的特殊按钮 (等级未解锁)', () => {
        const special = createSpecialButton('等级 3 解锁');
        special.disabled = true;

        expect(findSpecialClaim()).toBeNull();
    });

    it('跳过 exclude 里的按钮', () => {
        const first = createSpecialButton();
        const second = createSpecialButton('黄金真实主播包');

        expect(findSpecialClaim(new Set([first]))).toBe(second);
    });
});

describe('countClaimable', () => {
    it('没有可领取项时返回 0', () => {
        expect(countClaimable()).toBe(0);
    });

    it('合并统计商品卡片与特殊按钮', () => {
        createOffer(false);
        createOffer(false);
        createSpecialButton();

        expect(countClaimable()).toBe(3);
    });

    it('已领取的卡片不计入', () => {
        createOffer(true);
        createOffer(false);

        expect(countClaimable()).toBe(1);
    });
});

describe('claimAll', () => {
    it('依次点完所有可领取项并累计计数', async () => {
        const first = createOffer(false);
        const second = createOffer(false);
        const special = createSpecialButton();

        const clicked: Element[] = [];
        for (const button of [first, second, special]) {
            button.addEventListener('click', () =>
                clicked.push(button),
            );
        }

        const before = runtimeState.snapshot.claimed;
        const task = claimAll();
        await vi.advanceTimersByTimeAsync(1000);
        await task;

        expect(clicked).toEqual([first, second, special]);
        expect(runtimeState.snapshot.claimed).toBe(before + 3);
    });

    it('没有可领取项时直接结束, 不改变计数', async () => {
        const before = runtimeState.snapshot.claimed;

        await claimAll();

        expect(runtimeState.snapshot.claimed).toBe(before);
        expect(runtimeState.isClaiming).toBe(false);
    });

    it('正在领取时重复调用不会重入', async () => {
        const button = createOffer(false);
        let clicked = 0;
        button.addEventListener('click', () => {
            clicked++;
        });

        const task = claimAll();
        const second = claimAll();
        await vi.advanceTimersByTimeAsync(1000);
        await Promise.all([task, second]);

        expect(clicked).toBe(1);
    });

    it('结束后重置领取状态', async () => {
        createOffer(false);

        const task = claimAll();
        expect(runtimeState.isClaiming).toBe(true);
        await vi.advanceTimersByTimeAsync(1000);
        await task;

        expect(runtimeState.isClaiming).toBe(false);
    });
});

describe('setClaimWorkListener', () => {
    it('每领到一个就通知一次', async () => {
        createOffer(false);
        createOffer(false);

        let notified = 0;
        setClaimWorkListener(() => {
            notified++;
        });

        const task = claimAll();
        await vi.advanceTimersByTimeAsync(1000);
        await task;

        expect(notified).toBe(2);
    });

    it('没有可领取项时不通知', async () => {
        let notified = 0;
        setClaimWorkListener(() => {
            notified++;
        });

        await claimAll();

        expect(notified).toBe(0);
    });

    it('传 null 之后不再通知', async () => {
        createOffer(false);

        let notified = 0;
        setClaimWorkListener(() => {
            notified++;
        });
        setClaimWorkListener(null);

        const task = claimAll();
        await vi.advanceTimersByTimeAsync(1000);
        await task;

        expect(notified).toBe(0);
    });
});
