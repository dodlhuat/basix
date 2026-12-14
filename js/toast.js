import { escapeHtml, closeButtonHtml, setState } from './utils.js';
import { ListenerGroup } from './listeners.js';
const LIVE_REGIONS = {
    polite: { role: 'status', live: 'polite' },
    assertive: { role: 'alert', live: 'assertive' },
};
class Toast {
    content;
    header;
    type;
    closeable;
    iconBasePath;
    closureIcon;
    template;
    toastElement = null;
    timerId = null;
    openListeners = null;
    hovered = false;
    focused = false;
    constructor(contentOrOptions, header = '', type, closeable = true) {
        if (typeof contentOrOptions === 'object') {
            this.content = contentOrOptions.content;
            this.header = contentOrOptions.header ?? '';
            this.type = contentOrOptions.type;
            this.closeable = contentOrOptions.closeable ?? true;
            this.iconBasePath = contentOrOptions.iconBasePath ?? 'svg-icons/';
            this.closureIcon = closeButtonHtml(this.iconBasePath, contentOrOptions.closeLabel ?? 'Close');
        }
        else {
            this.content = contentOrOptions;
            this.header = header;
            this.type = type;
            this.closeable = closeable;
            this.iconBasePath = 'svg-icons/';
            this.closureIcon = closeButtonHtml(this.iconBasePath, 'Close');
        }
        this.template = this.buildTemplate();
    }
    show(ms) {
        const div = document.createElement('div');
        div.className = 'toast';
        if (this.type) {
            div.classList.add(this.type);
        }
        div.innerHTML = this.template;
        this.toastElement = div;
        const { region, created } = this.getLiveRegion();
        if (created) {
            requestAnimationFrame(() => {
                if (this.toastElement === div)
                    region.appendChild(div);
            });
        }
        else {
            region.appendChild(div);
        }
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                if (this.toastElement)
                    setState(this.toastElement, 'visible', true, 'show');
                this.openListeners = new ListenerGroup();
                const sig = { signal: this.openListeners.signal };
                const closeButton = this.toastElement?.querySelector('.close');
                closeButton?.addEventListener('click', () => this.hide(), sig);
                div.addEventListener('mouseenter', () => (this.hovered = true), sig);
                div.addEventListener('mouseleave', () => (this.hovered = false), sig);
                div.addEventListener('focusin', () => (this.focused = true), sig);
                div.addEventListener('focusout', (e) => (this.focused = div.contains(e.relatedTarget)), sig);
                if (ms !== undefined && ms > 0) {
                    this.startTimer(ms);
                }
            });
        });
    }
    hide() {
        if (this.timerId !== null) {
            clearTimeout(this.timerId);
            this.timerId = null;
        }
        if (this.toastElement)
            setState(this.toastElement, 'visible', false, 'show');
        this.openListeners?.destroy();
        this.openListeners = null;
        setTimeout(() => {
            this.toastElement?.remove();
            this.toastElement = null;
        }, 150);
    }
    getLiveRegion() {
        const politeness = this.type === 'error' ? 'assertive' : 'polite';
        const existing = document.body.querySelector(`.toast-region[data-politeness="${politeness}"]`);
        if (existing) {
            return { region: existing, created: false };
        }
        const region = document.createElement('div');
        region.className = 'toast-region';
        region.dataset.politeness = politeness;
        region.setAttribute('role', LIVE_REGIONS[politeness].role);
        region.setAttribute('aria-live', LIVE_REGIONS[politeness].live);
        document.body.appendChild(region);
        return { region, created: true };
    }
    startTimer(ms, elapsed = 0) {
        const stepSize = 250;
        if (elapsed >= ms) {
            this.hide();
            return;
        }
        this.timerId = window.setTimeout(() => {
            if (!this.hovered && !this.focused)
                elapsed += stepSize;
            const width = 100 - (100 / ms) * elapsed;
            const barElement = this.toastElement?.querySelector('.bar');
            if (barElement)
                barElement.style.width = `${width}%`;
            this.startTimer(ms, elapsed);
        }, stepSize);
    }
    destroy() {
        this.hide();
    }
    buildTemplate() {
        const parts = ['<div class="bar"></div>'];
        if (this.closeable) {
            parts.push(this.closureIcon);
        }
        if (this.header) {
            parts.push(`<div class="header">${escapeHtml(this.header)}</div>`);
        }
        parts.push(`<div class="content">${escapeHtml(this.content)}</div>`);
        return parts.join('');
    }
}
export { Toast };
