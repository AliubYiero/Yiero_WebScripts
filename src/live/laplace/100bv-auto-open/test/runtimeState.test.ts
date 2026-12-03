import { describe, expect, it, vi } from 'vitest';
import { runtimeState } from '../src/store/runtimeState.ts';

describe('runtimeState', () => {
    it('snapshot 返回计数副本, 改副本不影响内部状态', () => {
        const snapshot = runtimeState.snapshot;
        snapshot.packs = 999;

        expect(runtimeState.snapshot.packs).not.toBe(999);
    });

    it('计数只增不减', () => {
        const before = runtimeState.snapshot;

        runtimeState.addPack();
        runtimeState.addClaimed();
        runtimeState.addChest();

        const after = runtimeState.snapshot;
        expect(after.packs).toBe(before.packs + 1);
        expect(after.claimed).toBe(before.claimed + 1);
        expect(after.chests).toBe(before.chests + 1);
    });

    it('计数变更会通知订阅者', () => {
        const listener = vi.fn();
        const unsubscribe = runtimeState.subscribe(listener);

        runtimeState.addPack();
        expect(listener).toHaveBeenCalledTimes(1);

        unsubscribe();
        runtimeState.addPack();
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it('切换领取状态只在真正变化时通知', () => {
        runtimeState.setClaiming(false);
        const listener = vi.fn();
        const unsubscribe = runtimeState.subscribe(listener);

        runtimeState.setClaiming(true);
        expect(listener).toHaveBeenCalledTimes(1);

        runtimeState.setClaiming(true);
        expect(listener).toHaveBeenCalledTimes(1);

        runtimeState.setClaiming(false);
        expect(listener).toHaveBeenCalledTimes(2);

        unsubscribe();
    });

    it('isClaiming 跟随 setClaiming', () => {
        runtimeState.setClaiming(true);
        expect(runtimeState.isClaiming).toBe(true);

        runtimeState.setClaiming(false);
        expect(runtimeState.isClaiming).toBe(false);
    });
});
