import { ListenerGroup } from './listeners.js';
import { escapeAttr, setState } from './utils.js';
let carouselCount = 0;
class Carousel {
    root;
    options;
    track;
    trackContainer;
    playButton = null;
    userPaused = false;
    slides;
    slideWidth;
    currentIndex;
    prevButton;
    nextButton;
    dotsNav;
    dots;
    autoPlayTimer = null;
    listeners = new ListenerGroup();
    constructor(elementOrSelector, options = {}) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector(elementOrSelector) : elementOrSelector;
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
    init() {
        this.setupDOM();
        this.slides = Array.from(this.track.children);
        if (this.slides.length === 0) {
            throw new Error('Carousel: no slide elements found.');
        }
        this.slideWidth = this.slides[0].getBoundingClientRect().width;
        this.currentIndex = 0;
        this.bindEvents();
        this.updateDots(0);
        if (this.options.autoPlay) {
            this.userPaused = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
            if (!this.userPaused)
                this.startAutoPlay();
            this.updatePlayButton();
        }
    }
    setupDOM() {
        const slides = Array.from(this.root.children);
        const container = document.createElement('div');
        container.classList.add('carousel-track-container');
        this.trackContainer = container;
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
    trackId() {
        this.track.id ||= `carousel-track-${++carouselCount}`;
        return this.track.id;
    }
    slideName(index, total) {
        return this.options.slideLabel?.(index + 1, total) ?? `Slide ${index + 1} of ${total}`;
    }
    updatePlayButton() {
        if (!this.playButton)
            return;
        const playing = !this.userPaused;
        const icons = escapeAttr(this.options.iconBasePath);
        this.playButton.setAttribute('aria-label', playing ? this.options.pauseLabel : this.options.playLabel);
        this.playButton.innerHTML = `<svg class="icon-svg" aria-hidden="true"><use href="${icons}icons.svg#${playing ? 'pause' : 'play_arrow'}"/></svg>`;
        this.trackContainer.setAttribute('aria-live', playing ? 'off' : 'polite');
    }
    toggleUserPause() {
        this.userPaused = !this.userPaused;
        if (this.userPaused)
            this.pauseAutoPlay();
        else if (!this.root.matches(':hover, :focus-within'))
            this.startAutoPlay();
        this.updatePlayButton();
    }
    bindEvents() {
        const sig = { signal: this.listeners.signal };
        this.nextButton.addEventListener('click', () => this.moveToNextSlide(), sig);
        this.prevButton.addEventListener('click', () => this.moveToPrevSlide(), sig);
        this.playButton?.addEventListener('click', () => this.toggleUserPause(), sig);
        this.dotsNav.addEventListener('click', (e) => {
            const targetDot = e.target.closest('button');
            if (!targetDot)
                return;
            const targetIndex = this.dots.findIndex((dot) => dot === targetDot);
            this.moveToSlide(targetIndex);
        }, sig);
        let resizeTimer = null;
        window.addEventListener('resize', () => {
            if (resizeTimer !== null)
                clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                this.slideWidth = this.slides[0].getBoundingClientRect().width;
                this.moveToSlide(this.currentIndex, false);
                resizeTimer = null;
            }, 100);
        }, sig);
        this.root.addEventListener('keydown', (e) => {
            const target = e.target;
            if (target !== this.root && !target.matches('.carousel-button, .carousel-indicator'))
                return;
            if (e.key === 'ArrowLeft')
                this.moveToPrevSlide();
            if (e.key === 'ArrowRight')
                this.moveToNextSlide();
        }, sig);
        if (this.options.autoPlay) {
            this.root.addEventListener('mouseenter', () => this.pauseAutoPlay(), sig);
            this.root.addEventListener('mouseleave', () => this.resumeAutoPlay(), sig);
            this.root.addEventListener('focusin', () => this.pauseAutoPlay(), sig);
            this.root.addEventListener('focusout', (e) => {
                if (!this.root.contains(e.relatedTarget))
                    this.resumeAutoPlay();
            }, sig);
        }
        this.addTouchSupport();
    }
    moveToSlide(targetIndex, animate = true) {
        if (targetIndex < 0) {
            if (this.options.loop)
                targetIndex = this.slides.length - 1;
            else
                targetIndex = 0;
        }
        else if (targetIndex >= this.slides.length) {
            if (this.options.loop)
                targetIndex = 0;
            else
                targetIndex = this.slides.length - 1;
        }
        if (!animate) {
            this.track.style.transitionDuration = '0ms';
        }
        const amountToMove = -1 * (this.slideWidth * targetIndex);
        this.track.style.transform = `translateX(${amountToMove}px)`;
        if (!animate) {
            requestAnimationFrame(() => {
                this.track.style.transitionDuration = '';
            });
        }
        this.updateDots(targetIndex);
        this.currentIndex = targetIndex;
    }
    moveToNextSlide() {
        this.moveToSlide(this.currentIndex + 1);
    }
    moveToPrevSlide() {
        this.moveToSlide(this.currentIndex - 1);
    }
    updateDots(targetIndex) {
        this.dots.forEach((dot, index) => {
            const current = index === targetIndex;
            setState(dot, 'current', current, 'current-slide');
            if (current)
                dot.setAttribute('aria-current', 'true');
            else
                dot.removeAttribute('aria-current');
        });
        this.slides?.forEach((slide, index) => {
            slide.inert = index !== targetIndex;
        });
    }
    addTouchSupport() {
        let startX = 0;
        let isDragging = false;
        const sig = { signal: this.listeners.signal };
        this.track.addEventListener('touchstart', (e) => {
            startX = e.touches[0].clientX;
            isDragging = true;
        }, { ...sig, passive: true });
        this.track.addEventListener('touchend', (e) => {
            if (!isDragging)
                return;
            const endX = e.changedTouches[0].clientX;
            const diffX = startX - endX;
            if (Math.abs(diffX) > 50) {
                if (diffX > 0)
                    this.moveToNextSlide();
                else
                    this.moveToPrevSlide();
            }
            isDragging = false;
        }, sig);
    }
    startAutoPlay() {
        this.autoPlayTimer = window.setInterval(() => {
            this.moveToNextSlide();
        }, this.options.autoPlayInterval);
    }
    pauseAutoPlay() {
        if (this.autoPlayTimer !== null) {
            clearInterval(this.autoPlayTimer);
            this.autoPlayTimer = null;
        }
    }
    resumeAutoPlay() {
        if (this.options.autoPlay && !this.userPaused && this.autoPlayTimer === null) {
            this.startAutoPlay();
        }
    }
    destroy() {
        this.pauseAutoPlay();
        this.listeners.destroy();
    }
}
export { Carousel };
