export type MotionState = 'permission' | 'waiting' | 'active' | 'off' | 'paused' | 'unavailable' | 'denied';
interface MotionOptions {
    supported: boolean;
    requestPermission?: () => Promise<string>;
    start(): void;
    stop(): void;
    subscribe(callback: (valid: boolean) => void): () => void;
    changed(state: MotionState): void;
    automatic: boolean;
}

/** Sensor state only: an enabled listener is not evidence of working hardware. */
export function createPhoneMotion(options: MotionOptions) {
    let wanted = options.automatic, paused = false, disposed = false, generation = 0;
    let permitted = !options.requestPermission;
    let unsubscribe: (() => void) | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const report = (state: MotionState) => { if (!disposed) options.changed(state); };
    function stop() { generation++; clearTimeout(timer); unsubscribe?.(); unsubscribe = undefined; options.stop(); }
    function start() {
        stop();
        if (!options.supported) { report('unavailable'); return; }
        if (paused) { report('paused'); return; }
        if (!wanted) { report('off'); return; }
        if (!permitted) { report('permission'); return; }
        report('waiting');
        let received = false;
        const running = generation;
        unsubscribe = options.subscribe(valid => {
            if (!valid || disposed || running !== generation) return;
            received = true; clearTimeout(timer); report('active');
        });
        try { options.start(); } catch { stop(); report('unavailable'); return; }
        timer = setTimeout(() => { if (!received) { stop(); report('unavailable'); } }, 5000);
    }
    return {
        initialize() { if (options.automatic) start(); else report(options.supported ? 'off' : 'unavailable'); },
        async enable() {
            wanted = true;
            const attempt = ++generation;
            if (!permitted && options.requestPermission) {
                try { permitted = await options.requestPermission() === 'granted'; }
                catch { permitted = false; }
                if (disposed || attempt !== generation) return;
                if (!permitted) { report('denied'); return; }
            }
            if (!disposed) start();
        },
        disable() { wanted = false; stop(); report('off'); },
        pause(value: boolean) { if (paused === value) return; paused = value; start(); },
        dispose() { disposed = true; stop(); },
    };
}
