/**
 * 运行期计数与领取状态
 *
 * 主循环、一键领取、状态 UI 三方共享, 任何变更都会通知订阅者。
 */
export interface OpenStats {
    /** 已开卡包数 */
    packs: number;
    /** 已领取数 */
    claimed: number;
    /** 已点宝箱数 */
    chests: number;
}

class RuntimeState {
    private stats: OpenStats = {
        packs: 0,
        claimed: 0,
        chests: 0,
    };

    private claiming = false;

    private readonly listeners = new Set<() => void>();

    /** 当前计数快照 */
    get snapshot(): OpenStats {
        return { ...this.stats };
    }

    /** 是否正在批量领取 */
    get isClaiming(): boolean {
        return this.claiming;
    }

    /** 开卡包计数 +1 */
    addPack(): void {
        this.stats.packs++;
        this.notify();
    }

    /** 领取计数 +1 */
    addClaimed(): void {
        this.stats.claimed++;
        this.notify();
    }

    /** 宝箱计数 +1 */
    addChest(): void {
        this.stats.chests++;
        this.notify();
    }

    /**
     * 切换批量领取状态
     *
     * @param value 是否正在领取
     */
    setClaiming(value: boolean): void {
        if (this.claiming === value) return;
        this.claiming = value;
        this.notify();
    }

    /**
     * 订阅状态变更
     *
     * @param listener 变更回调
     * @returns 取消订阅函数
     */
    subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

    /** 通知所有订阅者 */
    notify(): void {
        for (const listener of this.listeners) {
            listener();
        }
    }
}

/** 全局运行期状态 */
export const runtimeState = new RuntimeState();
