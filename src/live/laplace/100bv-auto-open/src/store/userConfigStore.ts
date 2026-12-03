import { createUserConfigStorage } from '@yiero/gmlib';
import { UserConfig } from '../../banner/UserConfig.ts';

/**
 * 用户配置的值类型
 *
 * 键名与 `banner/UserConfig.ts` 的配置项一一对应, 加 `Store` 后缀。
 */
interface AutoOpenConfigStore {
    /** 主循环间隔 (ms) */
    openIntervalStore: number;
    /** 打开页面后是否自动开始 */
    autoStartStore: boolean;
    /** 是否用完整鼠标事件序列点击 */
    pointerEventsStore: boolean;
    /** 是否显示右下角状态徽章 */
    showBadgeStore: boolean;
    /** 是否输出调试日志 */
    debugStore: boolean;
}

/** 脚本猫用户配置存储 */
export const autoOpenConfig =
    createUserConfigStorage<AutoOpenConfigStore>(UserConfig);
