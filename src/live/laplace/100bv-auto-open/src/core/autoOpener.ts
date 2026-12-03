import { findChest } from '../chest/chest.ts';
import { DOCK_LABEL, SEL } from '../const/selector.ts';
import {
    CHEST_COOLDOWN,
    CHEST_MAX_TRIES,
    CHEST_MUTE_MS,
    CLAIM_GAP,
    HOME_IDLE_GRACE,
    MARKET_EMPTY_GRACE,
    SAFE_COOLDOWN,
} from '../const/timing.ts';
import {
    clickTab,
    isActiveTab,
    isOnHomeTab,
    readBadge,
} from '../dom/dock.ts';
import { clickFirst, hit } from '../dom/hit.ts';
import {
    claimAll,
    findSpecialClaim,
    firstClaimable,
    setClaimWorkListener,
} from '../market/claim.ts';
import { runtimeState } from '../store/runtimeState.ts';
import { autoOpenConfig } from '../store/userConfigStore.ts';
import { logger } from '../util/logger.ts';

/**
 * 自动开卡包的主循环
 *
 * 每 `interval` 毫秒跑一次 `tick()`。一轮先交给 `doWork` 干活, 没有活
 * 可干时再交给 `handleIdle` 决定停在哪一页, 两件事分开之后页面的去留
 * 才不会被「这一帧没点到东西」误判。
 *
 * 驻留循环: 主页开包 → 队列空 → 去市场驻留 → 货架刷新 → 领取
 * → 回主页开包, 中间没有多余切页。
 */
class AutoOpener {
    private timer: ReturnType<typeof setInterval> | null = null;

    /** 上一次领取的时间 (ms), 负无穷表示还没领过 */
    private lastClaimAt = Number.NEGATIVE_INFINITY;

    /** 市场页连续没有可领取项的起始时间 (ms), null 表示当前有货 */
    private emptySince: number | null = null;

    /** 主页连续没有任务的起始时间 (ms), null 表示当前有任务 */
    private homeIdleSince: number | null = null;

    /**
     * 主页是否可能有待开卡包
     *
     * 领取 / 开包 / 点宝箱之后置真, 主页确认空闲后置假。市场空着的
     * 时候只有它为真才回主页, 否则原地驻留等货架刷新。
     */
    private homeWorkPending = false;

    /** 宝箱连续点击次数 */
    private chestTries = 0;

    /** 上一次看到的宝箱数量 */
    private chestLastCount = -1;

    /** 宝箱静音截止时间 (ms) */
    private chestMutedUntil = 0;

    /**
     * 上一次为了哪个角标数字去过市场, -1 表示没有
     *
     * 站点领完之后角标不一定会立刻清零, 不记住这个数字的话, 从市场
     * 回到主页会立刻被同一个数字再推回去, 主页与市场来回闪。
     */
    private handledBadge = -1;

    constructor() {
        setClaimWorkListener(() => this.markHomeWork());
    }

    /** 主循环是否在跑 */
    get running(): boolean {
        return this.timer !== null;
    }

    /** 启动主循环 */
    start(): void {
        if (this.timer !== null) return;

        const interval = Math.max(
            1,
            autoOpenConfig.openIntervalStore.value,
        );
        this.timer = setInterval(() => this.tick(), interval);
        runtimeState.notify();
        logger.info('已开始自动开包');
    }

    /** 暂停主循环 */
    stop(): void {
        if (this.timer === null) return;

        clearInterval(this.timer);
        this.timer = null;
        runtimeState.notify();
        logger.info('已暂停自动开包');
    }

    /** 在开始与暂停之间切换 */
    toggle(): void {
        if (this.running) this.stop();
        else this.start();
    }

    /** 一整轮轮询 */
    tick(): void {
        try {
            const now = performance.now();
            if (this.doWork(now)) {
                this.homeIdleSince = null;
                this.emptySince = null;
                return;
            }
            this.handleIdle(now);
        } catch (error) {
            logger.error('主循环出错:', error);
        }
    }

    /** 手动一键领取市场页 */
    claimAll(): Promise<void> {
        return claimAll();
    }

    /**
     * 有活就干一件
     *
     * @returns 本帧是否有任务, false 表示完全空闲, 交给驻留逻辑
     */
    private doWork(now: number): boolean {
        // 弹窗与翻卡优先级最高
        if (clickFirst(SEL.go, SAFE_COOLDOWN)) return true;
        if (clickFirst(SEL.advance, 0)) return true;

        // 市场领取: 领到就继续, 领不到说明这一刻没货
        if (this.isOnMarket()) {
            if (runtimeState.isClaiming) return true;

            const button = firstClaimable() ?? findSpecialClaim();
            if (!button) return false;

            if (
                now - this.lastClaimAt >= CLAIM_GAP &&
                hit(button, SAFE_COOLDOWN)
            ) {
                this.lastClaimAt = now;
                // 这个角标数字此刻已处理过, 领完回主页时不再据它跳回来
                this.handledBadge = readBadge();
                runtimeState.addClaimed();
                this.markHomeWork();
            }
            return true;
        }

        // 角标有数字说明市场有新东西; 驻留市场时不走这一步,
        // 同一个数字也只去一次, 否则残留角标会把人反复推去市场。
        const badge = readBadge();
        if (badge === 0) {
            this.handledBadge = -1;
        } else if (
            badge !== this.handledBadge &&
            this.switchTab(DOCK_LABEL.market)
        ) {
            // 真的跳过去了才算处理过, 被导航冷却挡下的话下一帧重试
            this.handledBadge = badge;
            return true;
        }

        const chest = findChest();
        if (chest && now >= this.chestMutedUntil) {
            if (chest.count !== this.chestLastCount) {
                this.chestLastCount = chest.count;
                this.chestTries = 0;
            }
            if (hit(chest.button, CHEST_COOLDOWN)) {
                runtimeState.addChest();
                // 宝箱会开出卡包, 主页队列多了一份活
                this.markHomeWork();
                this.chestTries++;
                if (this.chestTries >= CHEST_MAX_TRIES) {
                    this.chestMutedUntil = now + CHEST_MUTE_MS;
                    this.chestTries = 0;
                    logger.warn(
                        '宝箱连点无效, 静音 30 秒 (可尝试打开「指针事件点击」)',
                    );
                }
            }
            return true;
        }

        if (
            clickFirst(SEL.pack, SAFE_COOLDOWN, () =>
                runtimeState.addPack(),
            )
        ) {
            return true;
        }

        return false;
    }

    /**
     * 空闲时决定停在哪一页
     *
     * 两边都不给「这一帧没任务」立刻切走的机会: 回主页前等
     * `MARKET_EMPTY_GRACE`, 离开主页前等 `HOME_IDLE_GRACE`。
     */
    private handleIdle(now: number): void {
        if (this.isOnMarket()) {
            this.homeIdleSince = null;

            // 主页没有待办: 原地驻留, 等货架刷新
            if (!this.homeWorkPending) {
                this.emptySince = null;
                return;
            }

            // 刚领完包: 宽限一下再回主页开
            if (this.emptySince === null) {
                this.emptySince = now;
                return;
            }
            if (now - this.emptySince < MARKET_EMPTY_GRACE) return;

            this.emptySince = null;
            this.switchTab(DOCK_LABEL.home);
            return;
        }

        this.emptySince = null;

        if (this.homeIdleSince === null) {
            this.homeIdleSince = now;
            return;
        }
        if (now - this.homeIdleSince < HOME_IDLE_GRACE) return;

        this.homeIdleSince = null;

        if (isOnHomeTab()) {
            // 主页确认没有活可干, 去市场驻留等刷新
            this.homeWorkPending = false;
            this.switchTab(DOCK_LABEL.market);
            return;
        }

        // 停在图鉴、奖杯之类的标签: 回到有活的那一页
        this.switchTab(
            this.homeWorkPending
                ? DOCK_LABEL.home
                : DOCK_LABEL.market,
        );
    }

    /**
     * 当前是否停在市场页
     *
     * 货架空着的时候页面上一个 `article` 都没有, 只靠元素判断会把
     * 市场页误认成主页, 所以再看一眼导航标签。
     */
    private isOnMarket(): boolean {
        return (
            document.querySelector(SEL.offer) !== null ||
            isActiveTab(DOCK_LABEL.market)
        );
    }

    /**
     * 切换导航标签, 已经在该页时不点
     *
     * 点击本身有 `NAV_COOLDOWN` 冷却, 这里再挡一次是为了不把冷却时间
     * 浪费在同一页上。
     *
     * @param label 标签文案
     * @returns 本次是否真的发出了点击
     */
    private switchTab(label: string): boolean {
        if (isActiveTab(label)) return false;
        return clickTab(label);
    }

    /** 标记主页可能来了新卡包 */
    private markHomeWork(): void {
        this.homeWorkPending = true;
    }
}

/** 全局自动开包实例 */
export const autoOpener = new AutoOpener();
