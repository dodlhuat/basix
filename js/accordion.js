import { ListenerGroup } from './listeners.js';
let accordionCount = 0;
class Accordion {
    container;
    items = [];
    listeners = new ListenerGroup();
    constructor(elementOrSelector) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector(elementOrSelector) : elementOrSelector;
        if (!element) {
            throw new Error(`Accordion: Element not found for selector "${elementOrSelector}"`);
        }
        this.container = element;
        this.container.querySelectorAll('.accordion-item').forEach((item) => this.enhanceItem(item));
        this.sync();
    }
    toggle(index, open) {
        const entry = this.items[index];
        if (!entry)
            return;
        const next = open ?? !entry.input.checked;
        if (entry.input.type === 'radio' && next) {
            entry.input.checked = true;
        }
        else {
            entry.input.checked = next;
        }
        entry.input.dispatchEvent(new Event('change', { bubbles: true }));
        this.sync();
    }
    destroy() {
        this.listeners.destroy();
        this.items.forEach(({ input, button, label }) => {
            button.replaceWith(label);
            input.removeAttribute('tabindex');
            input.removeAttribute('aria-hidden');
        });
        this.items.length = 0;
    }
    static initAll(selector = '.accordion') {
        return Array.from(document.querySelectorAll(selector)).map((el) => new Accordion(el));
    }
    enhanceItem(item) {
        const input = item.querySelector(':scope > .accordion-toggle');
        const label = item.querySelector(':scope > label.accordion-header');
        const content = item.querySelector(':scope > .accordion-content');
        if (!input || !label)
            return;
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
        input.tabIndex = -1;
        input.setAttribute('aria-hidden', 'true');
        const index = this.items.length;
        this.items.push({ input, button, label });
        const sig = { signal: this.listeners.signal };
        button.addEventListener('click', () => this.toggle(index), sig);
        input.addEventListener('change', () => this.sync(), sig);
    }
    sync() {
        this.items.forEach(({ input, button }) => button.setAttribute('aria-expanded', String(input.checked)));
    }
}
export { Accordion };
