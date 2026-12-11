import { sanitizeHtml, closeButtonHtml, escapeAttr } from './utils.js';
import { ListenerGroup } from './listeners.js';
import { FocusTrap, getFocusable, pushDismiss } from './a11y.js';
let sheetCount = 0;
class BottomSheet {
    content;
    header;
    footer;
    closeable;
    snapHeight;
    onClose;
    iconBasePath;
    closeLabel;
    label;
    handleLabel;
    titleId = `bottom-sheet-title-${++sheetCount}`;
    wrapper = null;
    sheet = null;
    listeners = null;
    focusTrap = null;
    releaseDismiss = null;
    previousOverflow = '';
    snapBeforeFull = 'auto';
    dragStartY = 0;
    currentDragY = 0;
    isDragging = false;
    isDesktop = false;
    constructor(options) {
        this.content = options.content;
        this.header = options.header;
        this.footer = options.footer;
        this.closeable = options.closeable ?? true;
        this.snapHeight = options.snapHeight ?? 'auto';
        this.onClose = options.onClose;
        this.iconBasePath = options.iconBasePath ?? 'svg-icons/';
        this.closeLabel = options.closeLabel ?? 'Close';
        this.label = options.label;
        this.handleLabel = options.handleLabel ?? 'Full height';
    }
    show() {
        this.hide();
        const wrapper = document.createElement('div');
        wrapper.className = 'bottom-sheet-wrapper';
        wrapper.innerHTML = this.buildTemplate();
        document.body.append(wrapper);
        this.wrapper = wrapper;
        this.sheet = wrapper.querySelector('.bottom-sheet');
        this.listeners = new ListenerGroup();
        const sig = { signal: this.listeners.signal };
        if (this.closeable) {
            wrapper.querySelector('.bottom-sheet-backdrop')?.addEventListener('click', () => this.hide(), sig);
            wrapper.querySelector('.close')?.addEventListener('click', () => this.hide(), sig);
            this.releaseDismiss = pushDismiss(() => this.hide());
        }
        const handle = wrapper.querySelector('.bottom-sheet-handle');
        if (handle) {
            handle.addEventListener('click', () => this.toggleFullHeight(), sig);
            handle.addEventListener('keydown', (e) => this.handleHandleKeydown(e), sig);
            handle.addEventListener('touchstart', (e) => this.handleTouchStart(e), { ...sig, passive: true });
            handle.addEventListener('touchmove', (e) => this.handleTouchMove(e), { ...sig, passive: false });
            handle.addEventListener('touchend', () => this.handleTouchEnd(), sig);
        }
        const body = wrapper.querySelector('.bottom-sheet-body');
        if (body) {
            this.updateScrollMask(body);
            body.addEventListener('scroll', () => this.updateScrollMask(body), sig);
        }
        this.previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        this.focusTrap = new FocusTrap(wrapper, { initialFocus: this.sheet ? this.getInitialFocus(this.sheet) : null });
        this.focusTrap.activate();
        requestAnimationFrame(() => {
            wrapper.classList.add('is-visible');
        });
    }
    hide() {
        if (!this.wrapper)
            return;
        this.listeners?.destroy();
        this.listeners = null;
        this.releaseDismiss?.();
        this.releaseDismiss = null;
        this.focusTrap?.deactivate();
        this.focusTrap = null;
        document.body.style.overflow = this.previousOverflow;
        this.wrapper.classList.remove('is-visible');
        const wrapper = this.wrapper;
        this.wrapper = null;
        this.sheet = null;
        setTimeout(() => {
            wrapper.remove();
            this.onClose?.();
        }, 420);
    }
    snapTo(height) {
        if (!this.sheet)
            return;
        this.sheet.classList.remove(`snap-${this.snapHeight}`);
        this.snapHeight = height;
        if (height !== 'auto') {
            this.sheet.classList.add(`snap-${height}`);
        }
        this.sheet.querySelector('.bottom-sheet-handle')?.setAttribute('aria-pressed', String(height === 'full'));
    }
    toggleFullHeight() {
        if (this.snapHeight === 'full') {
            this.snapTo(this.snapBeforeFull === 'full' ? 'auto' : this.snapBeforeFull);
        }
        else {
            this.snapBeforeFull = this.snapHeight;
            this.snapTo('full');
        }
    }
    handleHandleKeydown(e) {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            this.toggleFullHeight();
        }
    }
    getInitialFocus(sheet) {
        const inContent = getFocusable(sheet).find((el) => !!el.closest('.bottom-sheet-body'));
        const fallback = inContent ?? sheet.querySelector('.close');
        if (fallback)
            return fallback;
        sheet.tabIndex = -1;
        return sheet;
    }
    handleTouchStart(e) {
        this.dragStartY = e.touches[0].clientY;
        this.currentDragY = 0;
        this.isDragging = true;
        this.isDesktop = window.innerWidth >= 768;
        if (this.sheet) {
            this.sheet.style.transition = 'none';
        }
    }
    handleTouchMove(e) {
        if (!this.isDragging || !this.sheet)
            return;
        const deltaY = e.touches[0].clientY - this.dragStartY;
        if (deltaY < 0) {
            const resistance = Math.log(1 + Math.abs(deltaY)) * 4;
            this.currentDragY = -resistance;
        }
        else {
            this.currentDragY = deltaY;
        }
        const translateX = this.isDesktop ? '-50%' : '0';
        this.sheet.style.transform = `translateX(${translateX}) translateY(${this.currentDragY}px)`;
        e.preventDefault();
    }
    handleTouchEnd() {
        if (!this.isDragging || !this.sheet)
            return;
        this.isDragging = false;
        const threshold = this.sheet.offsetHeight * 0.3;
        if (this.currentDragY > threshold) {
            this.hide();
        }
        else {
            this.sheet.style.transition = '';
            this.sheet.style.transform = '';
        }
    }
    updateScrollMask(body) {
        const canScroll = body.scrollHeight > body.clientHeight;
        const atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 4;
        body.classList.toggle('is-scrollable', canScroll && !atBottom);
    }
    buildTemplate() {
        const snapClass = this.snapHeight !== 'auto' ? ` snap-${this.snapHeight}` : '';
        const closeButton = this.closeable ? closeButtonHtml(this.iconBasePath, this.closeLabel) : '';
        const headerHtml = this.header !== undefined
            ? `<div class="bottom-sheet-header has-divider">
                <span class="title" id="${this.titleId}">${sanitizeHtml(this.header)}</span>
                ${closeButton}
               </div>`
            : '';
        const name = this.header !== undefined ? `aria-labelledby="${this.titleId}"` : this.label ? `aria-label="${escapeAttr(this.label)}"` : '';
        const footerHtml = this.footer !== undefined ? `<div class="bottom-sheet-footer">${sanitizeHtml(this.footer)}</div>` : '';
        return `
            <div class="bottom-sheet${snapClass}" role="dialog" aria-modal="true" ${name}>
                <div class="bottom-sheet-handle" role="button" tabindex="0" aria-label="${escapeAttr(this.handleLabel)}" aria-pressed="${this.snapHeight === 'full'}"></div>
                ${headerHtml}
                <div class="bottom-sheet-body">${sanitizeHtml(this.content)}</div>
                ${footerHtml}
            </div>
            <div class="bottom-sheet-backdrop"></div>
        `;
    }
    isVisible() {
        return this.wrapper !== null;
    }
    destroy() {
        this.hide();
    }
}
export { BottomSheet };
