// ==UserScript==
// @name           LAPLACE 100BV 自动开卡包
// @description    自动循环开包; 角标有数字时去市场领取 (含黄金主播包等特殊按钮); 自动点右上角宝箱; 无任务时驻留市场等刷新; 市场页注入「一键领取」。菜单或 Alt+S 暂停
// @version        0.1.1
// @author         Yiero
// @match          https://laplace.live/100bv*
// @run-at         document-idle
// @license        GPL-3
// @namespace      https://github.com/AliubYiero/Yiero_WebScripts
// @noframes
// @grant          GM_getValue
// @grant          GM_setValue
// @grant          GM_deleteValue
// @grant          GM_addValueChangeListener
// @grant          GM_removeValueChangeListener
// @grant          GM_registerMenuCommand
// @grant          GM_unregisterMenuCommand
// @grant          GM_addStyle
// ==/UserScript==
/* ==UserConfig==
自动开包:
    openInterval:
        title: 主循环间隔
        description: '多少毫秒检查一次页面并尝试点开卡包按钮, 越小越快也越费性能。默认 16'
        type: number
        default: 16
        min: 4
        max: 1000
        unit: ms
    autoStart:
        title: 打开页面后自动开始
        description: '关闭后需要自己从菜单或按 Alt+S 启动'
        type: checkbox
        default: true
    pointerEvents:
        title: 使用指针事件点击
        description: 页面只监听底层指针事件时打开。宝箱一直点不动可以试试这个
        type: checkbox
        default: false
界面显示:
    showBadge:
        title: 显示右下角状态徽章
        description: '徽章上显示暂停状态与已开 / 已领 / 已点宝箱数量'
        type: checkbox
        default: true
    debug:
        title: 输出调试日志
        description: '在控制台打印每次点击的目标元素, 排查问题时打开'
        type: checkbox
        default: false
==/UserConfig== */
(function() {
  "use strict";
  const SEL = {
    /** 「立即开包」按钮 */
    go: "button.m_I2fG_go",
    /** 「推进 / 继续」按钮 */
    advance: "button.Tnmroa_advanceAction",
    /** 卡包按钮 */
    pack: "button.YcQuNW_packet",
    /** 底部导航栏的标签按钮 */
    dockTab: "nav.Tnmroa_dock button.Tnmroa_dockTab",
    /** 导航栏上的未读角标 */
    dockBadge: ".Tnmroa_dockBadge",
    /** 市场里的单个商品卡片 */
    offer: "article.Tnmroa_offer",
    /** 市场里可领取的商品按钮 */
    claimable: 'article.Tnmroa_offer[data-taken="false"] button:not(:disabled)',
    /** 未被禁用的按钮 */
    enabledButton: "button:not(:disabled)",
    /** 宝箱图标 */
    chestIcon: "svg.tabler-icon-box",
    /** 礼物图标: 用于识别特殊领取按钮 (含黄金主播包) */
    giftIcon: "svg.tabler-icon-gift"
  };
  const DOCK_LABEL = {
    home: "\u4E3B\u9875",
    market: "\u5E02\u573A"
  };
  const ARIA_CURRENT_SELECTOR = '[aria-current="page"]';
  class GmStorage {
    key;
    defaultValue;
    listenerId = null;
    constructor(key, defaultValue) {
      this.key = key;
      this.defaultValue = defaultValue;
    }
    get value() {
      return this.get();
    }
    get() {
      return GM_getValue(this.key, this.defaultValue);
    }
    set(value) {
      GM_setValue(this.key, value);
    }
    remove() {
      GM_deleteValue(this.key);
    }
    updateListener(callback) {
      this.removeListener();
      this.listenerId = GM_addValueChangeListener(this.key, (key, oldValue, newValue, remote) => {
        callback({
          key,
          oldValue,
          newValue,
          remote
        });
      });
    }
    removeListener() {
      if (null !== this.listenerId) {
        GM_removeValueChangeListener(this.listenerId);
        this.listenerId = null;
      }
    }
  }
  function inferDefaultValue(item) {
    if (void 0 !== item.default) return item.default;
    switch (item.type) {
      case "number":
        return 0;
      case "checkbox":
        return false;
      case "text":
      case "textarea":
        return "";
      case "mult-select":
        return [];
      case "select":
        throw new Error(`\u914D\u7F6E\u9879 "${item.title}" \u7C7B\u578B\u4E3A select\uFF0C\u5FC5\u987B\u63D0\u4F9B\u9ED8\u8BA4\u503C`);
      default:
        throw new Error(`\u914D\u7F6E\u9879 "${item.title}" \u7C7B\u578B\u672A\u77E5: ${item.type}`);
    }
  }
  function createUserConfigStorage(userConfig) {
    const result = {};
    for (const [groupName, group] of Object.entries(userConfig)) for (const [configKey, item] of Object.entries(group)) {
      const storageKey = `${groupName}.${configKey}`;
      const storageName = `${configKey}Store`;
      const defaultValue = inferDefaultValue(item);
      result[storageName] = new GmStorage(storageKey, defaultValue);
    }
    return result;
  }
  class gmMenuCommand {
    static list = [];
    static _renderSuspended = false;
    static get(title) {
      const commandButton = gmMenuCommand.list.find((commandButton2) => commandButton2.title === title);
      if (!commandButton) throw new Error("\u83DC\u5355\u6309\u94AE\u4E0D\u5B58\u5728");
      return commandButton;
    }
    static createToggle(details, defaultState = "active") {
      const isActiveInitially = "active" === defaultState;
      gmMenuCommand.list.push({
        title: details.active.title,
        onClick: () => {
          gmMenuCommand.toggleActive(details.active.title);
          gmMenuCommand.toggleActive(details.inactive.title);
          details.active.onClick();
        },
        isActive: isActiveInitially,
        id: 0
      });
      gmMenuCommand.list.push({
        title: details.inactive.title,
        onClick: () => {
          gmMenuCommand.toggleActive(details.active.title);
          gmMenuCommand.toggleActive(details.inactive.title);
          details.inactive.onClick();
        },
        isActive: !isActiveInitially,
        id: 0
      });
      return gmMenuCommand.render();
    }
    static click(title) {
      const commandButton = gmMenuCommand.get(title);
      commandButton.onClick();
      return gmMenuCommand;
    }
    static create(title, onClick, isActive = true) {
      if (gmMenuCommand.list.some((commandButton) => commandButton.title === title)) throw new Error("\u83DC\u5355\u6309\u94AE\u5DF2\u5B58\u5728");
      gmMenuCommand.list.push({
        title,
        onClick,
        isActive,
        id: 0
      });
      return gmMenuCommand.render();
    }
    static remove(title) {
      gmMenuCommand.list = gmMenuCommand.list.filter((commandButton) => {
        const isRemove = commandButton.title !== title;
        if (isRemove) gmMenuCommand.unregisterMenuCommand(commandButton.id);
        return isRemove;
      });
      return gmMenuCommand.render();
    }
    static reset() {
      gmMenuCommand.list.forEach(({ id }) => {
        gmMenuCommand.unregisterMenuCommand(id);
      });
      gmMenuCommand.list = [];
      return gmMenuCommand.render();
    }
    static batch(callback) {
      gmMenuCommand._renderSuspended = true;
      callback();
      gmMenuCommand._renderSuspended = false;
      return gmMenuCommand.render();
    }
    static swap(title1, title2) {
      const index1 = gmMenuCommand.list.findIndex((commandButton) => commandButton.title === title1);
      const index2 = gmMenuCommand.list.findIndex((commandButton) => commandButton.title === title2);
      if (-1 === index1 || -1 === index2) throw new Error("\u83DC\u5355\u6309\u94AE\u4E0D\u5B58\u5728");
      [gmMenuCommand.list[index1], gmMenuCommand.list[index2]] = [
        gmMenuCommand.list[index2],
        gmMenuCommand.list[index1]
      ];
      return gmMenuCommand.render();
    }
    static modify(title, details) {
      const commandButton = gmMenuCommand.get(title);
      if (details.onClick) commandButton.onClick = details.onClick;
      if (details.isActive) commandButton.isActive = details.isActive;
      return gmMenuCommand.render();
    }
    static toggleActive(title) {
      const commandButton = gmMenuCommand.get(title);
      commandButton.isActive = !commandButton.isActive;
      return gmMenuCommand.render();
    }
    static render() {
      if (gmMenuCommand._renderSuspended) return gmMenuCommand;
      gmMenuCommand.list.forEach((commandButton) => {
        gmMenuCommand.unregisterMenuCommand(commandButton.id);
        if (commandButton.isActive) commandButton.id = GM_registerMenuCommand(commandButton.title, commandButton.onClick);
      });
      return gmMenuCommand;
    }
    static unregisterMenuCommand(id) {
      GM_unregisterMenuCommand(id);
    }
  }
  class Logger {
    prefix;
    style = "background: #f98aad;color: #ffffff;padding: 2px 4px;border-radius: 4px;font-weight: 500;";
    constructor(prefix) {
      this.prefix = prefix;
    }
    log(...args) {
      /* @__PURE__ */ (() => {
      })(`%c${this.prefix}`, this.style, ...args);
    }
    info(...args) {
      console.info(`%c${this.prefix}`, this.style, ...args);
    }
    warn(...args) {
      console.warn(`%c${this.prefix}`, this.style, ...args);
    }
    error(...args) {
      console.error(`%c${this.prefix}`, this.style, ...args);
    }
  }
  function onKeydown(callback, options) {
    const { target = window, once = false, capture = false, passive = false, key, ctrl = false, alt = false, shift = false, meta = false } = options || {};
    const eventOptions = {
      capture,
      passive
    };
    const hasShortcutFilter = void 0 !== key || ctrl || alt || shift || meta;
    let wrappedCallback;
    wrappedCallback = once ? (event) => {
      if (hasShortcutFilter) {
        if (void 0 !== key) {
          const eventKey = event.key;
          const expectedKey = key;
          const isMatch = 1 === eventKey.length && 1 === expectedKey.length ? eventKey.toLowerCase() === expectedKey.toLowerCase() : eventKey === expectedKey;
          if (!isMatch) return;
        }
        if (event.ctrlKey !== ctrl) return;
        if (event.altKey !== alt) return;
        if (event.shiftKey !== shift) return;
        if (event.metaKey !== meta) return;
      }
      callback(event);
      target.removeEventListener("keydown", wrappedCallback, eventOptions);
    } : (event) => {
      if (hasShortcutFilter) {
        if (void 0 !== key) {
          const eventKey = event.key;
          const expectedKey = key;
          const isMatch = 1 === eventKey.length && 1 === expectedKey.length ? eventKey.toLowerCase() === expectedKey.toLowerCase() : eventKey === expectedKey;
          if (!isMatch) return;
        }
        if (event.ctrlKey !== ctrl) return;
        if (event.altKey !== alt) return;
        if (event.shiftKey !== shift) return;
        if (event.metaKey !== meta) return;
      }
      callback(event);
    };
    target.addEventListener("keydown", wrappedCallback, eventOptions);
    return () => {
      target.removeEventListener("keydown", wrappedCallback, eventOptions);
    };
  }
  const UserConfig = {
    \u81EA\u52A8\u5F00\u5305: {
      openInterval: {
        title: "\u4E3B\u5FAA\u73AF\u95F4\u9694",
        description: "\u591A\u5C11\u6BEB\u79D2\u68C0\u67E5\u4E00\u6B21\u9875\u9762\u5E76\u5C1D\u8BD5\u70B9\u5F00\u5361\u5305\u6309\u94AE, \u8D8A\u5C0F\u8D8A\u5FEB\u4E5F\u8D8A\u8D39\u6027\u80FD\u3002\u9ED8\u8BA4 16",
        type: "number",
        default: 16,
        min: 4,
        max: 1e3,
        unit: "ms"
      },
      autoStart: {
        title: "\u6253\u5F00\u9875\u9762\u540E\u81EA\u52A8\u5F00\u59CB",
        description: "\u5173\u95ED\u540E\u9700\u8981\u81EA\u5DF1\u4ECE\u83DC\u5355\u6216\u6309 Alt+S \u542F\u52A8",
        type: "checkbox",
        default: true
      },
      pointerEvents: {
        title: "\u4F7F\u7528\u6307\u9488\u4E8B\u4EF6\u70B9\u51FB",
        description: "\u9875\u9762\u53EA\u76D1\u542C\u5E95\u5C42\u6307\u9488\u4E8B\u4EF6\u65F6\u6253\u5F00\u3002\u5B9D\u7BB1\u4E00\u76F4\u70B9\u4E0D\u52A8\u53EF\u4EE5\u8BD5\u8BD5\u8FD9\u4E2A",
        type: "checkbox",
        default: false
      }
    },
    \u754C\u9762\u663E\u793A: {
      showBadge: {
        title: "\u663E\u793A\u53F3\u4E0B\u89D2\u72B6\u6001\u5FBD\u7AE0",
        description: "\u5FBD\u7AE0\u4E0A\u663E\u793A\u6682\u505C\u72B6\u6001\u4E0E\u5DF2\u5F00 / \u5DF2\u9886 / \u5DF2\u70B9\u5B9D\u7BB1\u6570\u91CF",
        type: "checkbox",
        default: true
      },
      debug: {
        title: "\u8F93\u51FA\u8C03\u8BD5\u65E5\u5FD7",
        description: "\u5728\u63A7\u5236\u53F0\u6253\u5370\u6BCF\u6B21\u70B9\u51FB\u7684\u76EE\u6807\u5143\u7D20, \u6392\u67E5\u95EE\u9898\u65F6\u6253\u5F00",
        type: "checkbox",
        default: false
      }
    }
  };
  const autoOpenConfig = createUserConfigStorage(UserConfig);
  const canClick = (element) => element.isConnected && !element.disabled && element.getAttribute("aria-disabled") !== "true" && element.getClientRects().length > 0;
  const tap = (element) => {
    if (!autoOpenConfig.pointerEventsStore.value) {
      element.click();
      return;
    }
    const rect = element.getBoundingClientRect();
    const mouseInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
      button: 0
    };
    const pointerInit = {
      ...mouseInit,
      pointerId: 1,
      pointerType: "mouse",
      isPrimary: true
    };
    element.dispatchEvent(
      new PointerEvent("pointerdown", {
        ...pointerInit,
        buttons: 1
      })
    );
    element.dispatchEvent(
      new MouseEvent("mousedown", { ...mouseInit, buttons: 1 })
    );
    element.dispatchEvent(
      new PointerEvent("pointerup", { ...pointerInit, buttons: 0 })
    );
    element.dispatchEvent(
      new MouseEvent("mouseup", { ...mouseInit, buttons: 0 })
    );
    element.dispatchEvent(
      new MouseEvent("click", { ...mouseInit, buttons: 0 })
    );
  };
  const findChest = () => {
    const icons = document.querySelectorAll(SEL.chestIcon);
    for (const icon of icons) {
      const button = icon.closest("button");
      if (!button || !canClick(button)) continue;
      const text = (button.textContent || "").trim();
      if (!text.startsWith("\u5B9D\u7BB1")) continue;
      const count = Number.parseInt(text.replace(/\D/g, ""), 10);
      if (Number.isFinite(count) && count <= 0) continue;
      return {
        button,
        count: Number.isFinite(count) ? count : 0
      };
    }
    return null;
  };
  const SAFE_COOLDOWN = 500;
  const CLAIM_GAP = 200;
  const NAV_COOLDOWN = 1500;
  const MARKET_EMPTY_GRACE = 1e3;
  const HOME_IDLE_GRACE = 2e3;
  const CHEST_COOLDOWN = 1e3;
  const CHEST_MAX_TRIES = 6;
  const CHEST_MUTE_MS = 3e4;
  const UI_INTERVAL = 500;
  const CLAIM_ALL_MAX_ROUNDS = 100;
  const logger = new Logger("100BV \u81EA\u52A8\u5F00\u5361\u5305");
  const debugLog = (...args) => {
    if (!autoOpenConfig.debugStore.value) return;
    logger.log(...args);
  };
  const lastHitAt = /* @__PURE__ */ new WeakMap();
  const hit = (element, cooldown) => {
    if (!canClick(element)) return false;
    const now = performance.now();
    const previous = lastHitAt.get(element);
    if (cooldown && previous !== void 0 && now - previous < cooldown) {
      return false;
    }
    lastHitAt.set(element, now);
    tap(element);
    debugLog("hit", element);
    return true;
  };
  const clickFirst = (selector, cooldown, onHit) => {
    const element = document.querySelector(selector);
    if (!element || !canClick(element)) return false;
    if (hit(element, cooldown)) onHit?.();
    return true;
  };
  const clickTab = (label) => {
    const tabs = document.querySelectorAll(SEL.dockTab);
    for (const tab of tabs) {
      if ((tab.textContent || "").includes(label)) {
        return hit(tab, NAV_COOLDOWN);
      }
    }
    return false;
  };
  const readBadge = () => {
    const badge2 = document.querySelector(SEL.dockBadge);
    const count = Number.parseInt(
      (badge2?.textContent || "").replace(/\D/g, ""),
      10
    );
    return Number.isFinite(count) ? count : 0;
  };
  const getActiveTab = () => document.querySelector(
    SEL.dockTab + ARIA_CURRENT_SELECTOR
  );
  const isActiveTab = (label) => {
    const active = getActiveTab();
    if (!active) return false;
    return (active.textContent || "").includes(label);
  };
  const isOnHomeTab = () => isActiveTab(DOCK_LABEL.home);
  class RuntimeState {
    constructor() {
      this.stats = {
        packs: 0,
        claimed: 0,
        chests: 0
      };
      this.claiming = false;
      this.listeners = /* @__PURE__ */ new Set();
    }
    /** 当前计数快照 */
    get snapshot() {
      return { ...this.stats };
    }
    /** 是否正在批量领取 */
    get isClaiming() {
      return this.claiming;
    }
    /** 开卡包计数 +1 */
    addPack() {
      this.stats.packs++;
      this.notify();
    }
    /** 领取计数 +1 */
    addClaimed() {
      this.stats.claimed++;
      this.notify();
    }
    /** 宝箱计数 +1 */
    addChest() {
      this.stats.chests++;
      this.notify();
    }
    /**
     * 切换批量领取状态
     *
     * @param value 是否正在领取
     */
    setClaiming(value) {
      if (this.claiming === value) return;
      this.claiming = value;
      this.notify();
    }
    /**
     * 订阅状态变更
     *
     * @param listener 变更回调
     * @returns 取消订阅函数
     */
    subscribe(listener) {
      this.listeners.add(listener);
      return () => {
        this.listeners.delete(listener);
      };
    }
    /** 通知所有订阅者 */
    notify() {
      for (const listener of this.listeners) {
        listener();
      }
    }
  }
  const runtimeState = new RuntimeState();
  const firstClaimable = (exclude) => {
    const buttons = document.querySelectorAll(
      SEL.claimable
    );
    for (const button of buttons) {
      if (exclude?.has(button)) continue;
      if (canClick(button)) return button;
    }
    return null;
  };
  const findSpecialClaim = (exclude) => {
    const buttons = document.querySelectorAll(
      SEL.enabledButton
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
  const countClaimable = () => {
    let count = document.querySelectorAll(SEL.claimable).length;
    const buttons = document.querySelectorAll(
      SEL.enabledButton
    );
    for (const button of buttons) {
      if (button.closest(SEL.offer)) continue;
      if (button.querySelector(SEL.giftIcon)) count++;
    }
    return count;
  };
  const wait = (ms) => new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
  let onWorkClaimed = null;
  const setClaimWorkListener = (listener) => {
    onWorkClaimed = listener;
  };
  const claimAll = async () => {
    if (runtimeState.isClaiming) return;
    runtimeState.setClaiming(true);
    const done = /* @__PURE__ */ new Set();
    try {
      for (let round = 0; round < CLAIM_ALL_MAX_ROUNDS; round++) {
        const button = firstClaimable(done) ?? findSpecialClaim(done);
        if (!button) break;
        done.add(button);
        if (hit(button, SAFE_COOLDOWN)) {
          runtimeState.addClaimed();
          onWorkClaimed?.();
        }
        await wait(CLAIM_GAP);
      }
    } finally {
      runtimeState.setClaiming(false);
    }
  };
  class AutoOpener {
    constructor() {
      this.timer = null;
      this.lastClaimAt = Number.NEGATIVE_INFINITY;
      this.emptySince = null;
      this.homeIdleSince = null;
      this.homeWorkPending = false;
      this.chestTries = 0;
      this.chestLastCount = -1;
      this.chestMutedUntil = 0;
      this.handledBadge = -1;
      setClaimWorkListener(() => this.markHomeWork());
    }
    /** 主循环是否在跑 */
    get running() {
      return this.timer !== null;
    }
    /** 启动主循环 */
    start() {
      if (this.timer !== null) return;
      const interval = Math.max(
        1,
        autoOpenConfig.openIntervalStore.value
      );
      this.timer = setInterval(() => this.tick(), interval);
      runtimeState.notify();
      logger.info("\u5DF2\u5F00\u59CB\u81EA\u52A8\u5F00\u5305");
    }
    /** 暂停主循环 */
    stop() {
      if (this.timer === null) return;
      clearInterval(this.timer);
      this.timer = null;
      runtimeState.notify();
      logger.info("\u5DF2\u6682\u505C\u81EA\u52A8\u5F00\u5305");
    }
    /** 在开始与暂停之间切换 */
    toggle() {
      if (this.running) this.stop();
      else this.start();
    }
    /** 一整轮轮询 */
    tick() {
      try {
        const now = performance.now();
        if (this.doWork(now)) {
          this.homeIdleSince = null;
          this.emptySince = null;
          return;
        }
        this.handleIdle(now);
      } catch (error) {
        logger.error("\u4E3B\u5FAA\u73AF\u51FA\u9519:", error);
      }
    }
    /** 手动一键领取市场页 */
    claimAll() {
      return claimAll();
    }
    /**
     * 有活就干一件
     *
     * @returns 本帧是否有任务, false 表示完全空闲, 交给驻留逻辑
     */
    doWork(now) {
      if (clickFirst(SEL.go, SAFE_COOLDOWN)) return true;
      if (clickFirst(SEL.advance, 0)) return true;
      if (this.isOnMarket()) {
        if (runtimeState.isClaiming) return true;
        const button = firstClaimable() ?? findSpecialClaim();
        if (!button) return false;
        if (now - this.lastClaimAt >= CLAIM_GAP && hit(button, SAFE_COOLDOWN)) {
          this.lastClaimAt = now;
          this.handledBadge = readBadge();
          runtimeState.addClaimed();
          this.markHomeWork();
        }
        return true;
      }
      const badge2 = readBadge();
      if (badge2 === 0) {
        this.handledBadge = -1;
      } else if (badge2 !== this.handledBadge && this.switchTab(DOCK_LABEL.market)) {
        this.handledBadge = badge2;
        return true;
      }
      const chest = findChest();
      if (chest && now >= this.chestMutedUntil) {
        if (chest.count !== this.chestLastCount) {
          this.chestLastCount = chest.count;
          this.chestTries = 0;
        }
        if (hit(chest.button, CHEST_COOLDOWN)) {
          runtimeState.addChest();
          this.markHomeWork();
          this.chestTries++;
          if (this.chestTries >= CHEST_MAX_TRIES) {
            this.chestMutedUntil = now + CHEST_MUTE_MS;
            this.chestTries = 0;
            logger.warn(
              "\u5B9D\u7BB1\u8FDE\u70B9\u65E0\u6548, \u9759\u97F3 30 \u79D2 (\u53EF\u5C1D\u8BD5\u6253\u5F00\u300C\u6307\u9488\u4E8B\u4EF6\u70B9\u51FB\u300D)"
            );
          }
        }
        return true;
      }
      if (clickFirst(
        SEL.pack,
        SAFE_COOLDOWN,
        () => runtimeState.addPack()
      )) {
        return true;
      }
      return false;
    }
    /**
     * 空闲时决定停在哪一页
     *
     * 两边都不给「这一帧没任务」立刻切走的机会: 回主页前等
     * `MARKET_EMPTY_GRACE`, 离开主页前等 `HOME_IDLE_GRACE`。
     */
    handleIdle(now) {
      if (this.isOnMarket()) {
        this.homeIdleSince = null;
        if (!this.homeWorkPending) {
          this.emptySince = null;
          return;
        }
        if (this.emptySince === null) {
          this.emptySince = now;
          return;
        }
        if (now - this.emptySince < MARKET_EMPTY_GRACE) return;
        this.emptySince = null;
        this.switchTab(DOCK_LABEL.home);
        return;
      }
      this.emptySince = null;
      if (this.homeIdleSince === null) {
        this.homeIdleSince = now;
        return;
      }
      if (now - this.homeIdleSince < HOME_IDLE_GRACE) return;
      this.homeIdleSince = null;
      if (isOnHomeTab()) {
        this.homeWorkPending = false;
        this.switchTab(DOCK_LABEL.market);
        return;
      }
      this.switchTab(
        this.homeWorkPending ? DOCK_LABEL.home : DOCK_LABEL.market
      );
    }
    /**
     * 当前是否停在市场页
     *
     * 货架空着的时候页面上一个 `article` 都没有, 只靠元素判断会把
     * 市场页误认成主页, 所以再看一眼导航标签。
     */
    isOnMarket() {
      return document.querySelector(SEL.offer) !== null || isActiveTab(DOCK_LABEL.market);
    }
    /**
     * 切换导航标签, 已经在该页时不点
     *
     * 点击本身有 `NAV_COOLDOWN` 冷却, 这里再挡一次是为了不把冷却时间
     * 浪费在同一页上。
     *
     * @param label 标签文案
     * @returns 本次是否真的发出了点击
     */
    switchTab(label) {
      if (isActiveTab(label)) return false;
      return clickTab(label);
    }
    /** 标记主页可能来了新卡包 */
    markHomeWork() {
      this.homeWorkPending = true;
    }
  }
  const autoOpener = new AutoOpener();
  const TOGGLE_TITLE = "\u23EF \u5F00\u59CB / \u6682\u505C\u81EA\u52A8\u5F00\u5305";
  const CLAIM_ALL_TITLE = "\u{1F381} \u4E00\u952E\u9886\u53D6 (\u5E02\u573A\u9875)";
  const INPUT_SELECTOR = 'input, textarea, [contenteditable="true"]';
  const registerMenu = () => {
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
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest(INPUT_SELECTOR)) return;
        event.preventDefault();
        autoOpener.toggle();
      },
      { key: "s", alt: true }
    );
  };
  const uiStyle = `.laplace-100bv-badge {
    position: fixed;
    right: 12px;
    bottom: 12px;
    z-index: 2147483647;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.55);
    color: #fff;
    font: 12px / 1.6 system-ui;
    pointer-events: none;
    user-select: none;
}

.laplace-100bv-claim {
    margin-left: auto;
    padding: 2px 12px;
    border: 1px solid currentColor;
    border-radius: 8px;
    font-size: 13px;
    line-height: 1.8;
    background: transparent;
    color: inherit;
    cursor: pointer;
}
`;
  let injected = false;
  const injectUiStyle = () => {
    if (injected) return;
    injected = true;
    GM_addStyle(uiStyle);
  };
  const CLAIM_BUTTON_CLASS = "laplace-100bv-claim";
  let claimBtn = null;
  let uiTimer$1 = null;
  const ensureClaimButton = (section) => {
    if (claimBtn?.isConnected) return claimBtn;
    const button = document.createElement("button");
    button.type = "button";
    button.className = CLAIM_BUTTON_CLASS;
    button.addEventListener("click", () => {
      void autoOpener.claimAll();
    });
    (section.querySelector("header") ?? section).appendChild(button);
    claimBtn = button;
    return button;
  };
  const maintainClaimButton = () => {
    const section = document.querySelector(SEL.offer)?.closest("section");
    if (!section) {
      claimBtn = null;
      return;
    }
    const button = ensureClaimButton(section);
    const claiming = runtimeState.isClaiming;
    const count = countClaimable();
    button.disabled = claiming || count === 0;
    button.style.opacity = button.disabled ? ".5" : ".9";
    button.textContent = claiming ? "\u9886\u53D6\u4E2D\u2026" : `\u4E00\u952E\u9886\u53D6\uFF08${count}\uFF09`;
  };
  const startClaimAllButton = () => {
    stopClaimAllButton();
    injectUiStyle();
    maintainClaimButton();
    uiTimer$1 = setInterval(maintainClaimButton, UI_INTERVAL);
  };
  const stopClaimAllButton = () => {
    if (uiTimer$1 === null) return;
    clearInterval(uiTimer$1);
    uiTimer$1 = null;
  };
  const BADGE_CLASS = "laplace-100bv-badge";
  let badge = null;
  let badgeText = "";
  let uiTimer = null;
  const ensureBadge = () => {
    if (badge?.isConnected) return badge;
    badge = document.createElement("div");
    badge.className = BADGE_CLASS;
    document.body.appendChild(badge);
    badgeText = "";
    return badge;
  };
  const renderBadge = () => {
    const element = ensureBadge();
    if (!autoOpenConfig.showBadgeStore.value) {
      element.style.display = "none";
      return;
    }
    element.style.removeProperty("display");
    const { packs, claimed, chests } = runtimeState.snapshot;
    const status = autoOpener.running ? "\u25B6 \u81EA\u52A8\u5F00\u5305" : "\u23F8 \u5DF2\u6682\u505C";
    const text = `${status} \xB7 \u5F00 ${packs} \xB7 \u9886 ${claimed} \xB7 \u7BB1 ${chests}`;
    if (text === badgeText) return;
    badgeText = text;
    element.textContent = text;
  };
  const startStatusBadge = () => {
    stopStatusBadge();
    injectUiStyle();
    renderBadge();
    uiTimer = setInterval(renderBadge, UI_INTERVAL);
  };
  const stopStatusBadge = () => {
    if (uiTimer === null) return;
    clearInterval(uiTimer);
    uiTimer = null;
  };
  const main = () => {
    registerMenu();
    startStatusBadge();
    startClaimAllButton();
    if (autoOpenConfig.autoStartStore.value) {
      autoOpener.start();
    } else {
      logger.info("\u5DF2\u5C31\u7EEA, \u6309 Alt+S \u6216\u4ECE\u83DC\u5355\u542F\u52A8");
    }
    window.addEventListener("pagehide", () => {
      autoOpener.stop();
      stopStatusBadge();
      stopClaimAllButton();
    });
  };
  main();
})();