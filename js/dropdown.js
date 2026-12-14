import { setState, hasState } from './utils.js';
import { bestPlacement } from './position.js';
import { ListenerGroup } from './listeners.js';
import { pushDismiss } from './a11y.js';
let dropdownCount = 0;
class Dropdown {
    container;
    trigger;
    menu;
    options;
    listeners = new ListenerGroup();
    releaseDismiss = null;
    constructor(selector, options = {}) {
        const container = document.querySelector(selector);
        if (!container) {
            throw new Error(`Dropdown container "${selector}" not found`);
        }
        this.container = container;
        const trigger = this.container.querySelector('.dropdown-trigger');
        const menu = this.container.querySelector('.dropdown-menu');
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
    init() {
        this.setupItems();
        this.attachEventListeners();
    }
    attachEventListeners() {
        const { signal } = this.listeners;
        this.trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggle();
        }, { signal });
        this.trigger.addEventListener('keydown', (e) => this.handleTriggerKeydown(e), { signal });
        this.menu.addEventListener('keydown', (e) => this.handleMenuKeydown(e), { signal });
        this.container.addEventListener('focusout', (e) => {
            if (this.isOpen() && !this.container.contains(e.relatedTarget))
                this.close();
        }, { signal });
        document.addEventListener('click', (e) => {
            if (!this.container.contains(e.target)) {
                this.close();
            }
        }, { signal });
        this.menu.addEventListener('click', (e) => {
            e.stopPropagation();
            const target = e.target;
            const item = target.closest('.dropdown-item');
            if (!item)
                return;
            const li = item.parentElement;
            const submenu = li.querySelector('ul');
            if (submenu) {
                this.toggleSubmenu(li);
            }
            else {
                this.handleSelection(item);
                if (this.options.closeOnSelect) {
                    this.close();
                    this.trigger.focus();
                }
            }
        }, { signal });
    }
    setupItems() {
        const prefix = this.container.id || `dropdown-${++dropdownCount}`;
        this.menu.setAttribute('role', 'menu');
        this.menu.id ||= `${prefix}-menu`;
        this.trigger.setAttribute('aria-haspopup', 'menu');
        this.trigger.setAttribute('aria-expanded', 'false');
        this.trigger.setAttribute('aria-controls', this.menu.id);
        this.trigger.id ||= `${prefix}-trigger`;
        this.menu.setAttribute('aria-labelledby', this.trigger.id);
        const items = this.menu.querySelectorAll('.dropdown-item');
        items.forEach((item, index) => {
            const li = item.parentElement;
            const submenu = li.querySelector(':scope > ul');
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
    updatePosition() {
        const triggerRect = this.trigger.getBoundingClientRect();
        const menuRect = this.menu.getBoundingClientRect();
        const placement = bestPlacement(triggerRect, menuRect, 6);
        this.container.classList.toggle('drop-up', placement === 'top');
    }
    toggle() {
        if (hasState(this.container, 'active')) {
            this.close();
        }
        else {
            this.open();
        }
    }
    close() {
        const hadFocus = this.menu.contains(document.activeElement);
        setState(this.container, 'active', false);
        this.trigger.setAttribute('aria-expanded', 'false');
        this.closeAllSubmenus();
        this.releaseDismiss?.();
        this.releaseDismiss = null;
        if (hadFocus)
            this.trigger.focus();
    }
    open() {
        if (this.isOpen())
            return;
        this.updatePosition();
        setState(this.container, 'active', true);
        this.trigger.setAttribute('aria-expanded', 'true');
        this.releaseDismiss = pushDismiss(() => {
            this.close();
            this.trigger.focus();
        });
    }
    toggleSubmenu(li) {
        const isOpening = !hasState(li, 'open');
        const item = li.querySelector(':scope > .dropdown-item');
        if (isOpening && !this.options.allowMultipleOpen) {
            const parent = li.parentElement;
            if (parent) {
                const siblings = Array.from(parent.children);
                siblings.forEach((sibling) => {
                    if (sibling !== li && hasState(sibling, 'open')) {
                        setState(sibling, 'open', false);
                        sibling.querySelector(':scope > .dropdown-item')?.setAttribute('aria-expanded', 'false');
                        const deepOpenItems = sibling.querySelectorAll('.is-open');
                        deepOpenItems.forEach((el) => {
                            setState(el, 'open', false);
                            el.querySelector(':scope > .dropdown-item')?.setAttribute('aria-expanded', 'false');
                        });
                    }
                });
            }
        }
        setState(li, 'open', isOpening);
        item?.setAttribute('aria-expanded', String(isOpening));
    }
    closeAllSubmenus() {
        const openItems = this.menu.querySelectorAll('li.is-open');
        openItems.forEach((item) => {
            setState(item, 'open', false);
            item.querySelector(':scope > .dropdown-item')?.setAttribute('aria-expanded', 'false');
        });
    }
    isOpen() {
        return hasState(this.container, 'active');
    }
    itemsOf(list) {
        return Array.from(list.children)
            .map((li) => li.querySelector(':scope > .dropdown-item'))
            .filter((el) => el !== null);
    }
    focusItem(list, which) {
        const items = this.itemsOf(list);
        (which === 'first' ? items[0] : items[items.length - 1])?.focus();
    }
    openSubmenu(item) {
        const li = item.parentElement;
        if (!hasState(li, 'open'))
            this.toggleSubmenu(li);
        const submenu = li.querySelector(':scope > ul');
        if (submenu)
            this.focusItem(submenu, 'first');
    }
    handleTriggerKeydown(e) {
        if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            this.open();
            this.focusItem(this.menu, 'first');
        }
        else if (e.key === 'ArrowUp') {
            e.preventDefault();
            this.open();
            this.focusItem(this.menu, 'last');
        }
    }
    handleMenuKeydown(e) {
        const item = e.target.closest('.dropdown-item');
        if (!item)
            return;
        const list = item.closest('ul');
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
                if (item.classList.contains('has-children'))
                    this.openSubmenu(item);
                break;
            case 'ArrowLeft':
                if (list !== this.menu) {
                    const parentLi = list.parentElement;
                    this.toggleSubmenu(parentLi);
                    parentLi.querySelector(':scope > .dropdown-item')?.focus();
                }
                break;
            case 'Enter':
            case ' ':
                if (item.classList.contains('has-children'))
                    this.openSubmenu(item);
                else
                    item.click();
                break;
            default:
                handled = this.typeAhead(e.key, items, index);
        }
        if (handled)
            e.preventDefault();
    }
    typeAhead(key, items, index) {
        if (key.length !== 1 || key === ' ')
            return false;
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
    handleSelection(item) {
        const text = item.textContent?.trim() ?? '';
        const event = new CustomEvent('dropdown-select', {
            detail: {
                text,
                element: item,
            },
            bubbles: true,
        });
        this.container.dispatchEvent(event);
    }
    destroy() {
        this.listeners.destroy();
        this.close();
    }
}
export { Dropdown };
