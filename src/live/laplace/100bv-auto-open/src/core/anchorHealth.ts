import {
    DOCK_LABEL,
    findActiveTab,
    findDock,
    findMarketSection,
} from '../const/selector.ts';
import {
    ANCHOR_HEALTH_INTERVAL,
    ANCHOR_HEALTH_MAX_MISSES,
} from '../const/timing.ts';
import { logger } from '../util/logger.ts';

/**
 * 锚点健康检查
 *
 * 站点一旦改版, 选择器会静默失效: 徽章还亮着, 脚本却一个动作都
 * 不做。这里按「当前激活标签」核对它真正依赖的锚点, 连续多次没
 * 命中就把锚点标成不健康, 让徽章自己去说话。
 *
 * 只有必存锚点参与判定。可选锚点 (卡包轨、开包舞台、商品卡、特殊
 * 领取) 在正常业务状态下本来就可能不存在, 拿它们报警只会制造噪音。
 *
 * 检查跑在自己的定时器里, 不进主循环 tick: 开包节奏是毫秒级的,
 * 别让一次 DOM 扫查去挤占那点时间片。
 */

/** 必存锚点的标识 */
export type AnchorId = 'dock' | 'marketSection';

/** 一个必存锚点的定位方式 */
export interface AnchorDefinition {
    /** 锚点标识 */
    id: AnchorId;
    /** 日志与徽章上显示的锚点名 */
    label: string;
    /** 定位函数, 找不到时返回 null */
    find: () => HTMLElement | null;
}

/** 全部必存锚点, 按需从里面挑 */
const ANCHORS: Record<AnchorId, AnchorDefinition> = {
    dock: {
        id: 'dock',
        label: '导航栏',
        find: () => findDock(),
    },
    marketSection: {
        id: 'marketSection',
        label: '市场 section',
        find: () => findMarketSection(),
    },
};

/** 单个锚点的连续未命中状态 */
interface AnchorState {
    /** 连续未命中的次数, 命中一次就归零 */
    misses: number;
    /** 是否已经判定为不健康 */
    unhealthy: boolean;
}

/** 锚点标识 → 状态 */
const states = new Map<AnchorId, AnchorState>();

/** 健康检查定时器 */
let timer: ReturnType<typeof setInterval> | null = null;

/** 当前激活的导航标签是否是市场 */
const isMarketActive = (): boolean => {
    const active = findActiveTab();
    if (active === null) return false;
    return (active.textContent ?? '').includes(DOCK_LABEL.market);
};

/**
 * 当前激活标签下必须存在的锚点
 *
 * 主页、图鉴、奖杯都只要求导航栏; 市场页额外要求货架 section,
 * 这样「市场卡选择器坏了」能单独报出来。
 */
export const requiredAnchors = (): AnchorDefinition[] => {
    const ids: AnchorId[] = ['dock'];
    if (isMarketActive()) ids.push('marketSection');
    return ids.map((id) => ANCHORS[id]);
};

/** 连续未命中折算出的持续时长 (秒) */
const missingSeconds = (misses: number): number =>
    Math.round((misses * ANCHOR_HEALTH_INTERVAL) / 1000);

/**
 * 扫描一次所有必存锚点
 *
 * 各锚点独立计数与判定, 一个失效不会掩盖另一个; 不再属于当前标签
 * 必存集合的锚点直接丢掉状态, 避免把别的页面的旧结果带过来。
 */
export const scanAnchors = (): void => {
    const required = requiredAnchors();
    const requiredIds = new Set(required.map((anchor) => anchor.id));

    for (const [id, state] of states) {
        if (requiredIds.has(id)) continue;
        if (state.unhealthy) {
            logger.info(`锚点恢复: ${ANCHORS[id].label}`);
        }
        states.delete(id);
    }

    for (const anchor of required) {
        const present = anchor.find() !== null;
        let state = states.get(anchor.id);
        if (state === undefined) {
            state = { misses: 0, unhealthy: false };
            states.set(anchor.id, state);
        }

        if (present) {
            if (state.unhealthy) {
                logger.info(`锚点恢复: ${anchor.label}`);
            }
            state.misses = 0;
            state.unhealthy = false;
            continue;
        }

        state.misses++;
        if (state.unhealthy) continue;
        if (state.misses < ANCHOR_HEALTH_MAX_MISSES) continue;

        state.unhealthy = true;
        logger.warn(
            `锚点失效: ${anchor.label} 连续 ${state.misses} 次` +
                ` (约 ${missingSeconds(state.misses)} 秒) 没找到`,
        );
    }
};

/** 一条失效记录 */
export interface AnchorFailure {
    /** 锚点标识 */
    id: AnchorId;
    /** 锚点名称 */
    label: string;
    /** 已连续未命中的次数 */
    misses: number;
}

/** 当前不健康的锚点, 供徽章渲染 */
export const readAnchorFailures = (): AnchorFailure[] => {
    const failures: AnchorFailure[] = [];
    for (const [id, state] of states) {
        if (!state.unhealthy) continue;
        failures.push({
            id,
            label: ANCHORS[id].label,
            misses: state.misses,
        });
    }
    return failures;
};

/** 启动健康检查 */
export const startAnchorHealth = (): void => {
    if (timer !== null) return;
    scanAnchors();
    timer = setInterval(scanAnchors, ANCHOR_HEALTH_INTERVAL);
};

/** 停止健康检查并清空判定结果 */
export const stopAnchorHealth = (): void => {
    if (timer !== null) {
        clearInterval(timer);
        timer = null;
    }
    states.clear();
};
