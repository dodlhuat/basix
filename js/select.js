import { ListenerGroup } from './listeners.js';
import { escapeAttr } from './utils.js';
class Select {
    element;
    isMultiselect;
    dropdown;
    listeners = new ListenerGroup();
    constructor(elementOrSelector, options = {}) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector(elementOrSelector) : elementOrSelector;
        if (!element) {
            throw new Error(`Select: Element not found for selector "${elementOrSelector}"`);
        }
        this.element = element;
        const result = Select.initElement(element, options.iconBasePath ?? 'svg-icons/');
        if (result === null) {
            throw new Error(`Select: Failed to initialize select for "${elementOrSelector}"`);
        }
        this.isMultiselect = result.isMulti;
        this.dropdown = result.dropdown;
        document.addEventListener('click', (e) => {
            if (this.dropdown && !this.dropdown.contains(e.target)) {
                this.dropdown.classList.remove('open');
            }
        }, { signal: this.listeners.signal });
    }
    destroy() {
        this.listeners.destroy();
        this.dropdown?.classList.remove('open');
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
        const result = Select.initElement(element, options.iconBasePath ?? 'svg-icons/');
        if (!result)
            return null;
        const listeners = new ListenerGroup();
        document.addEventListener('click', (e) => {
            if (!result.dropdown.contains(e.target)) {
                result.dropdown.classList.remove('open');
            }
        }, { signal: listeners.signal });
        return () => listeners.destroy();
    }
    static initElement(element, iconBasePath) {
        if (!Select.transformSelect(element, iconBasePath)) {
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
        const selected = dropdown.querySelector('.dropdown-selected');
        const options = dropdown.querySelector('.dropdown-options');
        if (!selected || !options) {
            throw new Error(`Select: Required dropdown elements not found for "${element}"`);
        }
        const isMulti = dropdown.dataset.multi === 'true';
        selected.addEventListener('click', () => {
            Select.closeAllDropdowns(dropdown);
            dropdown.classList.toggle('open');
        });
        options.addEventListener('click', (e) => {
            const target = e.target;
            if (!target.classList.contains('dropdown-option')) {
                return;
            }
            if (isMulti) {
                Select.handleMultiSelect(target, options, selected, element);
            }
            else {
                Select.handleSingleSelect(target, options, selected, dropdown, element);
            }
        });
        const closeIcon = options.querySelector('.dropdown-options-icon');
        if (closeIcon) {
            closeIcon.addEventListener('click', () => {
                dropdown.classList.remove('open');
            });
        }
        return { isMulti, dropdown };
    }
    static closeAllDropdowns(exceptDropdown) {
        document.querySelectorAll('.dropdown').forEach((dropdown) => {
            if (dropdown !== exceptDropdown) {
                dropdown.classList.remove('open');
            }
        });
    }
    static handleMultiSelect(option, optionsContainer, selected, selectElement) {
        option.classList.toggle('selected');
        const selectedOptions = Array.from(optionsContainer.querySelectorAll('.dropdown-option.selected'));
        const values = selectedOptions.map((opt) => opt.textContent?.trim() || '');
        selected.textContent = values.length ? values.join(', ') : 'Select options';
        const selectedValues = selectedOptions.map((opt) => opt.dataset.value || '');
        Array.from(selectElement.options).forEach((opt) => {
            opt.selected = selectedValues.includes(opt.value);
        });
    }
    static handleSingleSelect(option, optionsContainer, selected, dropdown, selectElement) {
        optionsContainer.querySelectorAll('.dropdown-option').forEach((opt) => {
            opt.classList.remove('selected');
        });
        option.classList.add('selected');
        selected.textContent = option.textContent?.trim() || '';
        dropdown.classList.remove('open');
        selectElement.value = option.dataset.value || '';
        selectElement.dispatchEvent(new Event('change'));
    }
    static transformSelect(select, iconBasePath) {
        const parent = select.closest('.select-group');
        if (!parent) {
            return false;
        }
        const label = parent.querySelector('label');
        const isMulti = select.hasAttribute('multiple');
        const labelText = label?.textContent?.trim() || 'Select';
        const hiddenWrapper = document.createElement('div');
        hiddenWrapper.classList.add('hidden');
        if (label) {
            hiddenWrapper.appendChild(label);
        }
        hiddenWrapper.appendChild(select);
        const dropdown = document.createElement('div');
        dropdown.className = 'dropdown';
        dropdown.dataset.multi = String(isMulti);
        const dropdownSelected = document.createElement('div');
        dropdownSelected.className = 'dropdown-selected';
        dropdownSelected.textContent = labelText;
        const dropdownOptions = document.createElement('div');
        dropdownOptions.className = 'dropdown-options';
        const optionsMenu = document.createElement('div');
        optionsMenu.className = 'dropdown-options-menu hidden';
        optionsMenu.innerHTML = `Select options<svg class="icon-svg dropdown-options-icon" aria-hidden="true"><use href="${escapeAttr(iconBasePath)}icons.svg#close"/></svg>`;
        dropdownOptions.appendChild(optionsMenu);
        Array.from(select.options).forEach((opt) => {
            const optDiv = document.createElement('div');
            optDiv.className = 'dropdown-option';
            optDiv.dataset.value = opt.value;
            optDiv.textContent = opt.textContent;
            dropdownOptions.appendChild(optDiv);
        });
        dropdown.appendChild(dropdownSelected);
        dropdown.appendChild(dropdownOptions);
        parent.innerHTML = '';
        parent.appendChild(hiddenWrapper);
        parent.appendChild(dropdown);
        return true;
    }
}
export { Select };
