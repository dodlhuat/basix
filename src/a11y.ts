import { ListenerGroup } from './listeners.js';

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'area[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'iframe',
    'audio[controls]',
    'video[controls]',
    'summary',
    '[contenteditable]:not([contenteditable="false"])',
    '[tabindex]:not([tabindex="-1"])',
].join(',');

// Open traps and Escape handlers, innermost last: only the topmost one reacts.
const trapStack: FocusTrap[] = [];
const dismissStack: DismissHandler[] = [];
const liveRegions = new Map<Politeness, HTMLElement>();
let dismissListenerInstalled = false;

type Politeness = 'polite' | 'assertive';
type DismissHandler = (event: KeyboardEvent) => void;
type RovingOrientation = 'horizontal' | 'vertical' | 'both';

/** Options for a FocusTrap. */
interface FocusTrapOptions {
    /** Element (or selector inside the container) to focus on activate. Default: the first focusable element, else the container. */
    initialFocus?: HTMLElement | string | null;
    /** Return focus to the element that was focused before `activate()`. Default `true`. */
    returnFocus?: boolean;
}

/** Options for a RovingFocus group. */
interface RovingFocusOptions {
    /** Selector of the items inside the container. */
    selector: string;
    /** Which arrow keys move focus. Default `'both'`. */
    orientation?: RovingOrientation;
    /** Wrap from the last item to the first and back. Default `true`. */
    loop?: boolean;
    /** Called after an item received focus through the keyboard. */
    onMove?: (item: HTMLElement) => void;
}

/** Keeps Tab and Shift+Tab inside a container and restores focus to the opener when released. */
class FocusTrap {
    private readonly container: HTMLElement;
    private readonly options: FocusTrapOptions;
    private opener: HTMLElement | null = null;
    private listeners: ListenerGroup | null = null;

    public constructor(container: HTMLElement, options: FocusTrapOptions = {}) {
        this.container = container;
        this.options = options;
    }

    public activate(): void {
        if (this.listeners) return;

        const active = document.activeElement;
        this.opener = active instanceof HTMLElement && active !== document.body ? active : null;

        this.listeners = new ListenerGroup();
        const sig = { signal: this.listeners.signal };
        document.addEventListener('keydown', this.handleKeydown, sig);
        document.addEventListener('focusin', this.handleFocusIn, sig);
        trapStack.push(this);

        this.focusInitial();
    }

    public deactivate(): void {
        if (!this.listeners) return;

        this.listeners.destroy();
        this.listeners = null;
        const index = trapStack.indexOf(this);
        if (index !== -1) trapStack.splice(index, 1);

        const opener = this.opener;
        this.opener = null;
        if (this.options.returnFocus === false || !opener?.isConnected) return;

        // Only take focus back if it is still inside the trap (or lost), never from something the user chose meanwhile.
        const active = document.activeElement;
        if (!active || active === document.body || this.container.contains(active)) {
            opener.focus({ preventScroll: true });
        }
    }

    public isActive(): boolean {
        return this.listeners !== null;
    }

    private isTopmost(): boolean {
        return trapStack[trapStack.length - 1] === this;
    }

    private focusInitial(): void {
        const { initialFocus } = this.options;
        let target: HTMLElement | null = null;

        if (initialFocus instanceof HTMLElement) {
            target = initialFocus;
        } else if (typeof initialFocus === 'string') {
            target = this.container.querySelector<HTMLElement>(initialFocus);
        } else if (initialFocus === undefined) {
            target = getFocusable(this.container)[0] ?? null;
        }

        this.focusOrContainer(target);
    }

    private focusOrContainer(target: HTMLElement | null): void {
        if (target) {
            target.focus({ preventScroll: true });
            return;
        }
        if (!this.container.hasAttribute('tabindex')) {
            this.container.tabIndex = -1;
        }
        this.container.focus({ preventScroll: true });
    }

    private handleKeydown = (e: KeyboardEvent): void => {
        if (e.key !== 'Tab' || !this.isTopmost()) return;

        const focusable = getFocusable(this.container);
        if (focusable.length === 0) {
            e.preventDefault();
            this.focusOrContainer(null);
            return;
        }

        // The trap moves focus itself on every Tab instead of relying on the browser's order: Safari skips
        // buttons by default and would otherwise Tab out of the page into the browser toolbar.
        e.preventDefault();
        const stops = tabStops(focusable);
        const active = document.activeElement;
        const index = active && this.container.contains(active) ? stops.indexOf(tabStopOf(active as HTMLElement, stops)) : -1;

        let next: HTMLElement;
        if (index === -1) next = e.shiftKey ? stops[stops.length - 1] : stops[0];
        else next = stops[(index + (e.shiftKey ? stops.length - 1 : 1)) % stops.length];
        next.focus();
    };

    private handleFocusIn = (e: FocusEvent): void => {
        if (!this.isTopmost()) return;
        const target = e.target as Node | null;
        if (target && !this.container.contains(target)) {
            this.focusOrContainer(getFocusable(this.container)[0] ?? null);
        }
    };
}

/** Arrow-key navigation between items with a single Tab stop (roving tabindex). */
class RovingFocus {
    private readonly container: HTMLElement;
    private readonly options: Required<Omit<RovingFocusOptions, 'onMove'>> & Pick<RovingFocusOptions, 'onMove'>;
    private readonly listeners = new ListenerGroup();

    public constructor(container: HTMLElement, options: RovingFocusOptions) {
        this.container = container;
        this.options = { orientation: 'both', loop: true, ...options };
        this.container.addEventListener('keydown', this.handleKeydown, { signal: this.listeners.signal });
        this.container.addEventListener('focusin', this.handleFocusIn, { signal: this.listeners.signal });
        this.update();
    }

    /** Re-reads the items, e.g. after they changed. Keeps the current Tab stop if it still exists. */
    public update(): void {
        const items = this.getItems();
        const current = items.find((item) => item.getAttribute('tabindex') === '0') ?? items[0];
        items.forEach((item) => (item.tabIndex = item === current ? 0 : -1));
    }

    /** Moves the Tab stop to `item` and focuses it. */
    public focus(item: HTMLElement): void {
        this.getItems().forEach((other) => (other.tabIndex = other === item ? 0 : -1));
        item.focus();
    }

    public destroy(): void {
        this.listeners.destroy();
    }

    private getItems(): HTMLElement[] {
        return Array.from(this.container.querySelectorAll<HTMLElement>(this.options.selector)).filter(
            (item) => !item.hasAttribute('disabled') && item.getAttribute('aria-disabled') !== 'true' && isVisible(item),
        );
    }

    private handleFocusIn = (e: FocusEvent): void => {
        const item = (e.target as HTMLElement | null)?.closest<HTMLElement>(this.options.selector);
        if (item && this.container.contains(item) && item.tabIndex !== 0) {
            this.getItems().forEach((other) => (other.tabIndex = other === item ? 0 : -1));
        }
    };

    private handleKeydown = (e: KeyboardEvent): void => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;

        const items = this.getItems();
        const current = (e.target as HTMLElement | null)?.closest<HTMLElement>(this.options.selector);
        const index = current ? items.indexOf(current) : -1;
        if (index === -1) return;

        const { orientation, loop } = this.options;
        const horizontal = orientation !== 'vertical';
        const vertical = orientation !== 'horizontal';
        const rtl = getComputedStyle(this.container).direction === 'rtl';
        let next: number | null = null;

        switch (e.key) {
            case 'ArrowRight':
                if (horizontal) next = index + (rtl ? -1 : 1);
                break;
            case 'ArrowLeft':
                if (horizontal) next = index + (rtl ? 1 : -1);
                break;
            case 'ArrowDown':
                if (vertical) next = index + 1;
                break;
            case 'ArrowUp':
                if (vertical) next = index - 1;
                break;
            case 'Home':
                next = 0;
                break;
            case 'End':
                next = items.length - 1;
                break;
        }

        if (next === null) return;
        e.preventDefault();

        if (loop) {
            next = (next + items.length) % items.length;
        } else {
            next = Math.min(Math.max(next, 0), items.length - 1);
        }

        this.focus(items[next]);
        this.options.onMove?.(items[next]);
    };
}

function isVisible(el: HTMLElement): boolean {
    if (el.closest('[hidden], [inert]')) return false;
    return typeof el.checkVisibility === 'function' ? el.checkVisibility({ visibilityProperty: true }) : true;
}

// A radio group is one Tab stop, like natively: its checked radio, else its first one.
// Tag checks instead of instanceof, which fails for elements from another realm (iframes, test DOMs).
function isRadio(el: Element): el is HTMLInputElement {
    return el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'radio' && !!(el as HTMLInputElement).name;
}

function sameRadioGroup(a: HTMLInputElement, b: HTMLInputElement): boolean {
    return a.name === b.name && a.form === b.form;
}

function tabStops(focusable: HTMLElement[]): HTMLElement[] {
    return focusable.filter((el) => {
        if (!isRadio(el)) return true;
        const group = focusable.filter((other): other is HTMLInputElement => isRadio(other) && sameRadioGroup(other, el));
        return (group.find((radio) => radio.checked) ?? group[0]) === el;
    });
}

// The stop that stands for `el`: the element itself, or the Tab stop of its radio group.
function tabStopOf(el: HTMLElement, stops: HTMLElement[]): HTMLElement {
    if (stops.includes(el) || !isRadio(el)) return el;
    return stops.find((stop) => isRadio(stop) && sameRadioGroup(stop, el)) ?? el;
}

/** Focusable, visible elements inside `container`, in DOM order. */
function getFocusable(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.tabIndex >= 0 && el.getAttribute('aria-hidden') !== 'true' && isVisible(el),
    );
}

/**
 * Registers an Escape handler for an open overlay. Only the most recently registered one runs, so nested
 * overlays close one at a time. Escape that another handler already consumed (`preventDefault()`) is ignored.
 * Returns a function that unregisters the handler.
 */
function pushDismiss(handler: DismissHandler): () => void {
    if (!dismissListenerInstalled) {
        window.addEventListener('keydown', handleDismissKey);
        dismissListenerInstalled = true;
    }
    dismissStack.push(handler);

    return () => {
        const index = dismissStack.lastIndexOf(handler);
        if (index !== -1) dismissStack.splice(index, 1);
    };
}

function handleDismissKey(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
    const handler = dismissStack[dismissStack.length - 1];
    if (!handler) return;
    e.preventDefault();
    handler(e);
}

/** Announces `message` to screen readers through a shared, visually hidden live region. */
function announce(message: string, politeness: Politeness = 'polite'): void {
    let region = liveRegions.get(politeness);
    if (!region || !region.isConnected) {
        region = document.createElement('div');
        region.className = 'visually-hidden';
        region.setAttribute('aria-live', politeness);
        region.setAttribute('aria-atomic', 'true');
        document.body.appendChild(region);
        liveRegions.set(politeness, region);
    }

    // Clearing first makes a repeated message count as a change; the delay lets a new region register.
    const target = region;
    target.textContent = '';
    window.setTimeout(() => {
        target.textContent = message;
    }, 50);
}

export { FocusTrap, RovingFocus, getFocusable, pushDismiss, announce };
export type { FocusTrapOptions, RovingFocusOptions, RovingOrientation, Politeness, DismissHandler };
