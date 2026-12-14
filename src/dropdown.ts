import { setState, hasState } from './utils.js';
import { bestPlacement } from './position.js';
import { ListenerGroup } from './listeners.js';
import { pushDismiss } from './a11y.js';

let dropdownCount = 0;

/** Configuration options for a Dropdown instance. */
interface DropdownOptions {
    closeOnSelect?: boolean;
    allowMultipleOpen?: boolean;
}

/** Event detail payload for the `dropdown-select` custom event. */
interface DropdownSelectDetail {
    text: string;
    element: HTMLElement;
}

/** Hierarchical dropdown menu with optional multi-open and close-on-select behaviour. */
class Dropdown {
    private container: HTMLElement;
    private trigger: HTMLElement;
    private menu: HTMLElement;
    private options: Required<DropdownOptions>;
    private listeners = new ListenerGroup();
    private releaseDismiss: (() => void) | null = null;

    public constructor(selector: string, options: DropdownOptions = {}) {
        const container = document.querySelector<HTMLElement>(selector);

        if (!container) {
            throw new Error(`Dropdown container "${selector}" not found`);
        }

        this.container = container;

        const trigger = this.container.querySelector<HTMLElement>('.dropdown-trigger');
        const menu = this.container.querySelector<HTMLElement>('.dropdown-menu');

        if (!trigger || !menu) {
            throw new Error('Dropdown requires .dropdown-trigger and .dropdown-menu elements');
        }

        this.trigger = trigger;
        this.menu = menu;

        this.options = {
            closeOnSelect: options.closeOnSelect ?? true,
            allowMultipleOpen: options.allowMultipleOpen ?? false,
        };

        this.init();
    }

    private init(): void {
        this.setupItems();
        this.attachEventListeners();
    }

    private attachEventListeners(): void {
        const { signal } = this.listeners;

        this.trigger.addEventListener(
            'click',
            (e: MouseEvent) => {
                e.stopPropagation();
                this.toggle();
            },
            { signal },
        );

        this.trigger.addEventListener('keydown', (e: KeyboardEvent) => this.handleTriggerKeydown(e), { signal });
        this.menu.addEventListener('keydown', (e: KeyboardEvent) => this.handleMenuKeydown(e), { signal });
        // Tabbing out of an open menu closes it.
        this.container.addEventListener(
            'focusout',
            (e: FocusEvent) => {
                if (this.isOpen() && !this.container.contains(e.relatedTarget as Node | null)) this.close();
            },
            { signal },
        );

        document.addEventListener(
            'click',
            (e: MouseEvent) => {
                if (!this.container.contains(e.target as Node)) {
                    this.close();
                }
            },
            { signal },
        );

        this.menu.addEventListener(
            'click',
            (e: MouseEvent) => {
                e.stopPropagation();

                const target = e.target as HTMLElement;
                const item = target.closest<HTMLElement>('.dropdown-item');

                if (!item) return;

                const li = item.parentElement as HTMLLIElement;
                const submenu = li.querySelector<HTMLUListElement>('ul');

                if (submenu) {
                    this.toggleSubmenu(li);
                } else {
                    this.handleSelection(item);
                    if (this.options.closeOnSelect) {
                        this.close();
                        this.trigger.focus();
                    }
                }
            },
            { signal },
        );
    }

    // WAI-ARIA menu button: ul[role=menu] > li[role=none] > .dropdown-item[role=menuitem], focus moves into the menu.
    private setupItems(): void {
        const prefix = this.container.id || `dropdown-${++dropdownCount}`;
        this.menu.setAttribute('role', 'menu');
        this.menu.id ||= `${prefix}-menu`;
        this.trigger.setAttribute('aria-haspopup', 'menu');
        this.trigger.setAttribute('aria-expanded', 'false');
        this.trigger.setAttribute('aria-controls', this.menu.id);
        this.trigger.id ||= `${prefix}-trigger`;
        this.menu.setAttribute('aria-labelledby', this.trigger.id);

        const items = this.menu.querySelectorAll<HTMLElement>('.dropdown-item');

        items.forEach((item, index) => {
            const li = item.parentElement as HTMLLIElement;
            const submenu = li.querySelector<HTMLUListElement>(':scope > ul');

            li.setAttribute('role', 'none');
            item.setAttribute('role', 'menuitem');
            item.tabIndex = -1;
            item.id ||= `${prefix}-item-${index}`;

            if (submenu) {
                item.classList.add('has-children');
                item.setAttribute('aria-haspopup', 'menu');
                item.setAttribute('aria-expanded', 'false');
                submenu.setAttribute('role', 'menu');
                submenu.setAttribute('aria-labelledby', item.id);
            }
        });
    }

    private updatePosition(): void {
        const triggerRect = this.trigger.getBoundingClientRect();
        const menuRect = this.menu.getBoundingClientRect();
        const placement = bestPlacement(triggerRect, menuRect, 6);
        this.container.classList.toggle('drop-up', placement === 'top');
    }

    public toggle(): void {
        if (hasState(this.container, 'active')) {
            this.close();
        } else {
            this.open();
        }
    }

    public close(): void {
        const hadFocus = this.menu.contains(document.activeElement);
        setState(this.container, 'active', false);
        this.trigger.setAttribute('aria-expanded', 'false');
        this.closeAllSubmenus();
        this.releaseDismiss?.();
        this.releaseDismiss = null;
        // Focus inside a closed (hidden) menu would be lost; hand it back to the trigger.
        if (hadFocus) this.trigger.focus();
    }

    public open(): void {
        if (this.isOpen()) return;
        this.updatePosition();
        setState(this.container, 'active', true);
        this.trigger.setAttribute('aria-expanded', 'true');
        this.releaseDismiss = pushDismiss(() => {
            this.close();
            this.trigger.focus();
        });
    }

    private toggleSubmenu(li: HTMLLIElement): void {
        const isOpening = !hasState(li, 'open');
        const item = li.querySelector<HTMLElement>(':scope > .dropdown-item');

        if (isOpening && !this.options.allowMultipleOpen) {
            const parent = li.parentElement;
            if (parent) {
                const siblings = Array.from(parent.children) as HTMLLIElement[];

                siblings.forEach((sibling) => {
                    if (sibling !== li && hasState(sibling, 'open')) {
                        setState(sibling, 'open', false);
                        sibling.querySelector<HTMLElement>(':scope > .dropdown-item')?.setAttribute('aria-expanded', 'false');

                        const deepOpenItems = sibling.querySelectorAll<HTMLLIElement>('.is-open');
                        deepOpenItems.forEach((el) => {
                            setState(el, 'open', false);
                            el.querySelector<HTMLElement>(':scope > .dropdown-item')?.setAttribute('aria-expanded', 'false');
                        });
                    }
                });
            }
        }

        setState(li, 'open', isOpening);
        item?.setAttribute('aria-expanded', String(isOpening));
    }

    private closeAllSubmenus(): void {
        const openItems = this.menu.querySelectorAll<HTMLLIElement>('li.is-open');
        openItems.forEach((item) => {
            setState(item, 'open', false);
            item.querySelector<HTMLElement>(':scope > .dropdown-item')?.setAttribute('aria-expanded', 'false');
        });
    }

    private isOpen(): boolean {
        return hasState(this.container, 'active');
    }

    // Menu items of one level: the direct items of `list`.
    private itemsOf(list: HTMLElement): HTMLElement[] {
        return Array.from(list.children)
            .map((li) => li.querySelector<HTMLElement>(':scope > .dropdown-item'))
            .filter((el): el is HTMLElement => el !== null);
    }

    private focusItem(list: HTMLElement, which: 'first' | 'last'): void {
        const items = this.itemsOf(list);
        (which === 'first' ? items[0] : items[items.length - 1])?.focus();
    }

    private openSubmenu(item: HTMLElement): void {
        const li = item.parentElement as HTMLLIElement;
        if (!hasState(li, 'open')) this.toggleSubmenu(li);
        const submenu = li.querySelector<HTMLElement>(':scope > ul');
        if (submenu) this.focusItem(submenu, 'first');
    }

    private handleTriggerKeydown(e: KeyboardEvent): void {
        if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            this.open();
            this.focusItem(this.menu, 'first');
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            this.open();
            this.focusItem(this.menu, 'last');
        }
    }

    private handleMenuKeydown(e: KeyboardEvent): void {
        const item = (e.target as HTMLElement).closest<HTMLElement>('.dropdown-item');
        if (!item) return;
        const list = item.closest('ul') as HTMLElement;
        const items = this.itemsOf(list);
        const index = items.indexOf(item);
        let handled = true;

        switch (e.key) {
            case 'ArrowDown':
                items[(index + 1) % items.length]?.focus();
                break;
            case 'ArrowUp':
                items[(index - 1 + items.length) % items.length]?.focus();
                break;
            case 'Home':
                items[0]?.focus();
                break;
            case 'End':
                items[items.length - 1]?.focus();
                break;
            case 'ArrowRight':
                if (item.classList.contains('has-children')) this.openSubmenu(item);
                break;
            case 'ArrowLeft':
                if (list !== this.menu) {
                    const parentLi = list.parentElement as HTMLLIElement;
                    this.toggleSubmenu(parentLi);
                    parentLi.querySelector<HTMLElement>(':scope > .dropdown-item')?.focus();
                }
                break;
            case 'Enter':
            case ' ':
                if (item.classList.contains('has-children')) this.openSubmenu(item);
                else item.click();
                break;
            default:
                handled = this.typeAhead(e.key, items, index);
        }

        if (handled) e.preventDefault();
    }

    // A printable character focuses the next item of the level whose text starts with it.
    private typeAhead(key: string, items: HTMLElement[], index: number): boolean {
        if (key.length !== 1 || key === ' ') return false;
        const char = key.toLocaleLowerCase();
        for (let i = 1; i <= items.length; i++) {
            const candidate = items[(index + i) % items.length];
            if ((candidate.textContent ?? '').trim().toLocaleLowerCase().startsWith(char)) {
                candidate.focus();
                return true;
            }
        }
        return false;
    }

    private handleSelection(item: HTMLElement): void {
        const text = item.textContent?.trim() ?? '';

        const event = new CustomEvent<DropdownSelectDetail>('dropdown-select', {
            detail: {
                text,
                element: item,
            },
            bubbles: true,
        });

        this.container.dispatchEvent(event);
    }

    public destroy(): void {
        this.listeners.destroy();
        this.close();
    }
}

export { Dropdown, type DropdownSelectDetail };
