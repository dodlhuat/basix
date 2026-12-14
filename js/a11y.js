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
const trapStack = [];
const dismissStack = [];
const liveRegions = new Map();
let dismissListenerInstalled = false;
class FocusTrap {
    container;
    options;
    opener = null;
    listeners = null;
    constructor(container, options = {}) {
        this.container = container;
        this.options = options;
    }
    activate() {
        if (this.listeners)
            return;
        const active = document.activeElement;
        this.opener = active instanceof HTMLElement && active !== document.body ? active : null;
        this.listeners = new ListenerGroup();
        const sig = { signal: this.listeners.signal };
        document.addEventListener('keydown', this.handleKeydown, sig);
        document.addEventListener('focusin', this.handleFocusIn, sig);
        trapStack.push(this);
        this.focusInitial();
    }
    deactivate() {
        if (!this.listeners)
            return;
        this.listeners.destroy();
        this.listeners = null;
        const index = trapStack.indexOf(this);
        if (index !== -1)
            trapStack.splice(index, 1);
        const opener = this.opener;
        this.opener = null;
        if (this.options.returnFocus === false || !opener?.isConnected)
            return;
        const active = document.activeElement;
        if (!active || active === document.body || this.container.contains(active)) {
            opener.focus({ preventScroll: true });
        }
    }
    isActive() {
        return this.listeners !== null;
    }
    isTopmost() {
        return trapStack[trapStack.length - 1] === this;
    }
    focusInitial() {
        const { initialFocus } = this.options;
        let target = null;
        if (initialFocus instanceof HTMLElement) {
            target = initialFocus;
        }
        else if (typeof initialFocus === 'string') {
            target = this.container.querySelector(initialFocus);
        }
        else if (initialFocus === undefined) {
            target = getFocusable(this.container)[0] ?? null;
        }
        this.focusOrContainer(target);
    }
    focusOrContainer(target) {
        if (target) {
            target.focus({ preventScroll: true });
            return;
        }
        if (!this.container.hasAttribute('tabindex')) {
            this.container.tabIndex = -1;
        }
        this.container.focus({ preventScroll: true });
    }
    handleKeydown = (e) => {
        if (e.key !== 'Tab' || !this.isTopmost())
            return;
        const focusable = getFocusable(this.container);
        if (focusable.length === 0) {
            e.preventDefault();
            this.focusOrContainer(null);
            return;
        }
        e.preventDefault();
        const stops = tabStops(focusable);
        const active = document.activeElement;
        const index = active && this.container.contains(active) ? stops.indexOf(tabStopOf(active, stops)) : -1;
        let next;
        if (index === -1)
            next = e.shiftKey ? stops[stops.length - 1] : stops[0];
        else
            next = stops[(index + (e.shiftKey ? stops.length - 1 : 1)) % stops.length];
        next.focus();
    };
    handleFocusIn = (e) => {
        if (!this.isTopmost())
            return;
        const target = e.target;
        if (target && !this.container.contains(target)) {
            this.focusOrContainer(getFocusable(this.container)[0] ?? null);
        }
    };
}
class RovingFocus {
    container;
    options;
    listeners = new ListenerGroup();
    constructor(container, options) {
        this.container = container;
        this.options = { orientation: 'both', loop: true, ...options };
        this.container.addEventListener('keydown', this.handleKeydown, { signal: this.listeners.signal });
        this.container.addEventListener('focusin', this.handleFocusIn, { signal: this.listeners.signal });
        this.update();
    }
    update() {
        const items = this.getItems();
        const current = items.find((item) => item.getAttribute('tabindex') === '0') ?? items[0];
        items.forEach((item) => (item.tabIndex = item === current ? 0 : -1));
    }
    focus(item) {
        this.getItems().forEach((other) => (other.tabIndex = other === item ? 0 : -1));
        item.focus();
    }
    destroy() {
        this.listeners.destroy();
    }
    getItems() {
        return Array.from(this.container.querySelectorAll(this.options.selector)).filter((item) => !item.hasAttribute('disabled') && item.getAttribute('aria-disabled') !== 'true' && isVisible(item));
    }
    handleFocusIn = (e) => {
        const item = e.target?.closest(this.options.selector);
        if (item && this.container.contains(item) && item.tabIndex !== 0) {
            this.getItems().forEach((other) => (other.tabIndex = other === item ? 0 : -1));
        }
    };
    handleKeydown = (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey)
            return;
        const items = this.getItems();
        const current = e.target?.closest(this.options.selector);
        const index = current ? items.indexOf(current) : -1;
        if (index === -1)
            return;
        const { orientation, loop } = this.options;
        const horizontal = orientation !== 'vertical';
        const vertical = orientation !== 'horizontal';
        const rtl = getComputedStyle(this.container).direction === 'rtl';
        let next = null;
        switch (e.key) {
            case 'ArrowRight':
                if (horizontal)
                    next = index + (rtl ? -1 : 1);
                break;
            case 'ArrowLeft':
                if (horizontal)
                    next = index + (rtl ? 1 : -1);
                break;
            case 'ArrowDown':
                if (vertical)
                    next = index + 1;
                break;
            case 'ArrowUp':
                if (vertical)
                    next = index - 1;
                break;
            case 'Home':
                next = 0;
                break;
            case 'End':
                next = items.length - 1;
                break;
        }
        if (next === null)
            return;
        e.preventDefault();
        if (loop) {
            next = (next + items.length) % items.length;
        }
        else {
            next = Math.min(Math.max(next, 0), items.length - 1);
        }
        this.focus(items[next]);
        this.options.onMove?.(items[next]);
    };
}
function isVisible(el) {
    if (el.closest('[hidden], [inert]'))
        return false;
    return typeof el.checkVisibility === 'function' ? el.checkVisibility({ visibilityProperty: true }) : true;
}
function isRadio(el) {
    return el.tagName === 'INPUT' && el.type === 'radio' && !!el.name;
}
function sameRadioGroup(a, b) {
    return a.name === b.name && a.form === b.form;
}
function tabStops(focusable) {
    return focusable.filter((el) => {
        if (!isRadio(el))
            return true;
        const group = focusable.filter((other) => isRadio(other) && sameRadioGroup(other, el));
        return (group.find((radio) => radio.checked) ?? group[0]) === el;
    });
}
function tabStopOf(el, stops) {
    if (stops.includes(el) || !isRadio(el))
        return el;
    return stops.find((stop) => isRadio(stop) && sameRadioGroup(stop, el)) ?? el;
}
function getFocusable(container) {
    return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => el.tabIndex >= 0 && el.getAttribute('aria-hidden') !== 'true' && isVisible(el));
}
function pushDismiss(handler) {
    if (!dismissListenerInstalled) {
        window.addEventListener('keydown', handleDismissKey);
        dismissListenerInstalled = true;
    }
    dismissStack.push(handler);
    return () => {
        const index = dismissStack.lastIndexOf(handler);
        if (index !== -1)
            dismissStack.splice(index, 1);
    };
}
function handleDismissKey(e) {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing)
        return;
    const handler = dismissStack[dismissStack.length - 1];
    if (!handler)
        return;
    e.preventDefault();
    handler(e);
}
function announce(message, politeness = 'polite') {
    let region = liveRegions.get(politeness);
    if (!region || !region.isConnected) {
        region = document.createElement('div');
        region.className = 'visually-hidden';
        region.setAttribute('aria-live', politeness);
        region.setAttribute('aria-atomic', 'true');
        document.body.appendChild(region);
        liveRegions.set(politeness, region);
    }
    const target = region;
    target.textContent = '';
    window.setTimeout(() => {
        target.textContent = message;
    }, 50);
}
export { FocusTrap, RovingFocus, getFocusable, pushDismiss, announce };
