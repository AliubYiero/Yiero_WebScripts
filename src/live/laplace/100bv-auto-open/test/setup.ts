/**
 * 脚本猫 (GM_*) API 与 jsdom 缺口的打桩
 *
 * 被测模块在导入时就会构造 GmStorage 并读取配置, 所以这些桩必须在
 * 任何用例导入业务代码之前挂到 globalThis 上 (见 vitest 的 setupFiles)。
 */
const valueStore = new Map<string, unknown>();

const gmApi = {
    GM_getValue(key: string, defaultValue?: unknown): unknown {
        return valueStore.has(key)
            ? valueStore.get(key)
            : defaultValue;
    },
    GM_setValue(key: string, value: unknown): void {
        valueStore.set(key, value);
    },
    GM_deleteValue(key: string): void {
        valueStore.delete(key);
    },
    GM_listValues(): string[] {
        return [...valueStore.keys()];
    },
    GM_addValueChangeListener: () => 0,
    GM_removeValueChangeListener: () => undefined,
    GM_addStyle: () => ({}) as unknown as HTMLStyleElement,
    GM_registerMenuCommand: () => 0,
    GM_unregisterMenuCommand: () => undefined,
};

for (const [name, implementation] of Object.entries(gmApi)) {
    Object.defineProperty(globalThis, name, {
        value: implementation,
        writable: true,
        configurable: true,
    });
}

/** 假矩形, 让「元素可见」判定通过 */
const RECT = {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 10,
    bottom: 10,
    width: 10,
    height: 10,
    toJSON() {},
};

/**
 * jsdom 不做布局, getClientRects() 恒返回空列表, 会让所有按钮都被判定成
 * 「不可点击」。这里默认给一个矩形; 元素加上 data-no-rect 属性即模拟隐藏。
 */
Object.defineProperty(HTMLElement.prototype, 'getClientRects', {
    configurable: true,
    writable: true,
    value(this: HTMLElement) {
        if (this.dataset.noRect === 'true') {
            return [] as unknown as DOMRectList;
        }
        return [RECT] as unknown as DOMRectList;
    },
});

/**
 * jsdom 的 MouseEvent 只接受它自己的 window 作为 view, 传入全局 window
 * 会抛 "member view is not of type Window"。浏览器里两者是同一个对象,
 * 所以这里放宽: 照常构造 (view 传 null), 再把 view 补成原来的值。
 */
const PatchedMouseEvent = class extends MouseEvent {
    constructor(type: string, init: MouseEventInit = {}) {
        const view = init.view;
        super(type, { ...init, view: null });
        if (view !== undefined) {
            Object.defineProperty(this, 'view', {
                value: view,
                configurable: true,
                enumerable: true,
            });
        }
    }
};

/** jsdom 没有 PointerEvent, pointerEvents 点击分支需要它 */
const PatchedPointerEvent = class extends PatchedMouseEvent {
    public readonly pointerId: number;
    public readonly pointerType: string;
    public readonly isPrimary: boolean;

    constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 0;
        this.pointerType = init.pointerType ?? '';
        this.isPrimary = init.isPrimary ?? false;
    }
};

Object.defineProperty(globalThis, 'MouseEvent', {
    value: PatchedMouseEvent,
    writable: true,
    configurable: true,
});

Object.defineProperty(globalThis, 'PointerEvent', {
    value: PatchedPointerEvent,
    writable: true,
    configurable: true,
});
