import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import {
    CHEST_MAX_TRIES,
    MARKET_EMPTY_GRACE,
    MARKET_JUMP_GAP,
} from '../src/const/timing.ts';
import { autoOpener } from '../src/core/autoOpener.ts';
import { runtimeState } from '../src/store/runtimeState.ts';
import {
    chestButtonHtml,
    countdownClaimHtml,
    goMarketButtonHtml,
    homeGiftSectionHtml,
    mountMarket,
    offerCardHtml,
    specialClaimHtml,
} from './fixtures/marketDom.ts';

/** 把一段 HTML 挂到页面上 */
const mount = (html: string): void => {
    document.body.insertAdjacentHTML('beforeend', html);
};

/**
 * 造底部导航栏, 并让其中一个标签处于激活状态
 *
 * 点击标签会像真实页面一样把 aria-current 挪过去, 否则「点了市场却
 * 还停在主页」的模拟会让驻留判定永远看到旧状态。
 */
const mountDock = (active: string = '主页'): void => {
    const nav = document.createElement('nav');
    nav.className = 'Tnmroa_dock';
    const buttons: HTMLButtonElement[] = [];

    for (const label of ['主页', '市场', '图鉴']) {
        const button = document.createElement('button');
        button.className = 'Tnmroa_dockTab';
        button.textContent = label;
        if (label === active) {
            button.setAttribute('aria-current', 'page');
        }
        button.addEventListener('click', () => {
            for (const other of buttons) {
                other.removeAttribute('aria-current');
            }
            button.setAttribute('aria-current', 'page');
        });
        buttons.push(button);
        nav.appendChild(button);
    }

    document.body.appendChild(nav);
};

/** 记录元素被点击的次数 */
const countClicks = (element: Element): (() => number) => {
    let count = 0;
    element.addEventListener('click', () => {
        count++;
    });
    return () => count;
};

/** 取导航栏上指定文案的标签 */
const getTab = (label: string): HTMLElement => {
    const tabs =
        document.querySelectorAll<HTMLElement>('.Tnmroa_dockTab');
    for (const tab of tabs) {
        if (tab.textContent === label) return tab;
    }
    throw new Error(`找不到标签: ${label}`);
};

beforeEach(() => {
    vi.useFakeTimers({
        toFake: [
            'setTimeout',
            'clearTimeout',
            'setInterval',
            'clearInterval',
            'Date',
            'performance',
        ],
    });
});

afterEach(() => {
    autoOpener.stop();
    vi.useRealTimers();
    document.body.innerHTML = '';
    runtimeState.setClaiming(false);
});

describe('start / stop / toggle', () => {
    it('start 之后 running 为真, stop 之后为假', () => {
        expect(autoOpener.running).toBe(false);

        autoOpener.start();
        expect(autoOpener.running).toBe(true);

        autoOpener.stop();
        expect(autoOpener.running).toBe(false);
    });

    it('重复 start 不会重复挂定时器', () => {
        autoOpener.start();
        autoOpener.start();
        autoOpener.stop();

        expect(autoOpener.running).toBe(false);
    });

    it('toggle 在启动与暂停之间切换', () => {
        autoOpener.toggle();
        expect(autoOpener.running).toBe(true);

        autoOpener.toggle();
        expect(autoOpener.running).toBe(false);
    });

    it('启动后按间隔自动跑 tick', () => {
        mount('<button class="m_I2fG_go">立即开包</button>');
        const button =
            document.querySelector<HTMLElement>('.m_I2fG_go');
        if (!button) throw new Error('按钮未挂载');
        const clicks = countClicks(button);

        autoOpener.start();
        vi.advanceTimersByTime(16);

        expect(clicks()).toBe(1);
    });
});

describe('tick 的优先级', () => {
    it('有「立即开包」按钮时优先点它', () => {
        mountDock();
        const go = document.createElement('button');
        go.className = 'm_I2fG_go';
        document.body.appendChild(go);
        const advance = document.createElement('button');
        advance.className = 'Tnmroa_advanceAction';
        document.body.appendChild(advance);

        const goClicks = countClicks(go);
        const advanceClicks = countClicks(advance);

        autoOpener.tick();

        expect(goClicks()).toBe(1);
        expect(advanceClicks()).toBe(0);
    });

    it('没有 go 时点推进按钮', () => {
        const advance = document.createElement('button');
        advance.className = 'Tnmroa_advanceAction';
        document.body.appendChild(advance);
        const advanceClicks = countClicks(advance);

        autoOpener.tick();

        expect(advanceClicks()).toBe(1);
    });

    it('角标有数字时跳到市场', () => {
        mountDock();
        const badge = document.createElement('span');
        badge.className = 'Tnmroa_dockBadge';
        badge.textContent = '2';
        document.body.appendChild(badge);
        const marketClicks = countClicks(getTab('市场'));

        autoOpener.tick();

        expect(marketClicks()).toBe(1);
    });

    it('角标为 0 时不会跳市场', () => {
        mountDock();
        const marketClicks = countClicks(getTab('市场'));

        autoOpener.tick();

        expect(marketClicks()).toBe(0);
    });
});

describe('市场页领取', () => {
    it('在市场页点第一张可领取卡片', () => {
        mountDock('市场');
        mountMarket(offerCardHtml({ taken: false }));
        const button = document.querySelector('article button');
        if (!button) throw new Error('按钮未挂载');
        const clicks = countClicks(button);
        const before = runtimeState.snapshot.claimed;

        autoOpener.tick();

        expect(clicks()).toBe(1);
        expect(runtimeState.snapshot.claimed).toBe(before + 1);
    });

    it('没有商品卡时点市场里的特殊领取按钮', () => {
        mountDock('市场');
        const section = mountMarket(specialClaimHtml());
        const button = section.querySelector('button');
        if (!button) throw new Error('按钮未挂载');
        const clicks = countClicks(button);
        const before = runtimeState.snapshot.claimed;

        autoOpener.tick();

        expect(clicks()).toBe(1);
        expect(runtimeState.snapshot.claimed).toBe(before + 1);
    });

    it('同时存在主页兑换礼物码与市场特殊领取时, 只点市场那个', () => {
        mountDock('市场');
        mount(homeGiftSectionHtml());
        const section = mountMarket(specialClaimHtml());
        const gift = document.querySelector<HTMLButtonElement>(
            'section button',
        );
        if (!gift) throw new Error('兑换礼物码未挂载');
        const marketClaim =
            section.querySelector<HTMLButtonElement>('button');
        if (!marketClaim) throw new Error('特殊领取未挂载');

        const giftClicks = countClicks(gift);
        const marketClicks = countClicks(marketClaim);

        autoOpener.tick();

        expect(marketClicks()).toBe(1);
        expect(giftClicks()).toBe(0);
    });

    it('倒计时中的特殊领取按钮不会被点击', () => {
        mountDock('市场');
        const section = mountMarket(countdownClaimHtml());
        const button = section.querySelector('button');
        if (!button) throw new Error('按钮未挂载');
        const clicks = countClicks(button);
        const homeClicks = countClicks(getTab('主页'));

        autoOpener.tick();

        expect(clicks()).toBe(0);

        vi.advanceTimersByTime(MARKET_EMPTY_GRACE);
        autoOpener.tick();

        // 没货可领, 宽限过后回主页
        expect(homeClicks()).toBe(1);
    });

    it('市场页没有可领取项时不点卡片, 等宽限后回主页', () => {
        mountDock('市场');
        mountMarket(offerCardHtml({ taken: true }));
        const homeClicks = countClicks(getTab('主页'));

        autoOpener.tick();
        expect(homeClicks()).toBe(0);

        vi.advanceTimersByTime(MARKET_EMPTY_GRACE);
        autoOpener.tick();

        expect(homeClicks()).toBe(1);
    });
});

describe('宝箱', () => {
    /** 挂一个宝箱按钮, 返回它的点击计数 */
    const mountChest = (
        label = '宝箱 5',
        disabled = false,
    ): (() => number) => {
        mount(chestButtonHtml(label, disabled));
        const button = document.querySelector('button');
        if (!button) throw new Error('宝箱按钮未挂载');
        return countClicks(button);
    };

    it('点宝箱并累计计数', () => {
        mountDock();
        const clicks = mountChest();
        const before = runtimeState.snapshot.chests;

        autoOpener.tick();

        expect(clicks()).toBe(1);
        expect(runtimeState.snapshot.chests).toBe(before + 1);
    });

    it('数量为 0 的宝箱不点', () => {
        mountDock();
        const clicks = mountChest('宝箱 0');
        const before = runtimeState.snapshot.chests;

        autoOpener.tick();

        expect(clicks()).toBe(0);
        expect(runtimeState.snapshot.chests).toBe(before);
    });

    it('连续点无效到上限后静音', async () => {
        // 单例的宝箱计数会被同文件其它用例污染, 这里取一份全新实例
        vi.resetModules();
        const { autoOpener: freshOpener } = await import(
            '../src/core/autoOpener.ts'
        );

        mountDock();
        const clicks = mountChest();

        // 每次等过宝箱冷却再点, 计数不会因为数量变化而重置
        for (let i = 0; i < CHEST_MAX_TRIES; i++) {
            freshOpener.tick();
            vi.advanceTimersByTime(1000);
        }
        expect(clicks()).toBe(CHEST_MAX_TRIES);

        // 静音期间不再点击
        freshOpener.tick();
        vi.advanceTimersByTime(1000);
        expect(clicks()).toBe(CHEST_MAX_TRIES);
    });
});

describe('去市场领包信号', () => {
    it('主页空状态出现「去市场领包」时跳市场', () => {
        mountDock('主页');
        mount(goMarketButtonHtml());
        const button = document.querySelector('button');
        if (!button) throw new Error('按钮未挂载');
        const goClicks = countClicks(button);
        const marketClicks = countClicks(getTab('市场'));

        autoOpener.tick();

        expect(goClicks()).toBe(1);

        // 点了之后页面像真实站点一样切到市场
        for (const tab of document.querySelectorAll('button')) {
            tab.removeAttribute('aria-current');
        }
        getTab('市场').setAttribute('aria-current', 'page');
        autoOpener.tick();

        expect(marketClicks()).toBe(0);
    });

    it('与角标共用跳转节流, 短时间内不会重复跳', () => {
        mountDock('主页');
        mount(goMarketButtonHtml());
        const button = document.querySelector('button');
        if (!button) throw new Error('按钮未挂载');
        const goClicks = countClicks(button);

        autoOpener.tick();
        expect(goClicks()).toBe(1);

        // 还在 MARKET_JUMP_GAP 之内: 不重复点
        vi.advanceTimersByTime(MARKET_JUMP_GAP - 1);
        autoOpener.tick();
        expect(goClicks()).toBe(1);

        // 过了节流窗口, 空状态下它还会再提醒一次
        vi.advanceTimersByTime(1);
        autoOpener.tick();
        expect(goClicks()).toBe(2);
    });

    it('被禁用的「去市场领包」不点', () => {
        mountDock('主页');
        mount(goMarketButtonHtml('去市场领包', true));
        const button = document.querySelector('button');
        if (!button) throw new Error('按钮未挂载');
        const goClicks = countClicks(button);
        const marketClicks = countClicks(getTab('市场'));

        autoOpener.tick();

        expect(goClicks()).toBe(0);
        expect(marketClicks()).toBe(0);
    });
});

describe('开卡包', () => {
    it('点卡包按钮并累计计数', () => {
        mountDock();
        const pack = document.createElement('button');
        pack.className = 'YcQuNW_packet';
        document.body.appendChild(pack);
        const clicks = countClicks(pack);
        const before = runtimeState.snapshot.packs;

        autoOpener.tick();

        expect(clicks()).toBe(1);
        expect(runtimeState.snapshot.packs).toBe(before + 1);
    });
});

describe('空闲驻留', () => {
    /**
     * 驻留判定带着「哪个角标数字已经处理过」这类跨帧状态, 同一个单例里
     * 跑会互相污染, 每个用例都拿一份全新的模块图。
     */
    const freshOpener = async () => {
        vi.resetModules();
        const [{ autoOpener: opener }, { runtimeState: state }] =
            await Promise.all([
                import('../src/core/autoOpener.ts'),
                import('../src/store/runtimeState.ts'),
            ]);
        return { opener, state };
    };

    /** 市场页挂一张已经领完的卡片, 表示「在市场页但没货」 */
    const mountEmptyMarket = (): void => {
        mount(
            '<article class="Tnmroa_offer" data-taken="true"></article>',
        );
    };

    /** 造一个导航栏角标 */
    const mountBadge = (text: string): void => {
        const badge = document.createElement('span');
        badge.className = 'Tnmroa_dockBadge';
        badge.textContent = text;
        document.body.appendChild(badge);
    };

    /** 改写角标上的数字 */
    const setBadge = (text: string): void => {
        const badge = document.querySelector('.Tnmroa_dockBadge');
        if (!badge) throw new Error('角标未挂载');
        badge.textContent = text;
    };

    /** 把激活状态挪到指定标签 */
    const setActiveTab = (label: string): void => {
        for (const tab of document.querySelectorAll(
            '.Tnmroa_dockTab',
        )) {
            tab.removeAttribute('aria-current');
        }
        getTab(label).setAttribute('aria-current', 'page');
    };

    it('市场页没货时宽限内不急着走', async () => {
        const { opener } = await freshOpener();
        mountDock('市场');
        mountEmptyMarket();
        const homeClicks = countClicks(getTab('主页'));
        const marketClicks = countClicks(getTab('市场'));

        opener.tick();
        vi.advanceTimersByTime(MARKET_EMPTY_GRACE - 1);
        opener.tick();

        expect(homeClicks()).toBe(0);
        expect(marketClicks()).toBe(0);
    });

    it('市场页没货超过宽限就回主页驻留', async () => {
        const { opener } = await freshOpener();
        mountDock('市场');
        mountEmptyMarket();
        const homeClicks = countClicks(getTab('主页'));
        const marketClicks = countClicks(getTab('市场'));

        opener.tick();
        vi.advanceTimersByTime(MARKET_EMPTY_GRACE);
        opener.tick();

        expect(homeClicks()).toBe(1);
        expect(marketClicks()).toBe(0);
    });
    it('驻留市场时残留角标只把页面送回主页', async () => {
        const { opener } = await freshOpener();
        mountDock('市场');
        mountEmptyMarket();
        mountBadge('3');
        const homeClicks = countClicks(getTab('主页'));
        const marketClicks = countClicks(getTab('市场'));

        opener.tick();
        vi.advanceTimersByTime(MARKET_EMPTY_GRACE);
        opener.tick();

        expect(homeClicks()).toBe(1);
        expect(marketClicks()).toBe(0);
    });
    it('领完最后一张后市场没货, 宽限过后回主页', async () => {
        const { opener } = await freshOpener();
        mountDock('市场');
        mount(
            '<article class="Tnmroa_offer" data-taken="false">' +
                '<button>领取</button></article>',
        );
        const homeClicks = countClicks(getTab('主页'));

        // 领掉货架上这唯一的一张
        opener.tick();
        expect(homeClicks()).toBe(0);

        // 卡片变成已领取, 市场这一刻没货
        const article = document.querySelector('article');
        article?.setAttribute('data-taken', 'true');

        opener.tick();
        expect(homeClicks()).toBe(0);

        vi.advanceTimersByTime(MARKET_EMPTY_GRACE);
        opener.tick();

        expect(homeClicks()).toBe(1);
    });
    it('主页空闲时原地驻留, 不主动去市场', async () => {
        const { opener } = await freshOpener();
        mountDock('主页');
        const marketClicks = countClicks(getTab('市场'));
        const homeClicks = countClicks(getTab('主页'));

        for (let i = 0; i < 5; i++) {
            opener.tick();
            vi.advanceTimersByTime(MARKET_JUMP_GAP);
        }

        expect(marketClicks()).toBe(0);
        expect(homeClicks()).toBe(0);
    });

    it('角标变大时去一次市场, 领完回主页后同一数字不再推回去', async () => {
        const { opener } = await freshOpener();
        mountDock('主页');
        mountBadge('3');
        const marketClicks = countClicks(getTab('市场'));
        const homeClicks = countClicks(getTab('主页'));

        // 第一次看到这个角标: 去市场
        opener.tick();
        expect(marketClicks()).toBe(1);

        // 市场里没货, 宽限过后回主页
        mountEmptyMarket();
        opener.tick();
        vi.advanceTimersByTime(MARKET_EMPTY_GRACE);
        opener.tick();
        expect(homeClicks()).toBe(1);

        // 角标还是 3, 主页又空着: 也不该再往市场跳
        for (let i = 0; i < 10; i++) {
            opener.tick();
            vi.advanceTimersByTime(MARKET_JUMP_GAP);
        }

        expect(marketClicks()).toBe(1);
        expect(homeClicks()).toBe(1);
    });

    it('角标在 0 与数字之间抖动时按最小间隔限流', async () => {
        const { opener } = await freshOpener();
        mountDock('主页');
        mountBadge('3');
        const marketClicks = countClicks(getTab('市场'));

        opener.tick();
        expect(marketClicks()).toBe(1);

        // 人回到主页, 角标归零之后又变回 3
        setActiveTab('主页');
        setBadge('0');
        opener.tick();
        setBadge('3');

        vi.advanceTimersByTime(MARKET_JUMP_GAP - 1);
        opener.tick();
        expect(marketClicks()).toBe(1);

        // 过了最小间隔才允许再跑一趟
        vi.advanceTimersByTime(1);
        opener.tick();
        expect(marketClicks()).toBe(2);
    });
    it('主页一直有卡包时不会去市场驻留', async () => {
        const { opener } = await freshOpener();
        mountDock('主页');
        const pack = document.createElement('button');
        pack.className = 'YcQuNW_packet';
        document.body.appendChild(pack);
        const marketClicks = countClicks(getTab('市场'));

        for (let i = 0; i < 5; i++) {
            opener.tick();
            vi.advanceTimersByTime(MARKET_JUMP_GAP);
        }

        expect(marketClicks()).toBe(0);
    });
    it('停在图鉴标签时回到主页', async () => {
        const { opener } = await freshOpener();
        mountDock('图鉴');
        const homeClicks = countClicks(getTab('主页'));
        const marketClicks = countClicks(getTab('市场'));

        opener.tick();

        expect(homeClicks()).toBe(1);
        expect(marketClicks()).toBe(0);
    });
    it('领完回主页后, 残留角标不会再把人推回市场', async () => {
        const { opener } = await freshOpener();
        mountDock('市场');
        mount(
            '<article class="Tnmroa_offer" data-taken="false">' +
                '<button>领取</button></article>',
        );
        mountBadge('3');
        const homeClicks = countClicks(getTab('主页'));
        const marketClicks = countClicks(getTab('市场'));

        // 领一张; 角标没跟着清零
        opener.tick();

        // 卡片被领完, 市场这一刻没货
        document
            .querySelector('article')
            ?.setAttribute('data-taken', 'true');
        opener.tick();
        vi.advanceTimersByTime(MARKET_EMPTY_GRACE);
        opener.tick();

        // 已经回到主页, 残留角标还在
        expect(homeClicks()).toBe(1);

        // 主页没有卡包可开, 只靠角标驱动
        for (let i = 0; i < 10; i++) {
            opener.tick();
            vi.advanceTimersByTime(MARKET_JUMP_GAP);
        }

        expect(marketClicks()).toBe(0);
    });
    it('驻留市场期间货架刷新后接着领取', async () => {
        const { opener, state } = await freshOpener();
        mountDock('市场');
        mountEmptyMarket();

        opener.tick();
        vi.advanceTimersByTime(MARKET_EMPTY_GRACE - 1);
        opener.tick();

        // 宽限还没过, 货架刷新出新的一批
        const article = document.querySelector('article');
        if (!article) throw new Error('卡片未挂载');
        article.setAttribute('data-taken', 'false');
        const button = document.createElement('button');
        button.textContent = '领取';
        article.appendChild(button);
        const clicks = countClicks(button);

        opener.tick();

        expect(clicks()).toBe(1);
        expect(state.snapshot.claimed).toBe(1);
    });
});

describe('claimAll', () => {
    it('委托给市场模块的一次性领取', async () => {
        mount(
            '<article class="Tnmroa_offer" data-taken="false">' +
                '<button>领取</button></article>',
        );
        const button = document.querySelector('article button');
        if (!button) throw new Error('按钮未挂载');
        const clicks = countClicks(button);

        const task = autoOpener.claimAll();
        await vi.advanceTimersByTimeAsync(500);
        await task;

        expect(clicks()).toBe(1);
    });
});
