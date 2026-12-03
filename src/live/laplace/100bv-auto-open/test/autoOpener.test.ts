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
    HOME_IDLE_GRACE,
    MARKET_EMPTY_GRACE,
} from '../src/const/timing.ts';
import { autoOpener } from '../src/core/autoOpener.ts';
import { runtimeState } from '../src/store/runtimeState.ts';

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
        mountDock();
        mount(
            '<article class="Tnmroa_offer" data-taken="false">' +
                '<button>领取</button></article>',
        );
        const button = document.querySelector('article button');
        if (!button) throw new Error('按钮未挂载');
        const clicks = countClicks(button);
        const before = runtimeState.snapshot.claimed;

        autoOpener.tick();

        expect(clicks()).toBe(1);
        expect(runtimeState.snapshot.claimed).toBe(before + 1);
    });

    it('市场页没有可领取项时不点卡片, 等宽限后回主页', () => {
        mountDock('市场');
        mount(
            '<article class="Tnmroa_offer" data-taken="true"></article>',
        );
        const homeClicks = countClicks(getTab('主页'));

        autoOpener.tick();
        expect(homeClicks()).toBe(0);

        vi.advanceTimersByTime(MARKET_EMPTY_GRACE);
        autoOpener.tick();

        expect(homeClicks()).toBe(1);
    });
});

describe('宝箱', () => {
    it('点宝箱并累计计数', () => {
        mountDock();
        const button = document.createElement('button');
        const icon = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'svg',
        );
        icon.setAttribute('class', 'tabler-icon-box');
        button.appendChild(icon);
        const label = document.createElement('span');
        label.textContent = '宝箱 5';
        button.appendChild(label);
        document.body.appendChild(button);
        const clicks = countClicks(button);
        const before = runtimeState.snapshot.chests;

        autoOpener.tick();

        expect(clicks()).toBe(1);
        expect(runtimeState.snapshot.chests).toBe(before + 1);
    });

    it('连续点无效到上限后静音', async () => {
        // 单例的宝箱计数会被同文件其它用例污染, 这里取一份全新实例
        vi.resetModules();
        const { autoOpener: freshOpener } = await import(
            '../src/core/autoOpener.ts'
        );

        mountDock();
        const button = document.createElement('button');
        const icon = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'svg',
        );
        icon.setAttribute('class', 'tabler-icon-box');
        button.appendChild(icon);
        const label = document.createElement('span');
        label.textContent = '宝箱 5';
        button.appendChild(label);
        document.body.appendChild(button);
        const clicks = countClicks(button);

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
     * 驻留判定带着「主页还有没有待办」这类跨帧状态, 同一个单例里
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

    it('市场页没货且主页没有待办时原地驻留, 不切任何页', async () => {
        const { opener } = await freshOpener();
        mountDock('市场');
        mountEmptyMarket();
        const homeClicks = countClicks(getTab('主页'));
        const marketClicks = countClicks(getTab('市场'));

        opener.tick();
        vi.advanceTimersByTime(MARKET_EMPTY_GRACE * 2);
        opener.tick();

        expect(homeClicks()).toBe(0);
        expect(marketClicks()).toBe(0);
    });

    it('驻留市场时残留角标不会把页面推向市场或主页', async () => {
        const { opener } = await freshOpener();
        mountDock('市场');
        mountEmptyMarket();
        const badge = document.createElement('span');
        badge.className = 'Tnmroa_dockBadge';
        badge.textContent = '3';
        document.body.appendChild(badge);
        const homeClicks = countClicks(getTab('主页'));
        const marketClicks = countClicks(getTab('市场'));

        opener.tick();
        vi.advanceTimersByTime(MARKET_EMPTY_GRACE * 2);
        opener.tick();

        expect(homeClicks()).toBe(0);
        expect(marketClicks()).toBe(0);
    });

    it('主页有待办时市场空等宽限后回主页', async () => {
        const { opener } = await freshOpener();
        mountDock('市场');
        mount(
            '<article class="Tnmroa_offer" data-taken="false">' +
                '<button>领取</button></article>',
        );
        const homeClicks = countClicks(getTab('主页'));

        // 领完这一张, 主页队列多了一份活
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

    it('主页空闲超过宽限后去市场驻留', async () => {
        const { opener } = await freshOpener();
        mountDock('主页');
        const marketClicks = countClicks(getTab('市场'));

        opener.tick();
        expect(marketClicks()).toBe(0);

        vi.advanceTimersByTime(HOME_IDLE_GRACE - 1);
        opener.tick();
        expect(marketClicks()).toBe(0);

        vi.advanceTimersByTime(1);
        opener.tick();
        expect(marketClicks()).toBe(1);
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
            vi.advanceTimersByTime(HOME_IDLE_GRACE);
        }

        expect(marketClicks()).toBe(0);
    });

    it('停在图鉴标签且主页没有待办时回到市场驻留', async () => {
        const { opener } = await freshOpener();
        mountDock('图鉴');
        const marketClicks = countClicks(getTab('市场'));

        opener.tick();
        vi.advanceTimersByTime(HOME_IDLE_GRACE);
        opener.tick();

        expect(marketClicks()).toBe(1);
    });

    it('领完回主页后, 残留角标不会再把人推回市场', async () => {
        const { opener } = await freshOpener();
        mountDock('市场');
        mount(
            '<article class="Tnmroa_offer" data-taken="false">' +
                '<button>领取</button></article>',
        );
        const badge = document.createElement('span');
        badge.className = 'Tnmroa_dockBadge';
        badge.textContent = '3';
        document.body.appendChild(badge);

        // 领一张, 主页队列多一份活; 角标没跟着清零
        opener.tick();

        // 卡片被领完, 市场这一刻没货
        document
            .querySelector('article')
            ?.setAttribute('data-taken', 'true');
        vi.advanceTimersByTime(MARKET_EMPTY_GRACE);
        opener.tick();

        // 换到主页: 把卡片拿走, 导航切到主页, 残留角标还在
        document.querySelector('article')?.remove();
        const home = getTab('主页');
        for (const tab of document.querySelectorAll(
            '.Tnmroa_dockTab',
        )) {
            tab.removeAttribute('aria-current');
        }
        home.setAttribute('aria-current', 'page');
        const marketClicks = countClicks(getTab('市场'));

        // 主页没有卡包可开, 只靠角标驱动
        for (let i = 0; i < 10; i++) {
            opener.tick();
            vi.advanceTimersByTime(MARKET_EMPTY_GRACE);
        }

        // 最多过去一次就停住, 不该来回闪
        expect(marketClicks()).toBeLessThanOrEqual(1);
    });

    it('驻留市场期间货架刷新后接着领取', async () => {
        const { opener, state } = await freshOpener();
        mountDock('市场');
        mountEmptyMarket();

        opener.tick();
        vi.advanceTimersByTime(MARKET_EMPTY_GRACE * 2);
        opener.tick();

        // 货架刷新出新的一批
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
