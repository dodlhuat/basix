interface CarouselOptions {
    loop?: boolean;
    autoPlay?: boolean;
    autoPlayInterval?: number;
    iconBasePath?: string;
    label?: string;
    pauseLabel?: string;
    playLabel?: string;
    prevLabel?: string;
    nextLabel?: string;
    slideLabel?: (index: number, total: number) => string;
}
declare class Carousel {
    private root;
    private options;
    private track;
    private trackContainer;
    private playButton;
    private userPaused;
    private slides;
    private slideWidth;
    private currentIndex;
    private prevButton;
    private nextButton;
    private dotsNav;
    private dots;
    private autoPlayTimer;
    private listeners;
    constructor(elementOrSelector: string | HTMLElement, options?: CarouselOptions);
    private init;
    private setupDOM;
    private trackId;
    private slideName;
    private updatePlayButton;
    private toggleUserPause;
    private bindEvents;
    private moveToSlide;
    private moveToNextSlide;
    private moveToPrevSlide;
    private updateDots;
    private addTouchSupport;
    private startAutoPlay;
    private pauseAutoPlay;
    private resumeAutoPlay;
    destroy(): void;
}
export { Carousel };
export type { CarouselOptions };
