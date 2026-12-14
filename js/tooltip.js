import { computePosition } from './position.js';
import { ListenerGroup } from './listeners.js';
import { sanitizeHtml, setState } from './utils.js';
import { pushDismiss } from './a11y.js';
const HIDE_DELAY = 120;
class Tooltip {
    static activeTooltip = null;
    static idCounter = 0;
    trigger;
    content;
    options;
    tooltipElement = null;
    showTimeout = null;
    hideTimeout = null;
    releaseDismiss = null;
    isVisible = false;
    listeners = new ListenerGroup();
    constructor(trigger, content, options = {}) {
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
    static initializeAll() {
        const triggers = document.querySelectorAll('[data-tooltip]');
        triggers.forEach((trigger) => {
            const content = trigger.getAttribute('data-tooltip');
            const position = trigger.getAttribute('data-tooltip-position') ?? 'auto';
            const className = trigger.getAttribute('data-tooltip-class') ?? '';
            if (content) {
                new Tooltip(trigger, content, { position, className, isHtml: false });
            }
        });
        const advancedTriggers = document.querySelectorAll('[data-tooltip-id]');
        advancedTriggers.forEach((trigger) => {
            const contentId = trigger.getAttribute('data-tooltip-id');
            const position = trigger.getAttribute('data-tooltip-position') ?? 'auto';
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
    show() {
        this.cancelHide();
        if (this.showTimeout !== null) {
            clearTimeout(this.showTimeout);
        }
        if (this.isVisible)
            return;
        this.showTimeout = window.setTimeout(() => {
            this.showTimeout = null;
            Tooltip.hideActive();
            this.createTooltip();
            this.position();
            this.releaseDismiss = pushDismiss(() => this.hide());
            const tooltip = this.tooltipElement;
            requestAnimationFrame(() => {
                if (!tooltip || this.tooltipElement !== tooltip)
                    return;
                setState(tooltip, 'visible', true);
                this.isVisible = true;
                Tooltip.activeTooltip = this;
            });
        }, this.options.delay);
    }
    hide() {
        this.cancelHide();
        if (this.showTimeout !== null) {
            clearTimeout(this.showTimeout);
            this.showTimeout = null;
        }
        this.releaseDismiss?.();
        this.releaseDismiss = null;
        const tooltip = this.tooltipElement;
        if (!tooltip)
            return;
        setState(tooltip, 'visible', false);
        this.isVisible = false;
        this.tooltipElement = null;
        this.restoreDescribedBy();
        if (Tooltip.activeTooltip === this) {
            Tooltip.activeTooltip = null;
        }
        setTimeout(() => tooltip.remove(), 200);
    }
    destroy() {
        this.hide();
        this.listeners.destroy();
        this.restoreDescribedBy();
    }
    static hideActive() {
        if (Tooltip.activeTooltip) {
            Tooltip.activeTooltip.hide();
        }
    }
    createTooltip() {
        const tooltip = document.createElement('div');
        tooltip.className = 'tooltip';
        tooltip.id = `tooltip-${++Tooltip.idCounter}`;
        tooltip.setAttribute('role', 'tooltip');
        const tooltipContent = document.createElement('div');
        tooltipContent.className = 'tooltip-content';
        if (this.options.isHtml) {
            tooltipContent.innerHTML = sanitizeHtml(this.content);
        }
        else {
            tooltipContent.textContent = this.content;
        }
        tooltip.appendChild(tooltipContent);
        if (this.options.className) {
            tooltip.classList.add(this.options.className);
        }
        const sig = { signal: this.listeners.signal };
        tooltip.addEventListener('mouseenter', () => this.cancelHide(), sig);
        tooltip.addEventListener('mouseleave', () => this.scheduleHide(), sig);
        document.body.appendChild(tooltip);
        this.tooltipElement = tooltip;
        const previousDescribedBy = this.trigger.getAttribute('aria-describedby') ?? '';
        this.trigger.setAttribute('data-previous-describedby', previousDescribedBy);
        this.trigger.setAttribute('aria-describedby', `${previousDescribedBy} ${tooltip.id}`.trim());
    }
    restoreDescribedBy() {
        if (!this.trigger.hasAttribute('data-previous-describedby'))
            return;
        const previousDescribedBy = this.trigger.getAttribute('data-previous-describedby');
        if (previousDescribedBy) {
            this.trigger.setAttribute('aria-describedby', previousDescribedBy);
        }
        else {
            this.trigger.removeAttribute('aria-describedby');
        }
        this.trigger.removeAttribute('data-previous-describedby');
    }
    scheduleHide() {
        this.cancelHide();
        this.hideTimeout = window.setTimeout(() => this.hide(), HIDE_DELAY);
    }
    cancelHide() {
        if (this.hideTimeout !== null) {
            clearTimeout(this.hideTimeout);
            this.hideTimeout = null;
        }
    }
    position() {
        if (!this.tooltipElement)
            return;
        const { left, top, placement } = computePosition(this.trigger.getBoundingClientRect(), this.tooltipElement.getBoundingClientRect(), {
            placement: this.options.position,
            offset: this.options.offset,
        });
        this.tooltipElement.style.left = `${left}px`;
        this.tooltipElement.style.top = `${top}px`;
        this.tooltipElement.setAttribute('data-position', placement);
    }
    attachEvents() {
        const sig = { signal: this.listeners.signal };
        this.trigger.addEventListener('mouseenter', () => this.show(), sig);
        this.trigger.addEventListener('mouseleave', () => this.scheduleHide(), sig);
        this.trigger.addEventListener('focus', () => this.show(), sig);
        this.trigger.addEventListener('blur', () => this.hide(), sig);
    }
}
export { Tooltip };
