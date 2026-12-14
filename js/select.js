import { ListenerGroup } from './listeners.js';
import { escapeAttr, escapeHtml, setState, hasState } from './utils.js';
import { pushDismiss } from './a11y.js';
let selectCount = 0;
class Select {
    element;
    isMultiselect;
    dropdown;
    closeDropdown;
    listeners = new ListenerGroup();
    constructor(elementOrSelector, options = {}) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector(elementOrSelector) : elementOrSelector;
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
        document.addEventListener('click', (e) => {
            if (this.dropdown && !this.dropdown.contains(e.target)) {
                this.closeDropdown();
            }
        }, { signal: this.listeners.signal });
    }
    destroy() {
        this.listeners.destroy();
        this.closeDropdown();
    }
    value() {
        const selectedValues = Array.from(this.element.options)
            .filter((option) => option.selected)
            .map((option) => option.value);
        return this.isMultiselect ? selectedValues : selectedValues[0];
    }
    static init(elementOrSelector, options = {}) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector(elementOrSelector) : elementOrSelector;
        if (!element)
            return null;
        const result = Select.initElement(element, options);
        if (!result)
            return null;
        const listeners = new ListenerGroup();
        document.addEventListener('click', (e) => {
            if (!result.dropdown.contains(e.target)) {
                result.close();
            }
        }, { signal: listeners.signal });
        return () => {
            listeners.destroy();
            result.close();
        };
    }
    static initElement(element, options) {
        if (!Select.transformSelect(element, options)) {
            return null;
        }
        const selectGroup = element.closest('.select-group');
        if (!selectGroup) {
            throw new Error(`Select: Parent .select-group not found for "${element}"`);
        }
        const dropdown = selectGroup.querySelector('.dropdown');
        if (!dropdown) {
            throw new Error(`Select: Dropdown element not found for "${element}"`);
        }
        const combobox = dropdown.querySelector('.dropdown-selected');
        const listbox = dropdown.querySelector('.dropdown-options');
        if (!combobox || !listbox) {
            throw new Error(`Select: Required dropdown elements not found for "${element}"`);
        }
        const isMulti = dropdown.dataset.multi === 'true';
        const placeholder = options.optionsLabel ?? 'Select options';
        const optionEls = Array.from(listbox.querySelectorAll('.dropdown-option'));
        const enabled = () => optionEls.filter((opt) => opt.getAttribute('aria-disabled') !== 'true');
        let active = null;
        let releaseDismiss = null;
        const setActive = (option) => {
            if (active)
                setState(active, 'active', false);
            active = option ?? null;
            if (active) {
                setState(active, 'active', true);
                combobox.setAttribute('aria-activedescendant', active.id);
                active.scrollIntoView?.({ block: 'nearest' });
            }
            else {
                combobox.removeAttribute('aria-activedescendant');
            }
        };
        const isOpen = () => hasState(dropdown, 'open');
        const close = () => {
            if (!isOpen())
                return;
            setState(dropdown, 'open', false);
            combobox.setAttribute('aria-expanded', 'false');
            setActive(null);
            releaseDismiss?.();
            releaseDismiss = null;
        };
        const open = (target) => {
            if (combobox.getAttribute('aria-disabled') === 'true')
                return;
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
        const choose = (option) => {
            if (option.getAttribute('aria-disabled') === 'true')
                return;
            if (isMulti) {
                Select.handleMultiSelect(option, listbox, combobox, element, placeholder);
                setActive(option);
            }
            else {
                Select.handleSingleSelect(option, listbox, combobox, element);
                close();
            }
        };
        const move = (step) => {
            const candidates = enabled();
            if (candidates.length === 0)
                return;
            if (step === -Infinity)
                return setActive(candidates[0]);
            if (step === Infinity)
                return setActive(candidates[candidates.length - 1]);
            const index = active ? candidates.indexOf(active) : -1;
            setActive(candidates[Math.min(candidates.length - 1, Math.max(0, index + step))]);
        };
        let typed = '';
        let typedTimer = 0;
        const typeAhead = (char) => {
            window.clearTimeout(typedTimer);
            typedTimer = window.setTimeout(() => (typed = ''), 500);
            typed += char.toLocaleLowerCase();
            const candidates = enabled();
            const start = active ? candidates.indexOf(active) + (typed.length === 1 ? 1 : 0) : 0;
            const ordered = [...candidates.slice(start), ...candidates.slice(0, start)];
            const match = ordered.find((opt) => (opt.textContent ?? '').trim().toLocaleLowerCase().startsWith(typed));
            if (match)
                open(match);
        };
        combobox.addEventListener('click', () => {
            if (isOpen())
                close();
            else
                open();
        });
        combobox.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey)
                return;
            const wasOpen = isOpen();
            switch (e.key) {
                case 'ArrowDown':
                    if (!wasOpen || e.altKey)
                        open();
                    else
                        move(1);
                    break;
                case 'ArrowUp':
                    if (e.altKey && wasOpen && active)
                        choose(active);
                    else if (!wasOpen)
                        open();
                    else
                        move(-1);
                    break;
                case 'Home':
                    if (!wasOpen)
                        open();
                    move(-Infinity);
                    break;
                case 'End':
                    if (!wasOpen)
                        open();
                    move(Infinity);
                    break;
                case 'PageDown':
                    if (!wasOpen)
                        return;
                    move(10);
                    break;
                case 'PageUp':
                    if (!wasOpen)
                        return;
                    move(-10);
                    break;
                case 'Enter':
                case ' ':
                    if (wasOpen && active)
                        choose(active);
                    else if (!wasOpen)
                        open();
                    break;
                case 'Tab':
                    if (wasOpen && active && !isMulti)
                        choose(active);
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
        listbox.addEventListener('click', (e) => {
            const target = e.target.closest('.dropdown-option');
            if (!target)
                return;
            choose(target);
            combobox.focus();
        });
        listbox.addEventListener('mousedown', (e) => e.preventDefault());
        const closeIcon = listbox.querySelector('.dropdown-options-icon');
        closeIcon?.addEventListener('click', (e) => {
            e.stopPropagation();
            close();
            combobox.focus();
        });
        return { isMulti, dropdown, close };
    }
    static closeAllDropdowns(exceptDropdown) {
        document.querySelectorAll('.select-group .dropdown.is-open').forEach((dropdown) => {
            if (dropdown !== exceptDropdown) {
                setState(dropdown, 'open', false);
                dropdown.querySelector('.dropdown-selected')?.setAttribute('aria-expanded', 'false');
            }
        });
    }
    static handleMultiSelect(option, optionsContainer, selected, selectElement, placeholder) {
        const isSelected = !hasState(option, 'selected');
        setState(option, 'selected', isSelected);
        option.setAttribute('aria-selected', String(isSelected));
        const selectedOptions = Array.from(optionsContainer.querySelectorAll('.dropdown-option.is-selected'));
        const values = selectedOptions.map((opt) => opt.textContent?.trim() || '');
        selected.textContent = values.length ? values.join(', ') : placeholder;
        const selectedValues = selectedOptions.map((opt) => opt.dataset.value || '');
        Array.from(selectElement.options).forEach((opt) => {
            opt.selected = selectedValues.includes(opt.value);
        });
        selectElement.dispatchEvent(new Event('change'));
    }
    static handleSingleSelect(option, optionsContainer, selected, selectElement) {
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
    static transformSelect(select, options) {
        const parent = select.closest('.select-group');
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
        const dropdownSelected = document.createElement('div');
        dropdownSelected.className = 'dropdown-selected';
        dropdownSelected.textContent = labelText;
        dropdownSelected.id = `${id}-combobox`;
        dropdownSelected.tabIndex = select.disabled ? -1 : 0;
        dropdownSelected.setAttribute('role', 'combobox');
        dropdownSelected.setAttribute('aria-haspopup', 'listbox');
        dropdownSelected.setAttribute('aria-expanded', 'false');
        dropdownSelected.setAttribute('aria-controls', `${id}-listbox`);
        if (label)
            dropdownSelected.setAttribute('aria-labelledby', `${label.id} ${dropdownSelected.id}`);
        else
            dropdownSelected.setAttribute('aria-label', labelText);
        if (select.disabled)
            dropdownSelected.setAttribute('aria-disabled', 'true');
        const dropdownOptions = document.createElement('div');
        dropdownOptions.className = 'dropdown-options';
        dropdownOptions.id = `${id}-listbox`;
        dropdownOptions.setAttribute('role', 'listbox');
        dropdownOptions.setAttribute('aria-label', labelText);
        if (isMulti)
            dropdownOptions.setAttribute('aria-multiselectable', 'true');
        const optionsMenu = document.createElement('div');
        optionsMenu.className = 'dropdown-options-menu hidden';
        optionsMenu.setAttribute('aria-hidden', 'true');
        optionsMenu.innerHTML = `${escapeHtml(optionsLabel)}<svg class="icon-svg dropdown-options-icon" aria-label="${escapeAttr(closeLabel)}"><use href="${escapeAttr(iconBasePath)}icons.svg#close"/></svg>`;
        dropdownOptions.appendChild(optionsMenu);
        const preselected = [];
        Array.from(select.options).forEach((opt, index) => {
            const optDiv = document.createElement('div');
            optDiv.className = 'dropdown-option';
            optDiv.id = `${id}-option-${index}`;
            optDiv.dataset.value = opt.value;
            optDiv.textContent = opt.textContent;
            optDiv.setAttribute('role', 'option');
            const isSelected = isMulti ? opt.selected : opt.defaultSelected;
            optDiv.setAttribute('aria-selected', String(isSelected));
            if (isSelected) {
                setState(optDiv, 'selected', true);
                preselected.push(opt.textContent?.trim() ?? '');
            }
            if (opt.disabled)
                optDiv.setAttribute('aria-disabled', 'true');
            dropdownOptions.appendChild(optDiv);
        });
        if (preselected.length)
            dropdownSelected.textContent = isMulti ? preselected.join(', ') : preselected[0];
        dropdown.appendChild(dropdownSelected);
        dropdown.appendChild(dropdownOptions);
        parent.innerHTML = '';
        parent.appendChild(hiddenWrapper);
        parent.appendChild(dropdown);
        return true;
    }
}
export { Select };
