import { sanitizeHtml, closeButtonHtml } from './utils.js';
import { ListenerGroup } from './listeners.js';

type ModalType = 'default' | 'success' | 'error' | 'warning' | 'info';

/** Configuration options for a Modal dialog. */
interface ModalOptions {
    content: string;
    header?: string;
    footer?: string;
    closeable?: boolean;
    type?: ModalType;
    iconBasePath?: string;
    /** Accessible name of the close button. Default `'Close'`. */
    closeLabel?: string;
}

/** Overlay dialog with optional header, footer, close button, and type variants. */
class Modal {
    private content: string;
    private readonly header?: string;
    private readonly footer?: string;
    private readonly closeable: boolean;
    private readonly type: ModalType;
    private readonly iconBasePath: string;
    private readonly closeLabel: string;
    private template: string;
    private modalWrapper: HTMLElement | null = null;
    private listeners = new ListenerGroup();

    public constructor(options: ModalOptions);
    public constructor(content: string, header?: string, footer?: string, closeable?: boolean, type?: ModalType);
    public constructor(contentOrOptions: string | ModalOptions, header?: string, footer?: string, closeable: boolean = true, type: ModalType = 'default') {
        if (typeof contentOrOptions === 'object') {
            this.content = contentOrOptions.content;
            this.header = contentOrOptions.header;
            this.footer = contentOrOptions.footer;
            this.closeable = contentOrOptions.closeable ?? true;
            this.type = contentOrOptions.type ?? 'default';
            this.iconBasePath = contentOrOptions.iconBasePath ?? 'svg-icons/';
            this.closeLabel = contentOrOptions.closeLabel ?? 'Close';
        } else {
            this.content = contentOrOptions;
            this.header = header;
            this.footer = footer;
            this.closeable = closeable;
            this.type = type;
            this.iconBasePath = 'svg-icons/';
            this.closeLabel = 'Close';
        }

        this.template = this.buildTemplate();
    }

    public show(): void {
        this.hide();

        const wrapper = document.createElement('div');
        wrapper.className = 'modal-wrapper';
        wrapper.innerHTML = this.template;
        document.body.append(wrapper);

        this.modalWrapper = wrapper;

        const sig = { signal: this.listeners.signal };

        if (this.closeable) {
            wrapper.querySelector('.close')?.addEventListener('click', () => this.hide(), sig);
            wrapper.querySelector('.modal-background')?.addEventListener('click', (e) => this.handleBackgroundClick(e), sig);
            document.addEventListener('keydown', (e) => this.handleEscape(e), sig);
        }

        document.body.style.overflow = 'hidden';

        requestAnimationFrame(() => {
            wrapper.classList.add('is-visible');
        });
    }

    public hide(): void {
        const wrapper = this.modalWrapper;
        if (!wrapper) return;

        this.listeners.reset();

        document.body.style.overflow = '';
        wrapper.classList.remove('is-visible');

        setTimeout(() => {
            wrapper.remove();
            if (this.modalWrapper === wrapper) {
                this.modalWrapper = null;
            }
        }, 300);
    }

    private handleEscape(e: KeyboardEvent): void {
        if (e.key === 'Escape') {
            this.hide();
        }
    }

    private handleBackgroundClick(e: Event): void {
        if ((e.target as HTMLElement)?.classList.contains('modal-background')) {
            this.hide();
        }
    }

    private buildTemplate(): string {
        const parts: string[] = [`<div class="modal modal-${this.type}">`];

        if (this.closeable) {
            parts.push(closeButtonHtml(this.iconBasePath, this.closeLabel));
        }

        if (this.header !== undefined) {
            const headerClass = `header ${this.type}-bg`;
            parts.push(`<div class="${headerClass}">${sanitizeHtml(this.header)}</div>`);
        }

        parts.push(sanitizeHtml(this.content));

        if (this.footer !== undefined) {
            parts.push(`<div class="footer">${sanitizeHtml(this.footer)}</div>`);
        }

        parts.push('</div>');
        parts.push('<div class="modal-background"></div>');

        return parts.join('');
    }

    public updateContent(content: string): void {
        this.content = content;
        this.template = this.buildTemplate();

        if (this.modalWrapper) {
            const modalElement = this.modalWrapper.querySelector('.modal');
            if (modalElement) {
                const tempWrapper = document.createElement('div');
                tempWrapper.innerHTML = this.template;
                const newModal = tempWrapper.querySelector('.modal');
                if (newModal) {
                    modalElement.innerHTML = newModal.innerHTML;
                }
            }
        }
    }

    public isVisible(): boolean {
        return this.modalWrapper !== null && document.body.contains(this.modalWrapper);
    }

    public destroy(): void {
        this.hide();
    }
}

export { Modal, type ModalOptions, type ModalType };
