import { SEL } from '../const/selector.ts';
import {
    CLAIM_ALL_MAX_ROUNDS,
    CLAIM_GAP,
    SAFE_COOLDOWN,
} from '../const/timing.ts';
import { canClick } from '../dom/click.ts';
import { hit } from '../dom/hit.ts';
import { runtimeState } from '../store/runtimeState.ts';

/**
 * 找市场页里第一个可领取的商品按钮
 *
 * @param exclude 已经处理过的按钮, 会被跳过
 */
export const firstClaimable = (
    exclude?: Set<Element>,
): HTMLButtonElement | null => {
    const buttons = document.querySelectorAll<HTMLButtonElement>(
        SEL.claimable,
    );
    for (const button of buttons) {
        if (exclude?.has(button)) continue;
        if (canClick(button)) return button;
    }
    return null;
};

/**
 * 找市场里的特殊领取按钮
 *
 * 这类按钮不在商品卡片里, 而是带礼物图标, 例如「领取五个基础包」
 * 「黄金真实主播包」。带锁图标且被禁用的「等级 X 解锁」不会被选中。
 *
 * @param exclude 已经处理过的按钮, 会被跳过
 */
export const findSpecialClaim = (
    exclude?: Set<Element>,
): HTMLButtonElement | null => {
    const buttons = document.querySelectorAll<HTMLButtonElement>(
        SEL.enabledButton,
    );
    for (const button of buttons) {
        if (exclude?.has(button)) continue;
        if (button.closest(SEL.offer)) continue;
        if (!button.querySelector(SEL.giftIcon)) continue;
        if (!canClick(button)) continue;
        return button;
    }
    return null;
};

/**
 * 统计当前还能领取的按钮数量
 *
 * 商品卡片与特殊按钮合并计数, 供「一键领取」按钮上的数字使用。
 */
export const countClaimable = (): number => {
    let count = document.querySelectorAll(SEL.claimable).length;

    const buttons = document.querySelectorAll<HTMLButtonElement>(
        SEL.enabledButton,
    );
    for (const button of buttons) {
        if (button.closest(SEL.offer)) continue;
        if (button.querySelector(SEL.giftIcon)) count++;
    }

    return count;
};

/** 领取之间的等待 */
const wait = (ms: number): Promise<void> =>
    new Promise((resolve) => {
        setTimeout(resolve, ms);
    });

/**
 * 一次性领完市场页上所有可领取项
 *
 * 覆盖商品卡片和特殊领取按钮, 正在领取时重复调用会直接返回。
 */
export const claimAll = async (): Promise<void> => {
    if (runtimeState.isClaiming) return;
    runtimeState.setClaiming(true);

    const done = new Set<Element>();
    try {
        for (let round = 0; round < CLAIM_ALL_MAX_ROUNDS; round++) {
            const button =
                firstClaimable(done) ?? findSpecialClaim(done);
            if (!button) break;

            done.add(button);
            if (hit(button, SAFE_COOLDOWN)) {
                runtimeState.addClaimed();
            }
            await wait(CLAIM_GAP);
        }
    } finally {
        runtimeState.setClaiming(false);
    }
};
