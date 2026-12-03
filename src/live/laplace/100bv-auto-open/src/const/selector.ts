/**
 * 页面选择器集中管理
 *
 * 站点改版时只需要改这里, 其它模块不直接写选择器字符串。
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

/** 导航标签的文案 */
export const DOCK_LABEL = {
    home: '主页',
    market: '市场',
} as const;

/** 记录当前页导航标签的状态属性 */
export const ARIA_CURRENT_SELECTOR = '[aria-current="page"]';
