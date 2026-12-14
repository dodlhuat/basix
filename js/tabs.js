import { setState } from './utils.js';
import { ListenerGroup } from './listeners.js';
let tabsCount = 0;
class Tabs {
    container;
    options;
    tabItems;
    tabPanels;
    currentTab;
    idPrefix = `tabs-${++tabsCount}`;
    listeners = new ListenerGroup();
    constructor(elementOrSelector, options = {}) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector(elementOrSelector) : elementOrSelector;
        if (!element) {
            throw new Error(`Tabs: Element not found for selector "${elementOrSelector}"`);
        }
        this.container = element;
        const layout = options.layout ?? 'horizontal';
        this.options = {
            layout,
            defaultTab: options.defaultTab ?? 0,
            menuPos: options.menuPos ?? (layout === 'vertical' ? 'left' : 'top'),
            onChange: options.onChange,
        };
        this.currentTab = this.options.defaultTab;
        this.tabItems = this.container.querySelectorAll('.tab-item');
        this.tabPanels = this.container.querySelectorAll('.tab-panel');
        this.init();
    }
    init() {
        if (this.options.layout === 'vertical') {
            this.container.classList.add('tabs-vertical');
        }
        if (this.tabItems.length === 0) {
            console.warn('No tab items found in container');
            return;
        }
        if (this.tabPanels.length === 0) {
            console.warn('No tab panels found in container');
            return;
        }
        if (this.tabItems.length !== this.tabPanels.length) {
            console.warn('Number of tab items does not match number of tab panels');
        }
        this.bindEvents();
        this.activateTab(this.options.defaultTab);
    }
    bindEvents() {
        const sig = { signal: this.listeners.signal };
        this.tabItems.forEach((item, index) => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                this.activateTab(index);
            }, sig);
            item.addEventListener('keydown', (e) => this.handleKeyboardNavigation(e, index), sig);
            item.setAttribute('role', 'tab');
            item.setAttribute('tabindex', index === this.options.defaultTab ? '0' : '-1');
            item.setAttribute('aria-selected', index === this.options.defaultTab ? 'true' : 'false');
        });
        this.tabPanels.forEach((panel, index) => {
            panel.setAttribute('role', 'tabpanel');
            panel.setAttribute('aria-hidden', index === this.options.defaultTab ? 'false' : 'true');
            if (!panel.hasAttribute('tabindex'))
                panel.setAttribute('tabindex', '0');
        });
        this.linkTabsAndPanels();
    }
    linkTabsAndPanels() {
        const list = this.tabItems[0]?.parentElement;
        if (list) {
            list.setAttribute('role', 'tablist');
            list.setAttribute('aria-orientation', this.options.layout === 'vertical' ? 'vertical' : 'horizontal');
        }
        this.tabItems.forEach((item, index) => {
            const panel = this.tabPanels[index];
            if (!panel)
                return;
            item.id ||= `${this.idPrefix}-tab-${index}`;
            panel.id ||= `${this.idPrefix}-panel-${index}`;
            item.setAttribute('aria-controls', panel.id);
            panel.setAttribute('aria-labelledby', item.id);
        });
    }
    isDisabled(index) {
        const tab = this.tabItems[index];
        return !tab || tab.classList.contains('disabled') || tab.getAttribute('aria-disabled') === 'true';
    }
    findEnabled(from, step) {
        const count = this.tabItems.length;
        for (let i = 1; i <= count; i++) {
            const index = (from + step * i + count) % count;
            if (!this.isDisabled(index))
                return index;
        }
        return from;
    }
    handleKeyboardNavigation(e, currentIndex) {
        let newIndex = currentIndex;
        const isVertical = this.options.layout === 'vertical';
        const next = isVertical ? 'ArrowDown' : 'ArrowRight';
        const previous = isVertical ? 'ArrowUp' : 'ArrowLeft';
        switch (e.key) {
            case next:
                newIndex = this.findEnabled(currentIndex, 1);
                break;
            case previous:
                newIndex = this.findEnabled(currentIndex, -1);
                break;
            case 'Home':
                newIndex = this.findEnabled(-1, 1);
                break;
            case 'End':
                newIndex = this.findEnabled(this.tabItems.length, -1);
                break;
            default:
                return;
        }
        e.preventDefault();
        if (newIndex !== currentIndex) {
            this.activateTab(newIndex);
            this.tabItems[newIndex].focus();
        }
    }
    activateTab(index) {
        if (index < 0 || index >= this.tabItems.length) {
            console.warn(`Invalid tab index: ${index}`);
            return;
        }
        this.tabItems.forEach((item) => {
            setState(item, 'active', false);
            item.setAttribute('tabindex', '-1');
            item.setAttribute('aria-selected', 'false');
        });
        this.tabPanels.forEach((panel) => {
            setState(panel, 'active', false);
            panel.setAttribute('aria-hidden', 'true');
        });
        setState(this.tabItems[index], 'active', true);
        this.tabItems[index].setAttribute('tabindex', '0');
        this.tabItems[index].setAttribute('aria-selected', 'true');
        setState(this.tabPanels[index], 'active', true);
        this.tabPanels[index].setAttribute('aria-hidden', 'false');
        const previousTab = this.currentTab;
        this.currentTab = index;
        if (previousTab !== index)
            this.options.onChange?.(index);
    }
    goToTab(index) {
        this.activateTab(index);
        if (this.tabItems[index]) {
            this.tabItems[index].focus();
        }
    }
    getCurrentTab() {
        return this.currentTab;
    }
    getTabCount() {
        return this.tabItems.length;
    }
    enableTab(index) {
        if (index < 0 || index >= this.tabItems.length)
            return;
        const tab = this.tabItems[index];
        tab.classList.remove('disabled');
        tab.removeAttribute('aria-disabled');
        tab.style.pointerEvents = '';
    }
    disableTab(index) {
        if (index < 0 || index >= this.tabItems.length)
            return;
        const tab = this.tabItems[index];
        tab.classList.add('disabled');
        tab.setAttribute('aria-disabled', 'true');
        tab.style.pointerEvents = 'none';
        if (index === this.currentTab) {
            const firstEnabled = Array.from(this.tabItems).findIndex((item) => !item.classList.contains('disabled'));
            if (firstEnabled !== -1) {
                this.activateTab(firstEnabled);
            }
        }
    }
    destroy() {
        this.listeners.destroy();
        this.container.classList.remove('tabs-vertical');
        this.tabItems.forEach((item) => {
            item.removeAttribute('role');
            item.removeAttribute('tabindex');
            item.removeAttribute('aria-selected');
            item.removeAttribute('aria-controls');
        });
        this.tabPanels.forEach((panel) => {
            panel.removeAttribute('role');
            panel.removeAttribute('aria-hidden');
            panel.removeAttribute('aria-labelledby');
            panel.removeAttribute('tabindex');
        });
        const list = this.tabItems[0]?.parentElement;
        list?.removeAttribute('role');
        list?.removeAttribute('aria-orientation');
    }
}
export { Tabs };
