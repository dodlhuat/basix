import { ListenerGroup } from './listeners.js';
import { FocusTrap, getFocusable, pushDismiss } from './a11y.js';
import { escapeAttr } from './utils.js';

/** Configuration options for a SidebarNav instance. */
interface SidebarNavOptions {
    /** Selector for the toggle button. Default: '.sidebar-toggle' */
    toggleSelector?: string;
    /** Breakpoint (px) above which the sidebar is always visible. Default: 768 */
    breakpoint?: number;
    /** Minimum horizontal swipe distance (px) to trigger open/close. Default: 60 */
    swipeThreshold?: number;
    /** Width of the left-edge zone (px) that triggers open on swipe-right. Default: 20 */
    swipeEdge?: number;
    /** Base path to the SVG icon sprite. Default: 'svg-icons/' */
    iconBasePath?: string;
    /** Selector (within the sidebar) for the active nav item to scroll into view on init. Default: '.is-active' */
    activeSelector?: string;
    /** Accessible name of the drawer's close button. Default `'Close navigation'`. */
    closeLabel?: string;
}

/** Collapsible sidebar navigation with backdrop, swipe gestures, and responsive breakpoint support. */
class SidebarNav {
    private nav: HTMLElement | null;
    private backdrop: HTMLElement | null;
    private toggleBtn: HTMLElement | null;
    private closeBtn: HTMLElement | null = null;
    private opts: Required<SidebarNavOptions>;
    private touchStartX = 0;
    private touchStartY = 0;
    private focusTrap: FocusTrap | null = null;
    private releaseDismiss: (() => void) | null = null;
    private listeners = new ListenerGroup();

    public constructor(containerOrSelector: string | HTMLElement, options: SidebarNavOptions = {}) {
        const container = typeof containerOrSelector === 'string' ? document.querySelector<HTMLElement>(containerOrSelector) : containerOrSelector;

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

        this.nav?.querySelector<HTMLElement>(this.opts.activeSelector)?.scrollIntoView({ block: 'nearest' });

        const sig = { signal: this.listeners.signal };

        this.toggleBtn?.addEventListener('click', () => this.toggle(), sig);
        this.backdrop?.addEventListener('click', () => this.close(), sig);

        window.addEventListener(
            'resize',
            () => {
                if (!this.isMobile()) this.close();
                this.updateInert();
            },
            sig,
        );

        document.addEventListener(
            'touchstart',
            (e: TouchEvent) => {
                this.touchStartX = e.touches[0].clientX;
                this.touchStartY = e.touches[0].clientY;
            },
            { ...sig, passive: true },
        );

        document.addEventListener(
            'touchend',
            (e: TouchEvent) => {
                if (window.innerWidth > this.opts.breakpoint) return;
                const dx = e.changedTouches[0].clientX - this.touchStartX;
                const dy = e.changedTouches[0].clientY - this.touchStartY;
                if (Math.abs(dx) < Math.abs(dy)) return;
                if (!this.isOpen() && this.touchStartX <= this.opts.swipeEdge && dx >= this.opts.swipeThreshold) {
                    this.open();
                } else if (this.isOpen() && dx <= -this.opts.swipeThreshold) {
                    this.close();
                }
            },
            { ...sig, passive: true },
        );

        this.closeBtn = document.createElement('button');
        this.closeBtn.className = 'sidebar-close';
        this.closeBtn.setAttribute('aria-label', this.opts.closeLabel);
        this.closeBtn.innerHTML = `<svg class="icon-svg" aria-hidden="true"><use href="${escapeAttr(this.opts.iconBasePath)}icons.svg#close"/></svg>`;
        this.closeBtn.setAttribute('type', 'button');
        this.closeBtn.addEventListener('click', () => this.close(), sig);
        this.nav?.append(this.closeBtn);

        if (this.toggleBtn) {
            this.toggleBtn.setAttribute('aria-expanded', 'false');
            if (this.nav?.id) this.toggleBtn.setAttribute('aria-controls', this.nav.id);
        }
        this.updateInert();
    }

    public open(): void {
        const nav = this.nav;
        if (!nav || this.isOpen()) return;

        nav.classList.add('is-open');
        this.backdrop?.classList.add('is-visible');
        this.toggleBtn?.setAttribute('aria-expanded', 'true');
        this.updateInert();

        // Off-canvas on small screens: behave like a modal panel until closed.
        if (this.isMobile()) {
            const active = nav.querySelector<HTMLElement>(this.opts.activeSelector);
            const initialFocus = active && getFocusable(nav).includes(active) ? active : undefined;
            this.focusTrap = new FocusTrap(nav, { initialFocus });
            this.focusTrap.activate();
            this.releaseDismiss = pushDismiss(() => this.close());
        }
    }

    public close(): void {
        this.releaseDismiss?.();
        this.releaseDismiss = null;
        this.focusTrap?.deactivate();
        this.focusTrap = null;

        this.nav?.classList.remove('is-open');
        this.backdrop?.classList.remove('is-visible');
        this.toggleBtn?.setAttribute('aria-expanded', 'false');
        this.updateInert();
    }

    public toggle(): void {
        if (this.nav?.classList.contains('is-open')) {
            this.close();
        } else {
            this.open();
        }
    }

    public isOpen(): boolean {
        return this.nav?.classList.contains('is-open') ?? false;
    }

    public destroy(): void {
        this.close();
        this.listeners.destroy();
        this.closeBtn?.remove();
        if (this.nav) this.nav.inert = false;
    }

    private isMobile(): boolean {
        return window.innerWidth <= this.opts.breakpoint;
    }

    // A closed off-canvas nav is only moved off-screen; inert keeps its links out of the Tab order.
    private updateInert(): void {
        if (this.nav) this.nav.inert = this.isMobile() && !this.isOpen();
    }
}

export { SidebarNav, type SidebarNavOptions };
