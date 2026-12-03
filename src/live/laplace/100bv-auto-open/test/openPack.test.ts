import { afterEach, describe, expect, it } from 'vitest';
import {
    findContinueGameButton,
    findKeepCardsButton,
    findNextCardButton,
    findOpenButton,
    findSelectedPackOption,
    isOpeningPack,
    listAvailablePackOptions,
    listPackOptions,
    readPackStock,
} from '../src/const/selector.ts';
import {
    levelUpDialogHtml,
    packOptionHtml,
    packRailHtml,
    pagerHtml,
    stageHtml,
} from './fixtures/openPackDom.ts';

/** 把一段 HTML 挂到页面上 */
const mount = (html: string): HTMLElement => {
    const host = document.createElement('main');
    host.innerHTML = html;
    document.body.appendChild(host);
    return host;
};

afterEach(() => {
    document.body.innerHTML = '';
});

describe('findOpenButton', () => {
    it('没有舞台时返回 null', () => {
        expect(findOpenButton()).toBeNull();
    });

    it('按 aria-label 前缀定位, 不依赖品种名', () => {
        mount(stageHtml({ name: '稀有幽灵包' }));

        expect(findOpenButton()?.getAttribute('aria-label')).toBe(
            '打开稀有幽灵包',
        );
    });

    it('动画期间 aria-busy 为真时不返回', () => {
        mount(stageHtml({ opening: true }));

        expect(findOpenButton()).toBeNull();
    });

    it('按钮 disabled 时不返回', () => {
        mount(
            '<button aria-label="打开基础包" disabled="">打开</button>',
        );

        expect(findOpenButton()).toBeNull();
    });
});

describe('isOpeningPack', () => {
    it('静止状态为假', () => {
        mount(stageHtml());

        expect(isOpeningPack()).toBe(false);
    });

    it('data-opening 为真时为真', () => {
        mount(stageHtml({ opening: true }));

        expect(isOpeningPack()).toBe(true);
    });

    it('没有舞台时为假', () => {
        expect(isOpeningPack()).toBe(false);
    });
});

describe('findNextCardButton / findKeepCardsButton', () => {
    it('多张卡包中途能找到「下一张」', () => {
        mount(pagerHtml({ index: 1, total: 3 }));

        expect(findNextCardButton()?.textContent).toBe('下一张');
    });

    it('最后一张时「下一张」消失', () => {
        mount(pagerHtml({ index: 3, total: 3 }));

        expect(findNextCardButton()).toBeNull();
        expect(findKeepCardsButton()?.textContent).toBe('收好卡片');
    });

    it('单张卡包只有「收好卡片」', () => {
        mount(
            '<div><button>查看卡片</button>' +
                '<p>1 / 1</p><button>收好卡片</button></div>',
        );

        expect(findNextCardButton()).toBeNull();
        expect(findKeepCardsButton()).not.toBeNull();
    });

    it('翻页瞬间按钮短暂 disabled 时不返回', () => {
        mount(pagerHtml({ index: 1, total: 3, paging: true }));

        expect(findNextCardButton()).toBeNull();
    });

    it('文案不完全相等时不误认', () => {
        mount('<button>下一张牌</button>');

        expect(findNextCardButton()).toBeNull();
    });
});

describe('listPackOptions', () => {
    it('没有卡包轨时返回空数组', () => {
        expect(listPackOptions()).toEqual([]);
    });

    it('按 data-pack-key 列出货位, 不按位置', () => {
        mount(
            packRailHtml(
                packOptionHtml({ key: 'basic:1', stock: 3 }) +
                    packOptionHtml({
                        key: 'rare+persona/9:3',
                        name: '稀有幽灵包',
                        cards: 3,
                        stock: 1,
                    }),
            ),
        );

        const options = listPackOptions();

        expect(options).toHaveLength(2);
        expect(options.map((item) => item.dataset.packKey)).toEqual([
            'basic:1',
            'rare+persona/9:3',
        ]);
    });

    it('货位增删后仍按属性取到最新的那几个', () => {
        mount(
            packRailHtml(
                packOptionHtml({ key: 'basic:1', stock: 0 }) +
                    packOptionHtml({ key: 'super:1', stock: 2 }),
            ),
        );
        const rail = document.querySelector('div');
        if (!rail) throw new Error('卡包轨未挂载');
        rail.insertAdjacentHTML(
            'afterbegin',
            packOptionHtml({ key: 'goldReal:1', stock: 1 }),
        );

        expect(listPackOptions()).toHaveLength(3);
    });
});

describe('findSelectedPackOption', () => {
    it('读出 aria-pressed 为真的那个', () => {
        mount(
            packRailHtml(
                packOptionHtml({ key: 'basic:1', stock: 3 }) +
                    packOptionHtml({
                        key: 'super:1',
                        name: '超级包',
                        stock: 1,
                        selected: true,
                    }),
            ),
        );

        expect(findSelectedPackOption()?.dataset.packKey).toBe(
            'super:1',
        );
    });

    it('没有选中态时返回 null', () => {
        mount(
            packRailHtml(
                packOptionHtml({ key: 'basic:1', stock: 3 }),
            ),
        );

        expect(findSelectedPackOption()).toBeNull();
    });
});

describe('readPackStock', () => {
    it('从 aria-label 尾部读出持有量', () => {
        mount(
            packRailHtml(
                packOptionHtml({ key: 'basic:1', stock: 7 }),
            ),
        );
        const option = listPackOptions()[0];
        if (!option) throw new Error('货位未挂载');

        expect(readPackStock(option)).toBe(7);
    });

    it('多张卡的品种也能读出来', () => {
        mount(
            packRailHtml(
                packOptionHtml({
                    key: 'rare+persona/9:3',
                    name: '稀有幽灵包',
                    cards: 3,
                    stock: 12,
                }),
            ),
        );
        const option = listPackOptions()[0];
        if (!option) throw new Error('货位未挂载');

        expect(readPackStock(option)).toBe(12);
    });

    it('拆完的货位读作 0', () => {
        mount(
            packRailHtml(
                packOptionHtml({ key: 'basic:1', stock: 0 }),
            ),
        );
        const option = listPackOptions()[0];
        if (!option) throw new Error('货位未挂载');

        expect(readPackStock(option)).toBe(0);
    });

    it('没有 aria-label 时按 0 记', () => {
        const button = document.createElement('button');
        button.setAttribute('data-pack-key', 'basic:1');

        expect(readPackStock(button)).toBe(0);
    });
});

describe('卡包品种优先级', () => {
    /** 挂一条卡包轨, 返回按优先级排好的货位键 */
    const mountAndSort = (
        options: Parameters<typeof packOptionHtml>[0][],
    ): string[] => {
        mount(packRailHtml(options.map(packOptionHtml).join('')));
        return listAvailablePackOptions().map(
            (option) => option.dataset.packKey ?? '',
        );
    };

    it('黄金真实主播包排最前, 基础包排最后', () => {
        expect(
            mountAndSort([
                { key: 'basic:1', stock: 2 },
                { key: 'normal:1', name: '歌势包', stock: 2 },
                {
                    key: 'goldReal:1',
                    name: '黄金真实主播包',
                    stock: 2,
                },
            ]),
        ).toEqual(['goldReal:1', 'normal:1', 'basic:1']);
    });

    it('真实主播包排在黄金之后、稀有之前', () => {
        expect(
            mountAndSort([
                { key: 'normal:1', name: '歌势包', stock: 2 },
                { key: 'rare:1', name: '稀有幽灵包', stock: 2 },
                { key: 'real:1', name: '真实主播包', stock: 2 },
                {
                    key: 'goldReal:1',
                    name: '黄金真实主播包',
                    stock: 2,
                },
            ]),
        ).toEqual(['goldReal:1', 'real:1', 'rare:1', 'normal:1']);
    });

    it('超稀有与稀有同档, 档内保持页面顺序', () => {
        expect(
            mountAndSort([
                { key: 'superRare:1', name: '超稀有包', stock: 2 },
                { key: 'rare:1', name: '稀有幽灵包', stock: 2 },
                { key: 'basic:1', stock: 2 },
            ]),
        ).toEqual(['superRare:1', 'rare:1', 'basic:1']);
    });

    it('拆完的货位与 exclude 的货位不参与排序', () => {
        mount(
            packRailHtml(
                [
                    packOptionHtml({
                        key: 'goldReal:1',
                        name: '黄金真实主播包',
                        stock: 0,
                    }),
                    packOptionHtml({
                        key: 'rare:1',
                        name: '稀有幽灵包',
                        stock: 2,
                    }),
                    packOptionHtml({ key: 'basic:1', stock: 2 }),
                ].join(''),
            ),
        );
        const excluded = listPackOptions().find(
            (option) => option.dataset.packKey === 'rare:1',
        );

        const sorted = listAvailablePackOptions(
            new Set(excluded ? [excluded] : []),
        );

        expect(
            sorted.map((option) => option.dataset.packKey),
        ).toEqual(['basic:1']);
    });
});

describe('等级提升弹窗', () => {
    it('弹窗里的「继续游戏」可定位', () => {
        mount(levelUpDialogHtml());

        expect(findContinueGameButton()?.textContent?.trim()).toBe(
            '继续游戏',
        );
    });

    it('没有弹窗时返回 null', () => {
        mount(stageHtml());

        expect(findContinueGameButton()).toBeNull();
    });

    it('弹窗里的「继续游戏」被禁用时不返回', () => {
        mount(levelUpDialogHtml({ disabled: true }));

        expect(findContinueGameButton()).toBeNull();
    });
});
