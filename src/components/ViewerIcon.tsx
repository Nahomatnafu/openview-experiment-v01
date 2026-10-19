export type ViewerIconName = 'plus' | 'minus' | 'fullscreen' | 'exit' | 'motion' | 'close' | 'edit' | 'images';
export function ViewerIcon({ name }: { name: ViewerIconName }) {
    const paths: Record<ViewerIconName, string> = {
        plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
        fullscreen: 'M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5',
        exit: 'M3 8h5V3M21 8h-5V3M8 21v-5H3M16 21v-5h5',
        motion: 'M9 3H6v18h12V3h-3M9 3h6M10 18h4M2 8l-1 4 1 4M22 8l1 4-1 4',
        close: 'M6 6l12 12M18 6L6 18', edit: 'M4 16l-1 5 5-1L21 7l-4-4L4 16ZM14 6l4 4',
        images: 'M3 4h18v16H3V4ZM3 16l5-5 4 4 3-3 6 6M16 8h.01',
    };
    return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={paths[name]} /></svg>;
}
