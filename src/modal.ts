import { sanitizeHtml, closeButtonHtml, escapeAttr } from './utils.js';
import { ListenerGroup } from './listeners.js';
import { FocusTrap, getFocusable, pushDismiss } from './a11y.js';

let modalCount = 0;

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
    /** Accessible name of the dialog when it has no `header`. With a header, the header names the dialog. */
    label?: string;
    /** Selector of the element to focus on open. Default: the first focusable element in the content, else the close button, else the dialog. */
    initialFocus?: string;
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
    private readonly label?: string;
    private readonly initialFocus?: string;
    private readonly headerId = `modal-title-${++modalCount}`;
    private template: string;
    private modalWrapper: HTMLElement | null = null;
    private focusTrap: FocusTrap | null = null;
    private releaseDismiss: (() => void) | null = null;
    private previousOverflow = '';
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
            this.label = contentOrOptions.label;
            this.initialFocus = contentOrOptions.initialFocus;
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

        if (this.closeable) {
            // Delegated, so the close button keeps working after updateContent() replaced it.
            wrapper.addEventListener('click', this.handleClick, { signal: this.listeners.signal });
            this.releaseDismiss = pushDismiss(() => this.hide());
        }

        this.previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        // The trap covers the wrapper, so popups mounted next to the dialog (DatePicker) stay reachable.
        const dialog = wrapper.querySelector<HTMLElement>('.modal');
        this.focusTrap = new FocusTrap(wrapper, { initialFocus: dialog ? this.getInitialFocus(dialog) : null });
        this.focusTrap.activate();

        requestAnimationFrame(() => {
            wrapper.classList.add('is-visible');
        });
    }

    public hide(): void {
        const wrapper = this.modalWrapper;
        if (!wrapper) return;

        this.listeners.reset();
        this.releaseDismiss?.();
        this.releaseDismiss = null;
        this.focusTrap?.deactivate();
        this.focusTrap = null;

        document.body.style.overflow = this.previousOverflow;
        wrapper.classList.remove('is-visible');

        setTimeout(() => {
            wrapper.remove();
            if (this.modalWrapper === wrapper) {
                this.modalWrapper = null;
            }
        }, 300);
    }

    private handleClick = (e: MouseEvent): void => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('.close') || target?.classList.contains('modal-background')) {
            this.hide();
        }
    };

    private getInitialFocus(dialog: HTMLElement): HTMLElement | null {
        if (this.initialFocus) {
            return dialog.querySelector<HTMLElement>(this.initialFocus);
        }
        // Content first (e.g. a form field); never a footer action, which may be destructive.
        const inContent = getFocusable(dialog).find((el) => !el.closest('.close, .header, .footer'));
        return inContent ?? dialog.querySelector<HTMLElement>('.close') ?? this.makeFocusable(dialog);
    }

    private makeFocusable(dialog: HTMLElement): HTMLElement {
        dialog.tabIndex = -1;
        return dialog;
    }

    private buildTemplate(): string {
        const name = this.header !== undefined ? `aria-labelledby="${this.headerId}"` : this.label ? `aria-label="${escapeAttr(this.label)}"` : '';
        const parts: string[] = [`<div class="modal modal-${this.type}" role="dialog" aria-modal="true" ${name}>`];

        if (this.closeable) {
            parts.push(closeButtonHtml(this.iconBasePath, this.closeLabel));
        }

        if (this.header !== undefined) {
            const headerClass = `header ${this.type}-bg`;
            parts.push(`<div class="${headerClass}" id="${this.headerId}">${sanitizeHtml(this.header)}</div>`);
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
