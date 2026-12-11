interface TooltipOptions {
    position?: 'top' | 'bottom' | 'left' | 'right' | 'auto';
    offset?: number;
    delay?: number;
    className?: string;
    isHtml?: boolean;
}
declare class Tooltip {
    private static activeTooltip;
    private static idCounter;
    private readonly trigger;
    private readonly content;
    private readonly options;
    private tooltipElement;
    private showTimeout;
    private hideTimeout;
    private releaseDismiss;
    private isVisible;
    private listeners;
    constructor(trigger: HTMLElement, content: string, options?: TooltipOptions);
    static initializeAll(): void;
    show(): void;
    hide(): void;
    destroy(): void;
    private static hideActive;
    private createTooltip;
    private restoreDescribedBy;
    private scheduleHide;
    private cancelHide;
    private position;
    private attachEvents;
}
export { Tooltip };
export type { TooltipOptions };
