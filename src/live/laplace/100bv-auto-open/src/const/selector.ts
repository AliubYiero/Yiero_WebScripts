/**
 * 页面锚点定位
 *
 * 站点改版只改这里: 业务模块不写选择器字符串, 只调这一组具名定位
 * 函数。每个函数回答「这个界面元素现在是哪一个」, 返回元素或
 * null, 不抛异常, 判空交给调用方。
 *
 * 查询顺序固定为「aria-label -> data-* -> 精确文案 -> class 兜底」。
 * 语义属性是给用户和辅助技术的, 站点改名成本高; class 是 Tailwind
 * 构建期的原子类, 只作最后的兜底。
 *
 * 已知存在但不要接: 站点自带的「连开全部基础包」「暂停连开」批量
 * 开关。它和脚本的四步链路功能重叠, 用户裁定绝对不点; 它既不带
 * 礼物图标也不是卡包货位, 本来就不会落进任何判据, 这里再写一遍是
 * 防止后来者顺手接上。
 *
 * 文件下半部分还留着尚未迁移的旧常量 (开包链路归 02 票、市场与
 * 宝箱归 03 票)。每条链路迁到定位函数时删掉自己那部分, 新链路不要
 * 再引用它们。
 */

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

/** 从文案里读出数字, 读不到时按 0 处理 */
const parseCount = (text: string): number => {
    const count = Number.parseInt(text.replace(/\D/g, ''), 10);
    return Number.isFinite(count) ? count : 0;
};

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
 * 市场页的货架 section
 *
 * 站点在点开「市场」后往 main 里挂一个 section, 里面是商品卡与特殊
 * 领取。先认商品卡再往上找 section: 货架空着时 h2 文案会变, 但只
 * 要还有一张已领取的 article 留在 DOM 里, 这条路就走得通。
 *
 * 商品卡全没了才退回按 h2 文案找。这段定位是 03 票的临时地基, 那边
 * 合并时以先到者为准。
 */
export const findMarketSection = (): HTMLElement | null => {
    const offer = document.querySelector<HTMLElement>(
        'article[data-taken]',
    );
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
 * 旧选择器常量 (逐票删除)
 *
 * 还挂在尚未迁移的链路上: 开包归 02 票, 市场与宝箱归 03 票。那条
 * 链路迁到定位函数时删掉自己那部分, 不要在业务模块里新引用。
 */
export const SEL = {
    /** 「立即开包」按钮 */
    go: 'button.m_I2fG_go',
    /** 「推进 / 继续」按钮 */
    advance: 'button.Tnmroa_advanceAction',
    /** 卡包按钮 */
    pack: 'button.YcQuNW_packet',
    /** 市场里的单个商品卡片 */
    offer: 'article.Tnmroa_offer',
    /** 市场里可领取的商品按钮 */
    claimable:
        'article.Tnmroa_offer[data-taken="false"] button:not(:disabled)',
    /** 未被禁用的按钮 */
    enabledButton: 'button:not(:disabled)',
    /** 宝箱图标 */
    chestIcon: 'svg.tabler-icon-box',
    /** 礼物图标: 用于识别特殊领取按钮 (含黄金主播包) */
    giftIcon: 'svg.tabler-icon-gift',
} as const;
