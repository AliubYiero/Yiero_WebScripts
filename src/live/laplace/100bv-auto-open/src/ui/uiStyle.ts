import uiStyle from './ui.css?raw';

/** 是否已经注入过样式 */
let injected = false;

/**
 * 注入脚本自身的样式
 *
 * 徽章与领取按钮都用 class 控制样式, 重复调用只会注入一次。
 */
export const injectUiStyle = (): void => {
    if (injected) return;
    injected = true;
    GM_addStyle(uiStyle);
};
