import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPhoneMotion, type MotionState } from './motion';

afterEach(() => vi.useRealTimers());
function setup(extra: Partial<Parameters<typeof createPhoneMotion>[0]> = {}) {
    const states: MotionState[] = [];
    let frame: (valid: boolean) => void = () => {};
    const start = vi.fn(), stop = vi.fn(), unsubscribe = vi.fn();
    const controller = createPhoneMotion({ supported: true, automatic: true, start, stop,
        subscribe: callback => { frame = callback; return unsubscribe; }, changed: state => states.push(state), ...extra });
    return { controller, states, start, stop, unsubscribe, frame: (valid: boolean) => frame(valid) };
}
describe('phone motion permission and sensor lifecycle', () => {
    it('starts automatically but only claims active after valid sensor readings', () => {
        const x = setup(); x.controller.initialize(); expect(x.start).toHaveBeenCalledOnce();
        expect(x.states.at(-1)).toBe('waiting'); x.frame(false); expect(x.states.at(-1)).toBe('waiting');
        x.frame(true); expect(x.states.at(-1)).toBe('active'); x.controller.dispose(); expect(x.unsubscribe).toHaveBeenCalled();
    });
    it('does not request iOS permission automatically and handles denial', async () => {
        const requestPermission = vi.fn(async () => 'denied'); const x = setup({ requestPermission });
        x.controller.initialize(); expect(requestPermission).not.toHaveBeenCalled(); expect(x.states.at(-1)).toBe('permission');
        await x.controller.enable(); expect(x.states.at(-1)).toBe('denied'); expect(x.start).not.toHaveBeenCalled();
    });
    it('starts after an explicit permission grant and pauses for precise editing', async () => {
        const x = setup({ requestPermission: async () => 'granted' }); await x.controller.enable(); x.frame(true);
        x.controller.pause(true); expect(x.states.at(-1)).toBe('paused');
        x.controller.pause(false); expect(x.start).toHaveBeenCalledTimes(2);
        x.controller.disable(); x.controller.pause(true); x.controller.pause(false); expect(x.states.at(-1)).toBe('off');
    });
    it('does not invent support on desktops or devices with no readings', () => {
        vi.useFakeTimers(); const absent = setup({ supported: false }); absent.controller.initialize();
        expect(absent.states.at(-1)).toBe('unavailable'); expect(absent.start).not.toHaveBeenCalled();
        const silent = setup(); silent.controller.initialize(); vi.advanceTimersByTime(5000);
        expect(silent.states.at(-1)).toBe('unavailable'); expect(silent.unsubscribe).toHaveBeenCalled();
    });
    it('cannot restart after disposal while permission is pending', async () => {
        let resolve!: (value: string) => void;
        const x = setup({ requestPermission: () => new Promise(r => { resolve = r; }) });
        const pending = x.controller.enable(); x.controller.dispose(); resolve('granted'); await pending;
        expect(x.start).not.toHaveBeenCalled();
    });
    it('respects reduced-motion initialization through scene and editor changes', async () => {
        const x = setup({ automatic: false }); x.controller.initialize();
        x.controller.pause(true); x.controller.pause(false); expect(x.start).not.toHaveBeenCalled();
        await x.controller.enable(); expect(x.start).toHaveBeenCalledOnce(); x.controller.dispose();
    });
    it('ignores queued sensor readings after the user disables motion', () => {
        const x = setup(); x.controller.initialize(); x.controller.disable(); x.frame(true);
        expect(x.states.at(-1)).toBe('off'); x.controller.dispose();
    });
});
