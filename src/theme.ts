type ThemeMode = 'light' | 'dark';

/** DOM element references used by the Theme static class. */
interface ThemeElements {
    toggleBtn: HTMLElement | null;
    icon: HTMLElement | null;
    status: HTMLElement | null;
}

/** Static class for managing light/dark theme switching with system preference and localStorage persistence. */
class Theme {
    private static readonly STORAGE_KEY = 'theme';
    private static readonly isMac = /Mac|iPhone|iPod|iPad/i.test(navigator.platform);
    private static root: HTMLElement;
    private static elements: ThemeElements | null = null;
    private static mediaQuery: MediaQueryList | null = null;

    public static init(): void {
        this.root = document.documentElement;

        // The toggle is optional: without it the saved or system theme is still applied and Ctrl/⌘+J still works.
        this.elements = {
            toggleBtn: document.getElementById('theme-toggle'),
            icon: document.getElementById('theme-icon'),
            status: document.getElementById('status'),
        };

        if (window.matchMedia) {
            this.mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        }

        const savedTheme = this.getSavedTheme();
        const systemTheme = this.getSystemTheme();
        const initialTheme = savedTheme || systemTheme;
        this.applyTheme(initialTheme);

        this.bindToggleClick();
        this.bindKeyboardShortcut();
        this.bindSystemThemeChange();
    }

    private static getSavedTheme(): ThemeMode | null {
        try {
            const saved = localStorage.getItem(this.STORAGE_KEY);
            return saved === 'dark' || saved === 'light' ? saved : null;
        } catch (e) {
            console.warn('localStorage.getItem failed', e);
            return null;
        }
    }

    private static saveTheme(theme: ThemeMode): void {
        try {
            localStorage.setItem(this.STORAGE_KEY, theme);
        } catch (e) {
            console.warn('localStorage.setItem failed', e);
        }
    }

    private static getSystemTheme(): ThemeMode {
        return this.mediaQuery?.matches ? 'dark' : 'light';
    }

    private static getCurrentTheme(): ThemeMode {
        const current = this.root.getAttribute('data-theme');
        return current === 'dark' ? 'dark' : 'light';
    }

    private static applyTheme(theme: ThemeMode): void {
        this.root ??= document.documentElement;
        this.root.setAttribute('data-theme', theme);

        const isDark = theme === 'dark';
        const toggleBtn = this.elements?.toggleBtn;
        const icon = this.elements?.icon;

        // A toggle button keeps one name; its state is aria-pressed. Name it only when the markup does not.
        if (toggleBtn) {
            toggleBtn.setAttribute('aria-pressed', String(isDark));
            if (!toggleBtn.hasAttribute('aria-label') && !toggleBtn.textContent?.trim()) {
                toggleBtn.setAttribute('aria-label', 'Dark mode');
            }
        }

        if (!icon) return;

        const useEl = icon.querySelector('use');
        if (useEl) {
            const iconName = isDark ? icon.dataset.iconDark : icon.dataset.iconLight;
            if (iconName) {
                const existingHref = useEl.getAttribute('href') ?? '';
                const basePath = existingHref.includes('#') ? existingHref.split('#')[0] : '';
                useEl.setAttribute('href', `${basePath}#${iconName}`);
            }
        } else {
            if (isDark) {
                icon.classList.remove('icon-light');
                icon.classList.add('icon-dark');
            } else {
                icon.classList.remove('icon-dark');
                icon.classList.add('icon-light');
            }
        }
    }

    private static toggleTheme(): void {
        try {
            const current = this.getCurrentTheme();
            const next: ThemeMode = current === 'dark' ? 'light' : 'dark';

            this.saveTheme(next);
            this.applyTheme(next);
        } catch (err) {
            console.error('Error toggling theme', err);
            if (this.elements?.status) {
                this.elements.status.textContent = 'Error toggling theme (see console).';
            }
        }
    }

    private static bindToggleClick(): void {
        this.elements?.toggleBtn?.addEventListener('click', () => this.toggleTheme());
    }

    private static bindKeyboardShortcut(): void {
        window.addEventListener('keydown', (ev: KeyboardEvent) => {
            const modifierPressed = Theme.isMac ? ev.metaKey : ev.ctrlKey;
            if (modifierPressed && ev.key.toLowerCase() === 'j') {
                ev.preventDefault();
                this.toggleTheme();
            }
        });
    }

    private static bindSystemThemeChange(): void {
        if (!this.mediaQuery) return;

        this.mediaQuery.addEventListener('change', (e: MediaQueryListEvent) => {
            if (!this.getSavedTheme()) {
                this.applyTheme(e.matches ? 'dark' : 'light');
            }
        });
    }

    public static getTheme(): ThemeMode {
        return this.getCurrentTheme();
    }

    public static setTheme(theme: ThemeMode): void {
        this.saveTheme(theme);
        this.applyTheme(theme);
    }

    public static resetToSystem(): void {
        try {
            localStorage.removeItem(this.STORAGE_KEY);
            const systemTheme = this.getSystemTheme();
            this.applyTheme(systemTheme);
        } catch (e) {
            console.warn('Failed to reset theme', e);
        }
    }

    public static hasSavedPreference(): boolean {
        return this.getSavedTheme() !== null;
    }
}

export { Theme };
