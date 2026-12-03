/**
 * 新版页面 DOM 的测试夹具
 *
 * 形状对齐 `robust-selectors/dom-facts.md` 里真实抓下来的片段:
 * 原子类 class 用占位名 (站点每次构建都会变), 语义属性与文案照抄。
 * 市场 section 的判据只认「含商品卡」, 所以 h2 文案在这里是有意可换的。
 */

/** 商品卡里的勾选图标 (已领取状态) */
const CHECK_SVG =
    '<svg class="tabler-icon tabler-icon-check" viewBox="0 0 24 24"></svg>';

/** 市场里的礼物图标: 特殊领取按钮与「兑换礼物码」共用 */
export const GIFT_SVG =
    '<svg class="tabler-icon tabler-icon-gift" viewBox="0 0 24 24"></svg>';

/** 未解锁状态下的锁图标 */
export const LOCK_SVG =
    '<svg class="tabler-icon tabler-icon-lock" viewBox="0 0 24 24"></svg>';

/** 老版宝箱图标 (tabler 图标集) */
export const BOX_SVG =
    '<svg class="tabler-icon tabler-icon-box" viewBox="0 0 24 24"></svg>';

/**
 * 现版宝箱图标
 *
 * 站点不再用 tabler 图标集, 宝箱换成内联的金色 svg, class 只剩原子类。
 * 定位函数不该认这种 class, 夹具里照抄它的形状用来守住这条边界。
 */
export const GOLD_CHEST_SVG =
    '<svg class="size-5 overflow-visible group-disabled/chest:grayscale" ' +
    'viewBox="0 0 24 24"></svg>';

/** 一张商品卡 */
export interface OfferSpec {
    /** 是否已经领过 */
    taken: boolean;
    /** 卡片标题, 只有文案不同, 不影响定位 */
    title?: string;
}

/**
 * 造一张商品卡
 *
 * 已领取的卡片仍留在 DOM 里 (站点不清除), 按钮文案变「已领取」且
 * disabled —— 这正是「全领完」时 section 依然存在的原因。
 */
export const offerCardHtml = (spec: OfferSpec): string => {
    const title = spec.title ?? '2021–22 年出道包';
    const button = spec.taken
        ? `<button data-slot="button" class="h-8" disabled="">${CHECK_SVG}已领取</button>`
        : '<button data-slot="button" class="h-8">领取</button>';

    return (
        '<article class="rounded-xl border p-3" data-shelf="normal" ' +
        `data-taken="${spec.taken}">` +
        '<div class="aspect-[3/4]">' +
        '<canvas width="180" height="246" class="w-full"></canvas>' +
        '</div>' +
        `<h3 class="text-sm">${title}</h3>` +
        '<p class="text-xs">3 张卡</p>' +
        button +
        '</article>'
    );
};

/**
 * 市场 section
 *
 * `h2` 与 header 文案在有货 / 空货时会变, 定位函数不读它们。
 */
export const marketSectionHtml = (
    inner: string,
    heading = '市场',
): string =>
    '<section class="flex flex-col gap-3 py-4">' +
    '<header class="flex items-center justify-between">' +
    `<h2 class="text-base font-semibold">${heading}</h2>` +
    '<span class="text-xs">市场货架更新倒计时 01:03</span>' +
    '</header>' +
    '<div class="grid grid-cols-2 gap-2">' +
    inner +
    '</div>' +
    '</section>';

/** 可点的特殊领取按钮 (带礼物图标, 在市场 section 内, 不在商品卡里) */
export const specialClaimHtml = (label = '领取五个基础包'): string =>
    `<button data-slot="button" class="h-8">${GIFT_SVG}${label}</button>`;

/** 倒计时中的特殊领取按钮: 文案会变, 且 disabled */
export const countdownClaimHtml = (
    label = '02:58 后可再领',
): string =>
    `<button data-slot="button" class="h-8" disabled="">${GIFT_SVG}${label}</button>`;

/** 等级未解锁的特殊领取按钮: 带锁图标且 disabled */
export const lockedClaimHtml = (
    label = '等级 10 解锁黄金真实主播包',
): string =>
    `<button data-slot="button" class="h-8" disabled="">${LOCK_SVG}${GIFT_SVG}${label}</button>`;

/**
 * 主页「我的卡包」section 里的「兑换礼物码」按钮
 *
 * 它也带礼物图标、也可点, 却是另一个功能。市场领取必须把它排除掉,
 * 否则脚本会替用户打开兑换弹窗。
 */
export const homeGiftSectionHtml = (): string =>
    '<section class="flex flex-col gap-3 py-4">' +
    '<header class="flex items-center justify-between">' +
    '<h2 class="text-base font-semibold">我的卡包</h2>' +
    '<span class="text-xs">我的卡包已拆 3 包</span>' +
    '</header>' +
    '<div class="flex gap-2">' +
    `<button data-slot="button" class="h-8">${GIFT_SVG}兑换礼物码</button>` +
    '</div>' +
    '</section>';

/** 宝箱按钮 */
export const chestButtonHtml = (
    label = '宝箱 17',
    disabled = false,
    icon = GOLD_CHEST_SVG,
): string =>
    '<button data-slot="button" class="group/chest h-9" ' +
    `${disabled ? 'disabled=""' : ''}>` +
    icon +
    label +
    '</button>';

/** 主页空状态下的「去市场领包」按钮 (没有 aria-label) */
export const goMarketButtonHtml = (
    label = '去市场领包',
    disabled = false,
): string =>
    '<button data-slot="button" class="h-9" ' +
    `${disabled ? 'disabled=""' : ''}>` +
    label +
    '</button>';

/** 把一段 HTML 挂到页面上, 返回它挂成的根元素 */
export const mountHtml = (html: string): HTMLElement => {
    const host = document.createElement('main');
    host.innerHTML = html;
    document.body.appendChild(host);
    return host;
};

/**
 * 挂一个市场页面, 返回市场 section
 *
 * 站点不会从 DOM 里摘掉已领取的卡片, 所以真实货架永远至少留着一张
 * `data-taken="true"` 的 article。市场 section 的判据正是「含商品卡」,
 * 这里按同样的形状补一张, 否则「货架全空」会被夹具模拟成「没有市场」。
 *
 * @param inner 货架内容
 * @param heading `h2` 文案, 定位函数不读它
 */
export const mountMarket = (
    inner: string,
    heading = '市场',
): HTMLElement => {
    const anchored = inner.includes('data-taken=')
        ? inner
        : inner + offerCardHtml({ taken: true });

    const host = mountHtml(marketSectionHtml(anchored, heading));
    const section = host.querySelector('section');
    if (!section) throw new Error('市场 section 未挂载');
    return section;
};
