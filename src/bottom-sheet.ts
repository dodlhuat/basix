import { sanitizeHtml, closeButtonHtml, escapeAttr } from './utils.js';
import { ListenerGroup } from './listeners.js';
import { FocusTrap, getFocusable, pushDismiss } from './a11y.js';

let sheetCount = 0;

/** Options for configuring a BottomSheet instance. */
interface BottomSheetOptions {
    content: string;
    header?: string;
    footer?: string;
    closeable?: boolean;
    snapHeight?: 'auto' | 'half' | 'full';
    onClose?: () => void;
    iconBasePath?: string;
    /** Accessible name of the close button. Default `'Close'`. */
    closeLabel?: string;
    /** Accessible name of the sheet when it has no `header`. With a header, the header names the sheet. */
    label?: string;
    /** Accessible name of the drag handle, which toggles full height from the keyboard. Default `'Full height'`. */
    handleLabel?: string;
}

/** Slide-up sheet that attaches to the bottom of the viewport. */
class BottomSheet {
    private readonly content: string;
    private readonly header?: string;
    private readonly footer?: string;
    private readonly closeable: boolean;
    private snapHeight: 'auto' | 'half' | 'full';
    private readonly onClose?: () => void;
    private readonly iconBasePath: string;
    private readonly closeLabel: string;
    private readonly label?: string;
    private readonly handleLabel: string;
    private readonly titleId = `bottom-sheet-title-${++sheetCount}`;

    private wrapper: HTMLElement | null = null;
    private sheet: HTMLElement | null = null;
    private listeners: ListenerGroup | null = null;
    private focusTrap: FocusTrap | null = null;
    private releaseDismiss: (() => void) | null = null;
    private previousOverflow = '';
    private snapBeforeFull: 'auto' | 'half' | 'full' = 'auto';

    private dragStartY = 0;
    private currentDragY = 0;
    private isDragging = false;
    private isDesktop = false;

    public constructor(options: BottomSheetOptions) {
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

    public show(): void {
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

        const handle = wrapper.querySelector<HTMLElement>('.bottom-sheet-handle');
        if (handle) {
            handle.addEventListener('click', () => this.toggleFullHeight(), sig);
            handle.addEventListener('keydown', (e: KeyboardEvent) => this.handleHandleKeydown(e), sig);
            handle.addEventListener('touchstart', (e: TouchEvent) => this.handleTouchStart(e), { ...sig, passive: true });
            handle.addEventListener('touchmove', (e: TouchEvent) => this.handleTouchMove(e), { ...sig, passive: false });
            handle.addEventListener('touchend', () => this.handleTouchEnd(), sig);
        }

        const body = wrapper.querySelector<HTMLElement>('.bottom-sheet-body');
        if (body) {
            this.updateScrollMask(body);
            body.addEventListener('scroll', () => this.updateScrollMask(body!), sig);
        }

        this.previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        this.focusTrap = new FocusTrap(wrapper, { initialFocus: this.sheet ? this.getInitialFocus(this.sheet) : null });
        this.focusTrap.activate();

        requestAnimationFrame(() => {
            wrapper.classList.add('is-visible');
        });
    }

    public hide(): void {
        if (!this.wrapper) return;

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

    public snapTo(height: 'auto' | 'half' | 'full'): void {
        if (!this.sheet) return;

        this.sheet.classList.remove(`snap-${this.snapHeight}`);
        this.snapHeight = height;

        if (height !== 'auto') {
            this.sheet.classList.add(`snap-${height}`);
        }
        this.sheet.querySelector('.bottom-sheet-handle')?.setAttribute('aria-pressed', String(height === 'full'));
    }

    private toggleFullHeight(): void {
        if (this.snapHeight === 'full') {
            this.snapTo(this.snapBeforeFull === 'full' ? 'auto' : this.snapBeforeFull);
        } else {
            this.snapBeforeFull = this.snapHeight;
            this.snapTo('full');
        }
    }

    private handleHandleKeydown(e: KeyboardEvent): void {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            this.toggleFullHeight();
        }
    }

    private getInitialFocus(sheet: HTMLElement): HTMLElement {
        // Content first (e.g. a form field); never a footer action, which may be destructive.
        const inContent = getFocusable(sheet).find((el) => !!el.closest('.bottom-sheet-body'));
        const fallback = inContent ?? sheet.querySelector<HTMLElement>('.close');
        if (fallback) return fallback;
        sheet.tabIndex = -1;
        return sheet;
    }

    private handleTouchStart(e: TouchEvent): void {
        this.dragStartY = e.touches[0].clientY;
        this.currentDragY = 0;
        this.isDragging = true;
        this.isDesktop = window.innerWidth >= 768;

        if (this.sheet) {
            this.sheet.style.transition = 'none';
        }
    }

    private handleTouchMove(e: TouchEvent): void {
        if (!this.isDragging || !this.sheet) return;

        const deltaY = e.touches[0].clientY - this.dragStartY;

        // Rubber-band resistance going upward
        if (deltaY < 0) {
            const resistance = Math.log(1 + Math.abs(deltaY)) * 4;
            this.currentDragY = -resistance;
        } else {
            this.currentDragY = deltaY;
        }

        const translateX = this.isDesktop ? '-50%' : '0';
        this.sheet.style.transform = `translateX(${translateX}) translateY(${this.currentDragY}px)`;
        e.preventDefault();
    }

    private handleTouchEnd(): void {
        if (!this.isDragging || !this.sheet) return;
        this.isDragging = false;

        const threshold = this.sheet.offsetHeight * 0.3;

        if (this.currentDragY > threshold) {
            this.hide();
        } else {
            this.sheet.style.transition = '';
            this.sheet.style.transform = '';
        }
    }

    private updateScrollMask(body: HTMLElement): void {
        const canScroll = body.scrollHeight > body.clientHeight;
        const atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 4;
        body.classList.toggle('is-scrollable', canScroll && !atBottom);
    }

    private buildTemplate(): string {
        const snapClass = this.snapHeight !== 'auto' ? ` snap-${this.snapHeight}` : '';

        const closeButton = this.closeable ? closeButtonHtml(this.iconBasePath, this.closeLabel) : '';

        const headerHtml =
            this.header !== undefined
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

    public isVisible(): boolean {
        return this.wrapper !== null;
    }

    public destroy(): void {
        this.hide();
    }
}

export { BottomSheet, type BottomSheetOptions };
