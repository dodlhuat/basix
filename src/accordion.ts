import { ListenerGroup } from './listeners.js';

let accordionCount = 0;

/**
 * Optional enhancement for the CSS-only accordion. Each `label.accordion-header` becomes a
 * `<button aria-expanded>` (the WAI-ARIA accordion pattern); the hidden checkbox or radio stays
 * as the state that the CSS reads, so markup, styles and the no-JS fallback are unchanged.
 */
class Accordion {
    private readonly container: HTMLElement;
    private readonly items: { input: HTMLInputElement; button: HTMLButtonElement; label: HTMLLabelElement }[] = [];
    private readonly listeners = new ListenerGroup();

    public constructor(elementOrSelector: string | HTMLElement) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector<HTMLElement>(elementOrSelector) : elementOrSelector;
        if (!element) {
            throw new Error(`Accordion: Element not found for selector "${elementOrSelector}"`);
        }

        this.container = element;
        this.container.querySelectorAll<HTMLElement>('.accordion-item').forEach((item) => this.enhanceItem(item));
        this.sync();
    }

    /** Opens (`true`), closes (`false`) or toggles the section at `index`. */
    public toggle(index: number, open?: boolean): void {
        const entry = this.items[index];
        if (!entry) return;

        const next = open ?? !entry.input.checked;
        if (entry.input.type === 'radio' && next) {
            entry.input.checked = true;
        } else {
            // A checked radio cannot be unchecked by the user; the button allows closing it again.
            entry.input.checked = next;
        }
        entry.input.dispatchEvent(new Event('change', { bubbles: true }));
        this.sync();
    }

    public destroy(): void {
        this.listeners.destroy();
        this.items.forEach(({ input, button, label }) => {
            button.replaceWith(label);
            input.removeAttribute('tabindex');
            input.removeAttribute('aria-hidden');
        });
        this.items.length = 0;
    }

    /** Enhances every `.accordion` on the page and returns the instances. */
    public static initAll(selector = '.accordion'): Accordion[] {
        return Array.from(document.querySelectorAll<HTMLElement>(selector)).map((el) => new Accordion(el));
    }

    private enhanceItem(item: HTMLElement): void {
        const input = item.querySelector<HTMLInputElement>(':scope > .accordion-toggle');
        const label = item.querySelector<HTMLLabelElement>(':scope > label.accordion-header');
        const content = item.querySelector<HTMLElement>(':scope > .accordion-content');
        if (!input || !label) return;

        const id = ++accordionCount;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = label.className;
        button.id = label.id || `accordion-header-${id}`;
        button.append(...Array.from(label.childNodes).map((node) => node.cloneNode(true)));
        if (content) {
            content.id ||= `accordion-panel-${id}`;
            button.setAttribute('aria-controls', content.id);
        }
        label.replaceWith(button);

        // The input only holds state for the CSS now; the button is the control.
        input.tabIndex = -1;
        input.setAttribute('aria-hidden', 'true');

        const index = this.items.length;
        this.items.push({ input, button, label });

        const sig = { signal: this.listeners.signal };
        button.addEventListener('click', () => this.toggle(index), sig);
        input.addEventListener('change', () => this.sync(), sig);
    }

    // Radios in a group change each other, so every item is re-read.
    private sync(): void {
        this.items.forEach(({ input, button }) => button.setAttribute('aria-expanded', String(input.checked)));
    }
}

export { Accordion };
