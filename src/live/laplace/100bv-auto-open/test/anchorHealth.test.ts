import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import {
    readAnchorFailures,
    requiredAnchors,
    scanAnchors,
    startAnchorHealth,
    stopAnchorHealth,
} from '../src/core/anchorHealth.ts';
import { renderBadge } from '../src/ui/statusBadge.ts';

/** 四个标签的文案, 与新版页面一致 */
const LABELS = ['主页', '图鉴', '奖杯', '市场'];

/**
 * 造一个新版导航栏
 *
 * @param active 处于激活状态的标签文案
 */
const mountDock = (active: string | null = null): void => {
    const nav = document.createElement('nav');
    nav.setAttribute('data-vt-dock', '');
    nav.setAttribute('aria-label', '游戏导航');

    for (const label of LABELS) {
        const button = document.createElement('button');
        button.type = 'button';
        button.appendChild(document.createTextNode(label));
        if (label === active) {
            button.setAttribute('aria-current', 'page');
        }
        nav.appendChild(button);
    }

    document.body.appendChild(nav);
};

/** 造一个带商品卡的市场 section */
const mountMarketSection = (): void => {
    const section = document.createElement('section');
    const card = document.createElement('article');
    card.setAttribute('data-taken', '');
    card.setAttribute('data-shelf', '');
    section.appendChild(card);
    document.body.appendChild(section);
};

/** 当前判定的锚点名, 按判定顺序 */
const anchorLabels = (): string[] => {
    return requiredAnchors().map((anchor) => anchor.label);
};

/** 当前不健康锚点的名字 */
const failedLabels = (): string[] => {
    return readAnchorFailures().map((failure) => failure.label);
};

/**
 * 第 n 次警告的正文
 *
 * gmlib 的 Logger 会先塞一个 `%c` 前缀和它的样式, 正文从第三个参数
 * 开始, 所以这里把整条调用的参数拼起来找关键词。
 */
const warnText = (index = 0): string => {
    const call = warnSpy.mock.calls[index] ?? [];
    return call.map((arg) => String(arg)).join(' ');
};

/** 连续扫描指定次数 */
const scanTimes = (times: number): void => {
    for (let i = 0; i < times; i++) scanAnchors();
};

let warnSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    vi.useFakeTimers();
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
    stopAnchorHealth();
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('必存锚点的分派', () => {
    it('主页只要导航栏', () => {
        mountDock('主页');

        expect(anchorLabels()).toEqual(['导航栏']);
    });

    it('图鉴只要导航栏', () => {
        mountDock('图鉴');

        expect(anchorLabels()).toEqual(['导航栏']);
    });

    it('奖杯只要导航栏', () => {
        mountDock('奖杯');

        expect(anchorLabels()).toEqual(['导航栏']);
    });

    it('市场要导航栏加市场 section', () => {
        mountDock('市场');

        expect(anchorLabels()).toEqual(['导航栏', '市场 section']);
    });

    it('没有激活标签时按主页处理', () => {
        mountDock();

        expect(anchorLabels()).toEqual(['导航栏']);
    });
});

describe('连续未命中的判定', () => {
    it('第 2 次未命中还不算失效', () => {
        scanTimes(2);

        expect(failedLabels()).toEqual([]);
        expect(warnSpy).not.toHaveBeenCalled();
    });

    it('第 3 次未命中才置为不健康', () => {
        scanTimes(3);

        expect(failedLabels()).toEqual(['导航栏']);
        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(warnText()).toContain('导航栏');
        expect(warnText()).toContain('15 秒');
    });

    it('已判失效后继续缺也不重复告警', () => {
        scanTimes(5);

        expect(warnSpy).toHaveBeenCalledTimes(1);
    });

    it('中途命中一次就重新计数', () => {
        scanTimes(2);
        mountDock('主页');
        scanAnchors();
        document.body.innerHTML = '';

        scanTimes(2);
        expect(failedLabels()).toEqual([]);

        scanAnchors();
        expect(failedLabels()).toEqual(['导航栏']);
    });

    it('恢复后撤销失效标记', () => {
        scanTimes(3);
        expect(failedLabels()).toEqual(['导航栏']);

        mountDock('主页');
        scanAnchors();

        expect(failedLabels()).toEqual([]);
    });
});

describe('按标签独立判定', () => {
    it('只有市场 section 缺失时单独报出', () => {
        mountDock('市场');
        scanTimes(3);

        expect(failedLabels()).toEqual(['市场 section']);
    });

    it('市场 section 失效不牵连导航栏', () => {
        mountDock('市场');
        scanTimes(6);

        // 导航栏一直在, 只是 section 连续缺席, 不该被一起判死
        expect(failedLabels()).toEqual(['市场 section']);
        expect(readAnchorFailures()[0]?.misses).toBe(6);
    });

    it('切到不需要市场 section 的标签后丢掉旧判定', () => {
        mountDock('市场');
        scanTimes(3);
        expect(failedLabels()).toEqual(['市场 section']);

        document.body.innerHTML = '';
        mountDock('主页');
        scanAnchors();

        expect(failedLabels()).toEqual([]);
    });
});

describe('状态徽章', () => {
    /** 当前徽章元素 */
    const badgeElement = (): HTMLElement | null =>
        document.querySelector<HTMLElement>('.laplace-100bv-badge');

    it('锚点失效时改醒目文案并加样式类', () => {
        mountDock('主页');
        startAnchorHealth();
        renderBadge();
        expect(badgeElement()?.textContent).not.toContain('锚点失效');

        document.body.innerHTML = '';
        scanTimes(3);
        renderBadge();

        const badge = badgeElement();
        expect(badge?.textContent).toContain('锚点失效');
        expect(badge?.textContent).toContain('导航栏');
        expect(
            badge?.classList.contains('laplace-100bv-badge-broken'),
        ).toBe(true);
    });

    it('恢复后撤掉文案与样式类', () => {
        scanTimes(3);
        renderBadge();
        expect(badgeElement()?.textContent).toContain('锚点失效');

        mountDock('主页');
        scanAnchors();
        renderBadge();

        const badge = badgeElement();
        expect(badge?.textContent).not.toContain('锚点失效');
        expect(
            badge?.classList.contains('laplace-100bv-badge-broken'),
        ).toBe(false);
    });
});

describe('定时扫描', () => {
    it('市场页锚点齐全时 60 秒不告警', async () => {
        mountDock('市场');
        mountMarketSection();
        startAnchorHealth();

        await vi.advanceTimersByTimeAsync(60_000);

        expect(warnSpy).not.toHaveBeenCalled();
        expect(failedLabels()).toEqual([]);
    });

    it('可选锚点缺失不计入失效', async () => {
        // 市场页没有卡包轨、开包舞台、商品卡、特殊领取也照常健康
        mountDock('主页');
        startAnchorHealth();

        await vi.advanceTimersByTimeAsync(60_000);

        expect(warnSpy).not.toHaveBeenCalled();
    });

    it('导航栏消失 15 秒后告警', async () => {
        mountDock('主页');
        startAnchorHealth();
        document.body.innerHTML = '';

        await vi.advanceTimersByTimeAsync(15_000);

        expect(failedLabels()).toEqual(['导航栏']);
        expect(warnSpy).toHaveBeenCalledTimes(1);
    });

    it('停止后不再扫描', async () => {
        startAnchorHealth();
        stopAnchorHealth();

        await vi.advanceTimersByTimeAsync(60_000);

        expect(warnSpy).not.toHaveBeenCalled();
        expect(failedLabels()).toEqual([]);
    });
});
