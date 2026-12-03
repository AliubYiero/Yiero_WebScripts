import { Logger } from '@yiero/gmlib';
import { autoOpenConfig } from '../store/userConfigStore.ts';

/** 带样式前缀的日志实例 */
export const logger = new Logger('100BV 自动开卡包');

/**
 * 只在用户打开调试开关时输出日志
 */
export const debugLog = (...args: unknown[]): void => {
    if (!autoOpenConfig.debugStore.value) return;
    logger.log(...args);
};
