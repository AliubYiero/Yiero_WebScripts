/**
 * 页面锚点定位
 *
 * 站点改版只改这里: 业务模块不写选择器字符串, 只调这一组具名定位
 * 函数。每个函数回答「这个界面元素现在是哪一个」, 返回元素或
 * null, 不抛异常, 判空交给调用方。
 *
 * 一律优先语义信号: aria-label / aria-current / data-* 这类属性是
 * 给用户与辅助技术的, 站点改名成本高; 其次是照抄界面文案; 实在没有
 * 语义锚点时才用图标 class, 且只认 tabler 那种稳定的图标名, 不碰
 * Tailwind 的原子类。
 *
 * 已知存在但不要接: 站点自带的「连开全部基础包」「暂停连开」批量
 * 开关。它和脚本的四步链路功能重叠, 用户裁定绝对不点; 它既不带
 * 礼物图标也不是卡包货位, 本来就不会落进任何判据, 这里再写一遍是
 * 防止后来者顺手接上。
 */
import { canClick } from '../dom/click.ts';

/** 依次尝试候选选择器, 返回第一个命中的元素 */
const queryFirst = <T extends HTMLElement>(
    selectors: readonly string[],
): T | null => {
    for (const selector of selectors) {
        const element = document.querySelector<T>(selector);
        if (element !== null) return element;
    }
    return null;
};

/** 从文案里读出数字, 读不到时返回 null */
const readCount = (text: string): number | null => {
    const count = Number.parseInt(text.replace(/\D/g, ''), 10);
    return Number.isFinite(count) ? count : null;
};

/** 从文案里读出数字, 读不到时按 0 处理 */
const parseCount = (text: string): number => readCount(text) ?? 0;

/** 底部导航四个标签的文案 */
export const DOCK_LABEL = {
    home: '主页',
    guide: '图鉴',
    trophy: '奖杯',
    market: '市场',
} as const;

/**
 * 底部导航容器
 *
 * 新版是 `nav[data-vt-dock]`, 同时带 `aria-label="游戏导航"`。
 * 两者都失效时退回任意 `nav`: 下面的标签定位还要按文案过滤,
 * 认错了也点不到东西。
 */
export const findDock = (): HTMLElement | null =>
    queryFirst<HTMLElement>([
        'nav[aria-label="游戏导航"]',
        'nav[data-vt-dock]',
        'nav',
    ]);

/**
 * 导航容器里的标签按钮
 *
 * 只在容器内找: 正文里的「去市场领包」也含「市场」两个字, 放开到
 * 全文档会把它当成市场标签点掉。
 */
const listDockTabs = (): HTMLElement[] => {
    const dock = findDock();
    if (dock === null) return [];
    return [...dock.querySelectorAll<HTMLElement>('button')];
};

/**
 * 按文案定位导航标签
 *
 * 新版把角标数字直接拼在文案后面 (`市场7`), 所以按包含匹配;
 * 等值匹配会漏掉带角标的标签。
 *
 * @param label 标签文案, 如「主页」「市场」
 */
export const findDockTab = (label: string): HTMLElement | null => {
    if (label === '') return null;
    for (const tab of listDockTabs()) {
        if ((tab.textContent ?? '').includes(label)) return tab;
    }
    return null;
};

/**
 * 当前激活的导航标签
 *
 * 激活态是按钮上的 `aria-current="page"`; 别的非 false 取值也认。
 */
export const findActiveTab = (): HTMLElement | null => {
    const dock = findDock();
    if (dock === null) return null;
    return (
        dock.querySelector<HTMLElement>('[aria-current="page"]') ??
        dock.querySelector<HTMLElement>(
            '[aria-current]:not([aria-current="false"])',
        )
    );
};

/**
 * 市场标签上的角标数字
 *
 * 新版把角标嵌在市场按钮内部 (`<small>`); 没有角标时该节点不
 * 存在, 此时按 0 返回。
 */
export const readDockBadge = (): number => {
    const market = findDockTab(DOCK_LABEL.market);
    if (market === null) return 0;
    return parseCount(
        market.querySelector('small')?.textContent ?? '',
    );
};

/**
 * 市场商品卡的判据
 *
 * `data-taken` 标记领取状态, `data-shelf` 标记货架档次, 两者都是
 * 业务属性, 比 class 稳。市场 section 与商品卡两处定位共用这一条。
 */
const OFFER_CARD = 'article[data-taken]';

/**
 * 市场页的货架 section
 *
 * 站点在点开「市场」后往 main 里挂一个 section, 里面是商品卡与特殊
 * 领取。先认商品卡再往上找 section: 货架空着时 h2 文案会变, 但只
 * 要还有一张已领取的 article 留在 DOM 里, 这条路就走得通。
 *
 * 商品卡全没了才退回按 h2 文案找。
 */
export const findMarketSection = (): HTMLElement | null => {
    const offer = document.querySelector<HTMLElement>(OFFER_CARD);
    const section = offer?.closest<HTMLElement>('section') ?? null;
    if (section !== null) return section;

    for (const heading of document.querySelectorAll('h2')) {
        if (!(heading.textContent ?? '').includes('市场')) continue;
        const parent = heading.closest<HTMLElement>('section');
        if (parent !== null) return parent;
    }
    return null;
};

/**
 * 特殊领取按钮上的礼物图标
 *
 * 站点用 tabler 图标集。注意主页「我的卡包」里的「兑换礼物码」也带
 * 这个图标, 所以判据必须限定在市场 section 内, 否则会误点它。
 */
const GIFT_ICON = 'svg.tabler-icon-gift';

/** 宝箱按钮的文案前缀 */
const CHEST_LABEL = '宝箱';

/**
 * 主页空状态下「去市场领包」按钮的文案
 *
 * 该按钮没有 aria-label, 只能按精确文案认。
 */
const GO_MARKET_LABEL = '去市场领包';

/** 多张卡包翻页按钮 */
const NEXT_CARD_LABEL = '下一张';

/** 开包收尾按钮 */
const KEEP_CARDS_LABEL = '收好卡片';

/** 翻页条上的「查看卡片」, 只认不点 */
const VIEW_CARDS_LABEL = '查看卡片';

/**
 * 等级提升弹窗的关闭按钮
 *
 * 顺带记一笔: 多张卡包的翻页条上还有一颗 `查看卡片`, 点了会开卡片
 * 详情弹窗, 已知存在但**不要点** —— 它不在任何定位函数里。
 */
const CONTINUE_GAME_LABEL = '继续游戏';

/**
 * 市场 section 内所有「未领取且可点」的商品卡按钮
 *
 * 判定只看卡片的 data-taken 与按钮是否可点: 已领取的卡片按钮是
 * disabled 的, 倒计时期间也点不动。
 */
export const listOfferClaimButtons = (): HTMLButtonElement[] => {
    const section = findMarketSection();
    if (section === null) return [];

    const buttons: HTMLButtonElement[] = [];
    for (const card of section.querySelectorAll<HTMLElement>(
        OFFER_CARD,
    )) {
        if (card.dataset.taken !== 'false') continue;

        const button =
            card.querySelector<HTMLButtonElement>('button');
        if (!button || !canClick(button)) continue;
        buttons.push(button);
    }
    return buttons;
};

/**
 * 市场 section 内所有可点的特殊领取按钮
 *
 * 判据: 在市场 section 内 + 不在商品卡内 + 带礼物图标 + 可点。
 * 「等级 X 解锁」带锁图标且 disabled, 倒计时「02:58 后可再领」也是
 * disabled, 都会被 canClick 挡掉。
 *
 * 站点自带的「连开全部基础包 / 暂停连开」不落进这里, 理由见文件头
 * 的「已知存在但不要接」。
 */
export const listSpecialClaimButtons = (): HTMLButtonElement[] => {
    const section = findMarketSection();
    if (section === null) return [];

    const buttons: HTMLButtonElement[] = [];
    for (const button of section.querySelectorAll<HTMLButtonElement>(
        'button',
    )) {
        if (button.closest(OFFER_CARD)) continue;
        if (!button.querySelector(GIFT_ICON)) continue;
        if (!canClick(button)) continue;
        buttons.push(button);
    }
    return buttons;
};

/**
 * 市场页第一个可领取的商品按钮
 *
 * @param exclude 已经处理过的按钮, 会被跳过
 */
export const findOfferClaimButton = (
    exclude?: Set<Element>,
): HTMLButtonElement | null =>
    listOfferClaimButtons().find((button) => !exclude?.has(button)) ??
    null;

/**
 * 市场页第一个可点的特殊领取按钮
 *
 * @param exclude 已经处理过的按钮, 会被跳过
 */
export const findSpecialClaimButton = (
    exclude?: Set<Element>,
): HTMLButtonElement | null =>
    listSpecialClaimButtons().find(
        (button) => !exclude?.has(button),
    ) ?? null;

/** 宝箱按钮及其数量 */
export interface ChestTarget {
    /** 宝箱按钮 */
    button: HTMLButtonElement;
    /** 按钮上显示的数量, 解析不出来时为 0 */
    count: number;
}

/** 宝箱按钮, 数量解析不出来时为 null */
export interface ChestPresence {
    /** 宝箱按钮 */
    button: HTMLButtonElement;
    /** 按钮上读出的数量, 文案里没有数字时为 null */
    count: number | null;
}

/**
 * 按文案定位宝箱按钮, 不看它当前是否可点
 *
 * 数量归零或领取中 disabled 时 `findChestButton` 不返回它, 但「这一
 * 批领完没有」要靠按钮还在不在判断, 所以单独给一个不看状态的定位。
 */
export const readChestButton = (): ChestPresence | null => {
    for (const button of document.querySelectorAll<HTMLButtonElement>(
        'button',
    )) {
        const text = (button.textContent || '').trim();
        if (!text.startsWith(CHEST_LABEL)) continue;

        return { button, count: readCount(text) };
    }
    return null;
};

/**
 * 右上角的「宝箱 N」按钮
 *
 * 判据只看按钮自身: 文案以「宝箱」开头 + 可点 + 数量大于 0。文案里
 * 解析不出数字时仍返回按钮, 数量按 0 记, 与改版前的行为一致。
 *
 * 早先这里还要求按钮里带 `svg.tabler-icon-box`, 但站点现在把宝箱
 * 图标换成了内联的金色 svg, 那条路会静默失效 —— 图标长什么样不是
 * 业务信号, 文案与数量才是, 所以不再按图标认。
 */
export const findChestButton = (): ChestTarget | null => {
    const chest = readChestButton();
    if (chest === null) return null;
    if (!canClick(chest.button)) return null;
    if (chest.count !== null && chest.count <= 0) return null;

    return { button: chest.button, count: chest.count ?? 0 };
};

/**
 * 主页空状态下的「去市场领包」按钮
 *
 * 卡包轨拆空时才出现, 是「该去市场了」的信号之一。
 */
export const findGoMarketButton = (): HTMLButtonElement | null =>
    findButtonByText(GO_MARKET_LABEL);

/**
 * 主页舞台上「打开 XX 包」的按钮
 *
 * 文案随品种变 (`打开基础包` / `打开稀有幽灵包`), 所以只认
 * `aria-label` 前缀。开包动画期间这颗按钮会 disabled, `canClick`
 * 天然把它挡在外面。
 */
export const findOpenButton = (): HTMLButtonElement | null => {
    for (const button of document.querySelectorAll<HTMLButtonElement>(
        'button[aria-label^="打开"]',
    )) {
        if (button.getAttribute('aria-busy') === 'true') continue;
        if (!canClick(button)) continue;
        return button;
    }
    return null;
};

/**
 * 开包动画是否正在播
 *
 * 舞台容器的 `data-opening` 在点开瞬间变 `true`, 动画结束后连开包
 * 按钮一起被换掉。这段时间内不该再点任何东西。
 */
export const isOpeningPack = (): boolean =>
    document.querySelector('[data-opening="true"]') !== null;

/** 按精确文案找一颗可点的按钮 */
const findButtonByText = (
    label: string,
): HTMLButtonElement | null => {
    for (const button of document.querySelectorAll<HTMLButtonElement>(
        'button',
    )) {
        if (!canClick(button)) continue;
        if ((button.textContent || '').trim() === label)
            return button;
    }
    return null;
};

/** 多张卡包翻页: 最后一张时该按钮会消失 */
export const findNextCardButton = (): HTMLButtonElement | null =>
    findButtonByText(NEXT_CARD_LABEL);

/** 收尾: 单张与多张两条路径最后都落到这里 */
export const findKeepCardsButton = (): HTMLButtonElement | null =>
    findButtonByText(KEEP_CARDS_LABEL);

/**
 * 多张卡包翻页条上的「查看卡片」
 *
 * 它只用于识别与排除: 点了会开卡片详情弹窗, 挡住后面所有步骤, 所以
 * 任何开包步骤都不该命中它。单独给一个定位函数, 是为了让「打开 /
 * 下一张 / 收好卡片」这三个判据能被断言「不是它」。
 */
export const findViewCardsButton = (): HTMLButtonElement | null => {
    for (const button of document.querySelectorAll<HTMLButtonElement>(
        'button',
    )) {
        if ((button.textContent || '').trim() === VIEW_CARDS_LABEL)
            return button;
    }
    return null;
};

/**
 * 等级提升弹窗里的「继续游戏」
 *
 * 弹窗不关会一直挡着页面, 所以它的优先级排在开包之前。
 */
export const findContinueGameButton = (): HTMLButtonElement | null =>
    findButtonByText(CONTINUE_GAME_LABEL);

/**
 * 卡包轨上的货位
 *
 * 站点给每个品种一个 `data-pack-key` (`basic:1`、`rare+era/2:3`),
 * 并按持有量增删货位, 所以一律按属性取, 不碰位置索引。
 */
export const listPackOptions = (): HTMLButtonElement[] => [
    ...document.querySelectorAll<HTMLButtonElement>(
        'button[data-pack-key]',
    ),
];

/** 卡包轨上当前选中的品种 */
export const findSelectedPackOption = (): HTMLButtonElement | null =>
    document.querySelector<HTMLButtonElement>(
        'button[data-pack-key][aria-pressed="true"]',
    );

/**
 * 品种的可读文案
 *
 * `aria-label` 带完整说明 (`基础包 · 1 张卡 · ×7`), 按钮文字通常
 * 只有品种名; 两处都取, 站点把名字挪到哪一边都能读到。
 *
 * @param option 卡包轨上的货位
 */
const readPackLabel = (option: HTMLElement): string =>
    `${option.getAttribute('aria-label') ?? ''} ${option.textContent ?? ''}`;

/**
 * 从卡包货位的文案里读出持有量
 *
 * 文案形如 `基础包 · 1 张卡 · ×7`, 尾部那段是持有量; 读不到时按 0
 * 记, 与改版前的行为一致。持有量也可能只渲染在按钮自己的
 * `<b>×N</b>` 里, 所以 `aria-label` 与按钮文字都要看。
 *
 * @param option 卡包轨上的货位
 */
export const readPackStock = (option: HTMLElement): number => {
    const stock = /×\s*(\d+)/.exec(readPackLabel(option));
    return stock ? parseCount(stock[1]) : 0;
};

/** 该货位是否已经拆完 (持有量为 0) */
export const isPackExhausted = (option: HTMLElement): boolean =>
    readPackStock(option) <= 0;

/** 品种档位: 数字越小越先开 */
const PACK_TIER = {
    golden: 0,
    real: 1,
    rare: 2,
    normal: 3,
    basic: 4,
} as const;

/**
 * 按名称命中的两个高优先档
 *
 * 「黄金真实主播包」本身含「真实主播包」, 靠数组顺序先命中黄金档,
 * 不需要额外排除。
 */
const PACK_PRIORITY = [
    { mark: '黄金真实主播包', tier: PACK_TIER.golden },
    { mark: '真实主播包', tier: PACK_TIER.real },
] as const;

/** 名称带「稀有」的品种排在普通品种前面 */
const RARE_PACK_MARK = '稀有';

/** 基础包留到最后再开 */
const BASIC_PACK_MARK = '基础包';

/**
 * 品种的优先级档位, 数字越小越先开
 *
 * 顺序: 黄金真实主播包 → 真实主播包 → 带「稀有」的品种 → 其余品种
 * → 基础包。品种名是用户可见的开包策略, 而 `data-pack-key` 是带变体
 * 编号的内部 id, 不能稳定表达稀有度, 所以按文案归类。
 *
 * @param option 卡包轨上的货位
 */
export const readPackPriority = (option: HTMLElement): number => {
    const label = readPackLabel(option).replace(/\s+/g, '');
    const matched = PACK_PRIORITY.find(({ mark }) =>
        label.includes(mark),
    );
    if (matched !== undefined) return matched.tier;
    if (label.includes(RARE_PACK_MARK)) return PACK_TIER.rare;
    if (label.includes(BASIC_PACK_MARK)) return PACK_TIER.basic;
    return PACK_TIER.normal;
};

/**
 * 卡包轨上还有货、且点得动的品种, 按优先级排序
 *
 * 同档位内部保持页面顺序 (`Array.prototype.sort` 是稳定排序),
 * 两个同档品种不会来回横跳。
 *
 * @param exclude 已经试过的货位, 会被跳过
 */
export const listAvailablePackOptions = (
    exclude?: Set<Element>,
): HTMLButtonElement[] =>
    listPackOptions()
        .filter(
            (option) =>
                !exclude?.has(option) &&
                !isPackExhausted(option) &&
                canClick(option),
        )
        .sort((a, b) => readPackPriority(a) - readPackPriority(b));

/**
 * 卡包轨上下一个还有货、且点得动的品种
 *
 * 返回的是优先级最高的那个: 黄金真实主播包拆完才会轮到真实主播包,
 * 再往后是带「稀有」的品种与普通品种, 基础包最后。
 *
 * 持有量为 0 的货位可能还留在轨上, 但点了也拆不出东西; disabled 的
 * 货位 (例如等级没解锁) 同样跳过。
 *
 * @param exclude 已经试过的货位, 会被跳过
 */
export const findAvailablePackOption = (
    exclude?: Set<Element>,
): HTMLButtonElement | null =>
    listAvailablePackOptions(exclude)[0] ?? null;
