interface DropdownOptions {
    closeOnSelect?: boolean;
    allowMultipleOpen?: boolean;
}
interface DropdownSelectDetail {
    text: string;
    element: HTMLElement;
}
declare class Dropdown {
    private container;
    private trigger;
    private menu;
    private options;
    private listeners;
    private releaseDismiss;
    constructor(selector: string, options?: DropdownOptions);
    private init;
    private attachEventListeners;
    private setupItems;
    private updatePosition;
    toggle(): void;
    close(): void;
    open(): void;
    private toggleSubmenu;
    private closeAllSubmenus;
    private isOpen;
    private itemsOf;
    private focusItem;
    private openSubmenu;
    private handleTriggerKeydown;
    private handleMenuKeydown;
    private typeAhead;
    private handleSelection;
    destroy(): void;
}
export { Dropdown, type DropdownSelectDetail };
