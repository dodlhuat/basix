import { ListenerGroup } from './listeners.js';
import { pushDismiss } from './a11y.js';
let menuCount = 0;
const submenuOpeners = new WeakMap();
class ContextMenu {
    items;
    targets;
    menuEl = null;
    currentTarget = null;
    listeners = new ListenerGroup();
    spritePath;
    label;
    returnFocus = null;
    releaseDismiss = null;
    madeFocusable = [];
    constructor(selectorOrElement, items, options = {}) {
        this.items = items;
        this.spritePath = options.spritePath ?? null;
        this.label = options.label ?? 'Context menu';
        if (typeof selectorOrElement === 'string') {
            this.targets = Array.from(document.querySelectorAll(selectorOrElement));
        }
        else if (Array.isArray(selectorOrElement)) {
            this.targets = selectorOrElement;
        }
        else {
            this.targets = [selectorOrElement];
        }
        this.init();
    }
    init() {
        const { signal } = this.listeners;
        this.targets.forEach((target) => {
            if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) {
                target.tabIndex = 0;
                this.madeFocusable.push(target);
            }
            target.setAttribute('aria-keyshortcuts', 'Shift+F10');
            target.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                this.currentTarget = target;
                const fromKeyboard = e.clientX === 0 && e.clientY === 0;
                this.openFor(target, fromKeyboard ? null : { x: e.clientX, y: e.clientY });
            }, { signal });
            target.addEventListener('keydown', (e) => {
                if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
                    e.preventDefault();
                    this.currentTarget = target;
                    this.openFor(target, null);
                }
            }, { signal });
        });
        document.addEventListener('click', (e) => {
            if (!this.menuEl?.contains(e.target))
                this.close(false);
        }, { signal });
        document.addEventListener('contextmenu', (e) => {
            if (this.menuEl && !this.menuEl.contains(e.target)) {
                this.close(false);
            }
        }, { signal, capture: true });
        window.addEventListener('scroll', (e) => {
            if (!this.menuEl?.contains(e.target))
                this.close(false);
        }, { signal, capture: true });
        window.addEventListener('resize', () => this.close(false), { signal });
    }
    openFor(target, point) {
        const rect = target.getBoundingClientRect();
        const x = point?.x ?? rect.left + 8;
        const y = point?.y ?? rect.top + 8;
        this.open(x, y, point === null);
    }
    open(x, y, focusFirst) {
        const previous = document.activeElement;
        this.close(false);
        this.returnFocus = previous instanceof HTMLElement && previous !== document.body ? previous : this.currentTarget;
        this.menuEl = this.buildMenu(this.items);
        this.menuEl.setAttribute('aria-label', this.label);
        this.menuEl.tabIndex = -1;
        this.menuEl.addEventListener('keydown', this.handleKeydown);
        this.menuEl.addEventListener('focusout', this.handleFocusOut);
        document.body.appendChild(this.menuEl);
        this.releaseDismiss = pushDismiss(() => this.close());
        const w = this.menuEl.offsetWidth;
        const h = this.menuEl.offsetHeight;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const left = x + w > vw ? vw - w - 8 : x;
        const top = y + h > vh ? vh - h - 8 : y;
        const originX = x + w > vw ? 'right' : 'left';
        const originY = y + h > vh ? 'bottom' : 'top';
        this.menuEl.style.left = `${left}px`;
        this.menuEl.style.top = `${top}px`;
        this.menuEl.style.transformOrigin = `${originY} ${originX}`;
        requestAnimationFrame(() => this.menuEl?.classList.add('is-visible'));
        if (focusFirst)
            this.itemsOf(this.menuEl)[0]?.focus();
        else
            this.menuEl.focus({ preventScroll: true });
    }
    close(restoreFocus = true) {
        if (!this.menuEl)
            return;
        const el = this.menuEl;
        this.menuEl = null;
        this.releaseDismiss?.();
        this.releaseDismiss = null;
        const hadFocus = el.contains(document.activeElement);
        el.classList.remove('is-visible');
        el.removeEventListener('focusout', this.handleFocusOut);
        if (hadFocus && restoreFocus)
            this.returnFocus?.focus({ preventScroll: true });
        this.returnFocus = null;
        el.addEventListener('transitionend', () => el.remove(), { once: true });
        setTimeout(() => el.isConnected && el.remove(), 200);
    }
    buildMenu(items) {
        const ul = document.createElement('ul');
        ul.className = 'context-menu';
        ul.setAttribute('role', 'menu');
        for (const item of items) {
            if (item === 'separator') {
                const li = document.createElement('li');
                li.className = 'context-menu-separator';
                li.setAttribute('role', 'separator');
                ul.appendChild(li);
                continue;
            }
            if ('group' in item) {
                const li = document.createElement('li');
                li.className = 'context-menu-group-label';
                li.setAttribute('role', 'presentation');
                li.textContent = item.group;
                ul.appendChild(li);
                continue;
            }
            ul.appendChild(this.buildItem(item));
        }
        return ul;
    }
    buildItem(def) {
        const li = document.createElement('li');
        li.className = 'context-menu-item';
        li.setAttribute('role', 'menuitem');
        li.tabIndex = -1;
        if (def.disabled) {
            li.classList.add('is-disabled');
            li.setAttribute('aria-disabled', 'true');
        }
        if (def.destructive)
            li.classList.add('is-destructive');
        if (def.submenu)
            li.classList.add('has-submenu');
        const iconWrap = document.createElement('span');
        iconWrap.className = 'context-menu-icon';
        if (def.icon && this.spritePath) {
            const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svgEl.setAttribute('aria-hidden', 'true');
            svgEl.setAttribute('fill', 'currentColor');
            const useEl = document.createElementNS('http://www.w3.org/2000/svg', 'use');
            useEl.setAttribute('href', `${this.spritePath}#${def.icon}`);
            svgEl.appendChild(useEl);
            iconWrap.appendChild(svgEl);
        }
        li.appendChild(iconWrap);
        const label = document.createElement('span');
        label.className = 'context-menu-label';
        label.textContent = def.label;
        label.id = `context-menu-label-${++menuCount}`;
        li.appendChild(label);
        li.setAttribute('aria-labelledby', label.id);
        if (def.shortcut) {
            const sc = document.createElement('span');
            sc.className = 'context-menu-shortcut';
            sc.setAttribute('aria-hidden', 'true');
            sc.textContent = def.shortcut;
            li.appendChild(sc);
        }
        if (def.submenu) {
            const chevron = document.createElement('span');
            chevron.className = 'context-menu-chevron';
            chevron.setAttribute('aria-hidden', 'true');
            li.appendChild(chevron);
            li.setAttribute('aria-haspopup', 'menu');
            li.setAttribute('aria-expanded', 'false');
            const submenuEl = this.buildMenu(def.submenu);
            submenuEl.setAttribute('aria-labelledby', label.id);
            li.appendChild(submenuEl);
            const shouldFlip = () => {
                const rect = li.getBoundingClientRect();
                return rect.right + submenuEl.offsetWidth > window.innerWidth;
            };
            let closeTimer = null;
            const openSub = () => {
                if (closeTimer) {
                    clearTimeout(closeTimer);
                    closeTimer = null;
                }
                this.closeAllSubmenus(li.closest('.context-menu'));
                li.classList.toggle('submenu-flip', shouldFlip());
                li.classList.add('is-active');
                li.setAttribute('aria-expanded', 'true');
            };
            const closeSub = () => {
                if (submenuEl.contains(document.activeElement))
                    return;
                closeTimer = setTimeout(() => this.setSubmenu(li, false), 120);
            };
            submenuOpeners.set(li, openSub);
            li.addEventListener('mouseenter', openSub);
            li.addEventListener('mouseleave', closeSub);
            submenuEl.addEventListener('mouseenter', () => {
                if (closeTimer) {
                    clearTimeout(closeTimer);
                    closeTimer = null;
                }
            });
            submenuEl.addEventListener('mouseleave', closeSub);
        }
        else if (!def.disabled) {
            li.addEventListener('click', (e) => {
                e.stopPropagation();
                const target = this.currentTarget;
                this.close();
                def.action?.(target);
            });
        }
        return li;
    }
    closeAllSubmenus(menu) {
        Array.from(menu.children).forEach((child) => {
            if (child.classList.contains('has-submenu'))
                this.setSubmenu(child, false);
        });
    }
    setSubmenu(li, open) {
        if (open) {
            submenuOpeners.get(li)?.();
            return;
        }
        li.classList.remove('is-active');
        li.setAttribute('aria-expanded', 'false');
        li.querySelectorAll('.has-submenu.is-active').forEach((nested) => {
            nested.classList.remove('is-active');
            nested.setAttribute('aria-expanded', 'false');
        });
    }
    itemsOf(menu) {
        return Array.from(menu.children).filter((el) => el.classList.contains('context-menu-item') && !el.classList.contains('is-disabled'));
    }
    handleKeydown = (e) => {
        const target = e.target;
        const item = target.closest('.context-menu-item');
        const menu = item ? item.parentElement : target.closest('.context-menu');
        if (!menu)
            return;
        const items = this.itemsOf(menu);
        const index = item ? items.indexOf(item) : -1;
        let handled = true;
        switch (e.key) {
            case 'ArrowDown':
                items[(index + 1) % items.length]?.focus();
                break;
            case 'ArrowUp':
                items[index <= 0 ? items.length - 1 : index - 1]?.focus();
                break;
            case 'Home':
                items[0]?.focus();
                break;
            case 'End':
                items[items.length - 1]?.focus();
                break;
            case 'ArrowRight':
            case 'Enter':
            case ' ':
                if (item?.classList.contains('has-submenu')) {
                    this.setSubmenu(item, true);
                    const submenu = item.querySelector(':scope > .context-menu');
                    if (submenu)
                        this.itemsOf(submenu)[0]?.focus();
                }
                else if (item && e.key !== 'ArrowRight') {
                    item.click();
                }
                break;
            case 'ArrowLeft': {
                const parentItem = menu.parentElement?.closest('.context-menu-item');
                if (parentItem) {
                    parentItem.focus();
                    this.setSubmenu(parentItem, false);
                }
                break;
            }
            case 'Tab':
                this.close(false);
                handled = false;
                break;
            default:
                handled = this.typeAhead(e.key, items, index);
        }
        if (handled)
            e.preventDefault();
    };
    handleFocusOut = (e) => {
        const next = e.relatedTarget;
        if (next && this.menuEl && !this.menuEl.contains(next))
            this.close(false);
    };
    typeAhead(key, items, index) {
        if (key.length !== 1 || key === ' ')
            return false;
        const char = key.toLocaleLowerCase();
        for (let i = 1; i <= items.length; i++) {
            const candidate = items[(index + i + items.length) % items.length];
            const text = candidate.querySelector('.context-menu-label')?.textContent ?? '';
            if (text.trim().toLocaleLowerCase().startsWith(char)) {
                candidate.focus();
                return true;
            }
        }
        return false;
    }
    destroy() {
        this.close(false);
        this.listeners.destroy();
        this.madeFocusable.forEach((el) => el.removeAttribute('tabindex'));
        this.targets.forEach((el) => el.removeAttribute('aria-keyshortcuts'));
        this.madeFocusable = [];
    }
}
export { ContextMenu };
