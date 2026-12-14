import { ListenerGroup } from './listeners.js';
import { escapeAttr, setState } from './utils.js';
class Stepper {
    container;
    steps;
    connectors;
    current;
    onChange;
    iconBasePath;
    listeners = new ListenerGroup();
    injectedConnectors = false;
    buttonSteps = [];
    constructor(elementOrSelector, options = {}) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector(elementOrSelector) : elementOrSelector;
        if (!element)
            throw new Error('Stepper: element not found');
        this.container = element;
        this.steps = Array.from(this.container.querySelectorAll('.stepper-step'));
        this.onChange = options.onChange;
        this.iconBasePath = options.iconBasePath ?? 'svg-icons/';
        this.current = options.defaultStep ?? 0;
        if (this.steps.length === 0) {
            console.warn('Stepper: no .stepper-step elements found');
            this.connectors = [];
            return;
        }
        this.connectors = this.injectConnectors();
        if (options.clickable) {
            this.container.classList.add('stepper-clickable');
            const sig = { signal: this.listeners.signal };
            this.steps.forEach((step, i) => {
                if (step.tagName !== 'BUTTON' && !step.hasAttribute('role') && !step.hasAttribute('tabindex')) {
                    step.setAttribute('role', 'button');
                    step.tabIndex = 0;
                    this.buttonSteps.push(step);
                }
                step.addEventListener('click', () => this.goTo(i), sig);
                step.addEventListener('keydown', (e) => {
                    if (e.key !== 'Enter' && e.key !== ' ')
                        return;
                    e.preventDefault();
                    this.goTo(i);
                }, sig);
            });
        }
        this.render();
    }
    injectConnectors() {
        const injected = [];
        for (let i = 0; i < this.steps.length - 1; i++) {
            const connector = document.createElement('div');
            connector.className = 'stepper-connector';
            this.steps[i].insertAdjacentElement('afterend', connector);
            injected.push(connector);
        }
        this.injectedConnectors = true;
        return injected;
    }
    checkSvg() {
        return `<svg class="icon-svg" aria-hidden="true"><use href="${escapeAttr(this.iconBasePath)}icons.svg#check"/></svg>`;
    }
    render() {
        this.steps.forEach((step, i) => {
            setState(step, 'active', false);
            setState(step, 'completed', false);
            step.classList.remove('error');
            const indicator = step.querySelector('.stepper-indicator');
            if (i < this.current) {
                setState(step, 'completed', true);
                step.removeAttribute('aria-current');
                if (indicator)
                    indicator.innerHTML = this.checkSvg();
            }
            else if (i === this.current) {
                setState(step, 'active', true);
                step.setAttribute('aria-current', 'step');
                if (indicator)
                    indicator.textContent = String(i + 1);
            }
            else {
                step.removeAttribute('aria-current');
                if (indicator)
                    indicator.textContent = String(i + 1);
            }
        });
        this.connectors.forEach((connector, i) => {
            setState(connector, 'completed', i < this.current);
        });
    }
    next() {
        if (this.current < this.steps.length - 1) {
            this.goTo(this.current + 1);
        }
    }
    prev() {
        if (this.current > 0) {
            this.goTo(this.current - 1);
        }
    }
    goTo(index) {
        if (index < 0 || index >= this.steps.length)
            return;
        const previous = this.current;
        this.current = index;
        this.render();
        if (previous !== index)
            this.onChange?.(index, previous);
    }
    setError(index) {
        if (index < 0 || index >= this.steps.length)
            return;
        this.steps[index].classList.add('error');
    }
    clearError(index) {
        if (index < 0 || index >= this.steps.length)
            return;
        this.steps[index].classList.remove('error');
    }
    getStep() {
        return this.current;
    }
    getStepCount() {
        return this.steps.length;
    }
    isFirst() {
        return this.current === 0;
    }
    isLast() {
        return this.current === this.steps.length - 1;
    }
    destroy() {
        this.listeners.destroy();
        if (this.injectedConnectors) {
            this.connectors.forEach((c) => c.remove());
            this.connectors = [];
        }
        this.steps.forEach((step) => step.removeAttribute('aria-current'));
        this.buttonSteps.forEach((step) => {
            step.removeAttribute('role');
            step.removeAttribute('tabindex');
        });
        this.buttonSteps = [];
    }
}
export { Stepper };
