interface SidebarNavOptions {
    toggleSelector?: string;
    breakpoint?: number;
    swipeThreshold?: number;
    swipeEdge?: number;
    iconBasePath?: string;
    activeSelector?: string;
    closeLabel?: string;
}
declare class SidebarNav {
    private nav;
    private backdrop;
    private toggleBtn;
    private closeBtn;
    private opts;
    private touchStartX;
    private touchStartY;
    private focusTrap;
    private releaseDismiss;
    private listeners;
    constructor(containerOrSelector: string | HTMLElement, options?: SidebarNavOptions);
    open(): void;
    close(): void;
    toggle(): void;
    isOpen(): boolean;
    destroy(): void;
    private isMobile;
    private updateInert;
}
export { SidebarNav, type SidebarNavOptions };
