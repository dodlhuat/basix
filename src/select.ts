import { ListenerGroup } from './listeners.js';
import { escapeAttr, escapeHtml, setState, hasState } from './utils.js';
import { pushDismiss } from './a11y.js';

let selectCount = 0;

/** Options for creating a Select. */
interface SelectOptions {
    /** Folder that holds `icons.svg`, relative to the page. Default `'svg-icons/'`. */
    iconBasePath?: string;
    /** Heading of the full-screen option list on small screens, and the empty text of a multi-select. Default `'Select options'`. */
    optionsLabel?: string;
    /** Label of the close icon in that heading. Default `'Close'`. */
    closeLabel?: string;
}

interface SelectParts {
    isMulti: boolean;
    dropdown: HTMLElement;
    close: () => void;
}

/**
 * Enhances a native `<select>` element with a custom styled dropdown. The trigger is a select-only
 * combobox (WAI-ARIA APG): focus stays on it and `aria-activedescendant` points at the active option.
 */
class Select {
    private readonly element: HTMLSelectElement;
    private readonly isMultiselect: boolean;
    private readonly dropdown: HTMLElement | null;
    private readonly closeDropdown: () => void;
    private listeners = new ListenerGroup();

    public constructor(elementOrSelector: string | HTMLSelectElement, options: SelectOptions = {}) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector<HTMLSelectElement>(elementOrSelector) : elementOrSelector;

        if (!element) {
            throw new Error(`Select: Element not found for selector "${elementOrSelector}"`);
        }

        this.element = element;
        const result = Select.initElement(element, options);

        if (result === null) {
            throw new Error(`Select: Failed to initialize select for "${elementOrSelector}"`);
        }

        this.isMultiselect = result.isMulti;
        this.dropdown = result.dropdown;
        this.closeDropdown = result.close;

        document.addEventListener(
            'click',
            (e: Event) => {
                if (this.dropdown && !this.dropdown.contains(e.target as Node)) {
                    this.closeDropdown();
                }
            },
            { signal: this.listeners.signal },
        );
    }

    public destroy(): void {
        this.listeners.destroy();
        this.closeDropdown();
    }

    public value(): string | string[] {
        const selectedValues = Array.from(this.element.options)
            .filter((option) => option.selected)
            .map((option) => option.value);

        return this.isMultiselect ? selectedValues : selectedValues[0];
    }

    public static init(elementOrSelector: string | HTMLSelectElement, options: SelectOptions = {}): (() => void) | null {
        const element = typeof elementOrSelector === 'string' ? document.querySelector<HTMLSelectElement>(elementOrSelector) : elementOrSelector;

        if (!element) return null;

        const result = Select.initElement(element, options);
        if (!result) return null;

        const listeners = new ListenerGroup();
        document.addEventListener(
            'click',
            (e: Event) => {
                if (!result.dropdown.contains(e.target as Node)) {
                    result.close();
                }
            },
            { signal: listeners.signal },
        );
        return () => {
            listeners.destroy();
            result.close();
        };
    }

    private static initElement(element: HTMLSelectElement, options: SelectOptions): SelectParts | null {
        if (!Select.transformSelect(element, options)) {
            return null;
        }

        const selectGroup = element.closest('.select-group');
        if (!selectGroup) {
            throw new Error(`Select: Parent .select-group not found for "${element}"`);
        }

        const dropdown = selectGroup.querySelector<HTMLElement>('.dropdown');
        if (!dropdown) {
            throw new Error(`Select: Dropdown element not found for "${element}"`);
        }

        const combobox = dropdown.querySelector<HTMLElement>('.dropdown-selected');
        const listbox = dropdown.querySelector<HTMLElement>('.dropdown-options');

        if (!combobox || !listbox) {
            throw new Error(`Select: Required dropdown elements not found for "${element}"`);
        }

        const isMulti = dropdown.dataset.multi === 'true';
        const placeholder = options.optionsLabel ?? 'Select options';
        const optionEls = Array.from(listbox.querySelectorAll<HTMLElement>('.dropdown-option'));
        const enabled = (): HTMLElement[] => optionEls.filter((opt) => opt.getAttribute('aria-disabled') !== 'true');
        let active: HTMLElement | null = null;
        let releaseDismiss: (() => void) | null = null;

        const setActive = (option: HTMLElement | null | undefined): void => {
            if (active) setState(active, 'active', false);
            active = option ?? null;
            if (active) {
                setState(active, 'active', true);
                combobox.setAttribute('aria-activedescendant', active.id);
                active.scrollIntoView?.({ block: 'nearest' });
            } else {
                combobox.removeAttribute('aria-activedescendant');
            }
        };

        const isOpen = (): boolean => hasState(dropdown, 'open');

        const close = (): void => {
            if (!isOpen()) return;
            setState(dropdown, 'open', false);
            combobox.setAttribute('aria-expanded', 'false');
            setActive(null);
            releaseDismiss?.();
            releaseDismiss = null;
        };

        const open = (target?: HTMLElement | null): void => {
            if (combobox.getAttribute('aria-disabled') === 'true') return;
            if (!isOpen()) {
                Select.closeAllDropdowns(dropdown);
                setState(dropdown, 'open', true);
                combobox.setAttribute('aria-expanded', 'true');
                releaseDismiss = pushDismiss(() => {
                    close();
                    combobox.focus();
                });
            }
            const candidates = enabled();
            setActive(target ?? candidates.find((opt) => hasState(opt, 'selected')) ?? candidates[0]);
        };

        const choose = (option: HTMLElement): void => {
            if (option.getAttribute('aria-disabled') === 'true') return;
            if (isMulti) {
                Select.handleMultiSelect(option, listbox, combobox, element, placeholder);
                setActive(option);
            } else {
                Select.handleSingleSelect(option, listbox, combobox, element);
                close();
            }
        };

        // Moves through enabled options; a `step` of ±Infinity jumps to the first/last one.
        const move = (step: number): void => {
            const candidates = enabled();
            if (candidates.length === 0) return;
            if (step === -Infinity) return setActive(candidates[0]);
            if (step === Infinity) return setActive(candidates[candidates.length - 1]);
            const index = active ? candidates.indexOf(active) : -1;
            setActive(candidates[Math.min(candidates.length - 1, Math.max(0, index + step))]);
        };

        let typed = '';
        let typedTimer = 0;
        const typeAhead = (char: string): void => {
            window.clearTimeout(typedTimer);
            typedTimer = window.setTimeout(() => (typed = ''), 500);
            typed += char.toLocaleLowerCase();
            const candidates = enabled();
            // A single key cycles past the active option; a typed word matches from it.
            const start = active ? candidates.indexOf(active) + (typed.length === 1 ? 1 : 0) : 0;
            const ordered = [...candidates.slice(start), ...candidates.slice(0, start)];
            const match = ordered.find((opt) => (opt.textContent ?? '').trim().toLocaleLowerCase().startsWith(typed));
            if (match) open(match);
        };

        combobox.addEventListener('click', () => {
            if (isOpen()) close();
            else open();
        });

        combobox.addEventListener('keydown', (e: KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey) return;
            const wasOpen = isOpen();

            switch (e.key) {
                case 'ArrowDown':
                    if (!wasOpen || e.altKey) open();
                    else move(1);
                    break;
                case 'ArrowUp':
                    if (e.altKey && wasOpen && active) choose(active);
                    else if (!wasOpen) open();
                    else move(-1);
                    break;
                case 'Home':
                    if (!wasOpen) open();
                    move(-Infinity);
                    break;
                case 'End':
                    if (!wasOpen) open();
                    move(Infinity);
                    break;
                case 'PageDown':
                    if (!wasOpen) return;
                    move(10);
                    break;
                case 'PageUp':
                    if (!wasOpen) return;
                    move(-10);
                    break;
                case 'Enter':
                case ' ':
                    if (wasOpen && active) choose(active);
                    else if (!wasOpen) open();
                    break;
                case 'Tab':
                    // Single select: Tab keeps the active option, like a native select.
                    if (wasOpen && active && !isMulti) choose(active);
                    close();
                    return;
                default:
                    if (e.key.length === 1 && !e.altKey) {
                        typeAhead(e.key);
                        break;
                    }
                    return;
            }
            e.preventDefault();
        });

        listbox.addEventListener('click', (e: Event) => {
            const target = (e.target as HTMLElement).closest<HTMLElement>('.dropdown-option');
            if (!target) return;
            choose(target);
            combobox.focus();
        });

        // Clicking an option must not move focus off the combobox.
        listbox.addEventListener('mousedown', (e: Event) => e.preventDefault());

        const closeIcon = listbox.querySelector<SVGElement>('.dropdown-options-icon');
        closeIcon?.addEventListener('click', (e: Event) => {
            e.stopPropagation();
            close();
            combobox.focus();
        });

        return { isMulti, dropdown, close };
    }

    private static closeAllDropdowns(exceptDropdown?: HTMLElement): void {
        document.querySelectorAll<HTMLElement>('.select-group .dropdown.is-open').forEach((dropdown) => {
            if (dropdown !== exceptDropdown) {
                setState(dropdown, 'open', false);
                dropdown.querySelector('.dropdown-selected')?.setAttribute('aria-expanded', 'false');
            }
        });
    }

    private static handleMultiSelect(
        option: HTMLElement,
        optionsContainer: HTMLElement,
        selected: HTMLElement,
        selectElement: HTMLSelectElement,
        placeholder: string,
    ): void {
        const isSelected = !hasState(option, 'selected');
        setState(option, 'selected', isSelected);
        option.setAttribute('aria-selected', String(isSelected));

        const selectedOptions = Array.from(optionsContainer.querySelectorAll<HTMLElement>('.dropdown-option.is-selected'));

        const values = selectedOptions.map((opt) => opt.textContent?.trim() || '');
        selected.textContent = values.length ? values.join(', ') : placeholder;

        const selectedValues = selectedOptions.map((opt) => opt.dataset.value || '');
        Array.from(selectElement.options).forEach((opt) => {
            opt.selected = selectedValues.includes(opt.value);
        });
        selectElement.dispatchEvent(new Event('change'));
    }

    private static handleSingleSelect(option: HTMLElement, optionsContainer: HTMLElement, selected: HTMLElement, selectElement: HTMLSelectElement): void {
        optionsContainer.querySelectorAll('.dropdown-option').forEach((opt) => {
            setState(opt, 'selected', false);
            opt.setAttribute('aria-selected', 'false');
        });

        setState(option, 'selected', true);
        option.setAttribute('aria-selected', 'true');
        selected.textContent = option.textContent?.trim() || '';
        selectElement.value = option.dataset.value || '';
        selectElement.dispatchEvent(new Event('change'));
    }

    private static transformSelect(select: HTMLSelectElement, options: SelectOptions): boolean {
        const parent = select.closest<HTMLElement>('.select-group');

        if (!parent) {
            return false;
        }

        const iconBasePath = options.iconBasePath ?? 'svg-icons/';
        const optionsLabel = options.optionsLabel ?? 'Select options';
        const closeLabel = options.closeLabel ?? 'Close';
        const id = `select-${++selectCount}`;
        const label = parent.querySelector('label');
        const isMulti = select.hasAttribute('multiple');
        const labelText = label?.textContent?.trim() || 'Select';

        const hiddenWrapper = document.createElement('div');
        hiddenWrapper.classList.add('hidden');

        if (label) {
            label.id ||= `${id}-label`;
            hiddenWrapper.appendChild(label);
        }
        hiddenWrapper.appendChild(select);

        const dropdown = document.createElement('div');
        dropdown.className = 'dropdown';
        dropdown.dataset.multi = String(isMulti);

        // Until a value is picked the trigger shows the label as placeholder.
        const dropdownSelected = document.createElement('div');
        dropdownSelected.className = 'dropdown-selected';
        dropdownSelected.textContent = labelText;
        dropdownSelected.id = `${id}-combobox`;
        dropdownSelected.tabIndex = select.disabled ? -1 : 0;
        dropdownSelected.setAttribute('role', 'combobox');
        dropdownSelected.setAttribute('aria-haspopup', 'listbox');
        dropdownSelected.setAttribute('aria-expanded', 'false');
        dropdownSelected.setAttribute('aria-controls', `${id}-listbox`);
        if (label) dropdownSelected.setAttribute('aria-labelledby', `${label.id} ${dropdownSelected.id}`);
        else dropdownSelected.setAttribute('aria-label', labelText);
        if (select.disabled) dropdownSelected.setAttribute('aria-disabled', 'true');

        const dropdownOptions = document.createElement('div');
        dropdownOptions.className = 'dropdown-options';
        dropdownOptions.id = `${id}-listbox`;
        dropdownOptions.setAttribute('role', 'listbox');
        dropdownOptions.setAttribute('aria-label', labelText);
        if (isMulti) dropdownOptions.setAttribute('aria-multiselectable', 'true');

        // Small-screen heading with a pointer-only close icon; keyboard users close with Escape.
        const optionsMenu = document.createElement('div');
        optionsMenu.className = 'dropdown-options-menu hidden';
        optionsMenu.setAttribute('aria-hidden', 'true');
        optionsMenu.innerHTML = `${escapeHtml(optionsLabel)}<svg class="icon-svg dropdown-options-icon" aria-label="${escapeAttr(closeLabel)}"><use href="${escapeAttr(iconBasePath)}icons.svg#close"/></svg>`;
        dropdownOptions.appendChild(optionsMenu);

        const preselected: string[] = [];
        Array.from(select.options).forEach((opt, index) => {
            const optDiv = document.createElement('div');
            optDiv.className = 'dropdown-option';
            optDiv.id = `${id}-option-${index}`;
            optDiv.dataset.value = opt.value;
            optDiv.textContent = opt.textContent;
            optDiv.setAttribute('role', 'option');
            // Single selects only count an explicit `selected` attribute; otherwise the label stays as placeholder.
            const isSelected = isMulti ? opt.selected : opt.defaultSelected;
            optDiv.setAttribute('aria-selected', String(isSelected));
            if (isSelected) {
                setState(optDiv, 'selected', true);
                preselected.push(opt.textContent?.trim() ?? '');
            }
            if (opt.disabled) optDiv.setAttribute('aria-disabled', 'true');
            dropdownOptions.appendChild(optDiv);
        });
        if (preselected.length) dropdownSelected.textContent = isMulti ? preselected.join(', ') : preselected[0];

        dropdown.appendChild(dropdownSelected);
        dropdown.appendChild(dropdownOptions);

        parent.innerHTML = '';
        parent.appendChild(hiddenWrapper);
        parent.appendChild(dropdown);

        return true;
    }
}

export { Select, type SelectOptions };
