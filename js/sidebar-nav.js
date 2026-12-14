import { ListenerGroup } from './listeners.js';
import { FocusTrap, getFocusable, pushDismiss } from './a11y.js';
import { escapeAttr } from './utils.js';
class SidebarNav {
    nav;
    backdrop;
    toggleBtn;
    closeBtn = null;
    opts;
    touchStartX = 0;
    touchStartY = 0;
    focusTrap = null;
    releaseDismiss = null;
    listeners = new ListenerGroup();
    constructor(containerOrSelector, options = {}) {
        const container = typeof containerOrSelector === 'string' ? document.querySelector(containerOrSelector) : containerOrSelector;
        this.opts = {
            toggleSelector: options.toggleSelector ?? '.sidebar-toggle',
            breakpoint: options.breakpoint ?? 768,
            swipeThreshold: options.swipeThreshold ?? 60,
            swipeEdge: options.swipeEdge ?? 20,
            iconBasePath: options.iconBasePath ?? 'svg-icons/',
            activeSelector: options.activeSelector ?? '.is-active',
            closeLabel: options.closeLabel ?? 'Close navigation',
        };
        this.nav = container?.querySelector('.sidebar-nav') ?? null;
        this.backdrop = container?.querySelector('.sidebar-backdrop') ?? null;
        this.toggleBtn = document.querySelector(this.opts.toggleSelector);
        this.nav?.querySelector(this.opts.activeSelector)?.scrollIntoView({ block: 'nearest' });
        const sig = { signal: this.listeners.signal };
        this.toggleBtn?.addEventListener('click', () => this.toggle(), sig);
        this.backdrop?.addEventListener('click', () => this.close(), sig);
        window.addEventListener('resize', () => {
            if (!this.isMobile())
                this.close();
            this.updateInert();
        }, sig);
        document.addEventListener('touchstart', (e) => {
            this.touchStartX = e.touches[0].clientX;
            this.touchStartY = e.touches[0].clientY;
        }, { ...sig, passive: true });
        document.addEventListener('touchend', (e) => {
            if (window.innerWidth > this.opts.breakpoint)
                return;
            const dx = e.changedTouches[0].clientX - this.touchStartX;
            const dy = e.changedTouches[0].clientY - this.touchStartY;
            if (Math.abs(dx) < Math.abs(dy))
                return;
            if (!this.isOpen() && this.touchStartX <= this.opts.swipeEdge && dx >= this.opts.swipeThreshold) {
                this.open();
            }
            else if (this.isOpen() && dx <= -this.opts.swipeThreshold) {
                this.close();
            }
        }, { ...sig, passive: true });
        this.closeBtn = document.createElement('button');
        this.closeBtn.className = 'sidebar-close';
        this.closeBtn.setAttribute('aria-label', this.opts.closeLabel);
        this.closeBtn.innerHTML = `<svg class="icon-svg" aria-hidden="true"><use href="${escapeAttr(this.opts.iconBasePath)}icons.svg#close"/></svg>`;
        this.closeBtn.setAttribute('type', 'button');
        this.closeBtn.addEventListener('click', () => this.close(), sig);
        this.nav?.append(this.closeBtn);
        if (this.toggleBtn) {
            this.toggleBtn.setAttribute('aria-expanded', 'false');
            if (this.nav?.id)
                this.toggleBtn.setAttribute('aria-controls', this.nav.id);
        }
        this.updateInert();
    }
    open() {
        const nav = this.nav;
        if (!nav || this.isOpen())
            return;
        nav.classList.add('is-open');
        this.backdrop?.classList.add('is-visible');
        this.toggleBtn?.setAttribute('aria-expanded', 'true');
        this.updateInert();
        if (this.isMobile()) {
            const active = nav.querySelector(this.opts.activeSelector);
            const initialFocus = active && getFocusable(nav).includes(active) ? active : undefined;
            this.focusTrap = new FocusTrap(nav, { initialFocus });
            this.focusTrap.activate();
            this.releaseDismiss = pushDismiss(() => this.close());
        }
    }
    close() {
        this.releaseDismiss?.();
        this.releaseDismiss = null;
        this.focusTrap?.deactivate();
        this.focusTrap = null;
        this.nav?.classList.remove('is-open');
        this.backdrop?.classList.remove('is-visible');
        this.toggleBtn?.setAttribute('aria-expanded', 'false');
        this.updateInert();
    }
    toggle() {
        if (this.nav?.classList.contains('is-open')) {
            this.close();
        }
        else {
            this.open();
        }
    }
    isOpen() {
        return this.nav?.classList.contains('is-open') ?? false;
    }
    destroy() {
        this.close();
        this.listeners.destroy();
        this.closeBtn?.remove();
        if (this.nav)
            this.nav.inert = false;
    }
    isMobile() {
        return window.innerWidth <= this.opts.breakpoint;
    }
    updateInert() {
        if (this.nav)
            this.nav.inert = this.isMobile() && !this.isOpen();
    }
}
export { SidebarNav };
