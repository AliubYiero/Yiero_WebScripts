import type { ScriptCatUserConfig } from '../types/UserConfig';

export const UserConfig: ScriptCatUserConfig = {
    自动开包: {
        openInterval: {
            title: '主循环间隔',
            description:
                '多少毫秒检查一次页面并尝试点开卡包按钮, 越小越快也越费性能。默认 16',
            type: 'number',
            default: 16,
            min: 4,
            max: 1000,
            unit: 'ms',
        },
        autoStart: {
            title: '打开页面后自动开始',
            description: '关闭后需要自己从菜单或按 Alt+S 启动',
            type: 'checkbox',
            default: true,
        },
        pointerEvents: {
            title: '使用指针事件点击',
            description:
                '页面只监听底层指针事件时打开。宝箱一直点不动可以试试这个',
            type: 'checkbox',
            default: false,
        },
    },
    界面显示: {
        showBadge: {
            title: '显示右下角状态徽章',
            description:
                '徽章上显示暂停状态与已开 / 已领 / 已点宝箱数量',
            type: 'checkbox',
            default: true,
        },
        debug: {
            title: '输出调试日志',
            description:
                '在控制台打印每次点击的目标元素, 排查问题时打开',
            type: 'checkbox',
            default: false,
        },
    },
};
