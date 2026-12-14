import { escapeAttr, escapeHtml, setState } from './utils.js';
import { ListenerGroup } from './listeners.js';
import { pushDismiss } from './a11y.js';
let dropdownCount = 0;
class VirtualDropdown {
    container;
    options;
    multiSelect;
    searchable;
    placeholder;
    renderLimit;
    itemHeight;
    onSelect;
    selectedLabel;
    anchorName;
    label;
    searchPlaceholder;
    id = `vd-${++dropdownCount}`;
    trigger;
    triggerText;
    menu;
    listWrapper;
    scroller;
    spacer;
    content;
    searchInput;
    selectedValues;
    filteredOptions;
    isOpen;
    scrollTop;
    activeIndex = -1;
    releaseDismiss = null;
    listeners = new ListenerGroup();
    constructor(config) {
        const containerElement = typeof config.container === 'string' ? document.querySelector(config.container) : config.container;
        if (!containerElement) {
            throw new Error('Container element not found');
        }
        this.container = containerElement;
        this.options = config.options || [];
        this.multiSelect = config.multiSelect ?? false;
        this.searchable = config.searchable ?? false;
        this.placeholder = config.placeholder || 'Select...';
        this.renderLimit = config.renderLimit ?? 20;
        this.itemHeight = config.itemHeight ?? 40;
        this.onSelect = config.onSelect ?? null;
        this.selectedLabel = config.selectedLabel ?? ((count) => `${count} item${count !== 1 ? 's' : ''} selected`);
        this.anchorName = `--vd-${Math.random().toString(36).slice(2, 9)}`;
        this.label = config.label ?? this.placeholder;
        this.searchPlaceholder = config.searchPlaceholder ?? 'Search...';
        this.selectedValues = new Set();
        this.filteredOptions = [...this.options];
        this.isOpen = false;
        this.scrollTop = 0;
        this.init();
    }
    init() {
        this.container.classList.add('custom-dropdown');
        this.renderBase();
        this.bindEvents();
        this.updateTrigger();
    }
    renderBase() {
        this.container.innerHTML = `
      <span class="visually-hidden" id="${this.id}-label">${escapeHtml(this.label)}</span>
      <div class="dropdown-trigger" tabindex="0" role="combobox" aria-haspopup="listbox" aria-expanded="false"
           aria-controls="${this.id}-listbox" aria-labelledby="${this.id}-label ${this.id}-value">
        <span class="trigger-text" id="${this.id}-value">${escapeHtml(this.placeholder)}</span>
        <span class="trigger-arrow" aria-hidden="true">▼</span>
      </div>
      <div class="dropdown-menu" popover="manual">
        ${this.searchable
            ? `<div class="dropdown-search"><input type="text" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="${this.id}-listbox" placeholder="${escapeAttr(this.searchPlaceholder)}" aria-label="${escapeAttr(this.searchPlaceholder)}"></div>`
            : ''}
        <div class="dropdown-list-wrapper">
          <div class="dropdown-list-scroller">
            <div class="virtual-spacer"></div>
            <div class="virtual-content" role="listbox" id="${this.id}-listbox" aria-labelledby="${this.id}-label"${this.multiSelect ? ' aria-multiselectable="true"' : ''}></div>
          </div>
        </div>
      </div>
    `;
        this.trigger = this.querySelector('.dropdown-trigger');
        this.triggerText = this.querySelector('.trigger-text');
        this.menu = this.querySelector('.dropdown-menu');
        this.listWrapper = this.querySelector('.dropdown-list-wrapper');
        this.scroller = this.querySelector('.dropdown-list-scroller');
        this.spacer = this.querySelector('.virtual-spacer');
        this.content = this.querySelector('.virtual-content');
        this.trigger.style.setProperty('anchor-name', this.anchorName);
        this.menu.style.setProperty('position-anchor', this.anchorName);
        if (this.searchable) {
            this.searchInput = this.querySelector('.dropdown-search input');
        }
    }
    querySelector(selector) {
        const element = this.container.querySelector(selector);
        if (!element) {
            throw new Error(`Required element not found: ${selector}`);
        }
        return element;
    }
    bindEvents() {
        const sig = { signal: this.listeners.signal };
        this.trigger.addEventListener('click', () => this.toggle(), sig);
        this.trigger.addEventListener('keydown', this.handleTriggerKeydown, sig);
        this.searchInput?.addEventListener('keydown', this.handleSearchKeydown, sig);
        this.content.addEventListener('click', (e) => {
            e.stopPropagation();
            const item = e.target.closest('.dropdown-item');
            if (!item)
                return;
            this.activeIndex = Number(item.dataset.idx);
            const value = item.dataset.value;
            if (value !== undefined)
                this.handleSelect(value);
        }, sig);
        this.content.addEventListener('mousedown', (e) => e.preventDefault(), sig);
        this.container.addEventListener('focusout', (e) => {
            const next = e.relatedTarget;
            if (this.isOpen && !this.container.contains(next) && !this.menu.contains(next))
                this.close();
        }, sig);
        document.addEventListener('click', (e) => {
            if (!this.container.contains(e.target) && !this.menu.contains(e.target)) {
                this.close();
            }
        }, sig);
        if (this.searchable && this.searchInput) {
            this.searchInput.addEventListener('input', (e) => {
                this.handleSearch(e.target.value);
            }, sig);
        }
        this.listWrapper.addEventListener('scroll', (e) => {
            this.scrollTop = e.target.scrollTop;
            this.renderList();
        }, sig);
        this.menu.addEventListener('toggle', (e) => {
            const te = e;
            if (te.newState === 'closed' && this.isOpen) {
                this.isOpen = false;
                setState(this.container, 'open', false);
                this.trigger.setAttribute('aria-expanded', 'false');
                this.setActive(-1);
                this.releaseDismiss?.();
                this.releaseDismiss = null;
            }
        }, sig);
    }
    toggle() {
        if (this.isOpen) {
            this.close();
        }
        else {
            this.open();
        }
    }
    open(activeIndex) {
        if (!this.isOpen) {
            this.isOpen = true;
            setState(this.container, 'open', true);
            this.menu.showPopover();
            this.trigger.setAttribute('aria-expanded', 'true');
            this.releaseDismiss = pushDismiss(() => {
                this.close();
                this.trigger.focus();
            });
            this.renderList();
            if (this.searchable && this.searchInput) {
                this.searchInput.focus();
            }
        }
        const firstSelected = this.filteredOptions.findIndex((opt) => this.selectedValues.has(opt.value));
        this.setActive(activeIndex ?? Math.max(0, firstSelected));
    }
    close() {
        if (!this.isOpen)
            return;
        const hadFocus = this.menu.contains(document.activeElement);
        this.isOpen = false;
        setState(this.container, 'open', false);
        this.menu.hidePopover();
        this.trigger.setAttribute('aria-expanded', 'false');
        this.setActive(-1);
        this.releaseDismiss?.();
        this.releaseDismiss = null;
        if (hadFocus)
            this.trigger.focus();
    }
    focusOwner() {
        return this.isOpen && this.searchInput ? this.searchInput : this.trigger;
    }
    setActive(index) {
        const count = this.filteredOptions.length;
        this.activeIndex = count === 0 || index < 0 ? -1 : Math.min(count - 1, index);
        if (this.activeIndex >= 0) {
            const top = this.activeIndex * this.itemHeight;
            const viewHeight = this.listWrapper.clientHeight || this.itemHeight * this.renderLimit;
            if (top < this.listWrapper.scrollTop) {
                this.listWrapper.scrollTop = top;
            }
            else if (top + this.itemHeight > this.listWrapper.scrollTop + viewHeight) {
                this.listWrapper.scrollTop = top + this.itemHeight - viewHeight;
            }
            this.scrollTop = this.listWrapper.scrollTop;
            this.renderList();
        }
        else {
            const active = this.content.querySelector('.dropdown-item.is-active');
            if (active)
                setState(active, 'active', false);
        }
        for (const owner of [this.trigger, this.searchInput]) {
            if (!owner)
                continue;
            if (this.activeIndex >= 0 && owner === this.focusOwner())
                owner.setAttribute('aria-activedescendant', this.optionId(this.activeIndex));
            else
                owner.removeAttribute('aria-activedescendant');
        }
    }
    optionId(index) {
        return `${this.id}-option-${index}`;
    }
    handleListKeys(e) {
        const last = this.filteredOptions.length - 1;
        const page = Math.max(1, this.renderLimit - 1);
        switch (e.key) {
            case 'ArrowDown':
                this.setActive(Math.min(last, this.activeIndex + 1));
                return true;
            case 'ArrowUp':
                if (e.altKey) {
                    this.close();
                    this.trigger.focus();
                }
                else {
                    this.setActive(Math.max(0, this.activeIndex - 1));
                }
                return true;
            case 'PageDown':
                this.setActive(Math.min(last, this.activeIndex + page));
                return true;
            case 'PageUp':
                this.setActive(Math.max(0, this.activeIndex - page));
                return true;
            case 'Enter':
                this.selectActive();
                return true;
            default:
                return false;
        }
    }
    selectActive() {
        const option = this.filteredOptions[this.activeIndex];
        if (option)
            this.handleSelect(String(option.value));
    }
    handleTriggerKeydown = (e) => {
        if (e.ctrlKey || e.metaKey)
            return;
        let handled = true;
        if (!this.isOpen) {
            if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')
                this.open();
            else if (e.key === 'ArrowUp')
                this.open();
            else if (e.key === 'Home')
                this.open(0);
            else if (e.key === 'End')
                this.open(this.filteredOptions.length - 1);
            else
                handled = this.typeAhead(e.key);
        }
        else if (e.key === 'Home') {
            this.setActive(0);
        }
        else if (e.key === 'End') {
            this.setActive(this.filteredOptions.length - 1);
        }
        else if (e.key === ' ') {
            this.selectActive();
        }
        else if (!this.handleListKeys(e)) {
            handled = this.typeAhead(e.key);
        }
        if (handled)
            e.preventDefault();
    };
    handleSearchKeydown = (e) => {
        if (this.handleListKeys(e))
            e.preventDefault();
    };
    typeAhead(key) {
        if (key.length !== 1 || key === ' ')
            return false;
        const char = key.toLocaleLowerCase();
        const count = this.filteredOptions.length;
        for (let i = 1; i <= count; i++) {
            const index = (this.activeIndex + i + count) % count;
            if (this.filteredOptions[index].label.toLocaleLowerCase().startsWith(char)) {
                this.open(index);
                return true;
            }
        }
        return false;
    }
    handleSearch(query) {
        if (!query.trim()) {
            this.filteredOptions = [...this.options];
        }
        else {
            const lowerQuery = query.toLowerCase();
            this.filteredOptions = this.options.filter((opt) => opt.label.toLowerCase().includes(lowerQuery));
        }
        this.listWrapper.scrollTop = 0;
        this.scrollTop = 0;
        this.renderList();
        this.setActive(this.filteredOptions.length ? 0 : -1);
    }
    renderList() {
        const totalHeight = this.filteredOptions.length * this.itemHeight;
        this.spacer.style.height = `${totalHeight}px`;
        const startIdx = Math.floor(this.scrollTop / this.itemHeight);
        const buffer = 5;
        const renderStart = Math.max(0, startIdx - buffer);
        const renderEnd = Math.min(this.filteredOptions.length, startIdx + this.renderLimit + buffer);
        const offsetY = renderStart * this.itemHeight;
        this.content.style.transform = `translateY(${offsetY}px)`;
        const visibleOptions = this.filteredOptions.slice(renderStart, renderEnd);
        this.content.innerHTML = visibleOptions
            .map((opt, idx) => {
            const realIdx = renderStart + idx;
            const isSelected = this.selectedValues.has(opt.value);
            const isActive = realIdx === this.activeIndex;
            return `
          <div class="dropdown-item${isSelected ? ' is-selected selected' : ''}${isActive ? ' is-active active' : ''}"
               id="${this.optionId(realIdx)}"
               data-value="${escapeAttr(String(opt.value))}"
               data-idx="${realIdx}"
               role="option"
               aria-selected="${isSelected}"
               aria-setsize="${this.filteredOptions.length}"
               aria-posinset="${realIdx + 1}"
               style="height: ${this.itemHeight}px; line-height: ${this.itemHeight}px;">
            ${this.multiSelect ? `<input type="checkbox" ${isSelected ? 'checked' : ''} tabindex="-1" aria-hidden="true">` : ''}
            <span class="item-label">${escapeHtml(opt.label)}</span>
          </div>
        `;
        })
            .join('');
    }
    handleSelect(valueString) {
        const selectedOpt = this.filteredOptions.find((o) => String(o.value) === valueString);
        if (!selectedOpt)
            return;
        const val = selectedOpt.value;
        if (this.multiSelect) {
            if (this.selectedValues.has(val)) {
                this.selectedValues.delete(val);
            }
            else {
                this.selectedValues.add(val);
            }
            this.renderList();
        }
        else {
            this.selectedValues.clear();
            this.selectedValues.add(val);
            const hadFocus = this.menu.contains(document.activeElement);
            this.close();
            if (hadFocus || document.activeElement === document.body)
                this.trigger.focus();
        }
        this.updateTrigger();
        this.onSelect?.(Array.from(this.selectedValues));
    }
    updateTrigger() {
        if (this.selectedValues.size === 0) {
            this.triggerText.textContent = this.placeholder;
            this.triggerText.classList.remove('has-value');
        }
        else {
            this.triggerText.classList.add('has-value');
            if (this.multiSelect) {
                this.triggerText.textContent = this.selectedLabel(this.selectedValues.size);
            }
            else {
                const val = Array.from(this.selectedValues)[0];
                const opt = this.options.find((o) => o.value === val);
                this.triggerText.textContent = opt ? opt.label : String(val);
            }
        }
    }
    getValue() {
        return Array.from(this.selectedValues);
    }
    setValue(values) {
        this.selectedValues.clear();
        values.forEach((val) => {
            if (this.options.some((opt) => opt.value === val)) {
                this.selectedValues.add(val);
            }
        });
        this.updateTrigger();
        if (this.isOpen) {
            this.renderList();
        }
    }
    clearSelection() {
        this.selectedValues.clear();
        this.updateTrigger();
        if (this.isOpen) {
            this.renderList();
        }
    }
    destroy() {
        if (this.isOpen)
            this.menu.hidePopover();
        this.releaseDismiss?.();
        this.listeners.destroy();
        this.container.innerHTML = '';
        this.container.classList.remove('custom-dropdown', 'open');
    }
}
export { VirtualDropdown };
