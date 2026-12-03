import {
    startAnchorHealth,
    stopAnchorHealth,
} from './core/anchorHealth.ts';
import { autoOpener } from './core/autoOpener.ts';
import { registerMenu } from './menu/menuCommand.ts';
import { autoOpenConfig } from './store/userConfigStore.ts';
import {
    startClaimAllButton,
    stopClaimAllButton,
} from './ui/claimAllButton.ts';
import {
    startStatusBadge,
    stopStatusBadge,
} from './ui/statusBadge.ts';
import { logger } from './util/logger.ts';

/** 启动脚本: 注册菜单与界面, 按配置决定是否立刻开跑 */
const main = (): void => {
    registerMenu();
    startStatusBadge();
    startAnchorHealth();
    startClaimAllButton();

    if (autoOpenConfig.autoStartStore.value) {
        autoOpener.start();
    } else {
        logger.info('已就绪, 按 Alt+S 或从菜单启动');
    }

    // 页面卸载时停掉所有定时器
    window.addEventListener('pagehide', () => {
        autoOpener.stop();
        stopAnchorHealth();
        stopStatusBadge();
        stopClaimAllButton();
    });
};

main();
