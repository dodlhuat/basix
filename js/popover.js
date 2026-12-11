import { computePosition } from './position.js';
import { sanitizeHtml } from './utils.js';
import { ListenerGroup } from './listeners.js';
import { FocusTrap, pushDismiss } from './a11y.js';
const ARROW_SIZE = 6;
class Popover {
    static openPopovers = new Set();
    static idCounter = 0;
    trigger;
    opts;
    popoverEl = null;
    hoverTimer = null;
    focusTrap = null;
    releaseDismiss = null;
    listeners = new ListenerGroup();
    openListeners = null;
    constructor(triggerEl, options) {
        const el = typeof triggerEl === 'string' ? document.querySelector(triggerEl) : triggerEl;
        if (!el)
            throw new Error('Popover: trigger element not found');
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
            onOpen: options.onOpen ?? (() => { }),
            onClose: options.onClose ?? (() => { }),
        };
        this.attachTrigger();
    }
    get isOpen() {
        return this.popoverEl !== null;
    }
    open() {
        if (this.popoverEl)
            return;
        if (this.opts.triggerMode === 'click')
            Popover.closeAll();
        const popover = this.buildEl();
        this.popoverEl = popover;
        document.body.appendChild(popover);
        this.reposition();
        Popover.openPopovers.add(this);
        if (this.opts.closeOnEscape)
            this.releaseDismiss = pushDismiss(() => this.close());
        this.openListeners = new ListenerGroup();
        const openSig = { signal: this.openListeners.signal };
        if (this.opts.closeOnOutsideClick)
            document.addEventListener('pointerdown', (e) => this.onOutsideClick(e), { ...openSig, capture: true });
        if (this.opts.triggerMode === 'click') {
            this.focusTrap = new FocusTrap(popover);
            this.focusTrap.activate();
        }
        else {
            popover.addEventListener('mouseenter', () => this.cancelHoverClose(), openSig);
            popover.addEventListener('mouseleave', () => this.onMouseLeave(), openSig);
        }
        requestAnimationFrame(() => {
            if (this.popoverEl !== popover)
                return;
            popover.classList.add('is-open');
            this.opts.onOpen();
        });
    }
    close() {
        if (!this.popoverEl)
            return;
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
        this.focusTrap?.deactivate();
        this.focusTrap = null;
        const el = this.popoverEl;
        setTimeout(() => el.remove(), 200);
        this.popoverEl = null;
    }
    toggle() {
        if (this.popoverEl) {
            this.close();
        }
        else {
            this.open();
        }
    }
    destroy() {
        this.close();
        this.listeners.destroy();
    }
    static closeAll() {
        Popover.openPopovers.forEach((p) => p.close());
    }
    static initAll() {
        document.querySelectorAll('[data-popover]').forEach((trigger) => {
            const sel = trigger.getAttribute('data-popover');
            if (!sel)
                return;
            const contentEl = document.querySelector(sel);
            if (!contentEl)
                return;
            new Popover(trigger, {
                content: contentEl.innerHTML,
                placement: trigger.getAttribute('data-popover-placement') ?? 'bottom',
                align: trigger.getAttribute('data-popover-align') ?? 'center',
                triggerMode: trigger.getAttribute('data-popover-trigger') ?? 'click',
                arrow: trigger.getAttribute('data-popover-arrow') !== 'false',
            });
        });
    }
    buildEl() {
        const id = `popover-${++Popover.idCounter}`;
        const el = document.createElement('div');
        el.className = ['popover', this.opts.className].filter(Boolean).join(' ');
        el.id = id;
        el.setAttribute('role', 'dialog');
        el.setAttribute('data-arrow', String(this.opts.arrow));
        const hasStructure = /class="popover-(header|body|footer|menu)/.test(this.opts.content);
        const safeContent = sanitizeHtml(this.opts.content);
        el.innerHTML = hasStructure ? safeContent : `<div class="popover-body">${safeContent}</div>`;
        const header = el.querySelector('.popover-header');
        if (header) {
            header.id ||= `${id}-title`;
            el.setAttribute('aria-labelledby', header.id);
        }
        else {
            const triggerName = this.trigger.getAttribute('aria-label') ?? this.trigger.textContent?.trim();
            if (triggerName)
                el.setAttribute('aria-label', triggerName);
        }
        this.trigger.setAttribute('aria-expanded', 'true');
        this.trigger.setAttribute('aria-controls', id);
        return el;
    }
    reposition() {
        if (!this.popoverEl)
            return;
        const { left, top, placement, arrowOffset } = computePosition(this.trigger.getBoundingClientRect(), this.popoverEl.getBoundingClientRect(), {
            placement: this.opts.placement,
            align: this.opts.align,
            offset: this.opts.offset,
            arrowSize: this.opts.arrow ? ARROW_SIZE : undefined,
        });
        if (arrowOffset !== undefined)
            this.popoverEl.style.setProperty('--popover-arrow-offset', `${arrowOffset}px`);
        this.popoverEl.setAttribute('data-placement', placement);
        this.popoverEl.setAttribute('data-align', this.opts.align);
        this.popoverEl.style.left = `${left}px`;
        this.popoverEl.style.top = `${top}px`;
    }
    onClick() {
        this.toggle();
    }
    onMouseEnter() {
        this.cancelHoverClose();
        this.open();
    }
    onMouseLeave() {
        this.cancelHoverClose();
        this.hoverTimer = window.setTimeout(() => this.close(), 120);
    }
    cancelHoverClose() {
        if (this.hoverTimer !== null) {
            clearTimeout(this.hoverTimer);
            this.hoverTimer = null;
        }
    }
    onOutsideClick(e) {
        const t = e.target;
        if (!this.popoverEl?.contains(t) && !this.trigger.contains(t))
            this.close();
    }
    attachTrigger() {
        const sig = { signal: this.listeners.signal };
        if (this.opts.triggerMode === 'click') {
            this.trigger.addEventListener('click', () => this.onClick(), sig);
        }
        else {
            this.trigger.addEventListener('mouseenter', () => this.onMouseEnter(), sig);
            this.trigger.addEventListener('mouseleave', () => this.onMouseLeave(), sig);
            this.trigger.addEventListener('focus', () => this.onMouseEnter(), sig);
            this.trigger.addEventListener('blur', () => this.onMouseLeave(), sig);
        }
    }
}
export { Popover };
