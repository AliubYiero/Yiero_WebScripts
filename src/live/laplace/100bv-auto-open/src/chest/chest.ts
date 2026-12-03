import {
    type ChestTarget,
    findChestButton,
} from '../const/selector.ts';

export type { ChestTarget } from '../const/selector.ts';

/**
 * 找右上角的「宝箱 N」按钮
 *
 * 判据沿用改版前那一套 —— 文案必须以「宝箱」开头、数量大于 0、
 * 按钮可点; 换的只是"从哪儿找", 它在新版页面上本来就对得上。
 *
 * @returns 找不到可点击的宝箱按钮时返回 null
 */
export const findChest = (): ChestTarget | null => findChestButton();
