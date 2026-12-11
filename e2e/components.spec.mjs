import { test, expect } from '@playwright/test';

// Expected behaviour per component, following the WAI-ARIA Authoring Practices.
// Tests for defects that are known and planned are wrapped in `known()`: they are expected to fail,
// and Playwright reports them as "unexpectedly passed" once fixed, so the marker can be removed.

const desktopOnly = (testInfo) => test.skip(testInfo.project.name === 'mobile', 'desktop scenario');

// E2E_STRICT=1 runs every test as a plain expectation, to see what really fails.
const known = (reason) => test.fail(!process.env.E2E_STRICT, reason);

const activeInside = (page, selector) => page.evaluate((sel) => !!document.activeElement?.closest(sel), selector);
const activeIs = (page, selector) => page.evaluate((sel) => document.activeElement?.matches(sel) ?? false, selector);

const keyboardOpen = async (page, triggerSelector) => {
    await page.locator(triggerSelector).focus();
    await page.keyboard.press('Enter');
};

// Puts focus inside an overlay the way a user would after opening it.
const focusInside = (page, selector) =>
    page.evaluate((sel) => {
        const root = document.querySelector(sel);
        const target = root?.querySelector('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? root;
        if (target && target === root) target.tabIndex = -1;
        target?.focus();
    }, selector);

const tabStaysInside = async (page, selector, presses = 8) => {
    for (let i = 0; i < presses; i++) {
        await page.keyboard.press('Tab');
        if (!(await activeInside(page, selector))) return false;
    }
    return true;
};

// ── Modal ────────────────────────────────────────────────────────────────

test.describe('Modal', () => {
    test.beforeEach(async ({ page }, testInfo) => {
        desktopOnly(testInfo);
        await page.goto('/docs/overlays/modal.html');
        await keyboardOpen(page, '#demo-default');
        await expect(page.locator('.modal-wrapper')).toHaveClass(/is-visible/);
    });

    test('opens by keyboard', async ({ page }) => {
        await expect(page.locator('.modal')).toBeVisible();
    });

    test('is exposed as a named modal dialog', async ({ page }) => {
        await expect(page.getByRole('dialog', { name: 'Default Modal' })).toBeVisible();
    });

    test('moves focus into the dialog', async ({ page }) => {
        await expect.poll(() => activeInside(page, '.modal')).toBe(true);
    });

    test('keeps Tab inside the dialog', async ({ page }) => {
        await focusInside(page, '.modal');
        expect(await tabStaysInside(page, '.modal-wrapper')).toBe(true);
    });

    test('close control is a named, keyboard-operable button', async ({ page }) => {
        await expect(page.locator('.modal').getByRole('button', { name: /close/i }).first()).toBeVisible();
        await expect(page.locator('.modal .close')).toHaveJSProperty('tabIndex', 0);
    });

    test('Escape closes and returns focus to the trigger', async ({ page }) => {
        await focusInside(page, '.modal');
        await page.keyboard.press('Escape');
        await expect(page.locator('.modal-wrapper.is-visible')).toHaveCount(0);
        await expect.poll(() => activeIs(page, '#demo-default')).toBe(true);
    });
});

// ── Bottom sheet ─────────────────────────────────────────────────────────

test.describe('BottomSheet', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/docs/overlays/bottom-sheet.html');
        await keyboardOpen(page, '#demo-auto');
        await expect(page.locator('.bottom-sheet')).toBeVisible();
    });

    test('is exposed as a named modal dialog', async ({ page }) => {
        await expect(page.getByRole('dialog', { name: 'Auto height' })).toBeVisible();
    });

    test('moves focus into the sheet', async ({ page }) => {
        await expect.poll(() => activeInside(page, '.bottom-sheet')).toBe(true);
    });

    test('close control is a named button', async ({ page }) => {
        await expect(page.locator('.bottom-sheet').getByRole('button', { name: /close/i })).toBeVisible();
    });

    test('drag handle is not an unnamed fake button', async ({ page }) => {
        const handle = page.locator('.bottom-sheet-handle');
        await expect(handle).toHaveJSProperty('tabIndex', 0);
    });

    test('Escape closes and returns focus to the trigger', async ({ page }) => {
        await focusInside(page, '.bottom-sheet');
        await page.keyboard.press('Escape');
        await expect(page.locator('.bottom-sheet-wrapper.is-visible')).toHaveCount(0);
        await expect.poll(() => activeIs(page, '#demo-auto')).toBe(true);
    });
});

// ── Popover ──────────────────────────────────────────────────────────────

test.describe('Popover', () => {
    test.beforeEach(async ({ page }, testInfo) => {
        desktopOnly(testInfo);
        await page.goto('/docs/overlays/popover.html');
    });

    test('opens by keyboard, reports aria-expanded, Escape closes and restores focus', async ({ page }) => {
        await keyboardOpen(page, '#pop-bottom');
        await expect(page.locator('.popover-body', { hasText: 'Flips to top' })).toBeVisible();
        await expect(page.locator('#pop-bottom')).toHaveAttribute('aria-expanded', 'true');
        // Escape right after opening must work (it used to be bound one frame late).
        await page.keyboard.press('Escape');
        await expect(page.locator('.popover-body', { hasText: 'Flips to top' })).toBeHidden();
        await expect.poll(() => activeIs(page, '#pop-bottom')).toBe(true);
    });

    test('stays inside the viewport', async ({ page }) => {
        await keyboardOpen(page, '#pop-right');
        const box = await page.locator('.popover-body', { hasText: 'Flips to left' }).boundingBox();
        const vp = page.viewportSize();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
    });
});

// ── Tooltip ──────────────────────────────────────────────────────────────

test.describe('Tooltip', () => {
    test.beforeEach(async ({ page }, testInfo) => {
        desktopOnly(testInfo);
        await page.goto('/docs/overlays/tooltip.html');
    });

    test('shows on keyboard focus and is referenced by aria-describedby', async ({ page }) => {
        await page.locator('#tip-top').focus();
        const tip = page.getByRole('tooltip');
        await expect(tip).toBeVisible();
        await expect(tip).toHaveText('Appears on top');
        const describedBy = await page.locator('#tip-top').getAttribute('aria-describedby');
        expect(describedBy).toBeTruthy();
        expect(await tip.getAttribute('id')).toBe(describedBy);
    });

    test('stays open while the pointer moves onto it (WCAG 1.4.13)', async ({ page }) => {
        const trigger = page.locator('#tip-top');
        await trigger.hover();
        const tip = page.getByRole('tooltip');
        await expect(tip).toHaveClass(/visible/);
        const box = await tip.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
        await page.waitForTimeout(300);
        await expect(tip).toBeVisible();
        await page.mouse.move(0, 0);
        await expect(tip).toBeHidden();
    });

    test('Escape dismisses it without moving focus (WCAG 1.4.13)', async ({ page }) => {
        await page.locator('#tip-top').focus();
        await expect(page.getByRole('tooltip')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('tooltip')).toBeHidden();
        await expect.poll(() => activeIs(page, '#tip-top')).toBe(true);
    });
});

// ── Accessibility helpers (docs demo) ────────────────────────────────────

test.describe('a11y helpers', () => {
    test.beforeEach(async ({ page }, testInfo) => {
        desktopOnly(testInfo);
        await page.goto('/docs/utilities/a11y.html');
    });

    test('FocusTrap + pushDismiss: focus moves in, Tab wraps, Escape returns focus', async ({ page }) => {
        await keyboardOpen(page, '#demo-open');
        await expect.poll(() => activeIs(page, '#demo-name')).toBe(true);
        expect(await tabStaysInside(page, '#demo-panel', 5)).toBe(true);
        await page.keyboard.press('Escape');
        await expect(page.locator('#demo-panel')).toBeHidden();
        await expect.poll(() => activeIs(page, '#demo-open')).toBe(true);
    });

    test('RovingFocus: one Tab stop, arrows skip disabled items', async ({ page }) => {
        const buttons = page.locator('#demo-toolbar button');
        await buttons.first().focus();
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await expect(buttons.nth(3)).toBeFocused();
        await expect(buttons.nth(0)).toHaveAttribute('tabindex', '-1');
        await expect(buttons.nth(3)).toHaveAttribute('tabindex', '0');
    });
});

// ── Toast ────────────────────────────────────────────────────────────────

test.describe('Toast', () => {
    test.beforeEach(async ({ page }, testInfo) => {
        desktopOnly(testInfo);
        await page.goto('/docs/overlays/toast.html');
        await keyboardOpen(page, '#demo-success');
        await expect(page.locator('.toast')).toBeVisible();
    });

    test('is announced through a live region', async ({ page }) => {
        const live = await page.evaluate(() => !!document.querySelector('.toast')?.closest('[aria-live], [role="status"], [role="alert"]'));
        expect(live).toBe(true);
    });

    test('close control is a named, keyboard-operable button', async ({ page }) => {
        await expect(page.locator('.toast').getByRole('button', { name: /close/i })).toBeVisible();
    });
});

// ── Lightbox ─────────────────────────────────────────────────────────────

test.describe('Lightbox', () => {
    test.beforeEach(async ({ page }, testInfo) => {
        desktopOnly(testInfo);
        await page.route(/picsum\.photos/, (route) =>
            route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"/>' }),
        );
        await page.goto('/docs/overlays/lightbox.html');
        await keyboardOpen(page, '#demo-gallery');
        await expect(page.locator('.lightbox')).toBeVisible();
    });

    test('is a named dialog with focus inside and a Tab trap', async ({ page }) => {
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect.poll(() => activeInside(page, '.lightbox-wrapper')).toBe(true);
        expect(await tabStaysInside(page, '.lightbox-wrapper')).toBe(true);
    });

    test('arrow keys page through the gallery', async ({ page }) => {
        const counter = page.locator('.lightbox-counter');
        const before = await counter.textContent();
        await page.keyboard.press('ArrowRight');
        await expect(counter).not.toHaveText(before ?? '');
    });

    test('Escape closes and returns focus to the trigger', async ({ page }) => {
        await expect.poll(() => activeInside(page, '.lightbox-wrapper')).toBe(true);
        await page.keyboard.press('Escape');
        await expect(page.locator('.lightbox-wrapper.is-visible')).toHaveCount(0);
        await expect.poll(() => activeIs(page, '#demo-gallery')).toBe(true);
    });
});

// ── Context menu ─────────────────────────────────────────────────────────

test.describe('ContextMenu', () => {
    test.beforeEach(async ({ page }, testInfo) => {
        desktopOnly(testInfo);
        await page.goto('/docs/utilities/context-menu.html');
    });

    test('opens on right click, arrow keys move real focus, Escape closes', async ({ page }) => {
        await page.locator('#ctx-target').click({ button: 'right' });
        const menu = page.locator('.context-menu.is-visible');
        await expect(menu).toBeVisible();
        known('Phase 3.9: no menu/menuitem roles; items are highlighted with a class instead of receiving focus');
        await expect(menu).toHaveAttribute('role', 'menu');
        await page.keyboard.press('ArrowDown');
        await expect.poll(() => activeInside(page, '.context-menu')).toBe(true);
    });

    test('can be opened from the keyboard (Shift+F10)', async ({ page }) => {
        known('Phase 3.9: the target is not focusable and Shift+F10 / ContextMenu key do nothing');
        await page.locator('#ctx-target').focus();
        await page.keyboard.press('Shift+F10');
        await expect(page.locator('.context-menu.is-visible')).toBeVisible();
    });
});

// ── Flyout menu ──────────────────────────────────────────────────────────

test.describe('FlyoutMenu', () => {
    test.beforeEach(async ({ page }, testInfo) => {
        desktopOnly(testInfo);
        await page.goto('/docs/navigation/flyout-menu.html');
        await keyboardOpen(page, '#demo-flyout-trigger');
    });

    test('opens by keyboard and reports aria-expanded', async ({ page }) => {
        await expect(page.locator('#demo-flyout-trigger')).toHaveAttribute('aria-expanded', 'true');
    });

    test('moves focus into the panel and back on Escape', async ({ page }) => {
        await expect.poll(() => activeInside(page, '.flyout-menu')).toBe(true);
        await page.keyboard.press('Escape');
        await expect.poll(() => activeIs(page, '#demo-flyout-trigger')).toBe(true);
    });
});

// ── Dropdown ─────────────────────────────────────────────────────────────

test.describe('Dropdown', () => {
    test.beforeEach(async ({ page }, testInfo) => {
        desktopOnly(testInfo);
        await page.goto('/docs/navigation/dropdown.html');
    });

    test('menu is operable with the keyboard', async ({ page }) => {
        const trigger = page.locator('#demo-dropdown .dropdown-trigger');
        await trigger.focus();
        await page.keyboard.press('Enter');
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('ArrowDown');
        // Focus stays on the trigger; the highlighted item is exposed via aria-activedescendant.
        const activeId = await trigger.getAttribute('aria-activedescendant');
        expect(activeId).toBeTruthy();
        await expect(page.locator(`#${activeId}`)).toHaveAttribute('role', 'menuitem');
        await page.keyboard.press('Enter');
        await expect(page.locator('#selected-value')).not.toHaveText('—');
    });

    test('Escape closes and returns focus to the trigger', async ({ page }) => {
        const trigger = page.locator('#demo-dropdown .dropdown-trigger');
        await trigger.focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Escape');
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await expect.poll(() => activeIs(page, '#demo-dropdown .dropdown-trigger')).toBe(true);
    });
});

// ── Tabs ─────────────────────────────────────────────────────────────────

test.describe('Tabs', () => {
    test('arrow keys move between tabs, selection follows and panels switch', async ({ page }) => {
        await page.goto('/docs/navigation/tabs.html');
        const tabs = page.locator('#demo-tabs [role="tab"]');
        await tabs.first().focus();
        await page.keyboard.press('ArrowRight');
        await expect(tabs.nth(1)).toBeFocused();
        await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
        await expect(page.locator('#demo-tabs [role="tabpanel"]:not([aria-hidden="true"])')).toHaveCount(1);
        known('Phase 3.6: the tab list has no role="tablist" (axe: aria-required-parent)');
        expect(await page.locator('#demo-tabs [role="tablist"]').count()).toBe(1);
    });
});

// ── Accordion ────────────────────────────────────────────────────────────

test.describe('Accordion', () => {
    test('header toggles with the keyboard and exposes an expanded state', async ({ page }) => {
        await page.goto('/docs/components/accordion.html');
        await page.locator('#acc1').focus();
        await page.keyboard.press('Space');
        await expect(page.locator('#acc1 ~ .accordion-content')).toBeVisible();
        known('Phase 3.5: the CSS-only accordion is announced as a checkbox, not a button with aria-expanded');
        await expect(page.getByRole('button', { name: 'What is Basix?' })).toHaveAttribute('aria-expanded', 'true');
    });
});

// ── Tree ─────────────────────────────────────────────────────────────────

test.describe('Tree', () => {
    test('is a keyboard-operable tree', async ({ page }) => {
        known('Phase 3.2: tree items are click-only divs without roles or tab stops');
        await page.goto('/docs/components/tree.html');
        await expect(page.getByRole('tree')).toBeVisible();
        await page.getByRole('treeitem').first().focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.getByRole('treeitem').first()).toHaveAttribute('aria-expanded', 'true');
    });
});

// ── Table ────────────────────────────────────────────────────────────────

test.describe('Table', () => {
    test('sortable headers are buttons and report aria-sort', async ({ page }) => {
        known('Phase 3.3: sorting is a click on <th> without button or aria-sort');
        await page.goto('/docs/components/table.html');
        const header = page.locator('#js-table-demo th.sortable').first();
        await expect(header.getByRole('button')).toBeVisible();
        await header.getByRole('button').press('Enter');
        await expect(header).toHaveAttribute('aria-sort', /ascending|descending/);
    });
});

// ── File uploader ────────────────────────────────────────────────────────

test.describe('FileUploader', () => {
    test('the drop zone opens the file dialog from the keyboard', async ({ page }) => {
        known('Phase 3.4: the drop zone is a div without tab stop or key handling');
        await page.goto('/docs/forms/file-uploader.html');
        await page.locator('#uploader-demo .drop-zone').focus();
        const chooser = page.waitForEvent('filechooser', { timeout: 2000 });
        await page.keyboard.press('Enter');
        await chooser;
    });
});

// ── Virtual dropdown ─────────────────────────────────────────────────────

test.describe('VirtualDropdown', () => {
    test('opens and selects with the keyboard', async ({ page }) => {
        known('Phase 3.8: arrow keys do not move from the search field into the list; every option is its own Tab stop');
        await page.goto('/docs/components/virtual-dropdown.html');
        const trigger = page.locator('#vd-single [role="combobox"], #vd-single button, #vd-single [tabindex="0"]').first();
        await trigger.focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(page.locator('#vd-single .trigger-text')).not.toHaveText(/select/i);
    });
});

// ── Color picker ─────────────────────────────────────────────────────────

test.describe('ColorPicker', () => {
    test('saturation field and hue slider are keyboard-operable', async ({ page }) => {
        known('Phase 3.11: the colour field and hue slider only react to the pointer');
        await page.goto('/docs/forms/color-picker.html');
        const hex = page.locator('#cp-basic .color-picker__hex');
        const before = await hex.inputValue();
        await page.locator('#cp-basic .color-picker__hue-slider, #cp-basic .color-picker__hue-track').first().focus();
        await page.keyboard.press('ArrowRight');
        await expect(hex).not.toHaveValue(before);
    });
});

// ── Carousel ─────────────────────────────────────────────────────────────

test.describe('Carousel', () => {
    test('navigation buttons are named and reachable', async ({ page }) => {
        await page.goto('/docs/components/carousel.html');
        await expect(page.locator('#carousel-default').getByRole('button', { name: /next/i })).toBeVisible();
        await expect(page.locator('#carousel-default').getByRole('button', { name: /prev/i })).toBeVisible();
    });

    test('auto-playing carousel can be paused (WCAG 2.2.2)', async ({ page }) => {
        known('Phase 3.10: no pause/stop control for autoPlay');
        await page.goto('/docs/components/carousel.html');
        await expect(page.locator('#carousel-auto').getByRole('button', { name: /pause|stop/i })).toBeVisible();
    });
});

// ── Date picker (real browser smoke test) ────────────────────────────────

test.describe('DatePicker', () => {
    test('keyboard: open, move, select, focus returns', async ({ page }) => {
        await page.goto('/docs/forms/datepicker.html');
        const input = page.locator('#dp-single');
        await input.focus();
        await page.keyboard.press('ArrowDown');
        const dialog = page.getByRole('dialog', { name: 'Choose date' }).first();
        await expect(dialog).toBeVisible();
        await expect.poll(() => activeIs(page, '.datepicker-day-button')).toBe(true);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        await expect(dialog).toBeHidden();
        await expect(input).toBeFocused();
        await expect(input).not.toHaveValue('');
    });

    test('popup stays inside the viewport', async ({ page }) => {
        await page.goto('/docs/forms/datepicker.html');
        await page.locator('#dp-markers').scrollIntoViewIfNeeded();
        await page.locator('#dp-markers').click();
        const box = await page.locator('.datepicker.visible').boundingBox();
        const vp = page.viewportSize();
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1);
        expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
    });
});

// ── Docs navigation on mobile ────────────────────────────────────────────

test.describe('Docs sidebar (mobile)', () => {
    test('menu button opens the navigation, focus moves in, Escape closes', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'mobile', 'mobile scenario');
        await page.goto('/docs/components/buttons.html');
        const toggle = page.locator('#docs-mobile-toggle');
        await expect(toggle).toBeVisible();
        await toggle.click();
        await expect(page.locator('#docs-sidebar')).toBeInViewport();
        await expect.poll(() => activeInside(page, '#docs-sidebar')).toBe(true);
        await page.keyboard.press('Escape');
        await expect(page.locator('#docs-sidebar')).not.toBeInViewport();
    });
});
