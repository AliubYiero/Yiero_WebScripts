/**
 * 页面锚点定位
 *
 * 站点改版时只需要改这里, 其它模块不直接写选择器字符串。
 *
 * 每个函数内部走「语义优先」的查询链: aria-label → data-* 属性 →
 * 精确文案 → class 兜底。原子类 class 是站点构建期的产物, 只能兜底,
 * 不能当主判据。
 *
 * 约定: 定位函数一律返回元素或 `null`, 不抛异常; 调用方负责判空。
 *
 * `SEL` 里剩下的旧 class 常量属于尚未迁移的链路 (开包、导航),
 * 由后续各票改成定位函数后逐条删除, 新代码不要再引用。
 */
import { canClick } from '../dom/click.ts';

/** 导航标签的文案 */
export const DOCK_LABEL = {
    home: '主页',
    market: '市场',
} as const;

/** 记录当前页导航标签的状态属性 */
export const ARIA_CURRENT_SELECTOR = '[aria-current="page"]';

/** 宝箱按钮及其数量 */
export interface ChestTarget {
    /** 宝箱按钮 */
    button: HTMLButtonElement;
    /** 按钮上显示的数量, 解析不出来时为 0 */
    count: number;
}

/**
 * 旧 class 常量, 只剩未迁移的链路在用
 *
 * 这些带哈希前缀的 class 在新版站点上一条也命中不了, 保留它们只是
 * 为了让尚未迁移的模块能编译; 迁移完成即删除。
 */
export const SEL = {
    /** 「立即开包」按钮 */
    go: 'button.m_I2fG_go',
    /** 「推进 / 继续」按钮 */
    advance: 'button.Tnmroa_advanceAction',
    /** 卡包按钮 */
    pack: 'button.YcQuNW_packet',
    /** 底部导航栏的标签按钮 */
    dockTab: 'nav.Tnmroa_dock button.Tnmroa_dockTab',
    /** 导航栏上的未读角标 */
    dockBadge: '.Tnmroa_dockBadge',
} as const;

/** 市场商品卡: data-taken 标记领取状态, data-shelf 标记货架档次 */
const OFFER_CARD = 'article[data-taken]';

/** 商品卡里可点的领取按钮 */
const OFFER_BUTTON = 'button';

/**
 * 特殊领取按钮上的礼物图标
 *
 * 站点用 tabler 图标集。注意主页「我的卡包」里的「兑换礼物码」也带
 * 这个图标, 所以判据必须限定在市场 section 内, 否则会误点它。
 */
const GIFT_ICON = 'svg.tabler-icon-gift';

/** 宝箱按钮上的图标 */
const CHEST_ICON = 'svg.tabler-icon-box';

/** 宝箱按钮的文案前缀 */
const CHEST_LABEL = '宝箱';

/**
 * 主页空状态下「去市场领包」按钮的文案
 *
 * 该按钮没有 aria-label, 只能按精确文案认。
 */
const GO_MARKET_LABEL = '去市场领包';

/**
 * 市场 section
 *
 * 判据是「含商品卡的最近 section」, 不读 `h2` 文案 —— 空货时文案会变。
 * 卡片全部领完时 article 仍留在 DOM 里, 所以货架空着也能定位到。
 */
export const findMarketSection = (): HTMLElement | null => {
    const card = document.querySelector(OFFER_CARD);
    const section = card?.closest('section');
    return section instanceof HTMLElement ? section : null;
};

/**
 * 市场 section 内所有「未领取且可点」的商品卡按钮
 *
 * 判定只看卡片的 data-taken 与按钮是否可点: 已领取的卡片按钮是
 * disabled 的, 倒计时期间也点不动。
 */
export const listOfferClaimButtons = (): HTMLButtonElement[] => {
    const section = findMarketSection();
    if (!section) return [];

    const buttons: HTMLButtonElement[] = [];
    for (const card of section.querySelectorAll<HTMLElement>(
        OFFER_CARD,
    )) {
        if (card.dataset.taken !== 'false') continue;

        const button = card.querySelector<HTMLButtonElement>(
            OFFER_BUTTON,
        );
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
 * 站点自带的「连开全部基础包 / 暂停连开」既不是卡包货位也不带礼物
 * 图标, 本来就不会落进这里; 已知存在, 不要接。
 */
export const listSpecialClaimButtons = (): HTMLButtonElement[] => {
    const section = findMarketSection();
    if (!section) return [];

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
    listOfferClaimButtons().find(
        (button) => !exclude?.has(button),
    ) ?? null;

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

/**
 * 右上角的「宝箱 N」按钮
 *
 * 判据: 文案以「宝箱」开头 + 可点 + 数量大于 0。文案里解析不出数字时
 * 仍返回按钮, 数量按 0 记, 与改版前的行为一致。
 */
export const findChestButton = (): ChestTarget | null => {
    for (const icon of document.querySelectorAll(CHEST_ICON)) {
        const button = icon.closest('button');
        if (!button || !canClick(button)) continue;

        const text = (button.textContent || '').trim();
        if (!text.startsWith(CHEST_LABEL)) continue;

        const count = Number.parseInt(text.replace(/\D/g, ''), 10);
        if (Number.isFinite(count) && count <= 0) continue;

        return {
            button,
            count: Number.isFinite(count) ? count : 0,
        };
    }
    return null;
};

/**
 * 主页空状态下的「去市场领包」按钮
 *
 * 卡包轨拆空时才出现, 是「该去市场了」的信号之一。
 */
export const findGoMarketButton = (): HTMLButtonElement | null => {
    for (const button of document.querySelectorAll<HTMLButtonElement>(
        'button',
    )) {
        if (!canClick(button)) continue;
        if ((button.textContent || '').trim() !== GO_MARKET_LABEL) {
            continue;
        }
        return button;
    }
    return null;
};
