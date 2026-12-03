import type { ScriptCatUserScript } from '../types/UserScript';

const UserScript: ScriptCatUserScript = [
    ['name', 'LAPLACE 100BV 自动开卡包'],
    [
        'description',
        '自动循环开包; 角标数字变大时去市场领取 (含黄金主播包等特殊按钮); 自动点右上角宝箱; 无任务时驻留主页等角标; 市场页注入「一键领取」。菜单或 Alt+S 暂停',
    ],
    ['version', '0.2.3'],
    ['author', 'Yiero'],
    ['match', 'https://laplace.live/100bv*'],
    ['require', ''],
    ['resource', ''],
    ['icon', ''],
    ['run-at', 'document-idle'],
    ['connect', ''],
    ['tag', ''],
    ['license', 'GPL-3'],
    ['namespace', 'https://github.com/AliubYiero/Yiero_WebScripts'],
    ['noframes'],
];

export { UserScript };
