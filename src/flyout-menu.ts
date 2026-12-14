import { ListenerGroup } from './listeners.js';
import { escapeHtml, sanitizeHtml, setState, hasState } from './utils.js';
import { FocusTrap, pushDismiss } from './a11y.js';

let submenuCount = 0;

/** Configuration options for the FlyoutMenu. */
interface FlyoutMenuOptions {
    triggerSelector?: string;
    menuSelector?: string;
    overlaySelector?: string;
    closeSelector?: string;
    submenuToggleSelector?: string;
    linkSelector?: string;
    direction?: 'right' | 'left';
    title?: string;
    /** Accessible name of the close button. Default `'Close menu'`. */
    closeLabel?: string;
    footerText?: string;
    enableHeader?: boolean;
    enableFooter?: boolean;
}

/** Off-canvas flyout navigation with nested submenu support. */
class FlyoutMenu {
    private options: Required<FlyoutMenuOptions>;
    private menuTrigger: HTMLElement | null;
    private readonly flyoutMenu: HTMLElement | null;
    private flyoutOverlay: HTMLElement | null;
    private closeBtn: HTMLElement | null = null;
    private submenuToggles: NodeListOf<HTMLElement> | null = null;
    private menuLinks: NodeListOf<HTMLAnchorElement> | null = null;
    private focusTrap: FocusTrap | null = null;
    private releaseDismiss: (() => void) | null = null;
    private previousOverflow = '';
    private listeners = new ListenerGroup();

    public constructor(options: FlyoutMenuOptions = {}) {
        this.options = {
            triggerSelector: '.menu-trigger',
            menuSelector: '#flyoutMenu',
            overlaySelector: '#flyoutOverlay',
            closeSelector: '.close-menu',
            submenuToggleSelector: '.submenu-toggle',
            linkSelector: '.flyout-links > li > a',
            direction: 'right',
            title: 'Menu',
            closeLabel: 'Close menu',
            footerText: '&copy; 2025 Brand Inc.',
            enableHeader: true,
            enableFooter: true,
            ...options,
        };

        this.menuTrigger = document.querySelector(this.options.triggerSelector);
        this.flyoutMenu = document.querySelector(this.options.menuSelector);
        this.flyoutOverlay = document.querySelector(this.options.overlaySelector);

        this.init();
    }

    private init(): void {
        if (!this.flyoutMenu) {
            throw new Error(`FlyoutMenu: Menu element not found for selector "${this.options.menuSelector}"`);
        }

        this.hydrateMenu();

        if (this.options.enableHeader) this.renderHeader();
        if (this.options.enableFooter) this.renderFooter();

        this.closeBtn = document.querySelector(this.options.closeSelector);
        this.submenuToggles = this.flyoutMenu.querySelectorAll(this.options.submenuToggleSelector);
        this.menuLinks = this.flyoutMenu.querySelectorAll('a');

        this.setDirection(this.options.direction);
        this.setupAccessibility(this.flyoutMenu);

        this.bindEvents();
    }

    // The closed panel is only moved off-screen, so it is made inert to take its links out of the Tab order.
    private setupAccessibility(menu: HTMLElement): void {
        if (!menu.hasAttribute('role')) menu.setAttribute('role', 'dialog');
        menu.setAttribute('aria-modal', 'true');
        if (!menu.hasAttribute('aria-label') && !menu.hasAttribute('aria-labelledby')) {
            menu.setAttribute('aria-label', this.options.title);
        }
        menu.inert = !menu.classList.contains('is-open');

        if (this.menuTrigger) {
            this.menuTrigger.setAttribute('aria-expanded', String(!menu.inert));
            if (menu.id) this.menuTrigger.setAttribute('aria-controls', menu.id);
        }

        this.submenuToggles?.forEach((toggle) => {
            const submenu = toggle.nextElementSibling as HTMLElement | null;
            if (!submenu) return;
            submenu.id ||= `flyout-submenu-${++submenuCount}`;
            toggle.setAttribute('type', 'button');
            toggle.setAttribute('aria-controls', submenu.id);
            const expanded = submenu.classList.contains('is-open');
            toggle.setAttribute('aria-expanded', String(expanded));
            submenu.inert = !expanded;
        });
    }

    private hydrateMenu(): void {
        if (!this.flyoutMenu) return;

        const rootUl = this.flyoutMenu.querySelector('ul');
        if (rootUl) {
            rootUl.classList.add('flyout-links');
            this.processListItems(rootUl);
        }
    }

    private processListItems(ul: HTMLUListElement): void {
        const items = Array.from(ul.children) as HTMLLIElement[];
        items.forEach((li, index) => {
            const nestedUl = li.querySelector('ul') as HTMLUListElement | null;
            if (nestedUl) {
                li.classList.add('has-submenu');
                nestedUl.classList.add('submenu');

                const textNode = Array.from(li.childNodes).find((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim() !== '') as
                    | Text
                    | undefined;
                const text = textNode?.textContent?.trim() || 'Menu Item';
                textNode?.remove();

                const button = document.createElement('button');
                button.className = 'submenu-toggle';
                button.style.setProperty('--delay', `${(index + 1) * 0.1}s`);
                button.append(document.createTextNode(text));
                button.insertAdjacentHTML(
                    'beforeend',
                    `
                    <svg class="chevron" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="6 9 12 15 18 9"></polyline>
                    </svg>
                `,
                );

                li.insertBefore(button, nestedUl);

                this.processListItems(nestedUl);
            } else {
                const link = li.querySelector('a');
                if (link) {
                    link.style.setProperty('--delay', `${(index + 1) * 0.1}s`);
                }
            }
        });
    }

    private renderHeader(): void {
        if (!this.flyoutMenu) return;

        const header = document.createElement('div');
        header.className = 'flyout-header';
        header.innerHTML = `
            <span class="flyout-title">${escapeHtml(this.options.title)}</span>
            <button type="button" class="close-menu" aria-label="${escapeHtml(this.options.closeLabel)}">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                    stroke-linecap="round" stroke-linejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
            </button>
        `;
        this.flyoutMenu.prepend(header);
    }

    private renderFooter(): void {
        if (!this.flyoutMenu) return;

        const footer = document.createElement('div');
        footer.className = 'flyout-footer';
        footer.style.setProperty('--delay', '0.6s');
        footer.innerHTML = `<p>${sanitizeHtml(this.options.footerText)}</p>`;
        this.flyoutMenu.append(footer);
    }

    private bindEvents(): void {
        const sig = { signal: this.listeners.signal };

        this.menuTrigger?.addEventListener('click', () => this.open(), sig);
        this.closeBtn?.addEventListener('click', () => this.close(), sig);
        this.flyoutOverlay?.addEventListener('click', () => this.close(), sig);

        this.submenuToggles?.forEach((toggle) => {
            toggle.addEventListener('click', (e) => this.handleSubmenu(e, toggle), sig);
        });

        this.menuLinks?.forEach((link) => {
            link.addEventListener('click', () => this.close(), sig);
        });
    }

    public open(): void {
        const menu = this.flyoutMenu;
        if (!menu || this.focusTrap) return;

        menu.classList.add('is-open');
        menu.inert = false;
        this.flyoutOverlay?.classList.add('is-visible');
        this.previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        this.menuTrigger?.setAttribute('aria-expanded', 'true');

        this.focusTrap = new FocusTrap(menu);
        this.focusTrap.activate();
        this.releaseDismiss = pushDismiss(() => this.close());
    }

    public close(): void {
        const menu = this.flyoutMenu;
        if (!menu || !this.focusTrap) return;

        this.releaseDismiss?.();
        this.releaseDismiss = null;
        this.focusTrap.deactivate();
        this.focusTrap = null;

        menu.classList.remove('is-open');
        menu.inert = true;
        this.flyoutOverlay?.classList.remove('is-visible');
        document.body.style.overflow = this.previousOverflow;
        this.menuTrigger?.setAttribute('aria-expanded', 'false');
    }

    private handleSubmenu(e: Event, toggle: HTMLElement): void {
        e.preventDefault();
        e.stopPropagation();

        const submenu = toggle.nextElementSibling as HTMLElement | null;
        const parentLi = toggle.parentElement as HTMLLIElement | null;
        const parentUl = parentLi?.parentElement as HTMLUListElement | null;

        if (!parentUl || !parentLi) return;

        const siblings = Array.from(parentUl.children) as HTMLLIElement[];
        siblings.forEach((sibling) => {
            if (sibling !== parentLi) {
                const siblingSubmenu = sibling.querySelector('.submenu');
                const siblingToggle = sibling.querySelector('.submenu-toggle');
                if (siblingSubmenu?.classList.contains('is-open')) {
                    siblingSubmenu.classList.remove('is-open');
                    (siblingSubmenu as HTMLElement).inert = true;
                    if (siblingToggle) setState(siblingToggle, 'active', false);
                    siblingToggle?.setAttribute('aria-expanded', 'false');
                }
            }
        });

        const expanded = !hasState(toggle, 'active');
        setState(toggle, 'active', expanded);
        toggle.setAttribute('aria-expanded', String(expanded));
        if (submenu) {
            submenu.classList.toggle('is-open', expanded);
            submenu.inert = !expanded;
        }
    }

    public setDirection(direction: 'left' | 'right'): void {
        if (!this.flyoutMenu) return;

        this.flyoutMenu.classList.remove('flyout-from-right', 'flyout-from-left');
        this.flyoutMenu.classList.add(`flyout-from-${direction}`);

        this.options.direction = direction;
    }

    public destroy(): void {
        this.close();
        this.listeners.destroy();
        if (this.flyoutMenu) this.flyoutMenu.inert = false;
    }
}

export { FlyoutMenu, type FlyoutMenuOptions };
