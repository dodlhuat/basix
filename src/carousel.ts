import { ListenerGroup } from './listeners.js';
import { escapeAttr, setState } from './utils.js';

let carouselCount = 0;

/** Options for configuring a Carousel instance. */
interface CarouselOptions {
    loop?: boolean;
    autoPlay?: boolean;
    autoPlayInterval?: number;
    iconBasePath?: string;
    /** Accessible name of the carousel region. Default `'Carousel'`. */
    label?: string;
    /** Labels of the play/pause button shown with `autoPlay`. Defaults `'Pause slideshow'` / `'Start slideshow'`. */
    pauseLabel?: string;
    playLabel?: string;
    /** Labels of the arrow buttons. Defaults `'Previous slide'` / `'Next slide'`. */
    prevLabel?: string;
    nextLabel?: string;
    /** Name of a slide and of its indicator. Default `(index, total) => \`Slide ${index} of ${total}\``. */
    slideLabel?: (index: number, total: number) => string;
}

/**
 * Slide-based carousel with optional autoplay, loop, dot navigation, and touch support. Follows the
 * WAI-ARIA carousel pattern: a labelled region of labelled slides, and autoplay can be paused (WCAG 2.2.2).
 */
class Carousel {
    private root: HTMLElement;
    private options: Required<Omit<CarouselOptions, 'slideLabel'>> & Pick<CarouselOptions, 'slideLabel'>;
    private track!: HTMLElement;
    private trackContainer!: HTMLElement;
    private playButton: HTMLButtonElement | null = null;
    // Set by the play/pause button (or reduced motion); hover and focus never restart a slideshow the user stopped.
    private userPaused = false;
    private slides!: HTMLElement[];
    private slideWidth!: number;
    private currentIndex!: number;
    private prevButton!: HTMLButtonElement;
    private nextButton!: HTMLButtonElement;
    private dotsNav!: HTMLDivElement;
    private dots!: HTMLButtonElement[];
    private autoPlayTimer: number | null = null;
    private listeners = new ListenerGroup();

    public constructor(elementOrSelector: string | HTMLElement, options: CarouselOptions = {}) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector<HTMLElement>(elementOrSelector) : elementOrSelector;

        this.options = {
            loop: options.loop ?? false,
            autoPlay: options.autoPlay ?? false,
            autoPlayInterval: options.autoPlayInterval ?? 3000,
            iconBasePath: options.iconBasePath ?? 'svg-icons/',
            label: options.label ?? 'Carousel',
            pauseLabel: options.pauseLabel ?? 'Pause slideshow',
            playLabel: options.playLabel ?? 'Start slideshow',
            prevLabel: options.prevLabel ?? 'Previous slide',
            nextLabel: options.nextLabel ?? 'Next slide',
            slideLabel: options.slideLabel,
        };

        if (!element) {
            throw new Error(`Carousel: Element not found for selector "${elementOrSelector}"`);
        }

        this.root = element;
        this.init();
    }

    private init(): void {
        this.setupDOM();
        this.slides = Array.from(this.track.children) as HTMLElement[];

        if (this.slides.length === 0) {
            throw new Error('Carousel: no slide elements found.');
        }

        this.slideWidth = this.slides[0].getBoundingClientRect().width;
        this.currentIndex = 0;
        this.bindEvents();
        this.updateDots(0);
        if (this.options.autoPlay) {
            // Users who ask for less motion get a paused slideshow they can start themselves.
            this.userPaused = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
            if (!this.userPaused) this.startAutoPlay();
            this.updatePlayButton();
        }
    }

    private setupDOM(): void {
        const slides = Array.from(this.root.children) as HTMLElement[];
        const container = document.createElement('div');
        container.classList.add('carousel-track-container');
        this.trackContainer = container;

        // A div, not a ul: slides are arbitrary elements, which a list may not contain.
        this.track = document.createElement('div');
        this.track.classList.add('carousel-track');

        slides.forEach((slide, index) => {
            slide.classList.add('carousel-slide');
            slide.setAttribute('role', 'group');
            slide.setAttribute('aria-roledescription', 'slide');
            slide.setAttribute('aria-label', this.slideName(index, slides.length));
            this.track.appendChild(slide);
        });

        container.appendChild(this.track);
        this.root.appendChild(container);

        this.root.setAttribute('role', 'region');
        this.root.setAttribute('aria-roledescription', 'carousel');
        if (!this.root.hasAttribute('aria-label') && !this.root.hasAttribute('aria-labelledby')) {
            this.root.setAttribute('aria-label', this.options.label);
        }

        const icons = escapeAttr(this.options.iconBasePath);

        this.prevButton = document.createElement('button');
        this.prevButton.type = 'button';
        this.prevButton.classList.add('carousel-button', 'carousel-button--left');
        this.prevButton.innerHTML = `<svg class="icon-svg" aria-hidden="true"><use href="${icons}icons.svg#chevron_left"/></svg>`;
        this.prevButton.setAttribute('aria-label', this.options.prevLabel);
        this.prevButton.setAttribute('aria-controls', this.trackId());

        this.nextButton = document.createElement('button');
        this.nextButton.type = 'button';
        this.nextButton.classList.add('carousel-button', 'carousel-button--right');
        this.nextButton.innerHTML = `<svg class="icon-svg" aria-hidden="true"><use href="${icons}icons.svg#chevron_right"/></svg>`;
        this.nextButton.setAttribute('aria-label', this.options.nextLabel);
        this.nextButton.setAttribute('aria-controls', this.trackId());

        // The pause control comes first in the Tab order, before the rotating content (APG carousel).
        if (this.options.autoPlay) {
            this.playButton = document.createElement('button');
            this.playButton.type = 'button';
            this.playButton.classList.add('carousel-button', 'carousel-play-toggle');
            this.playButton.setAttribute('aria-controls', this.trackId());
            this.root.insertBefore(this.playButton, container);
        }

        this.root.appendChild(this.prevButton);
        this.root.appendChild(this.nextButton);

        this.dotsNav = document.createElement('div');
        this.dotsNav.classList.add('carousel-nav');

        this.dots = [];
        slides.forEach((_, index) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.classList.add('carousel-indicator');
            dot.setAttribute('aria-label', this.slideName(index, slides.length));
            dot.setAttribute('aria-controls', this.trackId());
            this.dotsNav.appendChild(dot);
            this.dots.push(dot);
        });

        this.root.appendChild(this.dotsNav);

        this.root.setAttribute('tabindex', '0');
    }

    private trackId(): string {
        this.track.id ||= `carousel-track-${++carouselCount}`;
        return this.track.id;
    }

    private slideName(index: number, total: number): string {
        return this.options.slideLabel?.(index + 1, total) ?? `Slide ${index + 1} of ${total}`;
    }

    private updatePlayButton(): void {
        if (!this.playButton) return;
        const playing = !this.userPaused;
        const icons = escapeAttr(this.options.iconBasePath);
        this.playButton.setAttribute('aria-label', playing ? this.options.pauseLabel : this.options.playLabel);
        this.playButton.innerHTML = `<svg class="icon-svg" aria-hidden="true"><use href="${icons}icons.svg#${playing ? 'pause' : 'play_arrow'}"/></svg>`;
        // A rotating carousel must not announce every change; a still one does.
        this.trackContainer.setAttribute('aria-live', playing ? 'off' : 'polite');
    }

    private toggleUserPause(): void {
        this.userPaused = !this.userPaused;
        if (this.userPaused) this.pauseAutoPlay();
        else if (!this.root.matches(':hover, :focus-within')) this.startAutoPlay();
        this.updatePlayButton();
    }

    private bindEvents(): void {
        const sig = { signal: this.listeners.signal };

        this.nextButton.addEventListener('click', () => this.moveToNextSlide(), sig);
        this.prevButton.addEventListener('click', () => this.moveToPrevSlide(), sig);
        this.playButton?.addEventListener('click', () => this.toggleUserPause(), sig);

        this.dotsNav.addEventListener(
            'click',
            (e: MouseEvent) => {
                const targetDot = (e.target as HTMLElement).closest('button');
                if (!targetDot) return;
                const targetIndex = this.dots.findIndex((dot) => dot === targetDot);
                this.moveToSlide(targetIndex);
            },
            sig,
        );

        let resizeTimer: ReturnType<typeof setTimeout> | null = null;
        window.addEventListener(
            'resize',
            () => {
                if (resizeTimer !== null) clearTimeout(resizeTimer);
                resizeTimer = setTimeout(() => {
                    this.slideWidth = this.slides[0].getBoundingClientRect().width;
                    this.moveToSlide(this.currentIndex, false);
                    resizeTimer = null;
                }, 100);
            },
            sig,
        );

        this.root.addEventListener(
            'keydown',
            (e: KeyboardEvent) => {
                // Arrow keys on the carousel itself or its buttons; not inside slide content (inputs, etc.).
                const target = e.target as HTMLElement;
                if (target !== this.root && !target.matches('.carousel-button, .carousel-indicator')) return;
                if (e.key === 'ArrowLeft') this.moveToPrevSlide();
                if (e.key === 'ArrowRight') this.moveToNextSlide();
            },
            sig,
        );

        if (this.options.autoPlay) {
            this.root.addEventListener('mouseenter', () => this.pauseAutoPlay(), sig);
            this.root.addEventListener('mouseleave', () => this.resumeAutoPlay(), sig);
            this.root.addEventListener('focusin', () => this.pauseAutoPlay(), sig);
            this.root.addEventListener(
                'focusout',
                (e: FocusEvent) => {
                    if (!this.root.contains(e.relatedTarget as Node | null)) this.resumeAutoPlay();
                },
                sig,
            );
        }

        this.addTouchSupport();
    }

    private moveToSlide(targetIndex: number, animate: boolean = true): void {
        if (targetIndex < 0) {
            if (this.options.loop) targetIndex = this.slides.length - 1;
            else targetIndex = 0;
        } else if (targetIndex >= this.slides.length) {
            if (this.options.loop) targetIndex = 0;
            else targetIndex = this.slides.length - 1;
        }

        if (!animate) {
            this.track.style.transitionDuration = '0ms';
        }

        const amountToMove = -1 * (this.slideWidth * targetIndex);
        this.track.style.transform = `translateX(${amountToMove}px)`;

        if (!animate) {
            // Restore CSS transition after the paint to avoid a flash
            requestAnimationFrame(() => {
                this.track.style.transitionDuration = '';
            });
        }

        this.updateDots(targetIndex);
        this.currentIndex = targetIndex;
    }

    private moveToNextSlide(): void {
        this.moveToSlide(this.currentIndex + 1);
    }

    private moveToPrevSlide(): void {
        this.moveToSlide(this.currentIndex - 1);
    }

    private updateDots(targetIndex: number): void {
        this.dots.forEach((dot, index) => {
            const current = index === targetIndex;
            setState(dot, 'current', current, 'current-slide');
            if (current) dot.setAttribute('aria-current', 'true');
            else dot.removeAttribute('aria-current');
        });
        // Off-screen slides are out of the Tab order and hidden from screen readers.
        this.slides?.forEach((slide, index) => {
            slide.inert = index !== targetIndex;
        });
    }

    private addTouchSupport(): void {
        let startX = 0;
        let isDragging = false;
        const sig = { signal: this.listeners.signal };

        this.track.addEventListener(
            'touchstart',
            (e: TouchEvent) => {
                startX = e.touches[0].clientX;
                isDragging = true;
            },
            { ...sig, passive: true },
        );

        this.track.addEventListener(
            'touchend',
            (e: TouchEvent) => {
                if (!isDragging) return;
                const endX = e.changedTouches[0].clientX;
                const diffX = startX - endX;
                if (Math.abs(diffX) > 50) {
                    if (diffX > 0) this.moveToNextSlide();
                    else this.moveToPrevSlide();
                }
                isDragging = false;
            },
            sig,
        );
    }

    private startAutoPlay(): void {
        this.autoPlayTimer = window.setInterval(() => {
            this.moveToNextSlide();
        }, this.options.autoPlayInterval);
    }

    private pauseAutoPlay(): void {
        if (this.autoPlayTimer !== null) {
            clearInterval(this.autoPlayTimer);
            this.autoPlayTimer = null;
        }
    }

    private resumeAutoPlay(): void {
        if (this.options.autoPlay && !this.userPaused && this.autoPlayTimer === null) {
            this.startAutoPlay();
        }
    }

    public destroy(): void {
        this.pauseAutoPlay();
        this.listeners.destroy();
    }
}

export { Carousel };
export type { CarouselOptions };
