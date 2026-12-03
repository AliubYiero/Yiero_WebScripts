/**
 * 与站点时序强相关的常量
 *
 * 这些值不是用户可调项, 改动前先确认站点行为没变。
 */

/** 同一个按钮两次点击之间的安全冷却 (ms) */
export const SAFE_COOLDOWN = 500;

/** 市场页两次领取之间的间隔 (ms) */
export const CLAIM_GAP = 200;

/** 切换导航标签后的冷却 (ms), 避免来回跳页 */
export const NAV_COOLDOWN = 1500;

/**
 * 市场页没货后停留多久再回主页 (ms)
 *
 * 宽限是给货架的异步渲染留时间, 去掉它就会把「还在渲染」误判成
 * 「没有可领的」, 每次进市场都白跑一趟。
 */
export const MARKET_EMPTY_GRACE = 1000;

/**
 * 两次「因角标去市场」之间的最小间隔 (ms)
 *
 * 站点角标会抖动 (3 → 0 → 3), 只认「数字变大」仍然会被这种抖动反复
 * 点火。给它一个下限, 就算数字来回跳也最多半分钟去一次市场。
 */
export const MARKET_JUMP_GAP = 30_000;

/** 宝箱按钮两次点击之间的冷却 (ms) */
export const CHEST_COOLDOWN = 1000;

/** 宝箱连续点击多少次没有变化后静音 */
export const CHEST_MAX_TRIES = 6;

/** 宝箱静音时长 (ms) */
export const CHEST_MUTE_MS = 30_000;

/** 状态 UI 的刷新间隔 (ms) */
export const UI_INTERVAL = 500;

/** 一键领取最多连续处理多少个按钮 */
export const CLAIM_ALL_MAX_ROUNDS = 100;

/**
 * 锚点健康检查的扫描间隔 (ms)
 *
 * 开包节奏是毫秒级的, 健康检查没必要跟得那么紧; 5 秒一次足够在
 * 改版后十几秒内报警, 又不占主循环的时间片。
 */
export const ANCHOR_HEALTH_INTERVAL = 5000;

/**
 * 必存锚点连续未命中多少次判定为不健康
 *
 * 3 次 × 5 秒 = 15 秒。站点首屏渲染不到 1 秒, 留足余量避免把异步
 * 渲染误判成失效。
 */
export const ANCHOR_HEALTH_MAX_MISSES = 3;
