type Politeness = 'polite' | 'assertive';
type DismissHandler = (event: KeyboardEvent) => void;
type RovingOrientation = 'horizontal' | 'vertical' | 'both';
interface FocusTrapOptions {
    initialFocus?: HTMLElement | string | null;
    returnFocus?: boolean;
}
interface RovingFocusOptions {
    selector: string;
    orientation?: RovingOrientation;
    loop?: boolean;
    onMove?: (item: HTMLElement) => void;
}
declare class FocusTrap {
    private readonly container;
    private readonly options;
    private opener;
    private listeners;
    constructor(container: HTMLElement, options?: FocusTrapOptions);
    activate(): void;
    deactivate(): void;
    isActive(): boolean;
    private isTopmost;
    private focusInitial;
    private focusOrContainer;
    private handleKeydown;
    private handleFocusIn;
}
declare class RovingFocus {
    private readonly container;
    private readonly options;
    private readonly listeners;
    constructor(container: HTMLElement, options: RovingFocusOptions);
    update(): void;
    focus(item: HTMLElement): void;
    destroy(): void;
    private getItems;
    private handleFocusIn;
    private handleKeydown;
}
declare function getFocusable(container: HTMLElement): HTMLElement[];
declare function pushDismiss(handler: DismissHandler): () => void;
declare function announce(message: string, politeness?: Politeness): void;
export { FocusTrap, RovingFocus, getFocusable, pushDismiss, announce };
export type { FocusTrapOptions, RovingFocusOptions, RovingOrientation, Politeness, DismissHandler };
