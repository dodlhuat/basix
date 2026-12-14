interface ContextMenuItemDef {
    label: string;
    icon?: string;
    shortcut?: string;
    disabled?: boolean;
    destructive?: boolean;
    action?: (target: HTMLElement) => void;
    submenu?: ContextMenuInput[];
}
type ContextMenuInput = ContextMenuItemDef | 'separator' | {
    group: string;
};
interface ContextMenuOptions {
    spritePath?: string;
    label?: string;
}
declare class ContextMenu {
    private items;
    private targets;
    private menuEl;
    private currentTarget;
    private listeners;
    private spritePath;
    private readonly label;
    private returnFocus;
    private releaseDismiss;
    private madeFocusable;
    constructor(selectorOrElement: string | HTMLElement | HTMLElement[], items: ContextMenuInput[], options?: ContextMenuOptions);
    private init;
    private openFor;
    private open;
    private close;
    private buildMenu;
    private buildItem;
    private closeAllSubmenus;
    private setSubmenu;
    private itemsOf;
    private handleKeydown;
    private handleFocusOut;
    private typeAhead;
    destroy(): void;
}
export { ContextMenu, type ContextMenuInput, type ContextMenuItemDef, type ContextMenuOptions };
