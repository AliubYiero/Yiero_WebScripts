import { gmMenuCommand, onKeydown } from '@yiero/gmlib';
import { autoOpener } from '../core/autoOpener.ts';

/** 开始 / 暂停菜单项文案 */
const TOGGLE_TITLE = '⏯ 开始 / 暂停自动开包';

/** 一键领取菜单项文案 */
const CLAIM_ALL_TITLE = '🎁 一键领取 (市场页)';

/** 快捷键监听里要放行的输入类元素 */
const INPUT_SELECTOR = 'input, textarea, [contenteditable="true"]';

/**
 * 注册脚本猫菜单与 Alt+S 快捷键
 *
 * 菜单里点「开始 / 暂停」与按快捷键走的是同一个切换逻辑。
 */
export const registerMenu = (): void => {
    gmMenuCommand.batch(() => {
        gmMenuCommand.create(TOGGLE_TITLE, () => {
            autoOpener.toggle();
        });
        gmMenuCommand.create(CLAIM_ALL_TITLE, () => {
            void autoOpener.claimAll();
        });
    });

    onKeydown(
        (event) => {
            // 在输入框里按快捷键时不劫持
            const target =
                event.target instanceof Element ? event.target : null;
            if (target?.closest(INPUT_SELECTOR)) return;

            event.preventDefault();
            autoOpener.toggle();
        },
        { key: 's', alt: true },
    );
};
