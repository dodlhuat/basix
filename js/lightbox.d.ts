interface LightboxImage {
    src: string;
    alt?: string;
    caption?: string;
}
interface LightboxLabels {
    dialog: string;
    close: string;
    previous: string;
    next: string;
}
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
    labels?: Partial<LightboxLabels>;
}
declare class Lightbox {
    private images;
    private currentIndex;
    private readonly closeable;
    private readonly onOpen?;
    private readonly onClose?;
    private readonly iconBasePath;
    private readonly labels;
    private wrapper;
    private imgEl;
    private captionEl;
    private counterEl;
    private isZoomed;
    private focusTrap;
    private releaseDismiss;
    private previousOverflow;
    private listeners;
    constructor(options: LightboxOptions);
    show(): void;
    hide(): void;
    next(): void;
    prev(): void;
    isVisible(): boolean;
    destroy(): void;
    private loadImage;
    private preloadAdjacent;
    private updateNav;
    private toggleZoom;
    private handleKeydown;
    private handleBackgroundClick;
    private addTouchSupport;
    private buildTemplate;
    static bind(selector?: string, iconBasePath?: string, labels?: Partial<LightboxLabels>): void;
}
export { Lightbox, type LightboxOptions, type LightboxImage, type LightboxLabels };
