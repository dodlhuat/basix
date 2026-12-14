import { computePosition } from './position.js';
import { ListenerGroup } from './listeners.js';
import { sanitizeHtml, setState } from './utils.js';
import { pushDismiss } from './a11y.js';

// Grace period for moving the pointer from the trigger onto the tooltip (WCAG 1.4.13).
const HIDE_DELAY = 120;

/** Configuration options for a Tooltip instance. */
interface TooltipOptions {
    position?: 'top' | 'bottom' | 'left' | 'right' | 'auto';
    offset?: number;
    delay?: number;
    className?: string;
    /** Set to true when content is trusted HTML (e.g. from data-tooltip-id).
     *  Defaults to false — content is treated as plain text and escaped. */
    isHtml?: boolean;
}

/** Lightweight tooltip that positions itself relative to a trigger element. */
class Tooltip {
    private static activeTooltip: Tooltip | null = null;
    private static idCounter = 0;

    private readonly trigger: HTMLElement;
    private readonly content: string;
    private readonly options: Required<TooltipOptions>;
    private tooltipElement: HTMLDivElement | null = null;
    private showTimeout: number | null = null;
    private hideTimeout: number | null = null;
    private releaseDismiss: (() => void) | null = null;
    private isVisible = false;
    private listeners = new ListenerGroup();

    public constructor(trigger: HTMLElement, content: string, options: TooltipOptions = {}) {
        this.trigger = trigger;
        this.content = content;
        this.options = {
            position: options.position ?? 'auto',
            offset: options.offset ?? 8,
            delay: options.delay ?? 0,
            className: options.className ?? '',
            isHtml: options.isHtml ?? false,
        };

        this.attachEvents();
    }

    public static initializeAll(): void {
        const triggers = document.querySelectorAll<HTMLElement>('[data-tooltip]');
        triggers.forEach((trigger) => {
            const content = trigger.getAttribute('data-tooltip');
            const position = (trigger.getAttribute('data-tooltip-position') as TooltipOptions['position']) ?? 'auto';
            const className = trigger.getAttribute('data-tooltip-class') ?? '';

            if (content) {
                new Tooltip(trigger, content, { position, className, isHtml: false });
            }
        });

        const advancedTriggers = document.querySelectorAll<HTMLElement>('[data-tooltip-id]');
        advancedTriggers.forEach((trigger) => {
            const contentId = trigger.getAttribute('data-tooltip-id');
            const position = (trigger.getAttribute('data-tooltip-position') as TooltipOptions['position']) ?? 'auto';
            const className = trigger.getAttribute('data-tooltip-class') ?? '';

            if (contentId) {
                const contentElement = document.getElementById(contentId);
                if (contentElement) {
                    const content = contentElement.innerHTML;
                    new Tooltip(trigger, content, { position, className, isHtml: true });
                }
            }
        });
    }

    public show(): void {
        this.cancelHide();
        if (this.showTimeout !== null) {
            clearTimeout(this.showTimeout);
        }
        if (this.isVisible) return;

        this.showTimeout = window.setTimeout(() => {
            this.showTimeout = null;
            Tooltip.hideActive();
            this.createTooltip();
            this.position();
            // Escape dismisses the tooltip without moving focus (WCAG 1.4.13).
            this.releaseDismiss = pushDismiss(() => this.hide());

            const tooltip = this.tooltipElement;
            requestAnimationFrame(() => {
                if (!tooltip || this.tooltipElement !== tooltip) return;
                setState(tooltip, 'visible', true);
                this.isVisible = true;
                Tooltip.activeTooltip = this;
            });
        }, this.options.delay);
    }

    public hide(): void {
        this.cancelHide();
        if (this.showTimeout !== null) {
            clearTimeout(this.showTimeout);
            this.showTimeout = null;
        }

        this.releaseDismiss?.();
        this.releaseDismiss = null;

        const tooltip = this.tooltipElement;
        if (!tooltip) return;

        setState(tooltip, 'visible', false);
        this.isVisible = false;
        this.tooltipElement = null;
        this.restoreDescribedBy();
        if (Tooltip.activeTooltip === this) {
            Tooltip.activeTooltip = null;
        }

        setTimeout(() => tooltip.remove(), 200);
    }

    public destroy(): void {
        this.hide();
        this.listeners.destroy();
        this.restoreDescribedBy();
    }

    private static hideActive(): void {
        if (Tooltip.activeTooltip) {
            Tooltip.activeTooltip.hide();
        }
    }

    private createTooltip(): void {
        const tooltip = document.createElement('div');
        tooltip.className = 'tooltip';
        tooltip.id = `tooltip-${++Tooltip.idCounter}`;
        tooltip.setAttribute('role', 'tooltip');

        const tooltipContent = document.createElement('div');
        tooltipContent.className = 'tooltip-content';
        if (this.options.isHtml) {
            tooltipContent.innerHTML = sanitizeHtml(this.content);
        } else {
            tooltipContent.textContent = this.content;
        }
        tooltip.appendChild(tooltipContent);

        if (this.options.className) {
            tooltip.classList.add(this.options.className);
        }

        // Hovering the tooltip itself keeps it open, so the pointer can move onto it.
        const sig = { signal: this.listeners.signal };
        tooltip.addEventListener('mouseenter', () => this.cancelHide(), sig);
        tooltip.addEventListener('mouseleave', () => this.scheduleHide(), sig);

        document.body.appendChild(tooltip);
        this.tooltipElement = tooltip;

        // Added to an existing description rather than replacing it; restored when the tooltip hides.
        const previousDescribedBy = this.trigger.getAttribute('aria-describedby') ?? '';
        this.trigger.setAttribute('data-previous-describedby', previousDescribedBy);
        this.trigger.setAttribute('aria-describedby', `${previousDescribedBy} ${tooltip.id}`.trim());
    }

    private restoreDescribedBy(): void {
        if (!this.trigger.hasAttribute('data-previous-describedby')) return;
        const previousDescribedBy = this.trigger.getAttribute('data-previous-describedby');
        if (previousDescribedBy) {
            this.trigger.setAttribute('aria-describedby', previousDescribedBy);
        } else {
            this.trigger.removeAttribute('aria-describedby');
        }
        this.trigger.removeAttribute('data-previous-describedby');
    }

    private scheduleHide(): void {
        this.cancelHide();
        this.hideTimeout = window.setTimeout(() => this.hide(), HIDE_DELAY);
    }

    private cancelHide(): void {
        if (this.hideTimeout !== null) {
            clearTimeout(this.hideTimeout);
            this.hideTimeout = null;
        }
    }

    private position(): void {
        if (!this.tooltipElement) return;

        const { left, top, placement } = computePosition(this.trigger.getBoundingClientRect(), this.tooltipElement.getBoundingClientRect(), {
            placement: this.options.position,
            offset: this.options.offset,
        });

        this.tooltipElement.style.left = `${left}px`;
        this.tooltipElement.style.top = `${top}px`;
        this.tooltipElement.setAttribute('data-position', placement);
    }

    private attachEvents(): void {
        const sig = { signal: this.listeners.signal };
        this.trigger.addEventListener('mouseenter', () => this.show(), sig);
        this.trigger.addEventListener('mouseleave', () => this.scheduleHide(), sig);
        this.trigger.addEventListener('focus', () => this.show(), sig);
        this.trigger.addEventListener('blur', () => this.hide(), sig);
    }
}

export { Tooltip };
export type { TooltipOptions };
