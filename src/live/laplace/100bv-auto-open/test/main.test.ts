import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { autoOpenConfig } from '../src/store/userConfigStore.ts';

/**
 * 入口在导入时就执行 main(), 所以每个用例都要先 resetModules 再动态
 * 导入, 否则拿到的是首次导入后已被执行过的模块。
 */
const importMain = async () => {
    vi.resetModules();
    const [{ autoOpener }, , uiState] = await Promise.all([
        import('../src/core/autoOpener.ts'),
        import('../src/main.ts'),
        import('../src/ui/statusBadge.ts'),
    ]);
    return { autoOpener, uiState };
};

beforeEach(() => {
    vi.useFakeTimers({
        toFake: [
            'setTimeout',
            'clearTimeout',
            'setInterval',
            'clearInterval',
            'Date',
            'performance',
        ],
    });
});

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
    autoOpenConfig.autoStartStore.set(true);
});

describe('main', () => {
    it('自动开始打开后主循环直接跑起来', async () => {
        const { autoOpener } = await importMain();

        expect(autoOpener.running).toBe(true);
        autoOpener.stop();
    });

    it('关闭自动开始后不启动主循环', async () => {
        autoOpenConfig.autoStartStore.set(false);

        const { autoOpener } = await importMain();

        expect(autoOpener.running).toBe(false);
    });

    it('注册脚本猫菜单项', async () => {
        const register = vi.fn(() => 0);
        Object.defineProperty(globalThis, 'GM_registerMenuCommand', {
            value: register,
            writable: true,
            configurable: true,
        });

        const { autoOpener } = await importMain();

        expect(register).toHaveBeenCalled();
        const titles = register.mock.calls.map(
            (call: unknown[]) => call[0],
        );
        expect(titles).toContain('⏯ 开始 / 暂停自动开包');
        expect(titles).toContain('🎁 一键领取 (市场页)');
        autoOpener.stop();
    });

    it('注入右下角状态徽章并显示计数', async () => {
        const { autoOpener } = await importMain();

        // 徽章由 500ms 的定时器刷新, 首次渲染发生在主循环启动之前
        await vi.advanceTimersByTimeAsync(500);

        const badge = document.querySelector('.laplace-100bv-badge');
        expect(badge).not.toBeNull();
        expect(badge?.textContent).toContain('▶ 自动开包');
        autoOpener.stop();
    });

    it('按 Alt+S 切换自动开包的运行状态', async () => {
        const { autoOpener } = await importMain();
        expect(autoOpener.running).toBe(true);

        window.dispatchEvent(
            new KeyboardEvent('keydown', { key: 's', altKey: true }),
        );
        expect(autoOpener.running).toBe(false);

        window.dispatchEvent(
            new KeyboardEvent('keydown', { key: 's', altKey: true }),
        );
        expect(autoOpener.running).toBe(true);
        autoOpener.stop();
    });

    it('焦点在输入框里时快捷键不劫持', async () => {
        const { autoOpener } = await importMain();
        expect(autoOpener.running).toBe(true);

        const input = document.createElement('input');
        document.body.appendChild(input);
        input.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 's',
                altKey: true,
                bubbles: true,
            }),
        );

        expect(autoOpener.running).toBe(true);
        autoOpener.stop();
    });

    it('页面卸载时停掉主循环', async () => {
        const { autoOpener } = await importMain();
        expect(autoOpener.running).toBe(true);

        window.dispatchEvent(new Event('pagehide'));

        expect(autoOpener.running).toBe(false);
    });
});
