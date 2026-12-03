/**
 * 开包链路的测试夹具
 *
 * 形状对齐 `robust-selectors/dom-facts.md` 里真实抓下来的片段: 卡包
 * 舞台带 `data-opening`, 开包按钮只靠 `aria-label` 前缀认品种, 卡包
 * 轨的货位带 `data-pack-key` 与 `aria-pressed`。
 */

/** 卡包轨上一个货位 */
export interface PackOptionSpec {
    /** 货位键, 形如 `basic:1` */
    key: string;
    /** 文案里的品种名, 如 `基础包` */
    name?: string;
    /** 每包张数 */
    cards?: number;
    /** 持有量, 0 表示拆完了 */
    stock: number;
    /** 是否选中 */
    selected?: boolean;
}

/**
 * 造一个卡包货位
 *
 * 文案形如 `基础包 · 1 张卡 · ×7`, 持有量在最后一段。
 */
export const packOptionHtml = (spec: PackOptionSpec): string => {
    const name = spec.name ?? '基础包';
    const cards = spec.cards ?? 1;
    const label = `${name} · ${cards} 张卡 · ×${spec.stock}`;
    const pressed = spec.selected ? 'true' : 'false';

    return (
        '<button data-pack-key="' +
        spec.key +
        '" aria-label="' +
        label +
        '" aria-pressed="' +
        pressed +
        '">' +
        name +
        '</button>'
    );
};

/** 卡包舞台 */
export interface StageSpec {
    /** 当前选中的品种名, 拼进开包按钮的 aria-label */
    name?: string;
    /** 是否正在播开包动画 */
    opening?: boolean;
    /** 是否有可点的开包按钮 */
    openable?: boolean;
}

/**
 * 造主页舞台
 *
 * `data-opening` 挂在容器上, 开包按钮在动画期间 disabled。
 */
export const stageHtml = (spec: StageSpec = {}): string => {
    const name = spec.name ?? '基础包';
    const opening = spec.opening === true;
    const button =
        spec.openable === false
            ? ''
            : '<button aria-label="打开' +
              name +
              '"' +
              (opening ? ' disabled="" aria-busy="true"' : '') +
              '>打开' +
              name +
              '</button>';

    return (
        '<div data-opening="' +
        (opening ? 'true' : 'false') +
        '" data-color="basic">' +
        button +
        '</div>'
    );
};

/**
 * 多张卡包的翻页条
 *
 * 最后一张时「下一张」整个消失, 只留「收好卡片」。
 */
export const pagerHtml = (spec: {
    /** 当前第几张 (从 1 起) */
    index: number;
    /** 总共几张 */
    total: number;
    /** 翻页瞬间按钮短暂 disabled */
    paging?: boolean;
}): string => {
    const progress = `<p>${spec.index} / ${spec.total}</p>`;
    const next =
        spec.index >= spec.total
            ? ''
            : '<button' +
              (spec.paging ? ' disabled=""' : '') +
              '>下一张</button>';

    return (
        '<div>' +
        '<button>查看卡片</button>' +
        progress +
        next +
        '<button>收好卡片</button>' +
        '</div>'
    );
};

/** 等级提升弹窗的选项 */
export interface LevelUpDialogSpec {
    /** 关闭按钮是否禁用 (弹窗正在收尾时会出现) */
    disabled?: boolean;
}

/** 等级提升弹窗 */
export const levelUpDialogHtml = (
    spec: LevelUpDialogSpec = {},
): string =>
    '<div role="dialog" data-slot="dialog-content">' +
    '<h2>等级提升</h2>' +
    '<p>等级 2 / 10</p>' +
    '<p>宝箱奖励 +1</p>' +
    '<p>基础抽卡概率 12%</p>' +
    (spec.disabled
        ? '<button disabled="">继续游戏</button>'
        : '<button>继续游戏</button>') +
    '</div>';

/** 主页的卡包轨 */
export const packRailHtml = (options: string): string =>
    '<section><h2>我的卡包</h2><div>' + options + '</div></section>';
