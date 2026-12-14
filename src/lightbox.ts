import { ListenerGroup } from './listeners.js';
import { FocusTrap, pushDismiss } from './a11y.js';
import { escapeAttr } from './utils.js';

/** A single image entry for the Lightbox gallery. */
interface LightboxImage {
    src: string;
    alt?: string;
    caption?: string;
}

/** Built-in texts, for translation. */
interface LightboxLabels {
    /** Accessible name of the dialog. Default `'Image lightbox'`. */
    dialog: string;
    /** Default `'Close lightbox'`. */
    close: string;
    /** Default `'Previous image'`. */
    previous: string;
    /** Default `'Next image'`. */
    next: string;
}

const DEFAULT_LABELS: LightboxLabels = {
    dialog: 'Image lightbox',
    close: 'Close lightbox',
    previous: 'Previous image',
    next: 'Next image',
};

/** Configuration options for a Lightbox instance. */
interface LightboxOptions {
    src?: string;
    alt?: string;
    caption?: string;
    closeable?: boolean;
    images?: LightboxImage[];
    startIndex?: number;
    onOpen?: () => void;
    onClose?: () => void;
    iconBasePath?: string;
    /** Built-in texts, for translation; missing entries keep their English default. */
    labels?: Partial<LightboxLabels>;
}

/** Full-screen image viewer with gallery navigation, zoom, and touch support. */
class Lightbox {
    private images: LightboxImage[];
    private currentIndex: number;
    private readonly closeable: boolean;
    private readonly onOpen?: () => void;
    private readonly onClose?: () => void;
    private readonly iconBasePath: string;
    private readonly labels: LightboxLabels;
    private wrapper: HTMLElement | null = null;
    private imgEl: HTMLImageElement | null = null;
    private captionEl: HTMLElement | null = null;
    private counterEl: HTMLElement | null = null;
    private isZoomed = false;
    private focusTrap: FocusTrap | null = null;
    private releaseDismiss: (() => void) | null = null;
    private previousOverflow = '';
    private listeners = new ListenerGroup();

    public constructor(options: LightboxOptions) {
        if (options.images && options.images.length > 0) {
            this.images = options.images;
        } else {
            this.images = [{ src: options.src ?? '', alt: options.alt, caption: options.caption }];
        }
        this.currentIndex = options.startIndex ?? 0;
        this.closeable = options.closeable ?? true;
        this.onOpen = options.onOpen;
        this.onClose = options.onClose;
        this.iconBasePath = options.iconBasePath ?? 'svg-icons/';
        this.labels = { ...DEFAULT_LABELS, ...options.labels };
    }

    public show(): void {
        this.hide();

        const wrapper = document.createElement('div');
        wrapper.className = 'lightbox-wrapper';
        wrapper.setAttribute('role', 'dialog');
        wrapper.setAttribute('aria-modal', 'true');
        wrapper.setAttribute('aria-label', this.labels.dialog);
        wrapper.setAttribute('tabindex', '-1');
        wrapper.innerHTML = this.buildTemplate();
        document.body.append(wrapper);

        this.wrapper = wrapper;
        this.imgEl = wrapper.querySelector('.lightbox-img');
        this.captionEl = wrapper.querySelector('.lightbox-caption');
        this.counterEl = wrapper.querySelector('.lightbox-counter');

        const sig = { signal: this.listeners.signal };

        if (this.closeable) {
            wrapper.querySelector('.lightbox-close')?.addEventListener('click', () => this.hide(), sig);
            wrapper.querySelector('.lightbox-background')?.addEventListener('click', (e) => this.handleBackgroundClick(e), sig);
            this.releaseDismiss = pushDismiss(() => this.hide());
        }

        document.addEventListener('keydown', (e) => this.handleKeydown(e), sig);

        if (this.images.length > 1) {
            wrapper.querySelector('.lightbox-prev')?.addEventListener('click', () => this.prev(), sig);
            wrapper.querySelector('.lightbox-next')?.addEventListener('click', () => this.next(), sig);
        }

        wrapper.querySelector('.lightbox-img-wrap')?.addEventListener('click', () => this.toggleZoom(), sig);

        this.addTouchSupport();

        this.previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        this.loadImage(this.currentIndex);
        this.updateNav();

        // Created now so it remembers the opener; activated once the wrapper is visible and can take focus.
        const trap = new FocusTrap(wrapper, { initialFocus: wrapper });
        this.focusTrap = trap;
        requestAnimationFrame(() => {
            wrapper.classList.add('is-visible');
            if (this.focusTrap === trap) trap.activate();
        });

        this.onOpen?.();
    }

    public hide(): void {
        const wrapper = this.wrapper;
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
            if (this.wrapper === wrapper) {
                this.wrapper = null;
                this.imgEl = null;
                this.captionEl = null;
                this.counterEl = null;
                this.isZoomed = false;
            }
            this.onClose?.();
        }, 300);
    }

    public next(): void {
        if (this.images.length <= 1) return;
        this.currentIndex = (this.currentIndex + 1) % this.images.length;
        this.loadImage(this.currentIndex);
        this.updateNav();
    }

    public prev(): void {
        if (this.images.length <= 1) return;
        this.currentIndex = (this.currentIndex - 1 + this.images.length) % this.images.length;
        this.loadImage(this.currentIndex);
        this.updateNav();
    }

    public isVisible(): boolean {
        return this.wrapper !== null && document.body.contains(this.wrapper);
    }

    public destroy(): void {
        this.hide();
    }

    private loadImage(index: number): void {
        const wrap = this.wrapper?.querySelector('.lightbox-img-wrap');
        if (!wrap || !this.imgEl) return;

        this.isZoomed = false;
        this.imgEl.classList.remove('is-zoomed');
        wrap.classList.remove('is-zoomed', 'is-error');
        wrap.classList.add('is-loading');
        this.imgEl.classList.remove('is-loaded');

        const { src, alt, caption } = this.images[index];

        const tempImg = new Image();
        tempImg.onload = () => {
            if (!this.imgEl) return;
            this.imgEl.src = src;
            this.imgEl.alt = alt ?? '';
            wrap.classList.remove('is-loading');
            this.imgEl.classList.add('is-loaded');
        };
        tempImg.onerror = () => {
            wrap.classList.remove('is-loading');
            wrap.classList.add('is-error');
        };
        tempImg.src = src;

        if (this.captionEl) {
            if (caption) {
                this.captionEl.textContent = caption;
                this.captionEl.hidden = false;
            } else {
                this.captionEl.hidden = true;
            }
        }

        this.preloadAdjacent(index);
    }

    private preloadAdjacent(index: number): void {
        if (this.images.length <= 1) return;
        const prevIdx = (index - 1 + this.images.length) % this.images.length;
        const nextIdx = (index + 1) % this.images.length;
        [prevIdx, nextIdx].forEach((i) => {
            const img = new Image();
            img.src = this.images[i].src;
        });
    }

    private updateNav(): void {
        if (!this.wrapper) return;
        const isGallery = this.images.length > 1;

        if (this.counterEl) {
            this.counterEl.textContent = isGallery ? `${this.currentIndex + 1} / ${this.images.length}` : '';
            this.counterEl.hidden = !isGallery;
        }

        const prevBtn = this.wrapper.querySelector<HTMLButtonElement>('.lightbox-prev');
        const nextBtn = this.wrapper.querySelector<HTMLButtonElement>('.lightbox-next');
        if (prevBtn) prevBtn.hidden = !isGallery;
        if (nextBtn) nextBtn.hidden = !isGallery;
    }

    private toggleZoom(): void {
        if (!this.imgEl) return;
        this.isZoomed = !this.isZoomed;
        this.imgEl.classList.toggle('is-zoomed', this.isZoomed);
        this.wrapper?.querySelector('.lightbox-img-wrap')?.classList.toggle('is-zoomed', this.isZoomed);
    }

    private handleKeydown(e: KeyboardEvent): void {
        switch (e.key) {
            case 'ArrowRight':
                this.next();
                break;
            case 'ArrowLeft':
                this.prev();
                break;
        }
    }

    private handleBackgroundClick(e: Event): void {
        if ((e.target as HTMLElement)?.classList.contains('lightbox-background')) {
            this.hide();
        }
    }

    private addTouchSupport(): void {
        const wrap = this.wrapper?.querySelector('.lightbox-img-wrap');
        if (!wrap) return;
        let startX = 0;
        let isDragging = false;

        wrap.addEventListener(
            'touchstart',
            (e: Event) => {
                startX = (e as TouchEvent).touches[0].clientX;
                isDragging = true;
            },
            { passive: true, signal: this.listeners.signal },
        );

        wrap.addEventListener(
            'touchend',
            (e: Event) => {
                if (!isDragging) return;
                const deltaX = (e as TouchEvent).changedTouches[0].clientX - startX;
                if (Math.abs(deltaX) > 50) {
                    if (deltaX < 0) {
                        this.next();
                    } else {
                        this.prev();
                    }
                }
                isDragging = false;
            },
            { signal: this.listeners.signal },
        );
    }

    private buildTemplate(): string {
        const icon = (name: string): string => `<svg class="icon-svg" aria-hidden="true"><use href="${escapeAttr(this.iconBasePath)}icons.svg#${name}"/></svg>`;

        return `
            ${this.closeable ? `<button class="lightbox-close" aria-label="${escapeAttr(this.labels.close)}">${icon('close')}</button>` : ''}
            <div class="lightbox" role="document">
                <div class="lightbox-img-wrap">
                    <div class="lightbox-spinner"><div class="spinner"></div></div>
                    <img class="lightbox-img" src="" alt="" draggable="false" />
                </div>
                <p class="lightbox-caption" hidden></p>
                <div class="lightbox-counter" hidden></div>
            </div>
            <button class="lightbox-prev" aria-label="${escapeAttr(this.labels.previous)}" hidden>
                ${icon('chevron_left')}
            </button>
            <button class="lightbox-next" aria-label="${escapeAttr(this.labels.next)}" hidden>
                ${icon('chevron_right')}
            </button>
            <div class="lightbox-background"></div>
        `;
    }

    public static bind(selector: string = '[data-lightbox]', iconBasePath?: string, labels?: Partial<LightboxLabels>): void {
        const elements = document.querySelectorAll<HTMLElement>(selector);
        const groups = new Map<string, { el: HTMLElement; image: LightboxImage }[]>();

        elements.forEach((el) => {
            const groupKey = el.dataset.lightbox || `__solo__${el.dataset.lightboxId ?? Math.random()}`;
            const src = el instanceof HTMLAnchorElement ? el.href : el instanceof HTMLImageElement ? el.src : (el.dataset.src ?? '');
            const imgChild = el.querySelector<HTMLImageElement>('img');
            const alt = el instanceof HTMLImageElement ? el.alt : (imgChild?.alt ?? '');
            const caption = el.dataset.lightboxCaption;

            if (!groups.has(groupKey)) groups.set(groupKey, []);
            groups.get(groupKey)!.push({ el, image: { src, alt, caption } });
        });

        groups.forEach((items) => {
            items.forEach(({ el }, idx) => {
                (el as HTMLElement).style.cursor = 'zoom-in';
                el.addEventListener('click', (e) => {
                    e.preventDefault();
                    new Lightbox({
                        images: items.map((i) => i.image),
                        startIndex: idx,
                        iconBasePath,
                        labels,
                    }).show();
                });
            });
        });
    }
}

export { Lightbox, type LightboxOptions, type LightboxImage, type LightboxLabels };
