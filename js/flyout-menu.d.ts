interface FlyoutMenuOptions {
    triggerSelector?: string;
    menuSelector?: string;
    overlaySelector?: string;
    closeSelector?: string;
    submenuToggleSelector?: string;
    linkSelector?: string;
    direction?: 'right' | 'left';
    title?: string;
    closeLabel?: string;
    footerText?: string;
    enableHeader?: boolean;
    enableFooter?: boolean;
}
declare class FlyoutMenu {
    private options;
    private menuTrigger;
    private readonly flyoutMenu;
    private flyoutOverlay;
    private closeBtn;
    private submenuToggles;
    private menuLinks;
    private focusTrap;
    private releaseDismiss;
    private previousOverflow;
    private listeners;
    constructor(options?: FlyoutMenuOptions);
    private init;
    private setupAccessibility;
    private hydrateMenu;
    private processListItems;
    private renderHeader;
    private renderFooter;
    private bindEvents;
    open(): void;
    close(): void;
    private handleSubmenu;
    setDirection(direction: 'left' | 'right'): void;
    destroy(): void;
}
export { FlyoutMenu, type FlyoutMenuOptions };
