import { sanitizeHtml, closeButtonHtml, escapeAttr } from './utils.js';
import { ListenerGroup } from './listeners.js';
import { FocusTrap, getFocusable, pushDismiss } from './a11y.js';
let modalCount = 0;
class Modal {
    content;
    header;
    footer;
    closeable;
    type;
    iconBasePath;
    closeLabel;
    label;
    initialFocus;
    headerId = `modal-title-${++modalCount}`;
    template;
    modalWrapper = null;
    focusTrap = null;
    releaseDismiss = null;
    previousOverflow = '';
    listeners = new ListenerGroup();
    constructor(contentOrOptions, header, footer, closeable = true, type = 'default') {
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
        }
        else {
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
    show() {
        this.hide();
        const wrapper = document.createElement('div');
        wrapper.className = 'modal-wrapper';
        wrapper.innerHTML = this.template;
        document.body.append(wrapper);
        this.modalWrapper = wrapper;
        if (this.closeable) {
            wrapper.addEventListener('click', this.handleClick, { signal: this.listeners.signal });
            this.releaseDismiss = pushDismiss(() => this.hide());
        }
        this.previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const dialog = wrapper.querySelector('.modal');
        this.focusTrap = new FocusTrap(wrapper, { initialFocus: dialog ? this.getInitialFocus(dialog) : null });
        this.focusTrap.activate();
        requestAnimationFrame(() => {
            wrapper.classList.add('is-visible');
        });
    }
    hide() {
        const wrapper = this.modalWrapper;
        if (!wrapper)
            return;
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
    handleClick = (e) => {
        const target = e.target;
        if (target?.closest('.close') || target?.classList.contains('modal-background')) {
            this.hide();
        }
    };
    getInitialFocus(dialog) {
        if (this.initialFocus) {
            return dialog.querySelector(this.initialFocus);
        }
        const inContent = getFocusable(dialog).find((el) => !el.closest('.close, .header, .footer'));
        return inContent ?? dialog.querySelector('.close') ?? this.makeFocusable(dialog);
    }
    makeFocusable(dialog) {
        dialog.tabIndex = -1;
        return dialog;
    }
    buildTemplate() {
        const name = this.header !== undefined ? `aria-labelledby="${this.headerId}"` : this.label ? `aria-label="${escapeAttr(this.label)}"` : '';
        const parts = [`<div class="modal modal-${this.type}" role="dialog" aria-modal="true" ${name}>`];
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
    updateContent(content) {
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
    isVisible() {
        return this.modalWrapper !== null && document.body.contains(this.modalWrapper);
    }
    destroy() {
        this.hide();
    }
}
export { Modal };
