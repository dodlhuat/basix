import { escapeHtml, closeButtonHtml, setState } from './utils.js';
import { ListenerGroup } from './listeners.js';

const LIVE_REGIONS = {
    polite: { role: 'status', live: 'polite' },
    assertive: { role: 'alert', live: 'assertive' },
} as const;

type ToastType = 'success' | 'error' | 'warning' | 'info';

/** Options for creating a Toast notification. */
interface ToastOptions {
    content: string;
    header?: string;
    type?: ToastType;
    closeable?: boolean;
    iconBasePath?: string;
    /** Accessible name of the close button. Default `'Close'`. */
    closeLabel?: string;
}

/** Dismissible notification banner with optional auto-hide timer and progress bar. */
class Toast {
    private readonly content: string;
    private readonly header: string;
    private readonly type?: ToastType;
    private readonly closeable: boolean;
    private readonly iconBasePath: string;
    private readonly closureIcon: string;
    private readonly template: string;
    private toastElement: HTMLDivElement | null = null;
    private timerId: number | null = null;
    private openListeners: ListenerGroup | null = null;
    // The auto-hide timer stands still while the pointer is over the toast or focus is inside it (WCAG 2.2.1).
    private hovered = false;
    private focused = false;

    public constructor(options: ToastOptions);
    public constructor(content: string, header?: string, type?: ToastType, closeable?: boolean);
    public constructor(contentOrOptions: string | ToastOptions, header: string = '', type?: ToastType, closeable: boolean = true) {
        if (typeof contentOrOptions === 'object') {
            this.content = contentOrOptions.content;
            this.header = contentOrOptions.header ?? '';
            this.type = contentOrOptions.type;
            this.closeable = contentOrOptions.closeable ?? true;
            this.iconBasePath = contentOrOptions.iconBasePath ?? 'svg-icons/';
            this.closureIcon = closeButtonHtml(this.iconBasePath, contentOrOptions.closeLabel ?? 'Close');
        } else {
            this.content = contentOrOptions;
            this.header = header;
            this.type = type;
            this.closeable = closeable;
            this.iconBasePath = 'svg-icons/';
            this.closureIcon = closeButtonHtml(this.iconBasePath, 'Close');
        }

        this.template = this.buildTemplate();
    }

    public show(ms?: number): void {
        const div = document.createElement('div');
        div.className = 'toast';

        if (this.type) {
            div.classList.add(this.type);
        }

        div.innerHTML = this.template;
        this.toastElement = div;

        // A live region must exist before content is added to it, so a fresh one gets the toast a frame later.
        const { region, created } = this.getLiveRegion();
        if (created) {
            requestAnimationFrame(() => {
                if (this.toastElement === div) region.appendChild(div);
            });
        } else {
            region.appendChild(div);
        }

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                if (this.toastElement) setState(this.toastElement, 'visible', true, 'show');

                this.openListeners = new ListenerGroup();
                const sig = { signal: this.openListeners.signal };
                const closeButton = this.toastElement?.querySelector<HTMLElement>('.close');
                closeButton?.addEventListener('click', () => this.hide(), sig);
                div.addEventListener('mouseenter', () => (this.hovered = true), sig);
                div.addEventListener('mouseleave', () => (this.hovered = false), sig);
                div.addEventListener('focusin', () => (this.focused = true), sig);
                div.addEventListener('focusout', (e) => (this.focused = div.contains(e.relatedTarget as Node | null)), sig);

                if (ms !== undefined && ms > 0) {
                    this.startTimer(ms);
                }
            });
        });
    }

    public hide(): void {
        if (this.timerId !== null) {
            clearTimeout(this.timerId);
            this.timerId = null;
        }

        if (this.toastElement) setState(this.toastElement, 'visible', false, 'show');
        this.openListeners?.destroy();
        this.openListeners = null;

        setTimeout(() => {
            this.toastElement?.remove();
            this.toastElement = null;
        }, 150);
    }

    private getLiveRegion(): { region: HTMLElement; created: boolean } {
        const politeness = this.type === 'error' ? 'assertive' : 'polite';
        const existing = document.body.querySelector<HTMLElement>(`.toast-region[data-politeness="${politeness}"]`);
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

    private startTimer(ms: number, elapsed: number = 0): void {
        const stepSize = 250;

        if (elapsed >= ms) {
            this.hide();
            return;
        }

        this.timerId = window.setTimeout(() => {
            if (!this.hovered && !this.focused) elapsed += stepSize;
            const width = 100 - (100 / ms) * elapsed;

            const barElement = this.toastElement?.querySelector<HTMLElement>('.bar');
            if (barElement) barElement.style.width = `${width}%`;
            this.startTimer(ms, elapsed);
        }, stepSize);
    }

    public destroy(): void {
        this.hide();
    }

    private buildTemplate(): string {
        const parts: string[] = ['<div class="bar"></div>'];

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
export type { ToastOptions, ToastType };
