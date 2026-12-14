import { escapeAttr, escapeHtml, setState } from './utils.js';
import { ListenerGroup } from './listeners.js';
import { pushDismiss } from './a11y.js';

let dropdownCount = 0;

/** A single selectable option for a VirtualDropdown. */
interface DropdownOption {
    label: string;
    value: string | number;
}

/** Configuration for a VirtualDropdown instance. */
interface VirtualDropdownConfig {
    container: string | HTMLElement;
    options: DropdownOption[];
    multiSelect?: boolean;
    searchable?: boolean;
    placeholder?: string;
    renderLimit?: number;
    itemHeight?: number;
    onSelect?: (selectedValues: Array<string | number>) => void;
    selectedLabel?: (count: number) => string;
    /** Accessible name of the control (e.g. the text of a visible label). Default: the placeholder. */
    label?: string;
    /** Placeholder and name of the search field. Default `'Search...'`. */
    searchPlaceholder?: string;
}

/** Virtualised dropdown that renders only visible items for performance with large option lists. */
class VirtualDropdown {
    private readonly container: HTMLElement;
    private readonly options: DropdownOption[];
    private readonly multiSelect: boolean;
    private readonly searchable: boolean;
    private readonly placeholder: string;
    private readonly renderLimit: number;
    private readonly itemHeight: number;
    private readonly onSelect: ((selectedValues: Array<string | number>) => void) | null;
    private readonly selectedLabel: (count: number) => string;
    // Unique CSS anchor name for this instance — prevents conflicts when
    // multiple dropdowns exist on the same page.
    private readonly anchorName: string;
    private readonly label: string;
    private readonly searchPlaceholder: string;
    private readonly id = `vd-${++dropdownCount}`;

    private trigger!: HTMLElement;
    private triggerText!: HTMLElement;
    private menu!: HTMLElement;
    private listWrapper!: HTMLElement;
    private scroller!: HTMLElement;
    private spacer!: HTMLElement;
    private content!: HTMLElement;
    private searchInput?: HTMLInputElement;

    private selectedValues: Set<string | number>;
    private filteredOptions: DropdownOption[];
    private isOpen: boolean;
    private scrollTop: number;
    private activeIndex = -1;
    private releaseDismiss: (() => void) | null = null;

    private listeners = new ListenerGroup();

    public constructor(config: VirtualDropdownConfig) {
        const containerElement = typeof config.container === 'string' ? document.querySelector<HTMLElement>(config.container) : config.container;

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

    private init(): void {
        this.container.classList.add('custom-dropdown');
        this.renderBase();
        this.bindEvents();
        this.updateTrigger();
    }

    private renderBase(): void {
        this.container.innerHTML = `
      <span class="visually-hidden" id="${this.id}-label">${escapeHtml(this.label)}</span>
      <div class="dropdown-trigger" tabindex="0" role="combobox" aria-haspopup="listbox" aria-expanded="false"
           aria-controls="${this.id}-listbox" aria-labelledby="${this.id}-label ${this.id}-value">
        <span class="trigger-text" id="${this.id}-value">${escapeHtml(this.placeholder)}</span>
        <span class="trigger-arrow" aria-hidden="true">▼</span>
      </div>
      <div class="dropdown-menu" popover="manual">
        ${
            this.searchable
                ? `<div class="dropdown-search"><input type="text" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="${this.id}-listbox" placeholder="${escapeAttr(this.searchPlaceholder)}" aria-label="${escapeAttr(this.searchPlaceholder)}"></div>`
                : ''
        }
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

        // Wire up anchor positioning: each instance gets a unique anchor name
        // so multiple dropdowns on the same page don't interfere.
        this.trigger.style.setProperty('anchor-name', this.anchorName);
        this.menu.style.setProperty('position-anchor', this.anchorName);

        if (this.searchable) {
            this.searchInput = this.querySelector('.dropdown-search input');
        }
    }

    private querySelector<T extends HTMLElement>(selector: string): T {
        const element = this.container.querySelector<T>(selector);
        if (!element) {
            throw new Error(`Required element not found: ${selector}`);
        }
        return element;
    }

    private bindEvents(): void {
        const sig = { signal: this.listeners.signal };

        this.trigger.addEventListener('click', () => this.toggle(), sig);

        this.trigger.addEventListener('keydown', this.handleTriggerKeydown, sig);
        this.searchInput?.addEventListener('keydown', this.handleSearchKeydown, sig);

        // Options are rendered and re-rendered while scrolling; handle them by delegation.
        this.content.addEventListener(
            'click',
            (e: MouseEvent) => {
                e.stopPropagation();
                const item = (e.target as HTMLElement).closest<HTMLElement>('.dropdown-item');
                if (!item) return;
                this.activeIndex = Number(item.dataset.idx);
                const value = item.dataset.value;
                if (value !== undefined) this.handleSelect(value);
            },
            sig,
        );
        // Keep focus on the trigger or search field when an option is clicked.
        this.content.addEventListener('mousedown', (e: MouseEvent) => e.preventDefault(), sig);

        // Tabbing away closes the list.
        this.container.addEventListener(
            'focusout',
            (e: FocusEvent) => {
                const next = e.relatedTarget as Node | null;
                if (this.isOpen && !this.container.contains(next) && !this.menu.contains(next)) this.close();
            },
            sig,
        );

        // Close when clicking outside — popover="manual" does not auto-dismiss.
        document.addEventListener(
            'click',
            (e: MouseEvent) => {
                if (!this.container.contains(e.target as Node) && !this.menu.contains(e.target as Node)) {
                    this.close();
                }
            },
            sig,
        );

        if (this.searchable && this.searchInput) {
            this.searchInput.addEventListener(
                'input',
                (e: Event) => {
                    this.handleSearch((e.target as HTMLInputElement).value);
                },
                sig,
            );
        }

        this.listWrapper.addEventListener(
            'scroll',
            (e: Event) => {
                this.scrollTop = (e.target as HTMLElement).scrollTop;
                this.renderList();
            },
            sig,
        );

        // Sync state if the browser closes the popover externally.
        this.menu.addEventListener(
            'toggle',
            (e: Event) => {
                const te = e as ToggleEvent;
                if (te.newState === 'closed' && this.isOpen) {
                    this.isOpen = false;
                    setState(this.container, 'open', false);
                    this.trigger.setAttribute('aria-expanded', 'false');
                    this.setActive(-1);
                    this.releaseDismiss?.();
                    this.releaseDismiss = null;
                }
            },
            sig,
        );
    }

    private toggle(): void {
        if (this.isOpen) {
            this.close();
        } else {
            this.open();
        }
    }

    private open(activeIndex?: number): void {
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

    private close(): void {
        if (!this.isOpen) return;
        const hadFocus = this.menu.contains(document.activeElement);
        this.isOpen = false;
        setState(this.container, 'open', false);
        this.menu.hidePopover();
        this.trigger.setAttribute('aria-expanded', 'false');
        this.setActive(-1);
        this.releaseDismiss?.();
        this.releaseDismiss = null;
        if (hadFocus) this.trigger.focus();
    }

    // The element that holds focus while the list is open: the search field if there is one.
    private focusOwner(): HTMLElement {
        return this.isOpen && this.searchInput ? this.searchInput : this.trigger;
    }

    // Marks option `index` (of the filtered list) as active, scrolling it into the rendered window.
    private setActive(index: number): void {
        const count = this.filteredOptions.length;
        this.activeIndex = count === 0 || index < 0 ? -1 : Math.min(count - 1, index);

        if (this.activeIndex >= 0) {
            const top = this.activeIndex * this.itemHeight;
            const viewHeight = this.listWrapper.clientHeight || this.itemHeight * this.renderLimit;
            if (top < this.listWrapper.scrollTop) {
                this.listWrapper.scrollTop = top;
            } else if (top + this.itemHeight > this.listWrapper.scrollTop + viewHeight) {
                this.listWrapper.scrollTop = top + this.itemHeight - viewHeight;
            }
            this.scrollTop = this.listWrapper.scrollTop;
            this.renderList();
        } else {
            const active = this.content.querySelector('.dropdown-item.is-active');
            if (active) setState(active, 'active', false);
        }

        for (const owner of [this.trigger, this.searchInput]) {
            if (!owner) continue;
            if (this.activeIndex >= 0 && owner === this.focusOwner()) owner.setAttribute('aria-activedescendant', this.optionId(this.activeIndex));
            else owner.removeAttribute('aria-activedescendant');
        }
    }

    private optionId(index: number): string {
        return `${this.id}-option-${index}`;
    }

    // Keys shared by the trigger and the search field while the list is open.
    private handleListKeys(e: KeyboardEvent): boolean {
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
                } else {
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

    private selectActive(): void {
        const option = this.filteredOptions[this.activeIndex];
        if (option) this.handleSelect(String(option.value));
    }

    private handleTriggerKeydown = (e: KeyboardEvent): void => {
        if (e.ctrlKey || e.metaKey) return;
        let handled = true;

        if (!this.isOpen) {
            if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') this.open();
            else if (e.key === 'ArrowUp') this.open();
            else if (e.key === 'Home') this.open(0);
            else if (e.key === 'End') this.open(this.filteredOptions.length - 1);
            else handled = this.typeAhead(e.key);
        } else if (e.key === 'Home') {
            this.setActive(0);
        } else if (e.key === 'End') {
            this.setActive(this.filteredOptions.length - 1);
        } else if (e.key === ' ') {
            this.selectActive();
        } else if (!this.handleListKeys(e)) {
            handled = this.typeAhead(e.key);
        }

        if (handled) e.preventDefault();
    };

    // In the search field Home/End/Space keep their text-editing meaning.
    private handleSearchKeydown = (e: KeyboardEvent): void => {
        if (this.handleListKeys(e)) e.preventDefault();
    };

    // A printable character activates the next option whose label starts with it.
    private typeAhead(key: string): boolean {
        if (key.length !== 1 || key === ' ') return false;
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

    private handleSearch(query: string): void {
        if (!query.trim()) {
            this.filteredOptions = [...this.options];
        } else {
            const lowerQuery = query.toLowerCase();
            this.filteredOptions = this.options.filter((opt) => opt.label.toLowerCase().includes(lowerQuery));
        }

        this.listWrapper.scrollTop = 0;
        this.scrollTop = 0;
        this.renderList();
        this.setActive(this.filteredOptions.length ? 0 : -1);
    }

    private renderList(): void {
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

    private handleSelect(valueString: string): void {
        const selectedOpt = this.filteredOptions.find((o) => String(o.value) === valueString);

        if (!selectedOpt) return;

        const val = selectedOpt.value;

        if (this.multiSelect) {
            if (this.selectedValues.has(val)) {
                this.selectedValues.delete(val);
            } else {
                this.selectedValues.add(val);
            }
            this.renderList();
        } else {
            this.selectedValues.clear();
            this.selectedValues.add(val);
            const hadFocus = this.menu.contains(document.activeElement);
            this.close();
            if (hadFocus || document.activeElement === document.body) this.trigger.focus();
        }

        this.updateTrigger();

        this.onSelect?.(Array.from(this.selectedValues));
    }

    private updateTrigger(): void {
        if (this.selectedValues.size === 0) {
            this.triggerText.textContent = this.placeholder;
            this.triggerText.classList.remove('has-value');
        } else {
            this.triggerText.classList.add('has-value');

            if (this.multiSelect) {
                this.triggerText.textContent = this.selectedLabel(this.selectedValues.size);
            } else {
                const val = Array.from(this.selectedValues)[0];
                const opt = this.options.find((o) => o.value === val);
                this.triggerText.textContent = opt ? opt.label : String(val);
            }
        }
    }

    public getValue(): Array<string | number> {
        return Array.from(this.selectedValues);
    }

    public setValue(values: Array<string | number>): void {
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

    public clearSelection(): void {
        this.selectedValues.clear();
        this.updateTrigger();
        if (this.isOpen) {
            this.renderList();
        }
    }

    public destroy(): void {
        if (this.isOpen) this.menu.hidePopover();
        this.releaseDismiss?.();
        this.listeners.destroy();
        this.container.innerHTML = '';
        this.container.classList.remove('custom-dropdown', 'open');
    }
}

export { VirtualDropdown };
export type { DropdownOption, VirtualDropdownConfig };
