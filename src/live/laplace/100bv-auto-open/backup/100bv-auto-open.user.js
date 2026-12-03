// ==UserScript==
// @name           LAPLACE 100BV 自动开卡包
// @description    自动循环开包; 角标数字变大时去市场领取 (含黄金主播包等特殊按钮); 自动点右上角宝箱; 无任务时驻留主页等角标; 市场页注入「一键领取」。菜单或 Alt+S 暂停
// @version        0.2.3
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
  const queryFirst = (selectors) => {
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element !== null) return element;
    }
    return null;
  };
  const readCount = (text) => {
    const count = Number.parseInt(text.replace(/\D/g, ""), 10);
    return Number.isFinite(count) ? count : null;
  };
  const parseCount = (text) => readCount(text) ?? 0;
  const DOCK_LABEL = {
    home: "\u4E3B\u9875",
    market: "\u5E02\u573A"
  };
  const findDock = () => queryFirst([
    'nav[aria-label="\u6E38\u620F\u5BFC\u822A"]',
    "nav[data-vt-dock]",
    "nav"
  ]);
  const listDockTabs = () => {
    const dock = findDock();
    if (dock === null) return [];
    return [...dock.querySelectorAll("button")];
  };
  const findDockTab = (label) => {
    if (label === "") return null;
    for (const tab of listDockTabs()) {
      if ((tab.textContent ?? "").includes(label)) return tab;
    }
    return null;
  };
  const findActiveTab = () => {
    const dock = findDock();
    if (dock === null) return null;
    return dock.querySelector('[aria-current="page"]') ?? dock.querySelector(
      '[aria-current]:not([aria-current="false"])'
    );
  };
  const readDockBadge = () => {
    const market = findDockTab(DOCK_LABEL.market);
    if (market === null) return 0;
    return parseCount(
      market.querySelector("small")?.textContent ?? ""
    );
  };
  const OFFER_CARD = "article[data-taken]";
  const findMarketSection = () => {
    const offer = document.querySelector(OFFER_CARD);
    const section = offer?.closest("section") ?? null;
    if (section !== null) return section;
    for (const heading of document.querySelectorAll("h2")) {
      if (!(heading.textContent ?? "").includes("\u5E02\u573A")) continue;
      const parent = heading.closest("section");
      if (parent !== null) return parent;
    }
    return null;
  };
  const GIFT_ICON = "svg.tabler-icon-gift";
  const CHEST_LABEL = "\u5B9D\u7BB1";
  const GO_MARKET_LABEL = "\u53BB\u5E02\u573A\u9886\u5305";
  const NEXT_CARD_LABEL = "\u4E0B\u4E00\u5F20";
  const KEEP_CARDS_LABEL = "\u6536\u597D\u5361\u7247";
  const CONTINUE_GAME_LABEL = "\u7EE7\u7EED\u6E38\u620F";
  const listOfferClaimButtons = () => {
    const section = findMarketSection();
    if (section === null) return [];
    const buttons = [];
    for (const card of section.querySelectorAll(
      OFFER_CARD
    )) {
      if (card.dataset.taken !== "false") continue;
      const button = card.querySelector("button");
      if (!button || !canClick(button)) continue;
      buttons.push(button);
    }
    return buttons;
  };
  const listSpecialClaimButtons = () => {
    const section = findMarketSection();
    if (section === null) return [];
    const buttons = [];
    for (const button of section.querySelectorAll(
      "button"
    )) {
      if (button.closest(OFFER_CARD)) continue;
      if (!button.querySelector(GIFT_ICON)) continue;
      if (!canClick(button)) continue;
      buttons.push(button);
    }
    return buttons;
  };
  const findOfferClaimButton = (exclude) => listOfferClaimButtons().find((button) => !exclude?.has(button)) ?? null;
  const findSpecialClaimButton = (exclude) => listSpecialClaimButtons().find(
    (button) => !exclude?.has(button)
  ) ?? null;
  const readChestButton = () => {
    for (const button of document.querySelectorAll(
      "button"
    )) {
      const text = (button.textContent || "").trim();
      if (!text.startsWith(CHEST_LABEL)) continue;
      return { button, count: readCount(text) };
    }
    return null;
  };
  const findChestButton = () => {
    const chest = readChestButton();
    if (chest === null) return null;
    if (!canClick(chest.button)) return null;
    if (chest.count !== null && chest.count <= 0) return null;
    return { button: chest.button, count: chest.count ?? 0 };
  };
  const findGoMarketButton = () => findButtonByText(GO_MARKET_LABEL);
  const findOpenButton = () => {
    for (const button of document.querySelectorAll(
      'button[aria-label^="\u6253\u5F00"]'
    )) {
      if (button.getAttribute("aria-busy") === "true") continue;
      if (!canClick(button)) continue;
      return button;
    }
    return null;
  };
  const isOpeningPack = () => document.querySelector('[data-opening="true"]') !== null;
  const findButtonByText = (label) => {
    for (const button of document.querySelectorAll(
      "button"
    )) {
      if (!canClick(button)) continue;
      if ((button.textContent || "").trim() === label)
        return button;
    }
    return null;
  };
  const findNextCardButton = () => findButtonByText(NEXT_CARD_LABEL);
  const findKeepCardsButton = () => findButtonByText(KEEP_CARDS_LABEL);
  const findContinueGameButton = () => findButtonByText(CONTINUE_GAME_LABEL);
  const listPackOptions = () => [
    ...document.querySelectorAll(
      "button[data-pack-key]"
    )
  ];
  const findSelectedPackOption = () => document.querySelector(
    'button[data-pack-key][aria-pressed="true"]'
  );
  const readPackLabel = (option) => `${option.getAttribute("aria-label") ?? ""} ${option.textContent ?? ""}`;
  const readPackStock = (option) => {
    const stock = /×\s*(\d+)/.exec(readPackLabel(option));
    return stock ? parseCount(stock[1]) : 0;
  };
  const isPackExhausted = (option) => readPackStock(option) <= 0;
  const PACK_TIER = {
    golden: 0,
    real: 1,
    rare: 2,
    normal: 3,
    basic: 4
  };
  const PACK_PRIORITY = [
    { mark: "\u9EC4\u91D1\u771F\u5B9E\u4E3B\u64AD\u5305", tier: PACK_TIER.golden },
    { mark: "\u771F\u5B9E\u4E3B\u64AD\u5305", tier: PACK_TIER.real }
  ];
  const RARE_PACK_MARK = "\u7A00\u6709";
  const BASIC_PACK_MARK = "\u57FA\u7840\u5305";
  const readPackPriority = (option) => {
    const label = readPackLabel(option).replace(/\s+/g, "");
    const matched = PACK_PRIORITY.find(
      ({ mark }) => label.includes(mark)
    );
    if (matched !== void 0) return matched.tier;
    if (label.includes(RARE_PACK_MARK)) return PACK_TIER.rare;
    if (label.includes(BASIC_PACK_MARK)) return PACK_TIER.basic;
    return PACK_TIER.normal;
  };
  const listAvailablePackOptions = (exclude) => listPackOptions().filter(
    (option) => !exclude?.has(option) && !isPackExhausted(option) && canClick(option)
  ).sort((a, b) => readPackPriority(a) - readPackPriority(b));
  const findAvailablePackOption = (exclude) => listAvailablePackOptions(exclude)[0] ?? null;
  const SAFE_COOLDOWN = 500;
  const CLAIM_GAP = 200;
  const NAV_COOLDOWN = 1500;
  const MARKET_EMPTY_GRACE = 1e3;
  const MARKET_JUMP_GAP = 3e4;
  const CHEST_COOLDOWN = 1e3;
  const UI_INTERVAL = 500;
  const CLAIM_ALL_MAX_ROUNDS = 100;
  const ANCHOR_HEALTH_INTERVAL = 5e3;
  const ANCHOR_HEALTH_MAX_MISSES = 3;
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
  const hitTarget = (element, cooldown, onHit) => {
    if (element === null || !canClick(element)) return false;
    if (hit(element, cooldown)) onHit?.();
    return true;
  };
  const clickTab = (label) => {
    const tab = findDockTab(label);
    if (tab === null) return false;
    return hit(tab, NAV_COOLDOWN);
  };
  const readBadge = () => readDockBadge();
  const getActiveTab = () => findActiveTab();
  const isActiveTab = (label) => {
    const active = getActiveTab();
    if (active === null) return false;
    return (active.textContent ?? "").includes(label);
  };
  const isOnHomeTab = () => isActiveTab(DOCK_LABEL.home);
  const ANCHORS = {
    dock: {
      id: "dock",
      label: "\u5BFC\u822A\u680F",
      find: () => findDock()
    },
    marketSection: {
      id: "marketSection",
      label: "\u5E02\u573A section",
      find: () => findMarketSection()
    }
  };
  const states = /* @__PURE__ */ new Map();
  let timer = null;
  const isMarketActive = () => isActiveTab(DOCK_LABEL.market);
  const requiredAnchors = () => {
    const ids = ["dock"];
    if (isMarketActive()) ids.push("marketSection");
    return ids.map((id) => ANCHORS[id]);
  };
  const missingSeconds = (misses) => Math.round(misses * ANCHOR_HEALTH_INTERVAL / 1e3);
  const scanAnchors = () => {
    const required = requiredAnchors();
    const requiredIds = new Set(required.map((anchor) => anchor.id));
    for (const id of [...states.keys()]) {
      if (requiredIds.has(id)) continue;
      states.delete(id);
    }
    for (const anchor of required) {
      const present = anchor.find() !== null;
      let state = states.get(anchor.id);
      if (state === void 0) {
        state = { misses: 0, unhealthy: false };
        states.set(anchor.id, state);
      }
      if (present) {
        if (state.unhealthy) {
          logger.info(`\u951A\u70B9\u6062\u590D: ${anchor.label}`);
        }
        state.misses = 0;
        state.unhealthy = false;
        continue;
      }
      state.misses++;
      if (state.unhealthy) continue;
      if (state.misses < ANCHOR_HEALTH_MAX_MISSES) continue;
      state.unhealthy = true;
      logger.warn(
        `\u951A\u70B9\u5931\u6548: ${anchor.label} \u8FDE\u7EED ${state.misses} \u6B21 (\u7EA6 ${missingSeconds(state.misses)} \u79D2) \u6CA1\u627E\u5230`
      );
    }
  };
  const readAnchorFailures = () => {
    const failures = [];
    for (const [id, state] of states) {
      if (!state.unhealthy) continue;
      failures.push({
        id,
        label: ANCHORS[id].label,
        misses: state.misses
      });
    }
    return failures;
  };
  const startAnchorHealth = () => {
    if (timer !== null) return;
    timer = setInterval(scanAnchors, ANCHOR_HEALTH_INTERVAL);
  };
  const stopAnchorHealth = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    states.clear();
  };
  const findChest = () => findChestButton();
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
  const firstClaimable = (exclude) => findOfferClaimButton(exclude);
  const findSpecialClaim = (exclude) => findSpecialClaimButton(exclude);
  const countClaimable = () => listOfferClaimButtons().length + listSpecialClaimButtons().length;
  const wait = (ms) => new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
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
      this.chestLastOpenedCount = -1;
      this.preemptedFrom = null;
      this.lastBadge = 0;
      this.lastBadgeJumpAt = Number.NEGATIVE_INFINITY;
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
        this.observeChest();
        if (this.doWork(now)) {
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
     * 观察宝箱按钮, 同步「这一批领完没有」
     *
     * 不能只在 doWork 末尾看: 开包动画与市场分支会提前 return, 期间
     * 按钮消失就观察不到, 新一批数量与上一批相同时会漏点。数量归零
     * 或按钮整个消失都算这一批结束; 领取中的短暂 disabled 不算。
     */
    observeChest() {
      const chest = readChestButton();
      if (chest === null || chest.count === 0) {
        this.chestLastOpenedCount = -1;
      }
    }
    /**
     * 有活就干一件
     *
     * @returns 本帧是否有任务, false 表示完全空闲, 交给驻留逻辑
     */
    doWork(now) {
      if (hitTarget(findContinueGameButton(), 0)) return true;
      if (isOpeningPack()) return true;
      const openButton = findOpenButton();
      if (openButton !== null && !this.isOnMarket() && this.switchToBetterPack()) {
        return true;
      }
      if (hitTarget(
        openButton,
        SAFE_COOLDOWN,
        () => runtimeState.addPack()
      )) {
        return true;
      }
      if (hitTarget(findNextCardButton(), 0)) return true;
      if (hitTarget(findKeepCardsButton(), 0)) return true;
      if (!this.isOnMarket() && this.switchExhaustedPack()) {
        return true;
      }
      if (this.isOnMarket()) {
        const onMarketBadge = readBadge();
        if (onMarketBadge === 0) this.lastBadge = 0;
        else
          this.lastBadge = Math.max(
            this.lastBadge,
            onMarketBadge
          );
        if (runtimeState.isClaiming) return true;
        const button = firstClaimable() ?? findSpecialClaim();
        if (!button) return false;
        if (now - this.lastClaimAt >= CLAIM_GAP && hit(button, SAFE_COOLDOWN)) {
          this.lastClaimAt = now;
          runtimeState.addClaimed();
        }
        return true;
      }
      const badge2 = readBadge();
      if (badge2 === 0) {
        this.lastBadge = 0;
      } else if (badge2 > this.lastBadge && now - this.lastBadgeJumpAt >= MARKET_JUMP_GAP && this.switchTab(DOCK_LABEL.market)) {
        this.lastBadge = badge2;
        this.lastBadgeJumpAt = now;
        return true;
      }
      const goMarket = findGoMarketButton();
      if (goMarket && now - this.lastBadgeJumpAt >= MARKET_JUMP_GAP && hit(goMarket, NAV_COOLDOWN)) {
        this.lastBadgeJumpAt = now;
        return true;
      }
      const chest = findChest();
      if (chest === null) return false;
      if (chest.count !== this.chestLastOpenedCount && hit(chest.button, CHEST_COOLDOWN)) {
        this.chestLastOpenedCount = chest.count;
        runtimeState.addChest();
      }
      return true;
    }
    /**
     * 空闲时决定停在哪一页
     *
     * 主页就是驻留终点: 停在主页就什么都不做, 等角标把循环叫去市场。
     * 只会因为两件事离开当前页 —— 市场没货 (给 `MARKET_EMPTY_GRACE`
     * 留给异步渲染), 或者停在图鉴之类的第三页。
     */
    handleIdle(now) {
      if (isOnHomeTab()) {
        this.emptySince = null;
        return;
      }
      if (this.isOnMarket()) {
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
      this.switchTab(DOCK_LABEL.home);
    }
    /**
     * 除当前选中外, 优先级最高的有货品种
     *
     * @param selected 当前选中的货位, 会被排除
     */
    findBestOtherPack(selected) {
      return findAvailablePackOption(
        selected ? /* @__PURE__ */ new Set([selected]) : void 0
      );
    }
    /**
     * 当前品种拆完后换到轨上下一个还有货的品种
     *
     * 只认「选中品种的持有量为 0」这一种情况: 持有量还有剩却点不到
     * 开包按钮, 说明动画在播或页面还没渲染好, 那不该换品种。
     *
     * 换品种的点击与开包冷却无关, 用的是导航冷却, 所以切换本身不会
     * 让下一次开包多等。
     *
     * @returns 本帧是否选中了下一个候选 (冷却挡下的点击也算选中,
     * 交给下一帧重试)
     */
    switchExhaustedPack() {
      const selected = findSelectedPackOption();
      if (selected !== null && !isPackExhausted(selected)) {
        return false;
      }
      const next = this.findBestOtherPack(selected);
      if (next === null) return false;
      return hitTarget(next, NAV_COOLDOWN);
    }
    /**
     * 开包前抢占更高优先级的品种
     *
     * 只在开包按钮就绪时调用, 因此不会打断翻牌动画。当前品种还有货
     * 但档位更低时也切走, 保证黄金真实主播包 / 真实主播包先开, 其次
     * 是带「稀有」的品种, 基础包最后。
     *
     * 同档或更高档一律不动, 避免两个普通品种来回横跳; 当前品种拆完
     * 的情况仍交给 `switchExhaustedPack`。
     *
     * 同一次选中只抢一次: 站点没响应切换时, 下一帧就放行当前品种,
     * 不让开包按钮一直就绪却永远轮不到开包。
     *
     * @returns 本帧是否选中了更高优先级的候选 (冷却挡下的点击也算)
     */
    switchToBetterPack() {
      const selected = findSelectedPackOption();
      if (selected === null) return false;
      if (selected === this.preemptedFrom) return false;
      this.preemptedFrom = null;
      const target = this.findBestOtherPack(selected);
      if (target === null) return false;
      if (readPackPriority(target) >= readPackPriority(selected)) {
        return false;
      }
      if (!hitTarget(target, NAV_COOLDOWN)) return false;
      this.preemptedFrom = selected;
      return true;
    }
    /**
     * 当前是否停在市场页
     *
     * 只看导航标签: 货架空着的时候页面上一个商品卡都没有, 靠元素判断
     * 会把市场页误认成主页; 反过来 SPA 也可能留着上一页的节点, 把主页
     * 误认成市场。读不到激活标签时按「不在市场」处理, 交给驻留逻辑
     * 把游离状态送回主页。
     */
    isOnMarket() {
      return isActiveTab(DOCK_LABEL.market);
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

.laplace-100bv-badge-broken {
    background: rgba(190, 18, 60, 0.92);
    box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.45);
    font-weight: 600;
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
    const section = findMarketSection();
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
  const BADGE_BROKEN_CLASS = "laplace-100bv-badge-broken";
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
    const failures = readAnchorFailures();
    element.classList.toggle(BADGE_BROKEN_CLASS, failures.length > 0);
    if (failures.length > 0) {
      const labels = failures.map((failure) => failure.label).join("\u3001");
      const text2 = `\u26A0 \u951A\u70B9\u5931\u6548: ${labels} (\u9009\u62E9\u5668\u53EF\u80FD\u5DF2\u8FC7\u671F)`;
      if (text2 === badgeText) return;
      badgeText = text2;
      element.textContent = text2;
      return;
    }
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
    startAnchorHealth();
    startClaimAllButton();
    if (autoOpenConfig.autoStartStore.value) {
      autoOpener.start();
    } else {
      logger.info("\u5DF2\u5C31\u7EEA, \u6309 Alt+S \u6216\u4ECE\u83DC\u5355\u542F\u52A8");
    }
    window.addEventListener("pagehide", () => {
      autoOpener.stop();
      stopAnchorHealth();
      stopStatusBadge();
      stopClaimAllButton();
    });
  };
  main();
})();