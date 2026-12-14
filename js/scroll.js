class Scroll {
    static to(target, options = {}) {
        const fixedHeader = document.querySelector('.main-header');
        const offset = fixedHeader ? fixedHeader.offsetHeight : 0;
        const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        const settings = {
            behavior: reduceMotion ? 'auto' : 'smooth',
            offset,
            block: 'start',
            ...options,
        };
        const el = typeof target === 'string' ? document.querySelector(target) : target;
        if (!el)
            return;
        const rect = el.getBoundingClientRect();
        const scrollTop = window.scrollY;
        const offsetTop = rect.top + scrollTop - settings.offset;
        window.scrollTo({
            top: offsetTop,
            behavior: settings.behavior,
        });
    }
}
window.Scroll = Scroll;
export { Scroll };
