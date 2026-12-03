import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import {
    findSelectedPackOption,
    listPackOptions,
} from '../src/const/selector.ts';
import {
    CLAIM_GAP,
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
import {
    levelUpDialogHtml,
    packOptionHtml,
    packRailHtml,
    pagerHtml,
    stageHtml,
} from './fixtures/openPackDom.ts';

/** 把一段 HTML 挂到页面上 */
const mount = (html: string): void => {
    document.body.insertAdjacentHTML('beforeend', html);
};

/** 导航栏上的四个标签, 与新版页面一致 */
const DOCK_LABELS = ['主页', '图鉴', '奖杯', '市场'];

/** 导航栏上的标签按钮 */
const dockTabs = (): NodeListOf<HTMLButtonElement> =>
    document.querySelectorAll<HTMLButtonElement>(
        '[data-vt-dock] button',
    );

/**
 * 造底部导航栏, 并让其中一个标签处于激活状态
 *
 * 新版导航是 `nav[data-vt-dock]` 里四个「图标 + 文本」的按钮, 市场
 * 标签后面可能还跟着一个 `small` 角标。点击标签会像真实页面一样把
 * aria-current 挪过去, 否则「点了市场却还停在主页」的模拟会让驻留判定
 * 永远看到旧状态。
 */
const mountDock = (active: string = '主页'): void => {
    const nav = document.createElement('nav');
    nav.setAttribute('data-vt-dock', '');
    nav.setAttribute('aria-label', '游戏导航');
    const buttons: HTMLButtonElement[] = [];

    for (const label of DOCK_LABELS) {
        const button = document.createElement('button');
        button.type = 'button';

        const icon = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'svg',
        );
        icon.setAttribute('class', 'tabler-icon');
        button.appendChild(icon);
        button.appendChild(document.createTextNode(label));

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
    for (const tab of dockTabs()) {
        if ((tab.textContent ?? '').includes(label)) return tab;
    }
    throw new Error(`找不到标签: ${label}`);
};

/** 把市场标签的角标写成指定文本, 没有角标就补一个 */
const mountBadge = (text: string): void => {
    const market = getTab('市场');
    let badge = market.querySelector('small');
    if (!badge) {
        badge = document.createElement('small');
        market.appendChild(badge);
    }
    badge.textContent = text;
};

/** 改写角标上的数字 */
const setBadge = (text: string): void => {
    const badge = getTab('市场').querySelector('small');
    if (!badge) throw new Error('角标未挂载');
    badge.textContent = text;
};

/** 把激活状态挪到指定标签 */
const setActiveTab = (label: string): void => {
    for (const tab of dockTabs()) {
        tab.removeAttribute('aria-current');
    }
    getTab(label).setAttribute('aria-current', 'page');
};

/**
 * 假时钟的起点偏移
 *
 * 单例里的「上次领取时间」「上次跳市场时间」这类跨帧状态会留到下一个
 * 用例, 而 `useFakeTimers` 每次都把时钟拨回当前真实时间, 于是新用例
 * 一开始就落进上一个用例的冷却窗口。让每个用例的起点都比上一个晚
 * 十分钟, 等于把每个用例当成一次独立访问。
 */
let clockOffset = 0;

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

    clockOffset += 10 * 60 * 1000;
    vi.advanceTimersByTime(clockOffset);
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
        mount(stageHtml({ name: '基础包' }));
        const button = document.querySelector<HTMLElement>(
            '[aria-label^="打开"]',
        );
        if (!button) throw new Error('按钮未挂载');
        const clicks = countClicks(button);

        autoOpener.start();
        vi.advanceTimersByTime(16);

        expect(clicks()).toBe(1);
    });
});

describe('tick 的优先级', () => {
    it('同时有打开与收好时先点打开', () => {
        mountDock();
        mount(stageHtml({ name: '基础包' }));
        const open = document.querySelector<HTMLElement>(
            '[aria-label^="打开"]',
        );
        if (!open) throw new Error('开包按钮未挂载');
        mount(
            '<div><button>查看卡片</button>' +
                '<p>1 / 1</p><button>收好卡片</button></div>',
        );
        const keep = [...document.querySelectorAll('button')].find(
            (item) => item.textContent?.trim() === '收好卡片',
        );
        if (!keep) throw new Error('收好卡片未挂载');

        const openClicks = countClicks(open);
        const keepClicks = countClicks(keep);

        autoOpener.tick();

        expect(openClicks()).toBe(1);
        expect(keepClicks()).toBe(0);
    });

    it('等级提升弹窗在场时先点继续游戏', () => {
        mountDock();
        mount(stageHtml({ name: '基础包' }));
        mount(levelUpDialogHtml());
        const open = document.querySelector('[aria-label^="打开"]');
        const cont = [...document.querySelectorAll('button')].find(
            (item) => item.textContent?.trim() === '继续游戏',
        );
        if (!open || !cont) throw new Error('按钮未挂载');

        const openClicks = countClicks(open);
        const contClicks = countClicks(cont);

        autoOpener.tick();

        expect(contClicks()).toBe(1);
        expect(openClicks()).toBe(0);
    });

    it('开包动画播放期间不点任何东西', () => {
        mountDock();
        mount(stageHtml({ name: '基础包', opening: true }));
        mountBadge('2');

        const marketClicks = countClicks(getTab('市场'));
        const before = runtimeState.snapshot.packs;

        autoOpener.tick();

        expect(marketClicks()).toBe(0);
        expect(runtimeState.snapshot.packs).toBe(before);
    });

    it('市场标签带角标时跳到市场', () => {
        mountDock();
        mountBadge('2');
        const marketClicks = countClicks(getTab('市场'));

        autoOpener.tick();

        expect(marketClicks()).toBe(1);
    });

    it('角标挂在导航栏外面时不算数', () => {
        mountDock();
        const stray = document.createElement('span');
        stray.textContent = '2';
        document.body.appendChild(stray);
        const marketClicks = countClicks(getTab('市场'));

        autoOpener.tick();

        expect(marketClicks()).toBe(0);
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
        const button = section
            .querySelector('svg.tabler-icon-gift')
            ?.closest('button');
        if (!button) throw new Error('按钮未挂载');
        const clicks = countClicks(button);
        const before = runtimeState.snapshot.claimed;

        vi.advanceTimersByTime(CLAIM_GAP);
        autoOpener.tick();

        expect(clicks()).toBe(1);
        expect(runtimeState.snapshot.claimed).toBe(before + 1);
    });

    it('同时存在主页兑换礼物码与市场特殊领取时, 只点市场那个', () => {
        mountDock('市场');
        mount(homeGiftSectionHtml());
        const section = mountMarket(specialClaimHtml());
        const gift = document
            .querySelector('section svg.tabler-icon-gift')
            ?.closest<HTMLButtonElement>('button');
        if (!gift) throw new Error('兑换礼物码未挂载');
        const marketClaim = section
            .querySelector('svg.tabler-icon-gift')
            ?.closest<HTMLButtonElement>('button');
        if (!marketClaim) throw new Error('特殊领取未挂载');

        const giftClicks = countClicks(gift);
        const marketClicks = countClicks(marketClaim);

        vi.advanceTimersByTime(CLAIM_GAP);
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
        const button =
            [...document.querySelectorAll('button')].find((item) =>
                (item.textContent ?? '').trim().startsWith('宝箱'),
            ) ?? null;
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

    it('一次点击就领完一批, 数量没变时不再连点', async () => {
        // 单例的宝箱状态会被同文件其它用例污染, 这里取一份全新实例
        vi.resetModules();
        const { autoOpener: freshOpener } = await import(
            '../src/core/autoOpener.ts'
        );

        mountDock();
        const clicks = mountChest('宝箱 5');

        freshOpener.tick();
        expect(clicks()).toBe(1);

        // 按钮还在、数量也没变: 这一批已经点过, 不再连点
        for (let i = 0; i < 3; i++) {
            vi.advanceTimersByTime(5000);
            freshOpener.tick();
        }

        expect(clicks()).toBe(1);
    });

    it('宝箱消失后新的一批再点一次', async () => {
        vi.resetModules();
        const { autoOpener: freshOpener } = await import(
            '../src/core/autoOpener.ts'
        );

        mountDock();
        const firstClicks = mountChest('宝箱 2');
        freshOpener.tick();
        expect(firstClicks()).toBe(1);

        // 领完按钮被站点摘掉
        [...document.querySelectorAll('button')]
            .find((button) =>
                (button.textContent ?? '').trim().startsWith('宝箱'),
            )
            ?.remove();
        freshOpener.tick();

        // 新一批出现, 数量与上一批相同也能再点
        const secondClicks = mountChest('宝箱 2');
        freshOpener.tick();

        expect(secondClicks()).toBe(1);
    });

    it('领取中按钮变灰不会把同一批当成新的一批', async () => {
        vi.resetModules();
        const { autoOpener: freshOpener } = await import(
            '../src/core/autoOpener.ts'
        );

        mountDock();
        const clicks = mountChest('宝箱 5');
        const button =
            [...document.querySelectorAll('button')].find((item) =>
                (item.textContent ?? '').trim().startsWith('宝箱'),
            ) ?? null;
        if (!button) throw new Error('宝箱按钮未挂载');

        freshOpener.tick();
        expect(clicks()).toBe(1);

        // 领取中按钮短暂禁用, 数量还没归零
        button.setAttribute('disabled', '');
        vi.advanceTimersByTime(500);
        freshOpener.tick();
        expect(clicks()).toBe(1);

        // 恢复可点、数量也没变: 仍是同一批, 不再点
        button.removeAttribute('disabled');
        vi.advanceTimersByTime(500);
        freshOpener.tick();
        expect(clicks()).toBe(1);
    });

    it('没有数字的宝箱也只点一次', async () => {
        vi.resetModules();
        const { autoOpener: freshOpener } = await import(
            '../src/core/autoOpener.ts'
        );

        mountDock();
        const clicks = mountChest('宝箱');

        freshOpener.tick();
        vi.advanceTimersByTime(5000);
        freshOpener.tick();

        expect(clicks()).toBe(1);
    });

    it('忙碌期间按钮消失也算这一批结束', async () => {
        vi.resetModules();
        const { autoOpener: freshOpener } = await import(
            '../src/core/autoOpener.ts'
        );

        mountDock();
        const firstClicks = mountChest('宝箱 3');
        freshOpener.tick();
        expect(firstClicks()).toBe(1);

        // 领取后按钮消失, 这一轮恰好被开包动画挡在前面提前 return
        [...document.querySelectorAll('button')]
            .find((button) =>
                (button.textContent ?? '').trim().startsWith('宝箱'),
            )
            ?.remove();
        mount(stageHtml({ opening: true }));
        freshOpener.tick();

        // 动画结束、新一批出现, 数量与上一批相同也能再点
        document.querySelector('[data-opening]')?.remove();
        const secondClicks = mountChest('宝箱 3');
        freshOpener.tick();

        expect(secondClicks()).toBe(1);
    });
});

describe('去市场领包信号', () => {
    it('主页空状态出现「去市场领包」时跳市场', () => {
        mountDock('主页');
        mount(goMarketButtonHtml());
        const button = [...document.querySelectorAll('button')].find(
            (item) => item.textContent?.trim() === '去市场领包',
        );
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
        const button = [...document.querySelectorAll('button')].find(
            (item) => item.textContent?.trim() === '去市场领包',
        );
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
        const button = [...document.querySelectorAll('button')].find(
            (item) => item.textContent?.trim() === '去市场领包',
        );
        if (!button) throw new Error('按钮未挂载');
        const goClicks = countClicks(button);
        const marketClicks = countClicks(getTab('市场'));

        autoOpener.tick();

        expect(goClicks()).toBe(0);
        expect(marketClicks()).toBe(0);
    });
});

describe('开卡包', () => {
    /** 挂一个可点的「打开 XX 包」, 返回它的点击计数 */
    const mountStage = (name = '基础包'): (() => number) => {
        mount(stageHtml({ name }));
        const button = document.querySelector<HTMLElement>(
            '[aria-label^="打开"]',
        );
        if (!button) throw new Error('开包按钮未挂载');
        return countClicks(button);
    };

    it('点开包按钮并累计计数', () => {
        mountDock();
        const clicks = mountStage();
        const before = runtimeState.snapshot.packs;

        autoOpener.tick();

        expect(clicks()).toBe(1);
        expect(runtimeState.snapshot.packs).toBe(before + 1);
    });

    it('多张卡包: 打开 -> 逐张下一张 -> 收好卡片', () => {
        mountDock();
        const clicks = mountStage();

        // 第一帧: 打开
        autoOpener.tick();
        expect(clicks()).toBe(1);

        // 动画播完, 舞台换成翻页条 (1 / 3)
        document.querySelector('[data-opening]')?.remove();
        mount(pagerHtml({ index: 1, total: 3 }));
        const next = [...document.querySelectorAll('button')].find(
            (item) => item.textContent?.trim() === '下一张',
        );
        const keep = [...document.querySelectorAll('button')].find(
            (item) => item.textContent?.trim() === '收好卡片',
        );
        if (!next || !keep) throw new Error('翻页条未挂载');
        const nextClicks = countClicks(next);
        const keepClicks = countClicks(keep);

        // 第 2 帧: 翻到第二张
        autoOpener.tick();
        expect(nextClicks()).toBe(1);
        expect(keepClicks()).toBe(0);

        // 翻页瞬间按钮短暂 disabled, 这一帧什么都不点
        const pager = next.parentElement;
        next.setAttribute('disabled', '');
        autoOpener.tick();
        expect(nextClicks()).toBe(1);
        next.removeAttribute('disabled');

        // 到末页时「下一张」整个消失, 只剩收好卡片
        next.remove();
        if (pager) pager.innerHTML = '<p>3 / 3</p>';
        autoOpener.tick();

        expect(keepClicks()).toBe(1);
    });

    it('单张卡包: 打开后直接收好卡片', () => {
        mountDock();
        const clicks = mountStage();

        autoOpener.tick();
        expect(clicks()).toBe(1);

        document.querySelector('[data-opening]')?.remove();
        mount(
            '<div><button>查看卡片</button>' +
                '<p>1 / 1</p><button>收好卡片</button></div>',
        );
        const keep = [...document.querySelectorAll('button')].find(
            (item) => item.textContent?.trim() === '收好卡片',
        );
        if (!keep) throw new Error('收好卡片未挂载');
        const keepClicks = countClicks(keep);

        autoOpener.tick();

        expect(keepClicks()).toBe(1);
    });

    it('收好之后舞台换回可点的开包按钮', () => {
        mountDock();
        mount(
            '<div><button>查看卡片</button>' +
                '<p>1 / 1</p><button>收好卡片</button></div>',
        );
        const keep = [...document.querySelectorAll('button')].find(
            (item) => item.textContent?.trim() === '收好卡片',
        );
        if (!keep) throw new Error('收好卡片未挂载');
        const keepClicks = countClicks(keep);

        autoOpener.tick();
        expect(keepClicks()).toBe(1);

        // 点完收好, 舞台恢复 idle
        document.querySelector('main')?.remove();
        const clicks = mountStage('稀有幽灵包');
        const before = runtimeState.snapshot.packs;

        autoOpener.tick();

        expect(clicks()).toBe(1);
        expect(runtimeState.snapshot.packs).toBe(before + 1);
    });
});

describe('卡包品种轮换', () => {
    /** 挂一条卡包轨, 返回货位键到点击计数的映射 */
    const mountRail = (
        options: Parameters<typeof packOptionHtml>[0][],
    ): Map<string, () => number> => {
        mount(packRailHtml(options.map(packOptionHtml).join('')));
        const counters = new Map<string, () => number>();
        for (const option of listPackOptions()) {
            const key = option.dataset.packKey ?? '';
            counters.set(key, countClicks(option));
        }
        return counters;
    };

    it('当前品种拆完后切到下一个有货的品种', () => {
        mountDock();
        const counters = mountRail([
            { key: 'basic:1', stock: 0, selected: true },
            { key: 'super:1', name: '超级包', stock: 2 },
        ]);

        autoOpener.tick();

        expect(counters.get('basic:1')?.()).toBe(0);
        expect(counters.get('super:1')?.()).toBe(1);
    });

    it('切换后新品种能立刻接着开包', () => {
        mountDock();
        mountRail([
            { key: 'basic:1', stock: 0, selected: true },
            { key: 'super:1', name: '超级包', stock: 2 },
        ]);

        autoOpener.tick();

        // 站点切品种后会把选中态挪过去, 舞台换成新品种的开包按钮
        for (const option of listPackOptions()) {
            option.setAttribute('aria-pressed', 'false');
        }
        document
            .querySelector('[data-pack-key="super:1"]')
            ?.setAttribute('aria-pressed', 'true');
        mount(stageHtml({ name: '超级包' }));
        const open = document.querySelector<HTMLElement>(
            '[aria-label^="打开"]',
        );
        if (!open) throw new Error('开包按钮未挂载');
        const clicks = countClicks(open);

        autoOpener.tick();

        expect(clicks()).toBe(1);
    });

    it('只有一个品种且已经拆完时不点任何东西', () => {
        mountDock();
        const counters = mountRail([
            { key: 'basic:1', stock: 0, selected: true },
        ]);
        const before = runtimeState.snapshot.packs;

        autoOpener.tick();

        expect(counters.get('basic:1')?.()).toBe(0);
        expect(runtimeState.snapshot.packs).toBe(before);
    });

    it('轨上无货时一个货位都不点', () => {
        mountDock();
        const counters = mountRail([
            { key: 'basic:1', stock: 0, selected: true },
            { key: 'super:1', name: '超级包', stock: 0 },
        ]);

        autoOpener.tick();

        for (const clicks of counters.values()) {
            expect(clicks()).toBe(0);
        }
    });

    it('货位变少后不会点到已经消失的旧货位', () => {
        mountDock();
        mountRail([
            { key: 'basic:1', stock: 0, selected: true },
            { key: 'super:1', name: '超级包', stock: 0 },
            { key: 'goldReal:1', name: '黄金真实主播包', stock: 3 },
            { key: 'phantom:1', name: '幽灵包', stock: 0 },
        ]);

        // 同一会话里站点把中间两个拆空的货位摘掉了
        document.querySelector('[data-pack-key="super:1"]')?.remove();
        document
            .querySelector('[data-pack-key="phantom:1"]')
            ?.remove();
        const counters = new Map<string, () => number>();
        for (const option of listPackOptions()) {
            counters.set(
                option.dataset.packKey ?? '',
                countClicks(option),
            );
        }

        autoOpener.tick();

        expect(listPackOptions()).toHaveLength(2);
        expect(counters.get('goldReal:1')?.()).toBe(1);
    });

    it('选中货位被站点摘掉后, 改选轨上还有货的那个', () => {
        mountDock();
        const counters = mountRail([
            { key: 'basic:1', stock: 0, selected: true },
            { key: 'super:1', name: '超级包', stock: 2 },
        ]);

        // 站点拆空一个品种时连货位带选中态一起摘掉
        document.querySelector('[data-pack-key="basic:1"]')?.remove();

        autoOpener.tick();

        expect(findSelectedPackOption()).toBeNull();
        expect(counters.get('super:1')?.()).toBe(1);
    });

    it('选中货位被摘掉且轨上全无货时什么都不点', () => {
        mountDock();
        const counters = mountRail([
            { key: 'basic:1', stock: 0, selected: true },
            { key: 'super:1', name: '超级包', stock: 0 },
        ]);
        const before = runtimeState.snapshot.packs;

        document.querySelector('[data-pack-key="basic:1"]')?.remove();

        autoOpener.tick();

        for (const clicks of counters.values()) {
            expect(clicks()).toBe(0);
        }
        expect(runtimeState.snapshot.packs).toBe(before);
    });

    it('切换不消耗开包冷却: 下一帧就能点开包', () => {
        mountDock();
        mountRail([
            { key: 'basic:1', stock: 0, selected: true },
            { key: 'super:1', name: '超级包', stock: 2 },
        ]);

        autoOpener.tick();

        // 同一时刻换好品种并出现开包按钮, 不用等开包冷却
        for (const option of listPackOptions()) {
            option.setAttribute('aria-pressed', 'false');
        }
        document
            .querySelector('[data-pack-key="super:1"]')
            ?.setAttribute('aria-pressed', 'true');
        mount(stageHtml({ name: '超级包' }));
        const open = document.querySelector<HTMLElement>(
            '[aria-label^="打开"]',
        );
        if (!open) throw new Error('开包按钮未挂载');
        const clicks = countClicks(open);

        autoOpener.tick();

        expect(clicks()).toBe(1);
    });
});

describe('开包前抢占优先级更高的品种', () => {
    /** 挂一条卡包轨, 返回货位键到点击计数的映射 */
    const mountRail = (
        options: Parameters<typeof packOptionHtml>[0][],
    ): Map<string, () => number> => {
        mount(packRailHtml(options.map(packOptionHtml).join('')));
        const counters = new Map<string, () => number>();
        for (const option of listPackOptions()) {
            counters.set(
                option.dataset.packKey ?? '',
                countClicks(option),
            );
        }
        return counters;
    };

    /** 挂一个可点的开包按钮, 返回它的点击计数 */
    const mountOpenButton = (name: string): (() => number) => {
        mount(stageHtml({ name }));
        const button = document.querySelector<HTMLElement>(
            '[aria-label^="打开"]',
        );
        if (!button) throw new Error('开包按钮未挂载');
        return countClicks(button);
    };

    /** 把选中态挪到指定货位, 模拟站点响应了切换 */
    const selectPack = (key: string): void => {
        for (const option of listPackOptions()) {
            option.setAttribute('aria-pressed', 'false');
        }
        document
            .querySelector(`[data-pack-key="${key}"]`)
            ?.setAttribute('aria-pressed', 'true');
    };

    it('当前是基础包、黄金真实主播包有货时先切黄金', () => {
        mountDock();
        const counters = mountRail([
            { key: 'basic:1', stock: 3, selected: true },
            {
                key: 'goldReal:1',
                name: '黄金真实主播包',
                stock: 2,
            },
        ]);
        const openClicks = mountOpenButton('基础包');

        autoOpener.tick();

        expect(counters.get('goldReal:1')?.()).toBe(1);
        expect(counters.get('basic:1')?.()).toBe(0);
        expect(openClicks()).toBe(0);
    });

    it('切到黄金后下一帧就开黄金包', () => {
        mountDock();
        mountRail([
            { key: 'basic:1', stock: 3, selected: true },
            {
                key: 'goldReal:1',
                name: '黄金真实主播包',
                stock: 2,
            },
        ]);
        const openClicks = mountOpenButton('基础包');

        autoOpener.tick();
        expect(openClicks()).toBe(0);

        // 站点把选中态挪到黄金, 舞台换成黄金真包的开包按钮
        selectPack('goldReal:1');
        document.querySelector('[data-opening]')?.remove();
        const goldOpenClicks = mountOpenButton('黄金真实主播包');

        autoOpener.tick();

        expect(goldOpenClicks()).toBe(1);
    });

    it('当前是普通包、稀有包有货时先切稀有', () => {
        mountDock();
        const counters = mountRail([
            {
                key: 'normal:1',
                name: '歌势包',
                stock: 3,
                selected: true,
            },
            { key: 'rare:1', name: '稀有幽灵包', stock: 2 },
        ]);
        const openClicks = mountOpenButton('歌势包');

        autoOpener.tick();

        expect(counters.get('rare:1')?.()).toBe(1);
        expect(openClicks()).toBe(0);
    });

    it('当前已是最高档时直接开包, 不改选真实主播包', () => {
        mountDock();
        const counters = mountRail([
            {
                key: 'goldReal:1',
                name: '黄金真实主播包',
                stock: 2,
                selected: true,
            },
            { key: 'real:1', name: '真实主播包', stock: 2 },
        ]);
        const openClicks = mountOpenButton('黄金真实主播包');

        autoOpener.tick();

        expect(openClicks()).toBe(1);
        expect(counters.get('real:1')?.()).toBe(0);
    });

    it('同档两个普通包之间不横跳', () => {
        mountDock();
        const counters = mountRail([
            {
                key: 'normal:1',
                name: '歌势包',
                stock: 3,
                selected: true,
            },
            { key: 'normal:2', name: '杂谈势包', stock: 2 },
        ]);
        const openClicks = mountOpenButton('歌势包');

        autoOpener.tick();

        expect(openClicks()).toBe(1);
        expect(counters.get('normal:2')?.()).toBe(0);
    });

    it('当前档位更高时不会切到更低的品种', () => {
        mountDock();
        const counters = mountRail([
            {
                key: 'rare:1',
                name: '稀有幽灵包',
                stock: 2,
                selected: true,
            },
            { key: 'normal:1', name: '歌势包', stock: 3 },
        ]);
        const openClicks = mountOpenButton('稀有幽灵包');

        autoOpener.tick();

        expect(openClicks()).toBe(1);
        expect(counters.get('normal:1')?.()).toBe(0);
    });

    it('选中品种拆完时按优先级换下一个', () => {
        mountDock();
        const counters = mountRail([
            { key: 'basic:1', stock: 0, selected: true },
            {
                key: 'goldReal:1',
                name: '黄金真实主播包',
                stock: 2,
            },
            { key: 'normal:1', name: '歌势包', stock: 3 },
        ]);

        autoOpener.tick();

        expect(counters.get('goldReal:1')?.()).toBe(1);
        expect(counters.get('normal:1')?.()).toBe(0);
    });

    it('开包动画播放期间不抢占品种', () => {
        mountDock();
        const counters = mountRail([
            { key: 'basic:1', stock: 3, selected: true },
            {
                key: 'goldReal:1',
                name: '黄金真实主播包',
                stock: 2,
            },
        ]);
        mount(stageHtml({ name: '基础包', opening: true }));

        autoOpener.tick();

        expect(counters.get('goldReal:1')?.()).toBe(0);
        expect(counters.get('basic:1')?.()).toBe(0);
    });

    it('站点没响应切换时, 下一帧放行当前包', () => {
        mountDock();
        mountRail([
            { key: 'basic:1', stock: 3, selected: true },
            {
                key: 'goldReal:1',
                name: '黄金真实主播包',
                stock: 2,
            },
        ]);
        const openClicks = mountOpenButton('基础包');

        // 第一帧先切黄金, 不点开包
        autoOpener.tick();
        expect(openClicks()).toBe(0);

        // 站点没把选中态挪过去, 开包按钮仍是当前基础包
        vi.advanceTimersByTime(100);
        autoOpener.tick();

        expect(openClicks()).toBe(1);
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
        mountMarket(offerCardHtml({ taken: true }));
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
            '<article data-taken="false">' +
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
    it('主页一直有包可开时不会去市场驻留', async () => {
        const { opener, state } = await freshOpener();
        mountDock('主页');
        mount(
            packRailHtml(
                packOptionHtml({
                    key: 'basic:1',
                    stock: 9,
                    selected: true,
                }),
            ) + stageHtml({ name: '基础包' }),
        );
        const marketClicks = countClicks(getTab('市场'));
        const before = state.snapshot.packs;

        for (let i = 0; i < 5; i++) {
            opener.tick();
            vi.advanceTimersByTime(MARKET_JUMP_GAP);
        }

        expect(marketClicks()).toBe(0);
        expect(state.snapshot.packs).toBeGreaterThan(before);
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
        mountMarket(offerCardHtml({ taken: false }));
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

        // 真实站点的卡片只有一颗按钮, 领完时它是 disabled 的「已领取」。
        // 货架刷新后那颗按钮整个换掉, 而不是在旧按钮后面再挂一颗。
        article.querySelector('button')?.remove();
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
        mountMarket(offerCardHtml({ taken: false }));
        const button = document.querySelector('article button');
        if (!button) throw new Error('按钮未挂载');
        const clicks = countClicks(button);

        const task = autoOpener.claimAll();
        await vi.advanceTimersByTimeAsync(500);
        await task;

        expect(clicks()).toBe(1);
    });
});
