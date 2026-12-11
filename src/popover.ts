import { computePosition } from './position.js';
import type { Placement } from './position.js';
import { sanitizeHtml } from './utils.js';
import { ListenerGroup } from './listeners.js';
import { FocusTrap, pushDismiss } from './a11y.js';

type PopoverPlacement = Placement | 'auto';
type PopoverAlign = 'start' | 'center' | 'end';
type PopoverTrigger = 'click' | 'hover';

/** Configuration options for a Popover instance. */
interface PopoverOptions {
    content: string;
    placement?: PopoverPlacement;
    align?: PopoverAlign;
    offset?: number;
    arrow?: boolean;
    triggerMode?: PopoverTrigger;
    closeOnOutsideClick?: boolean;
    closeOnEscape?: boolean;
    className?: string;
    onOpen?: () => void;
    onClose?: () => void;
}

const ARROW_SIZE = 6;

/** Anchored popover triggered by click or hover, with auto-placement and optional arrow. */
class Popover {
    private static openPopovers: Set<Popover> = new Set();
    private static idCounter = 0;

    private readonly trigger: HTMLElement;
    private readonly opts: Required<PopoverOptions>;
    private popoverEl: HTMLElement | null = null;
    private hoverTimer: number | null = null;
    private focusTrap: FocusTrap | null = null;
    private releaseDismiss: (() => void) | null = null;
    private listeners = new ListenerGroup();
    private openListeners: ListenerGroup | null = null;

    public constructor(triggerEl: HTMLElement | string, options: PopoverOptions) {
        const el = typeof triggerEl === 'string' ? document.querySelector<HTMLElement>(triggerEl) : triggerEl;
        if (!el) throw new Error('Popover: trigger element not found');

        this.trigger = el;
        this.opts = {
            content: options.content,
            placement: options.placement ?? 'bottom',
            align: options.align ?? 'center',
            offset: options.offset ?? 8,
            arrow: options.arrow ?? true,
            triggerMode: options.triggerMode ?? 'click',
            closeOnOutsideClick: options.closeOnOutsideClick ?? true,
            closeOnEscape: options.closeOnEscape ?? true,
            className: options.className ?? '',
            onOpen: options.onOpen ?? (() => {}),
            onClose: options.onClose ?? (() => {}),
        };

        this.attachTrigger();
    }

    public get isOpen(): boolean {
        return this.popoverEl !== null;
    }

    public open(): void {
        if (this.popoverEl) return;
        if (this.opts.triggerMode === 'click') Popover.closeAll();

        const popover = this.buildEl();
        this.popoverEl = popover;
        document.body.appendChild(popover);
        this.reposition();
        Popover.openPopovers.add(this);

        // Bound right away: Escape pressed during the opening frame must already close it.
        if (this.opts.closeOnEscape) this.releaseDismiss = pushDismiss(() => this.close());

        this.openListeners = new ListenerGroup();
        const openSig = { signal: this.openListeners.signal };
        if (this.opts.closeOnOutsideClick) document.addEventListener('pointerdown', (e) => this.onOutsideClick(e), { ...openSig, capture: true });

        // Hover-triggered popovers (tooltips, previews) must never steal keyboard focus just because the pointer
        // passed over the trigger; the pointer may move onto them without closing them.
        if (this.opts.triggerMode === 'click') {
            this.focusTrap = new FocusTrap(popover);
            this.focusTrap.activate();
        } else {
            popover.addEventListener('mouseenter', () => this.cancelHoverClose(), openSig);
            popover.addEventListener('mouseleave', () => this.onMouseLeave(), openSig);
        }

        requestAnimationFrame(() => {
            if (this.popoverEl !== popover) return;
            popover.classList.add('is-open');
            this.opts.onOpen();
        });
    }

    public close(): void {
        if (!this.popoverEl) return;

        this.popoverEl.classList.remove('is-open');
        Popover.openPopovers.delete(this);
        this.opts.onClose();

        this.openListeners?.destroy();
        this.openListeners = null;
        this.releaseDismiss?.();
        this.releaseDismiss = null;
        this.cancelHoverClose();

        this.trigger.removeAttribute('aria-expanded');
        this.trigger.removeAttribute('aria-controls');

        // Returns focus to the trigger while the popover is still in the DOM and focus is inside it.
        this.focusTrap?.deactivate();
        this.focusTrap = null;

        const el = this.popoverEl;
        setTimeout(() => el.remove(), 200);
        this.popoverEl = null;
    }

    public toggle(): void {
        if (this.popoverEl) {
            this.close();
        } else {
            this.open();
        }
    }

    public destroy(): void {
        this.close();
        this.listeners.destroy();
    }

    public static closeAll(): void {
        Popover.openPopovers.forEach((p) => p.close());
    }

    /** Declarative init — reads [data-popover="#selector"] attributes */
    public static initAll(): void {
        document.querySelectorAll<HTMLElement>('[data-popover]').forEach((trigger) => {
            const sel = trigger.getAttribute('data-popover');
            if (!sel) return;
            const contentEl = document.querySelector(sel);
            if (!contentEl) return;

            new Popover(trigger, {
                content: (contentEl as HTMLElement).innerHTML,
                placement: (trigger.getAttribute('data-popover-placement') as PopoverPlacement) ?? 'bottom',
                align: (trigger.getAttribute('data-popover-align') as PopoverAlign) ?? 'center',
                triggerMode: (trigger.getAttribute('data-popover-trigger') as PopoverTrigger) ?? 'click',
                arrow: trigger.getAttribute('data-popover-arrow') !== 'false',
            });
        });
    }

    private buildEl(): HTMLElement {
        const id = `popover-${++Popover.idCounter}`;
        const el = document.createElement('div');
        el.className = ['popover', this.opts.className].filter(Boolean).join(' ');
        el.id = id;
        el.setAttribute('role', 'dialog');
        el.setAttribute('data-arrow', String(this.opts.arrow));

        const hasStructure = /class="popover-(header|body|footer|menu)/.test(this.opts.content);
        const safeContent = sanitizeHtml(this.opts.content);
        el.innerHTML = hasStructure ? safeContent : `<div class="popover-body">${safeContent}</div>`;

        // Named by its header, else by the trigger's own name.
        const header = el.querySelector<HTMLElement>('.popover-header');
        if (header) {
            header.id ||= `${id}-title`;
            el.setAttribute('aria-labelledby', header.id);
        } else {
            const triggerName = this.trigger.getAttribute('aria-label') ?? this.trigger.textContent?.trim();
            if (triggerName) el.setAttribute('aria-label', triggerName);
        }

        this.trigger.setAttribute('aria-expanded', 'true');
        this.trigger.setAttribute('aria-controls', id);

        return el;
    }

    private reposition(): void {
        if (!this.popoverEl) return;

        const { left, top, placement, arrowOffset } = computePosition(this.trigger.getBoundingClientRect(), this.popoverEl.getBoundingClientRect(), {
            placement: this.opts.placement,
            align: this.opts.align,
            offset: this.opts.offset,
            arrowSize: this.opts.arrow ? ARROW_SIZE : undefined,
        });

        if (arrowOffset !== undefined) this.popoverEl.style.setProperty('--popover-arrow-offset', `${arrowOffset}px`);

        this.popoverEl.setAttribute('data-placement', placement);
        this.popoverEl.setAttribute('data-align', this.opts.align);
        this.popoverEl.style.left = `${left}px`;
        this.popoverEl.style.top = `${top}px`;
    }

    private onClick(): void {
        this.toggle();
    }

    private onMouseEnter(): void {
        this.cancelHoverClose();
        this.open();
    }

    private onMouseLeave(): void {
        this.cancelHoverClose();
        this.hoverTimer = window.setTimeout(() => this.close(), 120);
    }

    private cancelHoverClose(): void {
        if (this.hoverTimer !== null) {
            clearTimeout(this.hoverTimer);
            this.hoverTimer = null;
        }
    }

    private onOutsideClick(e: Event): void {
        const t = e.target as Node;
        if (!this.popoverEl?.contains(t) && !this.trigger.contains(t)) this.close();
    }

    private attachTrigger(): void {
        const sig = { signal: this.listeners.signal };
        if (this.opts.triggerMode === 'click') {
            this.trigger.addEventListener('click', () => this.onClick(), sig);
        } else {
            this.trigger.addEventListener('mouseenter', () => this.onMouseEnter(), sig);
            this.trigger.addEventListener('mouseleave', () => this.onMouseLeave(), sig);
            // Keyboard users get hover popovers on focus, like tooltips.
            this.trigger.addEventListener('focus', () => this.onMouseEnter(), sig);
            this.trigger.addEventListener('blur', () => this.onMouseLeave(), sig);
        }
    }
}

export { Popover };
export type { PopoverOptions, PopoverPlacement, PopoverAlign, PopoverTrigger };
