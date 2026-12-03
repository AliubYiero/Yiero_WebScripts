import { findChest } from '../chest/chest.ts';
import {
    DOCK_LABEL,
    findAvailablePackOption,
    findContinueGameButton,
    findGoMarketButton,
    findKeepCardsButton,
    findNextCardButton,
    findOpenButton,
    findSelectedPackOption,
    isOpeningPack,
    isPackExhausted,
} from '../const/selector.ts';
import {
    CHEST_COOLDOWN,
    CHEST_MAX_TRIES,
    CHEST_MUTE_MS,
    CLAIM_GAP,
    MARKET_EMPTY_GRACE,
    MARKET_JUMP_GAP,
    NAV_COOLDOWN,
    SAFE_COOLDOWN,
} from '../const/timing.ts';
import {
    clickTab,
    isActiveTab,
    isOnHomeTab,
    readBadge,
} from '../dom/dock.ts';
import { hit, hitTarget } from '../dom/hit.ts';
import {
    claimAll,
    findSpecialClaim,
    firstClaimable,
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
 * 驻留循环: 主页开包 → 队列空 → 停在主页等角标 → 角标变大 → 去
 * 市场领 → 回主页开包。空闲时永远驻留主页, 不主动往市场跑。
 */
class AutoOpener {
    private timer: ReturnType<typeof setInterval> | null = null;

    /** 上一次领取的时间 (ms), 负无穷表示还没领过 */
    private lastClaimAt = Number.NEGATIVE_INFINITY;

    /** 市场页连续没有可领取项的起始时间 (ms), null 表示当前有货 */
    private emptySince: number | null = null;

    /** 宝箱连续点击次数 */
    private chestTries = 0;

    /** 上一次看到的宝箱数量 */
    private chestLastCount = -1;

    /** 宝箱静音截止时间 (ms) */
    private chestMutedUntil = 0;

    /**
     * 上一次让循环动身去市场的角标数字
     *
     * 只认「变大」: 站点角标不会立刻清零, 残留的同一个数字不能再把人
     * 推回市场; 归零表示这一批领完了, 之后再变大才算新货。
     */
    private lastBadge = 0;

    /**
     * 上一次因角标跳市场的时刻 (ms), 负无穷表示还没跳过
     *
     * 角标在 3 与 0 之间抖动时, 每次归零再变大都会满足「变大」的条件,
     * 用它给跳转频率兜一个下限。
     */
    private lastBadgeJumpAt = Number.NEGATIVE_INFINITY;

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
        // 等级提升弹窗不关会一直挡着整页, 排在开包之前
        if (hitTarget(findContinueGameButton(), 0)) return true;

        // 开包动画播放期间页面处于「打开中」, 这段时间不要点任何东西
        if (isOpeningPack()) return true;

        // 开包三步: 打开 -> 下一张 -> 收好卡片 (第四步「继续游戏」
        // 已经在最上面处理过, 它必须排在打开之前)
        if (
            hitTarget(findOpenButton(), SAFE_COOLDOWN, () =>
                runtimeState.addPack(),
            )
        ) {
            return true;
        }
        if (hitTarget(findNextCardButton(), 0)) return true;
        if (hitTarget(findKeepCardsButton(), 0)) return true;

        // 当前品种拆完了就换轨上下一个还有货的, 无差别地换
        if (!this.isOnMarket() && this.switchExhaustedPack()) {
            return true;
        }

        // 市场领取: 领到就继续, 领不到说明这一刻没货
        if (this.isOnMarket()) {
            // 人都已经在市场页了, 这个数字就算处理过, 领完回主页
            // 不会再被同一个残留数字推回来; 归零表示这一批领完了。
            const onMarketBadge = readBadge();
            if (onMarketBadge === 0) this.lastBadge = 0;
            else
                this.lastBadge = Math.max(
                    this.lastBadge,
                    onMarketBadge,
                );

            if (runtimeState.isClaiming) return true;

            const button = firstClaimable() ?? findSpecialClaim();
            if (!button) return false;

            if (
                now - this.lastClaimAt >= CLAIM_GAP &&
                hit(button, SAFE_COOLDOWN)
            ) {
                this.lastClaimAt = now;
                runtimeState.addClaimed();
            }
            return true;
        }

        // 角标变大才说明市场上了新货; 同一个数字只去一次,
        // 归零之后再变大才算下一批。MARKET_JUMP_GAP 挡住 3 → 0 → 3
        // 这种抖动, 否则数字来回跳就会把页面反复推去市场。
        const badge = readBadge();
        if (badge === 0) {
            this.lastBadge = 0;
        } else if (
            badge > this.lastBadge &&
            now - this.lastBadgeJumpAt >= MARKET_JUMP_GAP &&
            this.switchTab(DOCK_LABEL.market)
        ) {
            // 真的跳过去了才算处理过, 被导航冷却挡下的话下一帧重试
            this.lastBadge = badge;
            this.lastBadgeJumpAt = now;
            return true;
        }

        // 主页空状态下「去市场领包」同样意味着该去市场了。它和角标
        // 是同一种信号, 所以共用同一个跳转节流, 不各算各的。
        const goMarket = findGoMarketButton();
        if (
            goMarket &&
            now - this.lastBadgeJumpAt >= MARKET_JUMP_GAP &&
            hit(goMarket, NAV_COOLDOWN)
        ) {
            this.lastBadgeJumpAt = now;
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

        return false;
    }

    /**
     * 空闲时决定停在哪一页
     *
     * 主页就是驻留终点: 停在主页就什么都不做, 等角标把循环叫去市场。
     * 只会因为两件事离开当前页 —— 市场没货 (给 `MARKET_EMPTY_GRACE`
     * 留给异步渲染), 或者停在图鉴之类的第三页。
     */
    private handleIdle(now: number): void {
        // 主页空闲: 就地驻留, 不主动去市场
        if (isOnHomeTab()) {
            this.emptySince = null;
            return;
        }

        if (this.isOnMarket()) {
            // 市场没货: 宽限一下再回主页, 避免把「还在渲染」当成空货架
            if (this.emptySince === null) {
                this.emptySince = now;
                return;
            }
            if (now - this.emptySince < MARKET_EMPTY_GRACE) return;

            this.emptySince = null;
            this.switchTab(DOCK_LABEL.home);
            return;
        }

        // 停在图鉴、奖杯之类的标签: 回到驻留的主页
        this.emptySince = null;
        this.switchTab(DOCK_LABEL.home);
    }

    /**
     * 当前品种拆完后换到轨上下一个还有货的品种
     *
     * 只认「选中品种的持有量为 0」这一种情况: 持有量还有剩却点不到
     * 开包按钮, 说明动画在播或页面还没渲染好, 那不该换品种。
     *
     * 换品种的点击与开包冷却无关, 用的是导航冷却, 所以切换本身不会
     * 让下一次开包多等。
     *
     * @returns 本帧是否选中了下一个候选 (冷却挡下的点击也算选中,
     * 交给下一帧重试)
     */
    private switchExhaustedPack(): boolean {
        const selected = findSelectedPackOption();
        if (selected !== null) {
            // 选中的品种还有货: 不换
            if (!isPackExhausted(selected)) return false;

            const next = findAvailablePackOption(new Set([selected]));
            if (next === null) return false;
            return hitTarget(next, NAV_COOLDOWN);
        }

        // 选中态消失有两种可能: 页面刚渲染还没选, 与站点把拆空的货位
        // 连选中态一起摘掉。后者最需要换品种 —— 这时不能停手, 否则轨上
        // 明明还有货, 脚本却在主页永久空转。此时开包按钮已经在上一步
        // 试过且点不到, 所以替站点选一个还有货的货位是安全的。
        const fallback = findAvailablePackOption();
        if (fallback === null) return false;

        return hitTarget(fallback, NAV_COOLDOWN);
    }

    /**
     * 当前是否停在市场页
     *
     * 只看导航标签: 货架空着的时候页面上一个商品卡都没有, 靠元素判断
     * 会把市场页误认成主页; 反过来 SPA 也可能留着上一页的节点, 把主页
     * 误认成市场。读不到激活标签时按「不在市场」处理, 交给驻留逻辑
     * 把游离状态送回主页。
     */
    private isOnMarket(): boolean {
        return isActiveTab(DOCK_LABEL.market);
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
}

/** 全局自动开包实例 */
export const autoOpener = new AutoOpener();
