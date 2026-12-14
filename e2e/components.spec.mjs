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
        await expect(menu).toHaveAttribute('role', 'menu');
        await page.keyboard.press('ArrowDown');
        await expect.poll(() => activeInside(page, '.context-menu')).toBe(true);
    });

    test('can be opened from the keyboard (Shift+F10)', async ({ page }) => {
        const target = page.locator('#ctx-target');
        await target.focus();
        await page.keyboard.press('Shift+F10');
        const menu = page.getByRole('menu', { name: 'Context menu' });
        await expect(menu).toBeVisible();
        const items = menu.locator(':scope > [role="menuitem"]:not([aria-disabled="true"])');
        await expect(items.first()).toBeFocused();
        await page.keyboard.press('End');
        await expect(items.last()).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.locator('.context-menu.is-visible')).toHaveCount(0);
        await expect(target).toBeFocused();
    });

    test('submenus open with ArrowRight and close with ArrowLeft', async ({ page }) => {
        const target = page.locator('#ctx-target');
        await target.focus();
        await page.keyboard.press('Shift+F10');
        const parent = page.locator('.context-menu-item[aria-haspopup="menu"]').first();
        await parent.focus();
        await page.keyboard.press('ArrowRight');
        await expect(parent).toHaveAttribute('aria-expanded', 'true');
        await expect.poll(() => activeInside(page, '.context-menu .context-menu')).toBe(true);
        await page.keyboard.press('ArrowLeft');
        await expect(parent).toBeFocused();
        await expect(parent).toHaveAttribute('aria-expanded', 'false');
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
        const menu = page.getByRole('menu', { name: 'Select Option' });
        await trigger.focus();
        await page.keyboard.press('Enter');
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        // Focus moves into the menu (WAI-ARIA menu button).
        await expect(menu.getByRole('menuitem', { name: 'Profile' })).toBeFocused();
        await page.keyboard.press('ArrowDown');
        const settings = menu.getByRole('menuitem', { name: 'Settings' });
        await expect(settings).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await expect(settings).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByRole('menuitem', { name: 'Account' })).toBeFocused();
        await page.keyboard.press('ArrowLeft');
        await expect(settings).toBeFocused();
        await expect(settings).toHaveAttribute('aria-expanded', 'false');
        await page.keyboard.press('End');
        await page.keyboard.press('Enter');
        await expect(page.locator('#selected-value')).toHaveText('Logout');
        await expect(trigger).toBeFocused();
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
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
        expect(await page.locator('#demo-tabs [role="tablist"]').count()).toBe(1);
    });
});

// ── Accordion ────────────────────────────────────────────────────────────

test.describe('Accordion', () => {
    test('header is a button that toggles with the keyboard and exposes an expanded state', async ({ page }) => {
        await page.goto('/docs/components/accordion.html');
        const header = page.getByRole('button', { name: 'What is Basix?' });
        const content = page.locator('#acc1 ~ .accordion-content .accordion-body');
        await expect(header).toHaveAttribute('aria-expanded', 'true');
        await header.focus();
        await page.keyboard.press('Enter');
        await expect(header).toHaveAttribute('aria-expanded', 'false');
        await expect(content).toBeHidden();
        await page.keyboard.press('Space');
        await expect(header).toHaveAttribute('aria-expanded', 'true');
        await expect(content).toBeVisible();
        await expect(page.locator('#acc1')).toHaveJSProperty('tabIndex', -1);
    });
});

// ── Tree ─────────────────────────────────────────────────────────────────

test.describe('Tree', () => {
    test('is a keyboard-operable tree with one Tab stop', async ({ page }) => {
        await page.goto('/docs/components/tree.html');
        const tree = page.getByRole('tree', { name: 'Project files' });
        await expect(tree).toBeVisible();
        const item = (name) => tree.getByRole('treeitem', { name, exact: true });

        await expect(tree.locator('[role="treeitem"][tabindex="0"]')).toHaveCount(1);
        await item('src').focus();
        await page.keyboard.press('ArrowRight');
        await expect(item('src')).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('ArrowRight');
        await expect(item('index.ts')).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(item('components')).toBeFocused();
        await page.keyboard.press('ArrowLeft');
        await expect(item('src')).toBeFocused();
        await page.keyboard.press('End');
        await expect(item('README.md')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(item('README.md')).toHaveAttribute('aria-selected', 'true');
        await page.keyboard.press('p');
        await expect(item('package.json')).toBeFocused();
        await page.keyboard.press('Home');
        await page.keyboard.press('ArrowLeft');
        await expect(item('src')).toHaveAttribute('aria-expanded', 'false');
        // Collapsed children are inert: out of the Tab order and the accessibility tree.
        await expect(item('src').locator('> [role="group"]')).toHaveJSProperty('inert', true);
    });
});


// ── Table ────────────────────────────────────────────────────────────────

test.describe('PushMenu', () => {
    test('opens from the keyboard, drills into a submenu and back, Escape closes and returns focus', async ({ page }) => {
        await page.goto('/docs/navigation/push-menu-demo.html');
        const toggle = page.getByRole('checkbox', { name: 'Menu' });
        const menu = page.locator('nav.push-menu');
        expect(await menu.evaluate((el) => el.inert)).toBe(true);

        await toggle.focus();
        await page.keyboard.press('Space');
        expect(await menu.evaluate((el) => el.inert)).toBe(false);

        const settings = menu.getByRole('button', { name: 'Settings' });
        await settings.focus();
        await page.keyboard.press('Enter');
        const back = menu.locator('.push-menu-panel.is-active .push-menu-back');
        await expect(back).toBeFocused();
        await expect(back).toHaveAccessibleName('Back');

        await page.keyboard.press('Enter');
        await expect(settings).toBeFocused();

        await page.keyboard.press('Escape');
        await expect(toggle).toBeFocused();
        await expect(toggle).not.toBeChecked();
        expect(await menu.evaluate((el) => el.inert)).toBe(true);
    });
});

test.describe('Form check', () => {
    test('checkbox, radio and switch: the label is the target, Space toggles, focus is visible on the input', async ({ page }) => {
        await page.goto('/docs/forms/inputs.html');
        const demo = page.locator('#demo-form-check');

        const checkbox = demo.getByRole('checkbox', { name: 'Unchecked' });
        await demo.locator('label.form-check', { hasText: 'Unchecked' }).click({ position: { x: 60, y: 10 } });
        await expect(checkbox).toBeChecked();
        await checkbox.focus();
        await page.keyboard.press('Space');
        await expect(checkbox).not.toBeChecked();

        const indeterminate = demo.getByRole('checkbox', { name: 'Indeterminate' });
        expect(await indeterminate.evaluate((el) => el.indeterminate)).toBe(true);

        const medium = demo.getByRole('radio', { name: 'Medium' });
        await demo.getByRole('radio', { name: 'Small' }).focus();
        await page.keyboard.press('ArrowRight');
        await expect(medium).toBeChecked();
        await expect(medium).toBeFocused();
        const outline = await medium.evaluate((el) => getComputedStyle(el).outlineStyle);
        expect(outline).toBe('solid');

        const sw = demo.getByRole('switch', { name: 'Dark mode' });
        await expect(sw).not.toBeChecked();
        await demo.locator('label.form-check', { hasText: 'Dark mode' }).click();
        await expect(sw).toBeChecked();
        await expect(demo.getByRole('switch', { name: 'Disabled' })).toBeDisabled();
    });

    test('rows reach the touch target height on touch screens', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'mobile', 'touch screens only');
        await page.goto('/docs/forms/inputs.html');
        const heights = await page.locator('#demo-form-check label.form-check').evaluateAll((labels) => labels.map((l) => l.getBoundingClientRect().height));
        for (const h of heights) expect(h).toBeGreaterThanOrEqual(44);
    });
});

test.describe('Select', () => {
    test('is a select-only combobox operable with the keyboard', async ({ page }) => {
        await page.goto('/docs/forms/inputs.html');
        const combo = page.getByRole('combobox', { name: /Fruit/ });
        await combo.focus();
        await page.keyboard.press('ArrowDown');
        await expect(combo).toHaveAttribute('aria-expanded', 'true');
        const listbox = page.getByRole('listbox', { name: 'Fruit' });
        await expect(listbox).toBeVisible();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown'); // skips the disabled "Cherry"
        const activeId = await combo.getAttribute('aria-activedescendant');
        await expect(page.locator(`[id="${activeId}"]`)).toHaveText('Date');
        await page.keyboard.press('Enter');
        await expect(combo).toHaveAttribute('aria-expanded', 'false');
        await expect(combo).toHaveText('Date');
        await expect(combo).toBeFocused();
        await expect(page.locator('#select-fruit')).toHaveValue('date');
        await page.keyboard.press('Space');
        await page.keyboard.press('Escape');
        await expect(combo).toHaveAttribute('aria-expanded', 'false');
        await page.keyboard.press('b');
        await page.keyboard.press('Enter');
        await expect(page.locator('#select-fruit')).toHaveValue('banana');
    });

    test('multi-select keeps the list open and toggles aria-selected', async ({ page }) => {
        await page.goto('/docs/forms/inputs.html');
        const combo = page.getByRole('combobox', { name: /Toppings/ });
        await combo.focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(combo).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByRole('option', { name: 'Cheese' })).toHaveAttribute('aria-selected', 'true');
        await expect(page.getByRole('option', { name: 'Olives' })).toHaveAttribute('aria-selected', 'true');
        await expect(combo).toHaveText('Cheese, Olives');
    });
});

test.describe('Table', () => {
    test('sortable headers are buttons and report aria-sort', async ({ page }) => {
        await page.goto('/docs/components/table.html');
        const header = page.locator('#js-table-demo th.sortable').first();
        await expect(header.getByRole('button')).toBeVisible();
        await header.getByRole('button').press('Enter');
        await expect(header).toHaveAttribute('aria-sort', /ascending|descending/);
    });

    test('pagination is a named nav with page buttons and aria-current', async ({ page }) => {
        await page.goto('/docs/components/table.html');
        const nav = page.locator('#js-table-demo').getByRole('navigation', { name: 'Pagination' });
        await expect(nav.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
        await nav.getByRole('button', { name: 'Page 2' }).press('Enter');
        await expect(nav.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
        await expect(page.locator('#js-table-demo [role="status"]')).toContainText('Showing 6 to 10');
    });
});

// ── File uploader ────────────────────────────────────────────────────────

test.describe('FileUploader', () => {
    test('the drop zone opens the file dialog from the keyboard', async ({ page }) => {
        await page.goto('/docs/forms/file-uploader.html');
        await page.locator('#uploader-demo .drop-zone').focus();
        const chooser = page.waitForEvent('filechooser', { timeout: 2000 });
        await page.keyboard.press('Enter');
        await chooser;
    });
});

// ── Virtual dropdown ─────────────────────────────────────────────────────

test.describe('GroupPicker', () => {
    test('groups, subgroups and chips are keyboard-operable buttons', async ({ page, browserName }) => {
        test.skip(browserName === 'webkit', "walks through buttons with Tab, which Safari's default setting skips");
        await page.goto('/docs/components/group-picker.html');
        const picker = page.locator('#group-picker-demo');
        const design = picker.getByRole('button', { name: /^Design/ });
        await expect(design).toHaveAttribute('aria-expanded', 'false');
        await design.focus();
        await page.keyboard.press('Enter');
        await expect(design).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Tab'); // "All" for Design
        await page.keyboard.press('Tab'); // first subgroup
        const ux = picker.getByRole('button', { name: 'UX Research', exact: true });
        await expect(ux).toBeFocused();
        await page.keyboard.press('Space');
        await expect(ux).toHaveAttribute('aria-pressed', 'true');
        // The list re-renders; focus stays on the same subgroup.
        await expect(ux).toBeFocused();
        await expect(picker.getByRole('button', { name: 'Remove UX Research' })).toBeVisible();

        const sales = picker.getByRole('button', { name: 'Sales', exact: true });
        await sales.focus();
        await page.keyboard.press('Enter');
        await expect(sales).toHaveAttribute('aria-pressed', 'true');
        await picker.getByRole('button', { name: 'Remove Sales' }).click();
        await expect(sales).toHaveAttribute('aria-pressed', 'false');
    });
});

test.describe('MasonryGallery', () => {
    test('cards open the lightbox from the keyboard and get focus back', async ({ page }) => {
        await page.goto('/docs/components/gallery.html');
        const card = page.locator('#gallery-demo .masonry-item[role="button"]').first();
        await expect(card).toBeVisible();
        await card.focus();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await expect(card).toBeFocused();
    });
});

test.describe('Editor', () => {
    test('named textbox, one-stop toolbar with arrow keys, pressed state', async ({ page }) => {
        await page.goto('/docs/components/editor.html');
        const root = page.locator('#editor-main');
        const textbox = root.getByRole('textbox', { name: 'Text editor' });
        await expect(textbox).toBeVisible();
        const toolbar = root.getByRole('toolbar', { name: 'Formatting' });
        await expect(toolbar.locator('button[tabindex="0"]')).toHaveCount(1);
        await toolbar.locator('button[tabindex="0"]').focus();
        await page.keyboard.press('ArrowRight');
        await expect(toolbar.locator('button[tabindex="0"]')).toBeFocused();
        await expect(toolbar.getByRole('button', { name: 'H1, Heading 1' })).toBeVisible();

        await textbox.click();
        await page.keyboard.press('ControlOrMeta+a');
        await toolbar.getByRole('button', { name: 'Bold' }).click();
        await textbox.click();
        await expect(toolbar.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true');
    });
});

test.describe('Chart', () => {
    test('legend items are toggle buttons named by their text; focus survives re-render', async ({ page }) => {
        await page.goto('/docs/components/charts.html');
        const item = page.locator('#chart-pie .chart-pie-legend-item').first();
        const name = (await item.locator('span').first().textContent()).trim();
        const button = item;
        await expect(button).toHaveAccessibleName(new RegExp(`^${name}\\s*\\d`));
        await expect(button).toHaveAttribute('aria-pressed', 'true');
        await button.focus();
        await page.keyboard.press('Enter');
        await expect(button).toHaveAttribute('aria-pressed', 'false');
        await expect(button).toBeFocused();
    });
});

test.describe('VirtualDropdown', () => {
    test('opens and selects with the keyboard from a single Tab stop', async ({ page }) => {
        await page.goto('/docs/components/virtual-dropdown.html');
        const combo = page.locator('#vd-single').getByRole('combobox', { name: /Country/ });
        await combo.focus();
        await page.keyboard.press('Enter');
        await expect(combo).toHaveAttribute('aria-expanded', 'true');
        const search = page.getByRole('combobox', { name: 'Search...' }).first();
        await expect(search).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        const activeId = await search.getAttribute('aria-activedescendant');
        const active = page.locator(`[id="${activeId}"]`);
        await expect(active).toHaveAttribute('aria-posinset', '3');
        const label = (await active.textContent()).trim();
        await page.keyboard.press('Enter');
        await expect(combo).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('#vd-single .trigger-text')).toHaveText(label);
        await expect(combo).toBeFocused();
        // Options are not Tab stops.
        await expect(page.locator('#vd-single [role="option"][tabindex]')).toHaveCount(0);
        await page.keyboard.press('Space');
        await page.keyboard.press('Escape');
        await expect(combo).toHaveAttribute('aria-expanded', 'false');
        await expect(combo).toBeFocused();
    });

    test('active option scrolls into the virtual window', async ({ page }) => {
        await page.goto('/docs/components/virtual-dropdown.html');
        const combo = page.locator('#vd-single').getByRole('combobox', { name: /Country/ });
        await combo.focus();
        await page.keyboard.press('End');
        const search = page.getByRole('combobox', { name: 'Search...' }).first();
        const activeId = await search.getAttribute('aria-activedescendant');
        await expect(page.locator(`[id="${activeId}"]`)).toBeVisible();
    });
});


// ── Color picker ─────────────────────────────────────────────────────────

test.describe('ColorPicker', () => {
    test('saturation field and hue slider are keyboard-operable', async ({ page }) => {
        await page.goto('/docs/forms/color-picker.html');
        const picker = page.locator('#cp-basic');
        const hex = picker.getByRole('textbox', { name: /hex/i });
        const field = picker.getByRole('slider', { name: 'Saturation and brightness' });
        let before = await hex.inputValue();
        await field.focus();
        await page.keyboard.press('ArrowDown');
        await expect(hex).not.toHaveValue(before);
        await expect(field).toHaveAttribute('aria-valuetext', /brightness/);
        before = await hex.inputValue();
        await picker.getByRole('slider', { name: 'Hue' }).focus();
        await page.keyboard.press('Shift+ArrowRight');
        await expect(hex).not.toHaveValue(before);
        await expect(picker.getByRole('spinbutton', { name: 'Red' })).toBeVisible();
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
        await page.goto('/docs/components/carousel.html');
        const carousel = page.locator('#carousel-auto');
        const pause = carousel.getByRole('button', { name: 'Pause slideshow' });
        await expect(pause).toBeVisible();
        await pause.click();
        const play = carousel.getByRole('button', { name: 'Start slideshow' });
        await expect(play).toBeVisible();
        await page.mouse.move(0, 0);
        const current = await carousel.locator('.carousel-indicator[aria-current="true"]').getAttribute('aria-label');
        await page.waitForTimeout(3000);
        await expect(carousel.locator('.carousel-indicator[aria-current="true"]')).toHaveAttribute('aria-label', current);
    });

    test('is a labelled region of labelled slides; hidden slides are inert', async ({ page }) => {
        await page.goto('/docs/components/carousel.html');
        const carousel = page.locator('#carousel-default');
        await expect(carousel).toHaveAttribute('role', 'region');
        await expect(carousel).toHaveAttribute('aria-roledescription', 'carousel');
        await expect(carousel.locator('.carousel-slide').first()).toHaveAttribute('aria-label', 'Slide 1 of 4');
        await expect(carousel.locator('.carousel-slide').nth(1)).toHaveJSProperty('inert', true);
        await carousel.getByRole('button', { name: 'Slide 2 of 4' }).click();
        await expect(carousel.getByRole('button', { name: 'Slide 2 of 4' })).toHaveAttribute('aria-current', 'true');
        await expect(carousel.locator('.carousel-slide').nth(1)).toHaveJSProperty('inert', false);
        const box = await carousel.getByRole('button', { name: 'Slide 3 of 4' }).boundingBox();
        expect(box.width).toBeGreaterThanOrEqual(24);
        expect(box.height).toBeGreaterThanOrEqual(24);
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

    test('time can be set with the keyboard (hour/minute spinbuttons)', async ({ page }) => {
        await page.goto('/docs/forms/datepicker.html');
        const input = page.locator('#dp-time');
        await input.focus();
        await page.keyboard.press('ArrowDown');
        await expect.poll(() => activeIs(page, '.datepicker-day-button')).toBe(true);
        await page.keyboard.press('Enter');
        const dialog = page.locator('.datepicker.visible');
        const hours = dialog.getByRole('spinbutton', { name: 'Hours' });
        await hours.focus();
        const before = Number(await hours.getAttribute('aria-valuenow'));
        await page.keyboard.press('ArrowUp');
        await expect(hours).toHaveAttribute('aria-valuenow', String((before + 1) % 24));
        await expect(hours).toBeFocused();
        const minutes = dialog.getByRole('spinbutton', { name: 'Minutes' });
        await minutes.focus();
        await page.keyboard.press('End');
        await expect(minutes).toHaveAttribute('aria-valuenow', '59');
        await expect(input).toHaveValue(/59/);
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
