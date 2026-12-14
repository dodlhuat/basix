# Basix 1.9.0

Basix is intended as a starter for the rapid development of a design. Each design element can be added individually to
include only the data required. It is using plain javascript / typescript and therefore is not dependent on any plugin.

A demo can be found here: <a href="http://www.andibauer.at/basix/" target="_blank">http://www.andibauer.at/basix/</a>

---

## Security notes

Basix renders strings you pass in. What each kind of option does with them:

- **Text options** — labels, titles, names, captions, table cells, chart labels, `Toast` content, … — are escaped. Pass plain text; HTML is shown literally.
- **HTML options** — `Modal`/`BottomSheet`/`Popover` content, header and footer, `Tooltip` with `isHtml`, `FlyoutMenu.footerText`, the `Editor` output — are passed through `sanitizeHtml`. It removes scripts, event handlers, `srcdoc`, and any URL that is not http(s)/mailto/tel/relative (plus raster `data:image` on `<img>`). It is a convenience for markup you mostly trust, not a substitute for escaping on your server. For untrusted rich text use `sanitizeHtml(html, { strict: true })`, which reduces the result to text-level tags and a few attributes — or sanitize server-side.
- **Not blocked by `sanitizeHtml`:** remote images and CSS `url()` (they can be used for tracking). Use a Content-Security-Policy (`img-src`, `style-src`) if that matters.
- **Attributes:** when building markup yourself, use `escapeAttr` for values inside quoted attributes. `escapeHtml` is for element content only — it does not escape quotes.
- **URLs from users** (links, images): check them with `isSafeUrl` before use.
- `iconBasePath` and similar path options are developer configuration; they are escaped, but don't build them from user input.

`make test` feeds hostile values to the components that render caller-supplied strings (`test/*-xss.test.mjs`); add a case there when you add a component or an option that accepts text.

## Migration Guide

### 1.8.0 → 1.9.0

Accessibility and contrast fixes (UX plan, phase 1). Most changes are visual; the ones marked **breaking** can affect custom CSS or code.

- **Breaking: close buttons in `Modal`, `Toast` and `BottomSheet`** — the close control is now `<button type="button" class="close" aria-label="Close">` with the icon inside, instead of an `<svg class="icon-svg close">`. It can be reached with Tab and activated with Enter/Space. The SVG no longer has the `close` class. Update custom CSS that targets `svg.close` or sizes `.close` as an icon; style `button.close` instead. New option `closeLabel` (default `'Close'`) sets the accessible name.
- **Breaking: toasts live in a live region** — each toast is now appended to a shared `<div class="toast-region" role="status" aria-live="polite">` (errors: `role="alert"`, `aria-live="assertive"`) at the end of `<body>`, not to `<body>` directly. Toasts are announced by screen readers. Update selectors like `body > .toast`; the toast's own markup and position are unchanged.
- **Breaking (visual): new text tokens** — `--accent-text` (accent colour usable as text, at least 4.5:1 on the page and on accent tints) and `--disabled-text`. Every component that coloured text with `--accent-color` now uses `--accent-text`, and semantic text uses `--success-text`, `--warning-text` and `--error-text`. In the light theme `--success-text` is now `#19693F` (was `#1F7A4C`) and `--warning-text` `#755C00` (was `#8A6D00`), so they also pass on their tints over grey surfaces. `--link-color` is now `var(--accent-text)` in both themes (dark theme was `#2B8CC4`). If you override `--accent-color`, `--accent-text` follows it automatically; override `--accent-text` as well if your accent needs a different text shade.
- **Breaking (visual): button and badge colours** — `.button-success` and `.button-error` (and the matching `.badge-solid` variants) use a slightly darker fill so white text reaches 4.5:1. `.button-warning` and `.badge-solid.badge-warning` now use dark text on yellow. In the dark theme `.button-primary` has a darker fill. The default (unstyled) button now has a translucent fill, so it stays visible on grey surfaces such as `--secondary-background`; the default badge has a visible border.
- **Breaking (visual): form fields use the page font** — `input`, `textarea`, `select` and the custom select now set `font-family: inherit` instead of the browser default (often Arial or monospace for `textarea`).
- **Disabled vs. informational text** — disabled text uses `--disabled-text` instead of `--disabled` (which is a border/background colour). Days of the previous or next month in `DatePicker` and `Calendar` use `--secondary-text` instead of faded opacity. Placeholders, `.stepper-desc` and the `VirtualDropdown` placeholder no longer reduce opacity below a readable contrast.
- **`Theme`** — `Theme.init()` no longer logs an error when the page has no `#theme-toggle`; the saved or system theme is still applied, and `setTheme()` and Ctrl/⌘+J now work without a toggle. The toggle's `aria-label` is no longer rewritten to "Switch to … mode"; `Theme` sets `aria-pressed` only and adds `aria-label="Dark mode"` when the toggle has no name. Use a `<button>` for the toggle; a new `.theme-toggle` class gives it an icon-button style.
- **`Select` — `iconBasePath`** — `new Select(el, { iconBasePath })` and `Select.init(el, { iconBasePath })` now honour the option (it was documented but the path was hard-coded). New `SelectOptions` type.
- **`Table` — `iconBasePath`** — new option, passed to the page-size `Select`.
- **`Scrollbar`** — the `.viewport` becomes focusable (`tabindex="0"`, unless set) with a focus ring, because the native scrollbar is hidden and keyboard users could not scroll it.
- **`CodeViewer`** — the code area is a labelled group and becomes focusable while it scrolls horizontally, so keyboard users can scroll it. The copy button has `type="button"`.
- **Docs** — content is in a `<main>` landmark and the top bar is a `<header>`; the theme toggle is a `<button>`; table demos have `data-label` for the mobile card layout and use the correct `badge-*` classes; demo inputs are labelled.

Keyboard and focus handling for overlays (UX plan, phase 2):

- **New: `a11y.js` helpers** — `FocusTrap`, `RovingFocus`, `getFocusable`, `pushDismiss` (one Escape stack: only the topmost overlay closes) and `announce` (shared live region), plus a `.visually-hidden` utility class. See "Accessibility helpers" below and the new docs page.
- **`Modal`** — the dialog is `role="dialog"` with `aria-modal="true"`, named by the header (new `label` option without one). Focus moves in on open (first focusable element in the content, else the close button; new `initialFocus` option), Tab stays inside, and closing returns focus to the opener. `document.body` overflow is restored to its previous value instead of cleared. The close button keeps working after `updateContent()` (its listener was lost before).
- **`BottomSheet`** — same dialog behaviour as `Modal` (new `label` option). **Breaking (markup):** the drag handle is now a focusable toggle (`tabindex="0"`, `aria-pressed`, name from the new `handleLabel`, default `'Full height'`); Enter, Space or a click toggles full height. Its old name "Drag to dismiss" is gone.
- **`Lightbox`** — focus returns to the opener on close; the focus trap and Escape use the shared helpers.
- **`FlyoutMenu`** — **breaking (behaviour):** the panel gets `role="dialog"`, `aria-modal` and `aria-label` (from `title`) and is `inert` while closed, so its links are no longer reachable with Tab when the menu is off-screen. Opening moves focus in, Tab stays inside, Escape or closing returns focus to the trigger (`aria-expanded`, `aria-controls`). Submenu toggles report `aria-expanded`; collapsed submenus are inert. The close button is named "Close menu". Focus rings were added inside the panel.
- **`SidebarNav`** — below the breakpoint the closed drawer is `inert`; opening it moves focus to the active link and traps Tab, Escape closes it and returns focus to the toggle (`aria-expanded`, `aria-controls`). Desktop behaviour is unchanged.
- **`Tooltip`** — Escape hides it without moving focus; the pointer can move onto the tooltip without it closing (WCAG 1.4.13; a visible tooltip now receives pointer events). `aria-describedby` is restored when the tooltip hides and an existing description is kept instead of replaced.
- **`Popover`** — Escape works from the first moment (it was bound one frame late). Click popovers are named (header, else trigger name) and use the shared focus trap; hover popovers also open on keyboard focus and stay open while hovered.
- **`DatePicker`** — inside a `Modal` or `BottomSheet` the popup is mounted in the overlay's wrapper, so the dialog's scroll container does not clip it.

Keyboard and semantics for widgets (UX plan, phase 3):

**Migration:** the JavaScript APIs are backward-compatible (only new options). Check custom CSS or code that depends on the old internals: `.is-focused` on `Dropdown`/`ContextMenu` items (use `:focus` / `:focus-visible`), `Dropdown`'s `aria-activedescendant`, `th.sort-asc::after` in `Table` (now on `.table-sort`), the `::before` hit area of `.carousel-indicator` (now `::after` is the bar), direct children of `.cal__week-row`, the `Tree` focus element (now the `li`), and `GroupPicker` headers and subgroups, which are now `<button>`s. Toolbar buttons in `Editor` are now one Tab stop (use the arrow keys).

- **`Tabs`** — the list gets `role="tablist"` and `aria-orientation`; each tab is linked to its panel (`aria-controls` / `aria-labelledby`, ids generated when missing). Panels are a Tab stop (`tabindex="0"`) with a focus ring. Arrow keys, Home and End skip disabled tabs.
- **New: `Accordion`** (optional, `js/accordion.js`) — turns each `label.accordion-header` into a `<button aria-expanded aria-controls>`; the checkbox/radio stays as the CSS state (out of the Tab order), so markup, styles and the no-JS fallback are unchanged. Radio accordions can be closed again. The README example used non-existent classes (`accordion-input`, `accordion-label`) and is corrected.
- **`TreeComponent`** — follows the WAI-ARIA tree pattern: the container gets `role="tree"` (name it with the new `label` option), each `li.tree-node` is a `treeitem` named by its label with `aria-expanded`/`aria-selected`, child lists are `role="group"` and `inert` while collapsed. One Tab stop; ↑/↓, →/← (open, enter, close, go to parent), Home/End, Enter/Space and first-letter type-ahead. Clicks are delegated from the container (listeners are removed by `destroy()`). **Breaking (markup):** focus sits on the `li`, not the `.tree-item` div.
- **`Table`** — sortable headers contain a `<button class="table-sort">` and the sorted column reports `aria-sort`; headers get `scope="col"`. On small screens the sort buttons stay available as a wrapping bar above the cards (sorting was impossible on mobile before). Pagination is a `<nav aria-label="Pagination">` with `Page N` buttons and `aria-current="page"`; the "Showing …" line is a `role="status"` so result changes are announced; the search field is `type="search"` with a name. **Breaking (visual/markup):** plain `th` cells no longer get a pointer cursor and hover background; `th.sort-asc::after` moved to `th.sort-asc .table-sort::after`; the pagination container is a `nav`.
- **`FileUploader`** — the drop zone gets `role="button"` and `tabindex="0"` (unless it already is a `<button>` or has a role) and opens the file dialog with Enter/Space; it has a focus ring. Each file's progress bar is a `role="progressbar"` named "Upload <file>" with `aria-valuenow`, remove buttons are named "Remove <file>", and completed or failed uploads are announced.
- **`Select`** — the trigger is now a select-only combobox (`role="combobox"`, Tab stop, `aria-expanded`, `aria-controls`, named by the group's `<label>`); the list is a `role="listbox"` (`aria-multiselectable` for multi) of `role="option"` items with `aria-selected`, and disabled `<option>`s are kept disabled. Full keyboard support (arrows, Home/End, PageUp/PageDown, type-ahead, Enter/Space, Escape, Tab). New options `optionsLabel` (was the hard-coded "Select options") and `closeLabel`. Multi-selects now fire `change` on the native select, and preselected options (`selected` attribute) are shown. `Select.init()`'s cleanup function also closes the list. New demo on the Inputs page.
- **`Dropdown`** — now follows the WAI-ARIA menu button pattern with real focus: the trigger has `aria-haspopup="menu"`/`aria-controls`, the menu is named by the trigger, `li`s get `role="none"` (fixing the menu structure), and items are focusable (`tabindex=-1`). Enter/Space/↓ on the trigger open the menu and focus the first item (↑ the last); ↑/↓, Home/End, type-ahead, →/← for submenus, Escape (topmost overlay first) and Tab close. Choosing an item returns focus to the trigger. **Breaking:** `aria-activedescendant` on the trigger and the `.is-focused` class are gone; style keyboard focus with `.dropdown-item:focus-visible`.
- **`VirtualDropdown`** — the trigger is a `role="combobox"` and the only Tab stop (options were each a Tab stop). The active option is tracked with `aria-activedescendant` on the trigger, or on the search field (now an editable combobox) while that has focus, and it is scrolled into the virtual window. Keys: ↓/↑, PageDown/PageUp, Home/End and type-ahead on the trigger, Enter (Space on the trigger) selects, Escape/Alt+↑ close and return focus, Tab closes. `role="listbox"` moved from the menu (which also held the search field) to the option container; options get `id`, `aria-setsize` and `aria-posinset`. New options `label` (accessible name) and `searchPlaceholder` (was the hard-coded "Search..."). Option clicks are delegated (no per-render listeners).
- **`ContextMenu`** — follows the WAI-ARIA menu pattern: `role="menu"`/`menuitem`/`separator`, named by the new `label` option (default "Context menu"); submenu items have `aria-haspopup`/`aria-expanded` and are named by their label only. Items get real focus (↑/↓, Home/End, type-ahead, →/← for submenus, Enter/Space), Escape closes through the shared dismiss stack and returns focus. Targets that are not focusable get `tabindex="0"` (removed by `destroy()`) plus `aria-keyshortcuts`, and open the menu with Shift+F10 or the ContextMenu key. Actions now run after the menu has closed. **Breaking:** the `.is-focused` class is gone; style `.context-menu-item:focus` / `:focus-visible`.
- **`Carousel`** — WAI-ARIA carousel pattern: the root is a `role="region"` with `aria-roledescription="carousel"` named by the new `label` option; slides are labelled groups ("Slide 2 of 4", configurable via `slideLabel`), off-screen slides are `inert`, and the track is a `div` (it was a `ul` holding non-`li` children). **Autoplay can be paused (WCAG 2.2.2):** a play/pause button (`pauseLabel`/`playLabel`) comes first in the Tab order, hover/focus no longer restart a slideshow the user stopped, and with `prefers-reduced-motion` autoplay starts paused. A paused carousel announces slide changes (`aria-live`). Indicators have `aria-current` and a real 24px target (32px on small screens). New `prevLabel`/`nextLabel` (default text changed from "Previous Slide"/"Next Slide" to sentence case). Arrow keys only act on the carousel and its buttons, not inside slide content. **Breaking (CSS):** `.carousel-indicator` draws its bar with `::after`; the old `::before` hit-area hack is gone.
- **`ColorPicker`** — the saturation/brightness field is a focusable `role="slider"` with `aria-valuetext` (←/→ saturation, ↑/↓ brightness, Shift or PageUp/PageDown in steps of 10, Home/End) and a focus ring; the hue slider reports degrees. The HEX/R/G/B labels are now linked to their inputs, which are named "Hex colour", "Red", "Green", "Blue". New `labels` option to localise all names (new `ColorPickerLabels` type).
- **`GroupPicker`** — keyboard-operable: a group with subgroups has a disclosure `<button>` (chevron, label, count) with `aria-expanded`/`aria-controls` next to its select-all button (described by the group label); leaf groups and subgroups are `<button aria-pressed>` (subgroups covered by a selected parent are disabled); collapsed subgroups are `inert`; the search field is named; focus returns to the same control after the list re-renders. New `removeLabel` option (the German "… entfernen" was hard-coded). **Breaking (markup):** leaf `.group-picker__group-header` and `.group-picker__subgroup` are now `<button>`s, and group headers with subgroups wrap chevron/label/count in `.group-picker__group-toggle`.
- **`MasonryGallery`** — with `enableLightbox` the cards are keyboard buttons (`tabindex="0"`, `role="button"`, `aria-haspopup="dialog"`, Enter/Space) and focus returns to the card when the Lightbox closes; card listeners are removed by `destroy()`.
- **`DatePicker` — time picker keyboard** — the hour and minute fields are focusable `role="spinbutton"`s (↑/↓, PageUp/PageDown by 6 h / 10 min, Home/End, wrapping), so the time can be set without the pointer-only dial, which is now `aria-hidden`. Focus stays on the field while the clock re-renders. New `locales.hours` / `locales.minutes`.
- **`Editor`** — the editing area gets `role="textbox"`, `aria-multiline` and a name (new `label` option, default "Text editor") unless the markup provides them; `.editor-toolbar` becomes a `role="toolbar"` (new `toolbarLabel`, default "Formatting") with one Tab stop and arrow-key navigation; bold/italic/underline/strikethrough buttons report `aria-pressed`. **Docs/markup:** buttons with visible text must keep it in their name (`aria-label="H1, Heading 1"`). **Behaviour change:** toolbar buttons are no longer separate Tab stops.
- **`Chart`** — legend toggles are named by their visible text (series name, plus the percentage for pie/donut) instead of "Toggle …"; `aria-pressed` already reports whether the series is shown. Swatches are hidden from assistive technology, and focus stays on the legend item after the chart re-renders.
- **`Calendar`** — month-view day cells are named by their content (full date, then events) instead of an `aria-label` that hid the events; multi-day span bars moved into their own `role="row"`/`gridcell` (both `display: contents`) since a row may only hold cells; event pills are at least 24px tall; the week view is a named `role="group"` instead of a `grid` without rows, and its events are named by their visible text plus the end time. **Breaking (markup):** `.cal__week-row` now contains `.cal__week-days` (the day cells) and `.cal__span-row > .cal__span-cell` (the bars); `.cal__week-row > .cal__span-bar` selectors need to become `.cal__week-row .cal__span-bar`.

Design-system consistency (UX plan, phase 4):

**Migration:** no API changes. Custom CSS may need a look in four places: neutral controls now use translucent fills (`--fill-neutral`) instead of `--secondary-background`; component state classes are now `is-*` (the old names are still set and still styled, see below); on touch screens controls are taller (44px); and bare checkboxes and radios are no longer styled as text fields.

- **New tokens** — surfaces `--surface-1/2/3` (page, card, inset), `--fill-neutral` / `--fill-neutral-strong`, `--scrim` for overlay backdrops, and `--on-dark` / `--shade` for controls over images and on always-dark surfaces. A type scale (`$font-size-2xs` … `$font-size-5xl`, also as `--font-size-*`), motion steps (`$duration-instant` … `$duration-slower`, `$ease-standard`, `-spring`, `-out-soft`, `-in-out`, `-sheet`, also as `--duration-*` / `--ease-*`) and `$touch-target` (44px). All are `!default` and listed on the Customizing page.
- **Breaking (visual): neutral fills** — the default `.badge`, chip, `.alert-default`, progress track, input addon, and read-only and disabled fields use the translucent `--fill-neutral` instead of `--secondary-background`, so they stay visible on cards. Light-mode `--secondary-text` is a little darker (`#62636C` → `#5B5C65`) so it keeps 4.5:1 on those fills.
- **Unified values** — every component font size is a step of the type scale (about 25 one-off sizes such as `0.72rem` and `0.78rem` moved to the nearest step), every UI transition uses a duration and easing token, and every overlay backdrop uses `--scrim` (before: five different opacities). Changes are at most a pixel or a few milliseconds.
- **Hard-coded colours** — the `CodeViewer` syntax theme is exposed as `--code-*` custom properties on `.code-display`, and its token classes (`.keyword`, `.tag`, `.number`, …) are scoped to `.code-display`, so they no longer style elements with those class names elsewhere on the page. Lightbox, Carousel and PushMenu use `--on-dark` / `--shade`; check marks and the info modal header use `--on-accent`; chart dots use the page background.
- **Touch targets** — on touch screens (`pointer: coarse`) buttons (all sizes), text fields (including `.input-sm`), the custom select, tabs, menu items, table paging and sort buttons, calendar header buttons, editor toolbar buttons and carousel arrows are at least 44px. Small icon buttons (close, alert close, chip remove, code copy, theme and sidebar toggles, chart legend items, GroupPicker buttons) keep their look and get an invisible 44px hit area. The range slider thumb is 24px on touch screens, and the two-handle slider is at least 24px tall everywhere (it was 17.6px, an axe `target-size` failure). New mixins `coarse-pointer` and `touch-hit-area` are available for your own controls.
- **State classes** — components now set `is-open`, `is-visible`, `is-active`, `is-selected`, `is-expanded`, `is-current` and `is-completed` (Dropdown, Select, VirtualDropdown, DatePicker, Tooltip, Toast, Tabs, Stepper, Editor, Tree, FlyoutMenu, Carousel indicators, Table paging). **Deprecated:** the old bare classes (`open`, `visible`, `active`, `selected`, `expanded`, `current`, `completed`, the Toast's `show` and the Carousel's `current-slide`) are still set and still styled, so existing CSS, scripts and markup keep working. They will be removed in the next major version; use `is-*` in new code. New helpers `setState(el, state, on)` and `hasState(el, state)` in `utils.js`.
- **`Chart`** — the chart no longer redraws itself right after it is created (the first ResizeObserver callback triggered a redraw), only when its width changes. Keyboard focus on a legend item survives every redraw.
- **New: `.form-check`** — one markup pattern for checkbox, radio and switch: `<label class="form-check"><input type="checkbox"> Text</label>` (radio: `type="radio"`, switch: `role="switch"`), plus `.form-check-group` for a row. The input is the visible control (real focus ring, `indeterminate` support) and the label is the target. **Deprecated:** `.styled-checkbox`, `.radio-button-container` and `.switch` keep working until the next major version; see *Checkbox, Radio and Switch* for the migration.
- **Breaking (visual): plain checkboxes and radios** — the global field rule (full width, border, padding, focus shadow) no longer applies to `input[type=checkbox]` and `input[type=radio]`; outside `.form-check` and the legacy patterns they keep the browser's native look instead of a stretched text-field box.
- **Docs** — the Customizing page documents the new tokens, the touch-target mixins and the state classes. The Timeline example in this README matched no styles (it had an unused `active` class and wrong class names) and has been corrected. The dismissible-alert demo uses the documented `.alert-dismissible` / `.alert-close` markup with an accessible name.

Docs, localisation and quality checks (UX plan, phase 5):

**Migration:** the JavaScript APIs only gained options. Check custom CSS in three places: links inside any `<nav>` are no longer styled by the push menu (see below); `.push-menu-item` submenu triggers are now `<button>`s instead of `<span>`s; and `.table-striped` uses a translucent stripe.

- **Breaking (visual): push-menu styles no longer leak** — `push-menu.scss` styled every `nav a` on the page (uppercase, padding, full width, dividers), not only the push menu's. Those rules are now scoped to `nav.push-menu`. Navigation elsewhere, such as breadcrumbs and your own navs, shows its own styles. The list reset (`nav ul`, `nav li`: no bullets, indent or spacing) stays global, now as an intentional rule in `typography.scss`.
- **`PushMenu`** — keyboard-operable: the `.navigation` toggle is visually hidden instead of `display: none`, so it can be focused (focus ring on its icon label) and gets the name "Menu" (new `menuLabel` option) when the markup has none. Submenu triggers are `<button>`s; opening one moves focus to the back button (new `backLabel`), going back returns focus to the trigger. **Breaking (behaviour):** the closed menu and the panels that are not shown are `inert`, so their links are no longer reachable with Tab. Escape closes the menu and returns focus to the toggle. `open()` and `close()` keep the toggle's checked state in sync.
- **`FocusTrap`** (Modal, BottomSheet, Lightbox, Popover, SidebarNav, FlyoutMenu) — moves focus itself on every Tab instead of only at the edges. Safari skips buttons with Tab by default and could leave the dialog for the browser toolbar. A radio group is one Tab stop.
- **`Toast`** — the auto-hide timer pauses while the pointer is over the toast or focus is inside it (WCAG 2.2.1).
- **`Stepper`** — with `clickable: true`, steps get `role="button"`, a Tab stop, a focus ring and Enter/Space (they were mouse-only).
- **`TimeSpanPicker`** — the end field gets `aria-invalid` when the range is invalid; new `invalidRangeMessage` option.
- **`Scroll.to()`** — jumps instead of scrolling smoothly when the OS asks for reduced motion.
- **`.form-check` radios** — WebKit drops `:focus-visible` after arrow keys, so a focused radio also shows its ring when the pointer is not over it.
- **Translatable texts** — new `labels` options on `Table`, `FileUploader`, `Lightbox` (also `Lightbox.bind(selector, iconBasePath, labels)` and `MasonryGallery`'s `lightboxLabels`) and `CodeViewer` (new 4th argument `{ labels }`); new `closeLabel` on `FlyoutMenu` and `SidebarNav`; `label` and `totalLabel` on `Chart`; `clearConfirm` on `Editor`; `backLabel`/`menuLabel` on `PushMenu`. Every built-in text can now be replaced; the README *Localisation* section lists them per component. The CodeViewer copy button now says "Copied!" (was "copied!") and announces it. `CodeViewer` also accepts `scss` (highlighted as CSS), `shell` and `text`.
- **`.table-striped`** — stripes use `--fill-neutral`, so they show on cards and in dark mode.
- **Docs** — every component page has an *Accessibility* section (keys, roles, what to add in your own markup). The sidebar uses sentence case. The start page and the Customizing page use CodeViewer for their code. Demos were fixed to use correct semantics: progress bars have `role="progressbar"` and values, the skeleton has `aria-busy`, the chat has `role="log"` and sender names, and the clickable chips and the button group are `<button>`s with `aria-pressed`. The README examples for Progress and Chat Bubbles used class names that do not exist and have been corrected.
- **Quality checks** — `make check` runs lint, typecheck, the unit tests in three time zones and the e2e suite. A new `reflow-320` e2e project audits every page at 320px (400% zoom). `make e2e-webkit` runs the suite in WebKit (desktop Safari and iPhone). `e2e/README.md` describes the release routine.

### 1.7.0 → 1.8.0

Backward-compatible. No code changes are needed; pickers without the new options look and behave as before for mouse users. The markup of the popup gained ARIA roles and focusable buttons (see below), so check custom CSS that targets `.datepicker-month` / `.datepicker-year` as `div`s.

- **`DatePicker` — day markers** — new option `dayMarker(date)` returns `{ className?, label?, disabled? }` per day cell. Marked cells get `datepicker-day--marked` plus your classes; built-in variants are `datepicker-day--accent`, `datepicker-day--muted` and `datepicker-day--striped`. `label` is the cell's tooltip and is appended to the day's accessible name. `disabled` makes the day unselectable like a day outside `min`/`max`; in range mode a range cannot span a disabled day. New types `DatePickerDayMarker` and `DatePickerLegendItem`.
- **`DatePicker` — `legend`** — optional `legend: [{ className, label }]` renders a small legend under the day grid.
- **`DatePicker` — `refresh()` and `setDayMarker(fn)`** — re-render an open calendar after marker data has loaded, without destroying the picker. Focus and the shown month are kept.
- **`DatePicker` — keyboard support (WAI-ARIA date picker dialog)** — the popup is a `role="dialog"` with `aria-modal="true"`. The day grid is a `role="grid"` with rows and gridcells, and each day is a `<button class="datepicker-day-button">` inside its `.datepicker-day` cell, with a roving tabindex. Arrow keys, Home/End, PageUp/PageDown (Shift for years), Enter/Space and Escape work as in the APG pattern; Tab stays inside the popup. `↓` on the input opens the calendar with focus in the grid; on a read-only input `Enter` and `Space` do as well. Opening by mouse leaves focus on the input. Closing returns focus to the input when it was inside the popup.
- **`DatePicker` — accessible names** — each day is named `24 December 2026` (plus the marker label); the old cells had no name. The month and year buttons are named e.g. `December, Choose month`. A polite live region announces the shown month. New optional `locales`: `dialog`, `chooseMonth`, `chooseYear`, `dayLabel(date)`.
- **`DatePicker` — inside modals** — when the input sits in a `<dialog>`, an `[aria-modal="true"]` element or a basix `Modal`, the popup is mounted inside it, so the dialog's inertness or focus trap no longer locks it out, and its position accounts for a transformed container. Escape is handled in the capture phase and only closes the calendar.
- **`DatePicker` — markup** — month and year items are now `<button>`s (same classes; disabled ones also get `disabled`). All popup buttons have `type="button"`. On mobile, closing restores the previous `body` overflow instead of clearing it, so a surrounding modal stays scroll-locked.

### 1.6.0 → 1.7.0

Backward-compatible. No code changes are needed. Pickers without `min`/`max` only behave differently once a date is selected (see **reopening**). Non-English pickers should set the new `locales` labels.

- **`DatePicker` — `initialDate`** — new optional option for the month the calendar opens in.
- **`DatePicker` — start month respects `min`/`max`** — the start month is the selected date's month, then `initialDate`, then today. A result before `min` opens the month of `min`, one after `max` opens the month of `max`. Before, a picker whose range lay entirely outside the current month opened on a grid of disabled days.
- **`DatePicker` — reopening** — once a date is selected, the calendar opens on that date's month (`rangeStart` in range mode) instead of the month last navigated to. Without a selection, the last navigated month stays as before.
- **`DatePicker` — more `locales`** — `DatePickerLocales` gained the optional `set`, `previous` and `next` fields. `set` is the time picker's confirm button, which was hard-coded to `Set`. `previous` and `next` are the accessible names of the navigation buttons.
- **`DatePicker` — accessible navigation** — the `<` and `>` buttons now have an `aria-label`, which defaults to `Previous` and `Next`. These defaults are English, so pickers in another language should set `previous` and `next`.

### 1.5.6 → 1.6.0

Security fixes plus new, backward-compatible Calendar options. Several options that used to be inserted as raw HTML are now text or sanitized (listed under **Behavior changes**; `FlyoutMenu.title` is the one most likely to need a change in your code). Upgrade if any of these components display user-supplied data.

#### Security fixes

- **`VirtualDropdown`**, **`FileUploader`**, **`MasonryGallery`** — values placed into HTML attributes (`data-value`, `title`, `src`, `alt`) went through `escapeHtml`, which does not escape quotes, so a value like `x" onmouseover="…` injected an attribute. They now use `escapeAttr`.
- **`CodeViewer`** — in `css` mode, strings and comments were re-inserted unescaped, so `a{content:"<img src=x onerror=…>"}` executed script. The `language` label is escaped too.
- **`FlyoutMenu`** — a submenu's label was read via `textContent` and written back as HTML, which turned entity-encoded text (`&lt;img …&gt;`) into live markup. It is now inserted as a text node.
- **`sanitizeHtml`** — could be bypassed with whitespace or control characters inside a scheme (`java&#9;script:`), and let `data:`/`vbscript:` URLs through. URL attributes (`href`, `src`, `action`, `formaction`, `xlink:href`, `poster`, `background`, `cite`, `data`, `ping`) are now checked against an allowlist (see below). This affects everything that calls it: `Modal`, `BottomSheet`, `Popover`, `FlyoutMenu` (footer), `Editor` and `Tooltip`.
- **`GroupPicker`** — group ids are no longer interpolated into a CSS selector (a quote in an id threw or matched the wrong group).
- **`iconBasePath`** is now attribute-escaped in every component that builds an icon `<use>` element.

#### Behavior changes

- **`sanitizeHtml`**
  - URL attributes keep only `http:`, `https:`, `mailto:`, `tel:`, relative URLs and `#fragments`. Anything else (`data:`, `vbscript:`, `file:`, `javascript:` incl. obfuscated forms) is removed. `data:image/png|gif|jpeg|webp|avif` is still allowed on `<img src>`; `data:image/svg+xml` is not.
  - Additionally removed: `<base>`, `<meta>`, `<link>`, `<frame>`, `<frameset>`, `<applet>`, SVG `<animate>`/`<set>`, and the `srcdoc` and `srcset` attributes. If you relied on `srcset`, set it from your own code instead.
  - `<form>`, `class`, `style`, `id` and `data-*` are kept.
  - Remote content (`<img src="https://…">`, CSS `url(//…)`) is **not** blocked, so sanitized HTML can still be used for tracking.
- **New `isSafeUrl(url, allowDataImage?)`** export in `utils.ts`, the same check the sanitizer uses.
- **`Editor`** — `createLink` silently ignores URLs that fail `isSafeUrl` (e.g. `javascript:`).
- **`Tooltip`** with `isHtml: true` (and `data-tooltip-id` content) is now passed through `sanitizeHtml`. Inline handlers and unsafe URLs inside tooltip HTML are dropped.
- **`FlyoutMenu`** — `title` is now plain text, not HTML. Pass text instead of markup. `footerText` is still HTML (so `&copy;` keeps working) but is sanitized.
- **`GroupPicker`** — `emptyLabel` is now plain text.
- **`TimeSpanPicker`** — `fromString` and `toLabel` are now plain text.
- **`Calendar`** — an event whose `end` lies before its `start` used to disappear in week and agenda view and rendered a zero-width bar in month view. It is now treated as a zero-length event at `start` (the event object itself is not modified). The agenda label of a timed event spanning several days now includes the clock times (`3/10/2026 10:00 PM – 3/11/2026 2:00 AM` instead of dates only); all-day events keep the date-only label.
- **`CodeViewer`** (css) — `<`, `&` and quotes inside strings/comments now render as text, as they already did in `js` and `html` mode.

#### Other changes

- **`Calendar` — visible range** — `onChange` now receives a third argument `range: { from, to }` (the days the view covers; `from` is 00:00:00.000, `to` is 23:59:59.999), and `getVisibleRange()` returns the same for the current view. Existing two-argument handlers keep working. New exported types `CalendarRange` and `CalendarFormat`.
- **`Calendar` — formatting** — new `dateLocale` (BCP 47 tag) and `hour12` options for dates and times. Defaults are unchanged (browser locale). `CalendarLogic.formatTime(date, format?)` takes an optional second argument.
- **`Calendar` — localised accessible names** — `CalendarLocale` gained the optional `previous`, `next`, `viewSwitch` and `calendar` fields for the button and region `aria-label`s that were hard-coded German. Defaults are the previous texts.
- **`Calendar` — keyboard and roles** — in month view the grid is a single tab stop. Arrow keys move between days, `Home`/`End` jump to the week's first/last day, `PageUp`/`PageDown` change the month, `Enter`/`Space` trigger `onDayClick`. Moving past the edge switches the month and fires `onChange`. The grid now has `row`/`columnheader`/`gridcell` roles, today carries `aria-current="date"`, and focused days get a focus ring. Because day cells are now focusable, `Tab` stops once on the grid instead of passing straight to the events; events remain separate tab stops. Multi-day bars are still direct children of the week `row`, which strict ARIA validators may flag.
- **`Calendar` — daylight saving** — timed events are positioned by wall-clock time, so on a 23- or 25-hour day they line up with the hour rows (before, they were off by an hour after the switch).
- **`sanitizeHtml(html, { strict: true })`** — optional stricter mode that keeps only text-level tags (`p`, `a`, `strong`, `ul`, `table`, `img`, …) and a few attributes (`class`, `title`, `lang`, `dir`, `href`, `src`, `alt`, …), unwraps everything else, and adds `rel="noopener noreferrer"` to `target="_blank"` links. The default behavior is unchanged. New exported type `SanitizeOptions`.
- **Tests** — `make test` now runs in three time zones (UTC, Europe/Vienna, America/New_York) and includes cross-component XSS tests; new "Security notes" section above.
- **`PushMenu`** — the toggle's pressed-state feedback is derived from `--primary-text`, so it is visible in dark mode too.
- **Reduced motion** — `reset.scss` now honours `prefers-reduced-motion: reduce` globally: all transitions and animations jump straight to their end state (`transitionend`/`animationend` still fire), and smooth scrolling is turned off. Loading indicators (`.spinner`, `.is-loading`, indeterminate `.progress-bar.animated`) keep animating. Previously only 8 stylesheets handled this individually. If you need an animation to run regardless, exempt it with a more specific `!important` rule inside your own `@media (prefers-reduced-motion: reduce)` block.
- **z-index tokens** — new `$z-sidebar-backdrop`, `$z-sidebar`, `$z-dropdown`, `$z-flyout-overlay`, `$z-flyout`, `$z-push-menu`, `$z-popover`, `$z-overlay`, `$z-modal`, `$z-toast`, `$z-menu` and `$z-tooltip` in `parameters.scss` (all `!default`, so configurable via `@use … with (…)`). The defaults equal the previous hard-coded numbers, so the compiled CSS is unchanged; component-internal values (1–11) stay as plain numbers.
- **`Accordion`** — the content now has a small top padding (`$spacing * 0.25`) so it no longer sits tight under the header.

### 1.5.5 → 1.5.6

No breaking changes.

- **Security: `Calendar` XSS fix** — event `title`, `id` and `className`, the locale strings and `iconBasePath` were inserted into `innerHTML` and attributes unescaped, so an event title like `<img src=x onerror=…>` executed script. All of them are now escaped in the month, week and agenda views. If you worked around this by escaping titles before `setEvents`, remove that workaround — titles would now be escaped twice. Upgrade if you show user-supplied event data.
- **`escapeAttr`** — new export in `utils.ts` for values inside quoted HTML attributes. `escapeHtml` does not escape quotes and is not sufficient there.
- **`CalendarEvent`** — new optional `badge` (short status text, e.g. "3 spots left") and `badgeClassName` (`badge-success`/`-warning`/`-error`) fields. The text is escaped and also added to the event's `aria-label`. `end` stays required.
- **Accent tokens** — `--accent-color-lighten` and `--accent-color-tint` are now derived from `--accent-color` via `color-mix`, in light and dark mode, so overriding `--accent-color` alone re-colors them. Default colors differ by at most 3/255 per channel (`lighten`) or not at all (`tint`). Override `--accent-color` on `:root` and `[data-theme="dark"]` — the derived tokens resolve on `:root`, so an override on a child element does not update them. `--accent-color-text` is unchanged: it is the light text on `--primary-dark` surfaces (chart tooltip, flyout menu), not a contrast color for the accent.
- **Tests** — new `make test` (`node:test` + `jsdom`), run in CI.

### 1.5.4 → 1.5.5

No breaking changes.

#### Other changes

- **`Grid`** — new CSS Grid-based layout system, `.grid`/`.cell`, alongside the existing flexbox `.row`/`.column`. Auto-responsive by default (reflows without a breakpoint), or use `.cols-1`–`.cols-12` for a fixed number of tracks with `.span-2`–`.span-12`/`.span-full` on cells. See [CSS Grid Layout](#css-grid-layout) below.
- **Tokens** — new `--spacing`, `--border-radius`, and `--radius-xs`/`-sm`/`-md`/`-lg`/`-panel`/`-xl`/`-full` custom properties on `:root`, mirroring the SCSS `$spacing`/`$border-radius`/`$radius-*` scale. Previously `docs/foundation/colors.html` referenced several `--radius-*` tokens that didn't actually exist; they're now real.
- All SCSS variables in `parameters.scss` now carry `!default`, so they can be configured from a consuming stylesheet via `@use "@dodlhuat/basix/css/style" with (...)` without forking the file — this didn't compile before.
- New **Customizing** docs page (`docs/foundation/customizing.html`) — full reference for every semantic and component-scoped token, which selector each one must be overridden on, and the dark-mode override pitfall. See [Customizing](docs/foundation/customizing.html) below.
- Fixed several docs pages that referenced custom properties that don't exist (typos like `--secondary-bg` for `--secondary-background`, `--surface`/`--border` for `--secondary-background`/`--divider`, `--accent-tint` for `--accent-color-tint`, `--border-color` for `--divider`, `--primary-background` for `--background`) — those elements were silently rendering without their intended background/border.

### 1.5.3 → 1.5.4

No breaking changes.

- **`DatePicker`** — new `min`/`max` options to restrict the selectable date range. Either, both, or neither can be set. Individual days outside the range are disabled (greyed out, unclickable); months/years fully outside the range are disabled in the month/year picker views, and the prev/next navigation buttons disable themselves once navigating would land entirely outside the range.

### 1.5.2 → 1.5.3

`Chart` gained keyboard/screen-reader support and several new capabilities, following on from the 1.5.2 accessibility pass. No breaking changes.

- **Keyboard & screen reader access** — every point, bar, and slice is now reachable with `Tab` and activatable with `Enter`/`Space` (fires `onPointClick`), with a visible focus indicator and an `aria-label` describing the value. The chart `<svg>` gets an accessible name via `<title>` (built from `title` or the series/segment names).
- **Pointer events replace mouse events** — hover/tooltip handling now uses `pointerenter`/`pointermove`/`pointerleave` instead of the mouse-only equivalents, for better pen/touch behaviour.
- **Negative values fixed** — `column` and `bar` bars used to clip negative values to `0`. They now hang from a zero baseline, and `yMin`/`yMax` auto-detect the correct range when the data goes negative (only affects charts with negative values and no explicit `yMin`).
- **Clickable legend** — legend entries are real `<button>`s that toggle their series (or pie slice) on/off, with a dimmed/struck-through state. Toggling all series off shows the empty state.
- **`stacked`** — new option for `column`/`bar` to stack series instead of grouping them side-by-side.
- **`innerRadius`** — new option for `pie` to render a donut, with a center label showing the total (or the hovered/focused slice).
- **`showDataLabels`** — new option to print the value directly on each point/bar/slice.
- **Empty state** — a chart with no data (or every series hidden via the legend) now shows an icon + message instead of a blank box. Configurable via the new `iconBasePath` and `emptyMessage` options.

`SidebarNav` now scrolls the active nav item into view on init, via a new `activeSelector` option (default `'.is-active'`) — useful for a long nav list where the current page's link would otherwise be scrolled out of sight below the fold.

### 1.5.1 → 1.5.2

An accessibility and contrast pass across the whole framework, driven by an audit that measured actual WCAG contrast ratios rather than eyeballing them. Mostly bug fixes; a few components gained real functionality they were missing.

#### Breaking changes

**Global `box-sizing: border-box`**

`reset.scss` now sets `box-sizing: border-box` on `*, *::before, *::after`. Most components already declared this themselves, so the practical effect is limited — but if your own custom CSS sizes an element with both padding/border and an explicit width while relying on the browser default (`content-box`), it will now render slightly smaller. `.styled-checkbox`'s checkmark position was tuned for the old sizing and has been corrected; check any custom pixel-tuned absolute positioning of your own the same way.

#### Other changes

- **Contrast fixes** — several color tokens were validated as fills (which only need 3:1) but were also being used directly as text (which needs 4.5:1), and failed once actually measured — worst case 2.12:1. Fixed across `DatePicker`, `Table` pagination, `Tree`, `Tooltip`, form validation hints, `Badge`/`Chip`/`Alert` variants, `ChatBubbles` (message text, timestamps, avatar initials), and body-link hover/focus color in both themes.
- **New tokens** in `properties.scss`: `--on-accent` (text/icons on an `--accent-color` fill), `--link-color` (body link color — `--accent-color` itself falls just under 4.5:1 as text in dark theme), `--warning-text`/`--success-text`/`--error-text` (text-safe variants of the status colors, which are calibrated as fills).
- **Removed** the unused `--accent-text` token (dead code, not referenced anywhere).
- **`Accordion`** — the toggle input is no longer `display: none`, which silently removed it from the tab order in every major browser. It's visually hidden instead, so the accordion is keyboard-operable again.
- **`Switch`** — gained a focus-visible ring; it previously had no focus state at all, unlike `Checkbox`/`RadioButton` right next to it.
- **`Dropdown`** — gained real keyboard navigation (arrow keys, Enter, Escape, submenu open/close) and basic ARIA (`role="menu"`/`"menuitem"`, `aria-expanded`, `aria-activedescendant`). Previously mouse/touch only.
- **`Popover`** — gained focus management for click-triggered popovers: focus moves into the panel on open, Tab is contained within it, and focus returns to the trigger on close. Hover-triggered popovers are unaffected (focus is never stolen from what you're doing on hover).
- **New breakpoint tokens** in `parameters.scss`: `$bp-sm` (480px), `$bp-md` (768px), `$bp-lg` (1024px), replacing eight ad hoc pixel values used inconsistently across components. A few components' mobile-layout cutover shifted slightly wider as part of consolidating onto these (never narrower, so nothing gets more cramped than before).
- **`FlyoutMenu`** — rebuilt on design tokens with proper dark-theme support; previously used a fixed dark palette regardless of `[data-theme]`. Also removed an unscoped global reset (`* { box-sizing; margin; padding }` and a `body` override) it was shipping, and some unused CSS (`.site-header`/`.main-content`/`.logo`) left over from an earlier mockup.
- **Touch targets** — carousel indicator dots and the timespan-picker drag handle now have an invisible hit area reaching the WCAG 2.2 minimum (24px, 44px on touch viewports); the visible dot/handle size is unchanged.
- **`ChatBubbles`** — the incoming bubble's background is now a subtle accent tint instead of plain `--secondary-background`, which is also the framework's standard card background (`.card`, `.docs-demo`) — the bubble was invisible against any card-like container it was placed in.
- **`VirtualDropdown`** — new `selectedLabel?: (count: number) => string` option, called whenever the selection changes in `multiSelect` mode. Replaces the hardcoded English "N items selected" trigger summary for non-English UIs; the component doesn't pluralise for you, so return whatever's grammatically correct for `count` yourself (a ternary for languages with two plural forms, or `Intl.PluralRules` for languages with more). See `docs/components/virtual-dropdown.html` for examples.

### 1.5.0 → 1.5.1

No breaking changes.

- **`Button`** — new `.is-success` state, meant to be toggled on after `.is-loading` once an async action resolves. Morphs the spinner into a checkmark; colored variants (`button-primary`/`-success`/`-warning`/`-error`, light and dark) are covered the same way `.is-loading` already was.
- **Icons** — new `.icon-toggle` class for clickable icons (favorite, bookmark, star): press feedback via scale, plus a short pop and accent tint when `.is-active` is toggled on.
- **`parameters.scss`** — new shared motion tokens: `$duration-fast`/`$duration-base`/`$duration-slow` and `$ease-standard`/`$ease-spring`/`$ease-out-soft`.
- **`mixins.scss`** — new `icon-rotate-transition` and `icon-pop` mixins; the existing select-dropdown chevron now uses `icon-rotate-transition` internally (no visual change).
- **`.card-hover`** — gained an `:active` press state (shadow settles, slight scale-back) as click feedback, in addition to the existing hover lift.
- **Accessibility** — the form validation shake/hint-fade (`.form-group.error`/`.success`) and `.card-hover`'s lift/press transform now respect `prefers-reduced-motion`; users who request reduced motion see the same end state without the animated transition.

### 1.4.3 → 1.5.0

#### Breaking changes

**Font icons removed — SVG sprite is now the only icon system**

The `.icon` base class, all `.icon-*` glyph classes, and the bundled `MaterialSymbolsOutlined.woff2` font have been removed from `icons.scss` and `fonts/`. Every component that rendered a font-icon glyph now renders an inline `<svg><use href="svg-icons/icons.svg#name"/></svg>` instead. If your own markup used the font classes directly, replace them:

```html
<!-- Before (1.4.3) -->
<span class="icon icon-close"></span>

<!-- After (1.5.0) -->
<svg class="icon-svg"><use href="svg-icons/icons.svg#close"/></svg>
```

A handful of glyph names used by the font don't exist under the same name in the sprite; use the sprite's equivalents:

| Font glyph | SVG sprite equivalent |
|---|---|
| `icon-navigate_before` / `icon-navigate_next` | `chevron_left` / `chevron_right` |
| `icon-expand_more` | `keyboard_arrow_down` |
| `icon-light` / `icon-dark` | `light_mode` / `dark_mode` |

#### Other changes

- **`BottomSheet`, `Lightbox`, `GroupPicker`, `Modal`, `Toast`, `SidebarNav`, `Carousel`, `Select`** — gained an `iconBasePath` option (default `'svg-icons/'`) controlling where each component looks for the SVG sprite, matching the existing `Calendar`/`Stepper` convention.
- **`PushMenu.init()`** now accepts an optional `{ iconBasePath }` argument (previously took no arguments).
- **`Lightbox.bind()`** now accepts an optional second `iconBasePath` argument, threaded through to every lightbox it opens.
- **New design tokens** in `parameters.scss`: a 3-step tint scale (`$tint-subtle`/`$tint-medium`/`$tint-strong`) for state-color backgrounds, and an expanded, properly-ordered radius scale (`$radius-xs/sm/md/lg/panel/xl`). Several components' corner radii and background tints shifted slightly to align to these scales — no component's visual language changed, just consolidated toward consistent steps.
- **New shared mixins** in `mixins.scss`: `float-panel` (floating dropdown/menu/popover shell), `hide-scrollbar`, `tinted-tag` (badge/chip tint), `muted-icon-color` (close-button hover).
- **Bug fix** — `DatePicker`'s day-of-week headers and clock labels referenced an undefined `--text-muted` custom property (silently falling back to inherited text color). Fixed to use the existing `--secondary-text` token.
- **CI** — added a GitHub Actions workflow (lint, typecheck, build, and a check that committed `js/`/`css` build output matches source) and `sass` is now a real `devDependency` instead of relying on a global install.

### 1.4.2 → 1.4.3

No breaking changes.

- **`DatePicker`** — the `timePicker: true` hour/minute picker is now an Android-style analog clock instead of up/down spinners. Tap or drag to pick the hour, then the minute, on a 24-hour dual-ring face (outer ring = even hours, inner ring = odd hours). `selectedHours`/`selectedMinutes` and all existing options are unchanged.
- **`DatePicker`** — clock interactions (hour/minute selection, AM/PM-less 24h switching) now only re-render the time picker instead of rebuilding the whole calendar, avoiding unnecessary DOM churn.
- **Internal** — the remaining per-component `AbortController` boilerplate (introduced in 1.4.1) has been consolidated into a small shared `ListenerGroup` utility (`src/listeners.ts`) used by every component's event lifecycle.
- **CSS bug fix** — several component hover states (`DatePicker`'s Set button and nav buttons, `CodeViewer`'s copy button, `FlyoutMenu`'s close button) were silently overridden by the global button reset due to a CSS specificity collision, so the intended hover color/background never rendered. Fixed by scoping each rule against the global reset.
- **CSS cleanup** — consolidated duplicated `box-shadow` glow/focus-ring declarations across `Calendar`, `Editor`, `Stepper`, `RangeSlider`, `TimePicker`, form fields, and `VirtualDropdown` into shared mixins (`field-shadow-rest`, `field-shadow-hover`, `field-shadow-focus`) in `mixins.scss`. No visual change.
- **Cleanup** — removed unused legacy files (`form-builder.js`, `guitar-chords.js`/`.css`, `lazy-loader.js`, `request.js`) and a stale, pre-integration copy of `calendar.css`, plus dead `.datepicker-select` CSS.
- **Type fixes** — resolved two pre-existing TypeScript errors in `Tabs` and `VirtualDropdown` (`keydown` listeners typed against `Element` instead of `HTMLElement`).

### 1.4.1 → 1.4.2

No breaking changes.

- **`RangeSlider`** — added a two-thumb start/end variant, `RangeSliderRange`. Wrap two `<input type="range">` elements in `.range-slider.range-slider--range` and initialise with `new RangeSliderRange(container)`. The thumbs cannot cross each other; read the current values with `values()`, which returns `[start, end]`.

### 1.4.0 → 1.4.1

No breaking changes. Internal code quality pass across all TypeScript source files:

- **All components** — event listeners migrated to `AbortController` pattern; arrow class fields replaced with regular methods. `destroy()` now consistently calls `abortController.abort()` instead of individual `removeEventListener` calls.
- **Various** — optional chaining (`?.`) for callbacks, template literals over string concatenation, `querySelector<T>` generics over `as` casts, redundant type annotations removed.

---

### 1.3.5 → 1.4.0

#### Breaking changes

**`TimeSpanPicker` — option `toString` renamed to `toLabel`**

The `toString` option shadowed `Object.prototype.toString` and is now renamed to `toLabel`. Update any call sites that pass this option:

```js
// Before (1.3.5)
new TimeSpanPicker('container', { toString: 'Bis' });

// After (1.4.0)
new TimeSpanPicker('container', { toLabel: 'Bis' });
```

#### Bug fixes

- **`MasonryGallery`** — the `reload` option was previously hard-coded to `2` and ignored. It now respects the value you pass. The default remains `2`, so existing usage without the option is unaffected.
- **`Tabs`** — `destroy()` no longer operates on detached DOM nodes. Event listeners are now cleaned up via `AbortController`.
- **`gallery`** — image-load errors no longer cause an unhandled promise rejection; they are logged to `console.error` instead.

---

### Benefits

* lightweight
* customizable
* no dependencies, completely vanilla javascript (or css only)

## Usage

Take a look at style.scss for a glimpse on a full import. reset, parameters, colors & defaults are mandatory, anything
else can be added as needed.

Include the stylesheet and import individual components as ES modules. There is no bundled entry point — only the components you use are loaded.

``` html
<link rel="stylesheet" href="css/style.css" type="text/css">
<script type="module">
    import { Chart }   from './js/chart.js';
    import { Modal }   from './js/modal.js';
    import { Stepper } from './js/stepper.js';
    // … add only what you need
</script>
```

When installed via npm, import from the package:

``` js
import { Chart }   from '@dodlhuat/basix/js/chart.js';
import { Modal }   from '@dodlhuat/basix/js/modal.js';
```

---

# Available Components

## Localisation

Every text a component shows or announces can be replaced. Components with several texts take a `labels` (or `locales`) object; missing entries keep their default.

| Component | Option | Default language |
|---|---|---|
| `Calendar` | `locale` (`CalendarLocale`: month and day names, buttons, accessible names) | German |
| `Carousel` | `label`, `pauseLabel`, `playLabel`, `prevLabel`, `nextLabel`, `slideLabel(i, n)` | English |
| `Chart` | `emptyMessage`, `label`, `totalLabel` | English |
| `CodeViewer` | 4th argument `{ labels: { copy, copied, code(language) } }` | English |
| `ColorPicker` | `labels` (`ColorPickerLabels`) | English |
| `ContextMenu` | `label` | English |
| `DatePicker` | `locales` (`DatePickerLocales`: month and day names, buttons, accessible names) | English |
| `Editor` | `label`, `toolbarLabel`, `clearConfirm` | English |
| `FileUploader` | `labels` (`FileUploaderLabels`) | English |
| `FlyoutMenu` | `title`, `closeLabel`, `footerText` | English |
| `GroupPicker` | `searchPlaceholder`, `selectAllLabel`, `deselectLabel`, `emptyLabel`, `selectionPlaceholder`, `removeLabel(label)` | German |
| `Lightbox` / `MasonryGallery` | `labels` / `lightboxLabels` (`LightboxLabels`); `Lightbox.bind(selector, iconBasePath, labels)` | English |
| `Modal`, `Toast`, `BottomSheet` | `closeLabel` (BottomSheet also `label`, `handleLabel`) | English |
| `PushMenu` | `PushMenu.init({ backLabel, menuLabel })` | English |
| `Select` | `optionsLabel`, `closeLabel` | English |
| `SidebarNav` | `closeLabel` | English |
| `Table` | `labels` (`TableLabels`) | English |
| `TimeSpanPicker` | `fromString`, `toLabel`, `invalidRangeMessage` | English |
| `TreeComponent` | `label` | English |
| `VirtualDropdown` | `placeholder`, `label`, `searchPlaceholder`, `selectedLabel(count)` | English |
| `Theme` | write the toggle's `aria-label` in your markup | English |

Calendar and GroupPicker default to German for historical reasons; pass the texts explicitly for other languages.

## Layout

### Grid System

The Grid component provides a flexbox-based layout system. Use `.row` with `.column` children. Columns can use `.grow-2` through `.grow-6` for proportional sizing. Responsive — stacks on mobile.

``` html
<div class="row">
    <div class="column">Column 1</div>
    <div class="column grow-2">Column 2 (2x)</div>
    <div class="column">Column 3</div>
</div>
```

### CSS Grid Layout

The Grid component also offers a CSS Grid-based layout, `.grid` with `.cell` children, as an alternative to `.row`/`.column`. By default it reflows automatically without a breakpoint; use `.cols-1` through `.cols-12` for a fixed number of tracks, and `.span-2` through `.span-12` (or `.span-full`) on a `.cell` for an explicit column layout. Responsive — stacks to a single column on mobile. Rule of thumb: use `.row`/`.column` when content should size the layout (toolbars, form rows), and `.grid`/`.cell` when the layout should size the content (card grids, anything that needs to align across multiple rows) — both are independent, neither is deprecated in favor of the other.

``` html
<div class="grid cols-12">
    <div class="cell span-8">Main</div>
    <div class="cell span-4">Aside</div>
</div>
```

### Typography

The typography system is built around the Outfit variable font, providing a modern, readable base for all text. Headings follow a clear scale with bold weight and tighter line spacing for strong visual hierarchy. Utility classes enable simple text alignment. Monospace fonts are reserved for code.

### Cards

The Card component is a CSS-only component that creates visually contained content sections with optional header and footer. Use `.card` on rows or columns to wrap them into a card.

``` html
<div class="row card">
    <div class="column">Card content</div>
</div>
```

### Icons

Basix ships the full Google Material Icon set (~6,400+ icons) as a single `svg-icons/icons.svg` sprite. Reference any icon by name with `<use>`, and style size/color with the `.icon-svg` class — it inherits `currentColor`, so the icon follows the surrounding text color automatically.

``` html
<svg class="icon-svg"><use href="svg-icons/icons.svg#home"/></svg>
```

Components that render icons from JS (`Modal`, `Toast`, `BottomSheet`, `Lightbox`, `Carousel`, `GroupPicker`, `SidebarNav`, `Calendar`, `Stepper`, `PushMenu`, `Select`, `ContextMenu`) accept an `iconBasePath` option (default `'svg-icons/'`) so you can point them at the sprite's location relative to your page:

``` js
new Modal({ content: '…', iconBasePath: '../svg-icons/' });
```

A couple of purely-decorative icons that need to render with zero markup (the `Breadcrumb` separator, the native `<select>` dropdown arrow) use `mask-image` against small standalone SVGs (`svg-icons/chevron_right.svg`, `svg-icons/keyboard_arrow_down.svg`) instead of the sprite, since sprite symbols are only instantiable via `<use>`.

---

## Theming & Customization

Basix has two independent customization surfaces: **CSS custom properties**, overridable at runtime with no build step, and **SCSS variables**, configured at compile time via `@use … with (…)`.

Custom properties come in two layers — semantic tokens on `:root` (`--accent-color`, `--divider`, `--error`, …, defined in `css/properties.scss`) and component-scoped tokens declared on the component's own class rather than `:root` (`--cal-accent` on `.cal`, `--chart-color-1` on `.chart`, `--menu-width` on `.flyout-menu`, …), which default to a semantic token but can diverge per component. Because component tokens are scoped to their component's class, `:root { --cal-accent: red }` has no effect — it must be `.cal { --cal-accent: red }`, since a directly-matched class selector always wins over an inherited `:root` value.

``` css
/* your-theme.css — loaded AFTER css/style.css */
:root {
    --accent-color: #6C47FF;
    --radius-md: 0.5rem;
}
```

Basix ships its palette in three blocks (`:root`, `[data-theme="dark"]`, and a `prefers-color-scheme` fallback) — an override placed only on `:root` reverts the moment dark mode activates, so re-theme all three when touching a colour token.

SCSS variables in `parameters.scss` (`$spacing`, `$border-radius`, `$bp-sm`/`$bp-md`/`$bp-lg`, `$duration-*`, …) all carry `!default` and can be configured without forking the file:

``` scss
@use "@dodlhuat/basix/css/style" with (
    $spacing: 1.25rem,
    $border-radius: 0.5rem
);
```

For the full token reference — every semantic and component token, its default, and which selector it must be overridden on — see the [Customizing](docs/foundation/customizing.html) docs page.

---

## Forms

The Form styles provide consistent styling for inputs, textareas, and native elements.

### Text Input

``` html
<label for="my-input">Text Input</label>
<input type="text" id="my-input" />
```

### Textarea

``` html
<label for="my-textarea">Text Area</label>
<textarea id="my-textarea"></textarea>
```

### Checkbox, Radio and Switch

One pattern for all three: the input goes inside its `<label class="form-check">`. The input itself is the visible control, so the focus ring, hover, checked, `indeterminate` and disabled states come from the real element, and the whole label is the click and touch target (at least 44px tall on touch screens). `.form-check-group` puts several side by side.

``` html
<!-- Checkbox (set el.indeterminate = true for the mixed state) -->
<label class="form-check"><input type="checkbox" name="remember" /> Remember me</label>

<!-- Radio: group them in a fieldset with a legend -->
<fieldset>
    <legend>Size</legend>
    <div class="form-check-group">
        <label class="form-check"><input type="radio" name="size" value="s" checked /> Small</label>
        <label class="form-check"><input type="radio" name="size" value="m" /> Medium</label>
    </div>
</fieldset>

<!-- Switch: a checkbox with role="switch", announced as on/off -->
<label class="form-check"><input type="checkbox" role="switch" /> Notifications</label>
```

**Deprecated markup** (still styled, to be removed in the next major version): `<input class="styled-checkbox" id> <label for>`, `<label class="radio-button-container">Text <input type="radio"> <span class="checkmark"></span></label>` and `<div class="switch"><input id> <label for></div>`. To migrate, put the input inside a `label.form-check`, drop the `id`/`for` pair, the `span.checkmark` and the `.switch` wrapper, and add `role="switch"` to switches.

### Range Slider

The Range Slider component creates a styled slider with a CSS custom property `--range-fill` that tracks the current value for fill styling. Use the JS class to initialise fill tracking automatically.

``` html
<div class="range-slider">
    <input type="range" min="1" max="100" value="50" />
</div>
```

``` js
// Initialise a single slider
new RangeSlider(document.querySelector('.range-slider input'));

// Or initialise all sliders on the page at once
RangeSlider.initAll();
```

**Range variant** — a two-thumb slider for selecting a start and end value. Wrap two range inputs in `.range-slider.range-slider--range` and initialise with `RangeSliderRange`. The thumbs cannot cross each other.

``` html
<div class="range-slider range-slider--range">
    <input type="range" min="0" max="100" value="25" aria-label="Minimum value" />
    <input type="range" min="0" max="100" value="75" aria-label="Maximum value" />
</div>
```

``` js
const slider = new RangeSliderRange(document.querySelector('.range-slider--range'));

// Read the current [start, end] values
const [start, end] = slider.values();

// Or initialise all range sliders on the page at once
RangeSliderRange.initAll();
```

---

## Navigation

### Push Menu

The PushMenu component creates a sidebar navigation that "pushes" the main content when opened. Built on a CSS checkbox toggle — no JS required to open/close. Nested `<ul>` items are automatically extracted into sliding sub-panels. It's a static class: call `PushMenu.init()` once after the required elements exist in the DOM.

``` html
<!-- Header: hamburger toggle -->
<div class="main-header">
    <div class="navigation-controls">
        <input type="checkbox" id="menu-navigation" class="navigation"/>
        <label for="menu-navigation"><svg class="icon-svg"><use href="svg-icons/icons.svg#menu"/></svg></label>
    </div>
</div>

<!-- Sidebar nav -->
<nav class="push-menu">
    <ul>
        <li><a href="#">Dashboard</a></li>
        <li>
            <a>Settings</a>
            <ul>
                <li><a href="#">Account</a></li>
                <li><a href="#">Privacy</a></li>
            </ul>
        </li>
        <li><a href="#">Logout</a></li>
    </ul>
</nav>
<div class="push-menu-backdrop"></div>

<!-- Main content area -->
<div class="content push-content"><!-- page content --></div>
```

``` js
import { PushMenu } from '@dodlhuat/basix/js/push-menu.js';

PushMenu.init();          // call once after DOM is ready

PushMenu.open();
PushMenu.close();
PushMenu.isOpen();        // boolean
PushMenu.refresh();       // re-query DOM elements after dynamic changes
PushMenu.destroy();       // remove listeners and reset state
```

| Option | Type | Default | Description |
|---|---|---|---|
| `iconBasePath` | string | `'svg-icons/'` | Base path to the SVG icon sprite, used by sub-panel back/chevron icons |
| `backLabel` | string | `'Back'` | Accessible name of the back button in a submenu |
| `menuLabel` | string | `'Menu'` | Accessible name of the toggle when its markup has none |

Keyboard: the toggle checkbox is focusable (Space opens and closes), submenu triggers are buttons, focus moves into a submenu and back out, Escape closes the menu. The closed menu and hidden panels are `inert`.

Required selectors: `.navigation` (the checkbox), `.push-menu` (the `<nav>`), `.push-content` (the pushed content wrapper), `.main-header` (the top bar that moves with the content), `.push-menu-backdrop` (closes the menu on click).

### Flyout Menu

The Flyout Menu component creates slide-in navigation menus with nested submenus. Supports left/right direction, header/footer and keyboard use: the panel is a modal dialog named by `title`, inert while closed, takes focus on open, keeps Tab inside, and Escape closes it and returns focus to the trigger. Submenu toggles report `aria-expanded`.

``` html
<button id="my-trigger">Open menu</button>
<div class="flyout-overlay" id="flyoutOverlay"></div>
<div class="flyout-menu" id="flyoutMenu">
    <ul>
        <li>Section
            <ul>
                <li><a href="#">Item A</a></li>
                <li><a href="#">Item B</a></li>
            </ul>
        </li>
        <li><a href="#">Standalone link</a></li>
    </ul>
</div>
```

``` js
const flyout = new FlyoutMenu({
    triggerSelector: '.trigger-flyout-menu', // opens the menu
    menuSelector:    '#flyoutMenu',
    overlaySelector: '#flyoutOverlay',
    closeSelector:   '.close-menu',          // elements inside that close on click
    direction:       'right',                // 'right' | 'left'
    title:           'Navigation',
    enableHeader:    true,
    footerText:      '&copy; 2026 Brand Inc.',
    enableFooter:    true,
});

flyout.open();
flyout.close();
flyout.setDirection('left');
flyout.destroy();
```

| Option | Type | Default | Description |
|---|---|---|---|
| `triggerSelector` | string | `'.menu-trigger'` | CSS selector for the element(s) that open the menu |
| `menuSelector` | string | `'#flyoutMenu'` | CSS selector for the flyout menu element |
| `overlaySelector` | string | `'#flyoutOverlay'` | CSS selector for the backdrop overlay |
| `closeSelector` | string | `'.close-menu'` | CSS selector for close button(s) inside the menu |
| `submenuToggleSelector` | string | `'.submenu-toggle'` | CSS selector for nested submenu toggle elements |
| `direction` | string | `'right'` | Slide-in direction, either `'right'` or `'left'` |
| `title` | string | `'Menu'` | Shown in the header if enabled |
| `enableHeader` | boolean | `true` | Shows the menu header |
| `footerText` | string | `'© 2025 Brand Inc.'` | Shown in the footer if enabled |
| `enableFooter` | boolean | `true` | Shows the menu footer |

### Sidebar Nav

The SidebarNav component wraps an always-visible sidebar on desktop that collapses into a slide-in drawer on mobile — a backdrop, swipe-to-open/close gestures, and auto-scroll to the active nav item on init. On mobile the closed drawer is inert; opening it moves focus to the active link and keeps Tab inside, and Escape closes it and returns focus to the toggle (which reports `aria-expanded`).

``` html
<div class="sidebar-layout">
    <aside class="sidebar-nav" id="my-sidebar"><!-- nav content --></aside>
    <div class="sidebar-backdrop"></div>
    <div class="sidebar-main">
        <button class="sidebar-toggle" aria-label="Open sidebar">☰</button>
        <!-- page content -->
    </div>
</div>
```

``` js
const nav = new SidebarNav('.sidebar-layout', {
    toggleSelector: '#my-toggle',
    breakpoint: 768,
});

nav.open();
nav.close();
nav.toggle();
nav.isOpen();   // boolean
nav.destroy();
```

| Option | Type | Default | Description |
|---|---|---|---|
| `toggleSelector` | string | `'.sidebar-toggle'` | CSS selector for the hamburger toggle button |
| `breakpoint` | number | `768` | Viewport width (px) above which the sidebar is permanently visible and the drawer auto-closes |
| `swipeThreshold` | number | `60` | Minimum horizontal swipe distance (px) to trigger open/close on touch |
| `swipeEdge` | number | `20` | Width (px) of the left-edge zone that triggers open on swipe-right |
| `iconBasePath` | string | `'svg-icons/'` | Base path to the SVG icon sprite, used by the injected close button |
| `activeSelector` | string | `'.is-active'` | Selector (searched within the sidebar) for the active nav item, scrolled into view on init if present |

### Popover

The Popover component attaches a floating content panel to any trigger element. Supports click and hover trigger modes, four placement directions, optional arrow, and stacks correctly when multiple popovers exist. Click popovers are named dialogs (by `.popover-header`, else the trigger's name) that take focus, keep Tab inside and return focus to the trigger on close; hover popovers also open on keyboard focus and stay open while the pointer is over them. Escape closes the topmost popover.

| Option | Type | Default | Description |
|---|---|---|---|
| `content` | string | — | HTML content rendered inside the popover |
| `placement` | string | `'top'` | Preferred placement: `'top'`, `'bottom'`, `'left'`, `'right'`, or `'auto'` |
| `align` | string | `'center'` | Alignment along the axis: `'start'`, `'center'`, `'end'` |
| `offset` | number | `8` | Distance in px between the trigger and the popover |
| `arrow` | boolean | `true` | Shows a directional arrow |
| `triggerMode` | string | `'click'` | `'click'` or `'hover'` |
| `closeOnOutsideClick` | boolean | `true` | Closes when clicking outside |
| `closeOnEscape` | boolean | `true` | Closes on Escape key |
| `className` | string | — | Extra CSS class on the popover element |
| `onOpen` | function | — | Callback fired when the popover opens |
| `onClose` | function | — | Callback fired when the popover closes |

``` js
const pop = new Popover('#my-trigger', {
    content: '<p>Popover content</p>',
    placement: 'bottom',
    triggerMode: 'click',
});

pop.open();
pop.close();
pop.toggle();
pop.destroy();
```

### Dropdown Menu

The Dropdown Menu allows to create multi-level dropdown menus with nested submenus. The menu fires custom events `CustomEvent<DropdownSelectDetail>` that can be listened to in order to react to user selections. It follows the WAI-ARIA menu button pattern: the trigger opens the menu with Enter, Space or ↓ (↑ for the last item) and focus moves into it; ↑/↓, Home/End and type-ahead move between items, → / ← open and close submenus, Escape closes and returns focus to the trigger, and Tab closes the menu.

``` html
<div class="dropdown-container" id="myDropdown">
    <button class="dropdown-trigger">Select Option</button>
    <ul class="dropdown-menu">
        <li><div class="dropdown-item">Profile</div></li>
        <li>
            <div class="dropdown-item">Settings</div>
            <ul>
                <li><div class="dropdown-item">Account</div></li>
            </ul>
        </li>
    </ul>
</div>
```

---

## Feedback

### Modal

The Modal component creates dialog overlays with header, content, and footer sections. Supports type variants (success, error, warning, info) and closes on Escape key or backdrop click. It is a `role="dialog"` with `aria-modal="true"`, named by its header (or `label`). Focus moves into the modal on open (first focusable element in the content, else the close button), Tab stays inside, and closing returns focus to the opener. With nested overlays Escape closes only the topmost one.

| Option | Type | Default | Description |
|---|---|---|---|
| `content` | string | — | Content of the modal. Can be HTML or a simple string |
| `header` | string | — | Header of the modal. Can be HTML or a simple string |
| `footer` | string | — | Footer of the modal. Can be HTML or a simple string |
| `closeable` | boolean | `true` | Shows a close button and enables Escape/backdrop-click dismissal |
| `type` | ModalType | `'default'` | `'default'`, `'success'`, `'error'`, `'warning'`, or `'info'` |
| `iconBasePath` | string | `'svg-icons/'` | Base path to the SVG icon sprite, used by the close icon |
| `closeLabel` | string | `'Close'` | Accessible name of the close button |
| `label` | string | — | Accessible name of the dialog when it has no `header` |
| `initialFocus` | string | — | Selector of the element to focus on open |

``` js
const modal = new Modal({
    header: 'Delete item?',
    content: 'This action cannot be undone.',
    footer: '<div class="buttons"><button>Cancel</button><button>Delete</button></div>',
    type: 'error',
});

modal.show();
modal.hide();
modal.updateContent('<p>New content</p>');
modal.isVisible();   // boolean
modal.destroy();
```

### Toast

The Toast component shows brief notification messages. Toasts are placed in a shared live region, so screen readers announce them: `role="status"` (polite) for default, info, success and warning, `role="alert"` (assertive) for `error`.

| Option | Type | Default | Description |
|---|---|---|---|
| `content` | string | — | Text of the toast (escaped) |
| `header` | string | `''` | Optional heading (escaped) |
| `type` | ToastType | — | `'success'`, `'warning'`, `'error'` or `'info'` |
| `closeable` | boolean | `true` | Shows a close button |
| `iconBasePath` | string | `'svg-icons/'` | Base path to the SVG icon sprite, used by the close icon |
| `closeLabel` | string | `'Close'` | Accessible name of the close button |

``` js
const toast = new Toast({ header: 'Saved', content: 'Your changes were saved.', type: 'success' });
toast.show(4000); // auto-hide after 4 s; omit the argument to keep it until closed
toast.hide();
```

### Bottom Sheet

The Bottom Sheet component slides up a panel from the bottom of the screen. On desktop it centers as a floating panel. Supports drag-to-dismiss, snap heights, header/footer slots, and an optional close button. It is a named `role="dialog"` with `aria-modal="true"`: focus moves in on open, Tab stays inside, Escape closes and focus returns to the opener. The drag handle is a keyboard control too (Enter/Space toggles full height).

| Option | Type | Default | Description |
|---|---|---|---|
| `content` | string | — | HTML content rendered inside the sheet body |
| `header` | string | — | Optional header text |
| `footer` | string | — | Optional footer HTML (e.g. action buttons) |
| `closeable` | boolean | `true` | Shows a close button and enables backdrop/Escape dismissal |
| `snapHeight` | string | `'auto'` | Height preset: `'auto'`, `'half'` (50vh), or `'full'` (100dvh) |
| `onClose` | function | — | Callback fired after the dismiss animation completes |
| `iconBasePath` | string | `'svg-icons/'` | Base path to the SVG icon sprite, used by the close icon |
| `closeLabel` | string | `'Close'` | Accessible name of the close button |
| `label` | string | — | Accessible name of the sheet when it has no `header` |
| `handleLabel` | string | `'Full height'` | Accessible name of the drag handle |

``` js
const sheet = new BottomSheet({
    content: '<p>Sheet content here.</p>',
    header: 'Title',
    footer: '<div class="buttons"><button>Cancel</button><button>Confirm</button></div>',
    snapHeight: 'half',
    onClose: () => console.log('closed'),
});
sheet.show();
sheet.hide();
sheet.snapTo('full');
```

### Lightbox

The Lightbox component opens images in a fullscreen overlay with an optional gallery mode. Supports keyboard navigation (← →, Escape), touch swipe, click-to-zoom, adjacent image preloading, focus trap with focus returned to the opener on close, and a static `bind()` method for declarative HTML wiring.

| Option | Type | Default | Description |
|---|---|---|---|
| `src` | string | — | Image URL for single-image mode |
| `alt` | string | — | Alt text for the image |
| `caption` | string | — | Optional caption below the image |
| `images` | LightboxImage[] | — | Array of `{ src, alt?, caption? }` for gallery mode |
| `startIndex` | number | `0` | Starting index when opening a gallery |
| `closeable` | boolean | `true` | Shows × button and enables backdrop/Escape dismissal |
| `onOpen` | function | — | Callback fired when the lightbox opens |
| `onClose` | function | — | Callback fired after the close animation completes |

``` js
import { Lightbox } from '@dodlhuat/basix/js/lightbox.js';

// Single image
new Lightbox({ src: 'photo.jpg', alt: 'A landscape', caption: 'Taken at sunrise' }).show();

// Gallery
new Lightbox({
    images: [
        { src: 'photo1.jpg', alt: 'Photo 1', caption: 'Day one' },
        { src: 'photo2.jpg', alt: 'Photo 2' },
    ],
    startIndex: 0,
    onClose: () => console.log('closed'),
}).show();

// Declarative binding — groups elements by data-lightbox value into galleries
Lightbox.bind();
```

``` html
<!-- Declarative usage -->
<a href="full.jpg" data-lightbox="trip" data-lightbox-caption="Arrival day">
    <img src="thumb.jpg" alt="Arrival" />
</a>
```

### Tooltip

The Tooltip component shows contextual information on hover and keyboard focus. While visible it is part of the trigger's `aria-describedby` (an existing description is kept); the pointer can move onto the tooltip without it closing, and Escape hides it without moving focus (WCAG 1.4.13).

``` html
<button class="tooltip-trigger" data-tooltip="This is a simple tooltip">Hover me</button>
```

### Spinner / Loading

The Spinner component shows simple loading indicators. There are two variants: a simple spinner and a loading indicator with dots.

``` html
<div class="spinner"></div>
<div class="loading"></div>
```

---

## Components

### Alerts

The Alert component displays contextual feedback messages. Available variants: default, error, warning and success.

``` html
<div class="alert alert-error"><strong>Error: </strong> This is an error alert!</div>
```

### Buttons

The Button component provides styled buttons with variants. Use the `.button` class on divs or simply the `button` element with color classes: `button-primary`, `button-success`, `button-warning`, `button-error`.

``` html
<button class="button-primary">Primary</button>
```

### Chips

The Chips component displays small interactive elements like tags or filters. CSS only. Use listeners if you want them to be clickable or closeable.

``` html
<div class="chips">
    <div class="chip">Example Chip</div>
    <div class="chip clickable">Clickable Chip</div>
    <div class="chip closeable">
        Closeable Chip
        <button class="close"><svg class="icon-svg"><use href="svg-icons/icons.svg#close"/></svg></button>
    </div>
</div>
```

### Badge

The Badge component displays compact status labels or counts inline. CSS only. Supports soft (tinted), solid, and outline variants, three sizes, and a dot-only indicator.

``` html
<!-- Soft (default) -->
<span class="badge badge-info">Info</span>
<span class="badge badge-success">Success</span>
<span class="badge badge-warning">Warning</span>
<span class="badge badge-error">Error</span>

<!-- Solid fill -->
<span class="badge badge-solid badge-info">Info</span>

<!-- Outline -->
<span class="badge badge-outline badge-error">Error</span>

<!-- Sizes -->
<span class="badge badge-sm badge-info">Small</span>
<span class="badge badge-lg badge-info">Large</span>

<!-- Dot indicator (no text) -->
<span class="badge badge-dot badge-success"></span>
```

### Stepper

The Stepper component guides users through a multi-step process. Supports horizontal and vertical layouts, animated connector fills, active pulse, completed, and error states. Steps can optionally be made clickable for non-linear navigation.

``` html
<div class="stepper" id="my-stepper">
    <div class="stepper-step is-completed">
        <div class="stepper-indicator">
            <svg class="icon-svg"><use href="svg-icons/icons.svg#check"/></svg>
        </div>
        <div class="stepper-label">
            <span class="stepper-title">Account</span>
            <span class="stepper-desc">Your details</span>
        </div>
    </div>
    <div class="stepper-connector is-completed"></div>
    <div class="stepper-step is-active">
        <div class="stepper-indicator">2</div>
        <div class="stepper-label">
            <span class="stepper-title">Profile</span>
        </div>
    </div>
    <div class="stepper-connector"></div>
    <div class="stepper-step">
        <div class="stepper-indicator">3</div>
        <div class="stepper-label">
            <span class="stepper-title">Review</span>
        </div>
    </div>
</div>
```

Add `.stepper-vertical` to the container for a vertical layout.

``` js
const stepper = new Stepper('#my-stepper', {
    defaultStep: 0,   // initial active step (0-based)
    clickable: true,  // allow clicking completed steps to navigate back
    onChange: (current, previous) => console.log(current, previous),
});

stepper.next();
stepper.prev();
stepper.goTo(2);
stepper.setError(1);
stepper.clearError(1);
stepper.isFirst();   // boolean
stepper.isLast();    // boolean
stepper.getStep();   // current index
stepper.getStepCount();
```

| Option | Type | Default | Description |
|---|---|---|---|
| `defaultStep` | number | `0` | Index of the initially active step |
| `clickable` | boolean | `false` | Adds `.stepper-clickable` and wires click-to-navigate on all steps |
| `onChange` | function | — | Callback fired on step change: `(current, previous) => void` |

### Accordion

The Accordion component creates collapsible content sections with hidden checkbox (or radio, for one-open-at-a-time) inputs and labels. It works with CSS only; the optional `Accordion` script turns each header into a `<button aria-expanded aria-controls>` so screen readers announce a disclosure button instead of a checkbox.

``` html
<div class="accordion">
    <div class="accordion-item">
        <input type="checkbox" id="acc1" class="accordion-toggle" checked />
        <label class="accordion-header" for="acc1">Section Title</label>
        <div class="accordion-content">
            <div class="accordion-body"><div><p>Content here.</p></div></div>
        </div>
    </div>
</div>
```

``` js
import { Accordion } from '@dodlhuat/basix/js/accordion.js';

const [accordion] = Accordion.initAll(); // or new Accordion('#faq')
accordion.toggle(0);                    // toggle; toggle(0, true) opens, toggle(0, false) closes
accordion.destroy();                    // restores the CSS-only markup
```

### Tabs

The Tabs component creates accessible tabbed interfaces following the WAI-ARIA tabs pattern: `role="tablist"`/`tab`/`tabpanel` with linked ids, one Tab stop for the list (arrow keys, Home, End; disabled tabs are skipped), and focusable panels. Supports horizontal/vertical layouts.

| Option | Type | Default | Description |
|---|---|---|---|
| `layout` | string | `'horizontal'` | `'horizontal'` or `'vertical'` |
| `defaultTab` | number | `0` | Index of the initially active tab (0-based) |
| `menuPos` | string | `'top'` / `'left'` | Tab bar position: `'top'`, `'bottom'`, `'left'`, `'right'`. Defaults to `'top'` for horizontal layout, `'left'` for vertical. |
| `onChange` | function | — | Callback fired on tab change: `(index: number) => void` |

| Method | Description |
|---|---|
| `goToTab(index)` | Programmatically activate a tab and focus it |
| `getCurrentTab()` | Returns the index of the currently active tab |
| `getTabCount()` | Returns the total number of tabs |
| `enableTab(index)` | Re-enables a disabled tab |
| `disableTab(index)` | Disables a tab; if it was active, moves focus to the next enabled tab |
| `destroy()` | Removes event listeners and cleans up ARIA attributes |

### Timeline

The Timeline component displays chronological events. CSS only.

``` html
<ul class="timeline">
    <li class="timeline-item">
        <div class="timeline-marker success"></div>
        <div class="timeline-content">
            <time class="timeline-time">Oct 2023</time>
            <h3 class="timeline-title">Event Title</h3>
            <p>Event description.</p>
        </div>
    </li>
</ul>
```

Marker colours: `success`, `warning`, `error`, `accent`.

### Progress Bar

The Progress Bar component displays task completion.

``` html
<div class="progress" role="progressbar" aria-label="Upload" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50">
    <div class="progress-bar" style="width: 50%"></div>
</div>
```

Fill colours: `.accent`, `.success`, `.warning`, `.error` on `.progress-bar`; `.animated` for an indeterminate bar (then leave out `aria-valuenow`). Give the bar `role="progressbar"`, a name and its value; update `aria-valuenow` together with the width.

### Placeholder / Skeleton

The Placeholder component creates skeleton loading states. Use `.placeholder` with width classes `.w-1` through `.w-12` (12-column grid). Animates with a pulsing fade effect.

``` html
<span class="placeholder w-6"></span>
```

Mark the region that is loading with `aria-busy="true"` and a visually hidden "Loading…", hide the placeholder shapes with `aria-hidden="true"`, and remove `aria-busy` when the content arrives.

---

## Advanced Components

### Chart

The Chart component renders SVG-based charts with no external dependencies. Supports line, area, column, bar, and pie chart types (with optional stacking and a donut mode). Animates on first render and redraws on container resize. Every point/bar/slice is keyboard-reachable and screen-reader labelled, and the legend is clickable to toggle series/slices on and off.

``` js
const chart = new Chart('#chart-container', {
    type: 'line',
    title: 'Monthly Revenue',
    series: [
        {
            name: 'Product A',
            data: [
                { label: 'Jan', value: 120 },
                { label: 'Feb', value: 180 },
                { label: 'Mar', value: 150 },
            ],
        },
    ],
});

chart.update(newSeries);   // replace data and redraw
chart.setType('bar');      // switch chart type
chart.destroy();           // remove listeners and DOM
```

| Option | Type | Default | Description |
|---|---|---|---|
| `type` | ChartType | — | `'line'`, `'area'`, `'column'`, `'bar'`, or `'pie'` |
| `series` | ChartSeries[] | — | Array of `{ name, data, color? }` objects |
| `title` | string | — | Optional chart title |
| `subtitle` | string | — | Optional subtitle below the title |
| `height` | number | `280` | Inner chart height in px |
| `showLegend` | boolean | `true` | Renders the series legend. Entries are clickable to toggle a series/slice |
| `showGrid` | boolean | `true` | Renders background grid lines |
| `showDataLabels` | boolean | `false` | Prints the value on each point/bar/slice |
| `animate` | boolean | `true` | Animates on first render |
| `curve` | string | `'smooth'` | Line interpolation for line/area: `'smooth'`, `'linear'`, `'step'` |
| `stacked` | boolean | `false` | Stack series on top of each other. `column`/`bar` only |
| `innerRadius` | number | `0` | Donut hole radius as a fraction of the pie radius (0–1). `pie` only |
| `yMin` | number | auto | Fixed axis minimum (defaults to `0`, or the lowest value × 1.1 if negative) |
| `yMax` | number | auto | Fixed axis maximum (defaults to max value × 1.1) |
| `iconBasePath` | string | `'svg-icons/'` | Base path to the SVG sprite, used by the empty-state icon |
| `emptyMessage` | string | `'No data to display'` | Message shown when there is no data to render |
| `onPointClick` | function | — | Callback `(series, point, index) => void` fired on activation (click, or `Enter`/`Space` while focused) |

### Calendar

The Calendar component renders a full interactive calendar with month, week, and agenda views. Supports event display, keyboard navigation, and locale configuration. The month view is a grid (one Tab stop, arrow keys between days); each day cell is named by its full date and then its events, multi-day bars sit in a row of their own, and event pills are 24px targets. The week view is a named group of event buttons.

``` js
const cal = new Calendar({
    container: '#my-calendar',
    view: 'month',
    events: [
        {
            id: '1',
            title: 'Team Meeting',
            start: new Date(2026, 3, 20, 10, 0),
            end:   new Date(2026, 3, 20, 11, 0),
            className: 'badge-success',
        },
    ],
    onEventClick: (event) => console.log(event),
    onDayClick:   (date)  => console.log(date),
    onChange:     (date, view) => console.log(date, view),
});

cal.next();
cal.prev();
cal.today();
cal.setView('week');
cal.addEvent({ id: '2', title: 'Lunch', start: new Date(), end: new Date() });
cal.removeEvent('2');
cal.setEvents(events);
cal.getEvents();
cal.destroy();
```

| Option | Type | Default | Description |
|---|---|---|---|
| `container` | HTMLElement \| string | — | Target container element or CSS selector |
| `events` | CalendarEvent[] | `[]` | Initial events |
| `view` | string | `'month'` | Initial view: `'month'`, `'week'`, or `'agenda'` |
| `showOutsideDays` | boolean | `true` | Show days from adjacent months in the month grid |
| `locale` | object | — | Override locale strings (day names, month names, labels) |
| `onDayClick` | function | — | Callback `(date: Date) => void` |
| `onEventClick` | function | — | Callback `(event: CalendarEvent) => void` |
| `onChange` | function | — | Callback `(date: Date, view: CalendarView) => void` |
| `className` | string | — | Extra CSS class on the root element |

### Context Menu

The Context Menu component shows a custom right-click menu on any target element. Supports icons, keyboard shortcuts, group labels, separators, submenus, destructive items, and disabled items. Automatically flips to avoid viewport overflow and animates in from the click origin. It follows the WAI-ARIA menu pattern: targets become focusable and open the menu with Shift+F10 or the ContextMenu key too; items (`role="menuitem"`) receive real focus (↑/↓, Home/End, type-ahead, → / ← for submenus, Enter/Space to activate), Escape closes and focus returns to where it was.

``` js
new ContextMenu('.my-element', [
    { group: 'File' },
    { label: 'Open',   icon: 'folder_open', shortcut: '⌘O', action: (target) => {} },
    { label: 'Rename', icon: 'edit',        shortcut: 'F2', action: (target) => {} },
    'separator',
    {
        label: 'Share', icon: 'share',
        submenu: [
            { label: 'Copy link',    icon: 'link', action: (target) => {} },
            { label: 'Send by mail', icon: 'mail', action: (target) => {} },
        ]
    },
    'separator',
    { label: 'Delete', icon: 'delete', destructive: true, action: (target) => {} },
], { spritePath: 'svg-icons/icons.svg' });
```

The constructor accepts a CSS selector string, a single `HTMLElement`, or an array of `HTMLElement`s as the first argument. The optional third argument is an options object.

#### Options

| Option | Type | Default | Description |
|---|---|---|---|
| `spritePath` | string | — | Path to the SVG sprite file (e.g. `'svg-icons/icons.svg'`). Icons are only rendered when this is set. |
| `label` | string | `'Context menu'` | Accessible name of the menu |

#### Item types

| Type | Shape | Description |
|---|---|---|
| Action item | `ContextMenuItemDef` | Regular clickable item |
| Separator | `'separator'` | Horizontal divider line |
| Group label | `{ group: string }` | Non-interactive section header |

#### ContextMenuItemDef

| Property | Type | Description |
|---|---|---|
| `label` | string | Display text |
| `icon` | string | SVG sprite icon ID (e.g. `'delete'`). Requires `spritePath` option. |
| `shortcut` | string | Keyboard shortcut hint shown on the right (e.g. `'⌘O'`) |
| `disabled` | boolean | Renders item at reduced opacity, non-interactive |
| `destructive` | boolean | Renders item in error/red color |
| `action` | function | Callback `(target: HTMLElement) => void` — receives the right-clicked element |
| `submenu` | `ContextMenuInput[]` | Nested items; renders a submenu on hover |

#### Keyboard navigation

| Key | Action |
|---|---|
| `↑` / `↓` | Move focus between items |
| `Enter` | Activate focused item |
| `Escape` | Close the menu |

### Data Tables

The Table component provides sortable, searchable, and paginated data tables. Pass `data`/`columns` programmatically, or omit them and it reads an existing `<table>`'s `thead`/`tbody` markup inside the container instead. Sortable headers are buttons with `aria-sort` on the sorted column (also available as a sort bar on small screens); pagination is a named `nav` with `aria-current` on the current page, and the result count is announced.

``` js
const table = new Table('#my-table', {
    columns: [
        { key: 'name',   label: 'Name',   sortable: true },
        { key: 'role',   label: 'Role',   sortable: true },
        { key: 'status', label: 'Status', sortable: false },
    ],
    data: [
        { name: 'Alice Müller', role: 'Admin',  status: 'Active' },
        { name: 'Bob Schmitt',  role: 'Editor', status: 'Pending' },
    ],
    pageSize: 10,
});

table.setData(newData);       // replace data and re-render
table.setColumns(newColumns); // replace columns and re-render
table.getData();              // current filtered + sorted data
table.destroy();              // remove listeners and clear container
```

| Option | Type | Default | Description |
|---|---|---|---|
| `data` | TableRow[] | `[]` | Row data, each an object keyed by column `key` |
| `columns` | TableColumn[] | `[]` | Column definitions: `{ key, label, sortable? }` |
| `pageSize` | number | `10` | Rows shown per page |
| `iconBasePath` | string | `'svg-icons/'` | Folder of `icons.svg`, relative to the page; passed to the page-size Select |

### Date Picker

The DatePicker component provides a calendar interface for date selection. Supports single date or date range modes, an optional selectable date range via `min`/`max`, day markers, customizable locales, full keyboard support (WAI-ARIA date picker dialog), and mobile-responsive design.

#### DatePicker Methods

| Method | Description |
|---|---|
| `refresh()` | Re-renders the calendar, e.g. after marker data has loaded |
| `setDayMarker(fn)` | Replaces `dayMarker` and re-renders |
| `destroy()` | Removes the popup and all listeners |

#### DatePicker Parameters

| Parameter | Type | Description |
|---|---|---|
| `input` | HTMLInputElement \| string | The input element to attach the date picker to |
| `options` | DatePickerOptions | Configuration options for the date picker (see options table) |

#### DatePickerOptions

| Option | Type | Default | Description |
|---|---|---|---|
| `mode` | string | `'single'` | Mode of the date picker, either `'single'` or `'range'` |
| `startDay` | number | `0` | Start day of the week (0 = Sunday, 1 = Monday, etc.) |
| `timePicker` | boolean | `false` | Show an analog clock and a confirm button below the calendar |
| `min` | Date | — | Earliest selectable date; dates, months, and years fully before it are disabled |
| `max` | Date | — | Latest selectable date; dates, months, and years fully after it are disabled |
| `initialDate` | Date | today | Month the calendar opens in when nothing is selected yet; a selected date takes priority, and a month outside `min`/`max` is moved to the month of that limit |
| `locales` | DatePickerLocales | English | Localized texts (see below) |
| `format` | `(date: Date) => string` | `toDateString()` | Function to format the date for display; the default is always English, so set this for other languages |
| `onSelect` | `(date: Date \| DateRange) => void` | — | Callback when a date is selected |
| `dayMarker` | `(date: Date) => DatePickerDayMarker \| null \| undefined` | — | Marks single days; called for every rendered day cell on every render, so keep it cheap (see below) |
| `legend` | `DatePickerLegendItem[]` | — | Small legend under the day grid: `{ className, label }` per entry |

#### DatePickerLocales

| Field | Type | Default | Description |
|---|---|---|---|
| `days` | string[] | — | Required. Short day names, starting with Sunday |
| `months` | string[] | — | Required. Month names, starting with January |
| `set` | string | `'Set'` | Text of the confirm button shown with `timePicker` |
| `previous` | string | `'Previous'` | Accessible name of the `<` button |
| `next` | string | `'Next'` | Accessible name of the `>` button |
| `dialog` | string | `'Choose date'` | Accessible name of the popup |
| `chooseMonth` | string | `'Choose month'` | Added to the accessible name of the month button (`December, Choose month`) |
| `chooseYear` | string | `'Choose year'` | Added to the accessible name of the year button |
| `hours` / `minutes` | string | `'Hours'` / `'Minutes'` | Accessible names of the time picker's hour and minute fields |
| `dayLabel` | `(date: Date) => string` | `'24 December 2026'` | Accessible name of a day; must contain the visible day number |

#### Day markers

`dayMarker` returns a `DatePickerDayMarker` or `null` for each day:

| Field | Type | Description |
|---|---|---|
| `className` | string | Extra class(es) for the `.datepicker-day` cell, e.g. `'datepicker-day--muted is-holiday'` |
| `label` | string | Tooltip of the cell, appended to its accessible name (`24 December 2026, Holiday: Christmas`) |
| `disabled` | boolean | Day cannot be selected (styled like days outside `min`/`max`); a range cannot span it |

Every marked cell gets `datepicker-day--marked`. Built-in variants: `datepicker-day--accent` (tinted background), `datepicker-day--muted` (secondary text and a dot, e.g. holidays), `datepicker-day--striped` (stripes, e.g. pending). Selected, range-start and range-end win over the marker; in-range and today keep it visible. For your own variant pass any class and style it without the `.datepicker-day` prefix (so legend swatches pick it up), preferably with `background-image` so it shows on in-range days:

``` css
.is-sick { background-image: linear-gradient(var(--error-tint), var(--error-tint)); color: var(--error-text); }
```

When marker data loads asynchronously, call `picker.refresh()` (or `picker.setDayMarker(fn)`); an open calendar re-renders and keeps focus.

#### Keyboard

| Key | Action |
|---|---|
| `↓` on the input (`Enter` / `Space` if read-only) | Open, focus the selected day, else today, else the first enabled day |
| `←` `→` / `↑` `↓` | Previous / next day / week |
| `Home` / `End` | First / last day of the week |
| `PageUp` / `PageDown` | Previous / next month (`Shift`: year) |
| `Enter` / `Space` | Select the focused day (range: first press start, second end) |
| `Escape` | Close and return focus to the input; inside a modal only the calendar closes |
| `Tab` | Cycle through the header buttons and the grid |

``` js
new DatePicker('#my-absence', {
    mode: 'range',
    dayMarker: (date) => holidays.get(key(date)) ?? absences.get(key(date)),
    legend: [{ className: 'datepicker-day--muted', label: 'Public holiday' }],
});
```

``` js
new DatePicker('#my-date', {
    startDay: 1,
    timePicker: true,
    format: (date) => date.toLocaleString('de-AT', { dateStyle: 'medium', timeStyle: 'short' }),
    locales: {
        days: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
        months: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
        set: 'Übernehmen',
        previous: 'Zurück',
        next: 'Weiter',
    },
});
```

### Tree Component

The TreeComponent renders hierarchical data as an expandable/collapsible tree. Supports file/folder icons, selection, and programmatic expand/collapse. It follows the WAI-ARIA tree pattern: `role="tree"`/`treeitem`/`group`, one Tab stop, arrow keys, Home/End, Enter/Space and type-ahead; collapsed folders are inert.

``` js
import { TreeComponent, TreeNode } from '@dodlhuat/basix/js/tree.js';

const data = [
    new TreeNode('src', 'folder', [
        new TreeNode('index.ts'),
        new TreeNode('components', 'folder', [
            new TreeNode('Button.ts'),
            new TreeNode('Modal.ts'),
        ]),
    ]),
];

const tree = new TreeComponent('#my-tree', data, {
    label: 'Project files', // accessible name of the tree
    onSelect: (node) => console.log('selected:', node.label),
});

tree.expandAll();
tree.collapseAll();
tree.selectNode(data[0]);
tree.getSelectedNode();          // TreeNode | null
tree.findNodeByLabel('Modal.ts'); // TreeNode | null
tree.destroy();
```

`new TreeComponent(elementOrSelector, data, options)` — `options`: `onSelect?: (node: TreeNode) => void`, `label?: string` (accessible name; or put `aria-label` on the container). Each `TreeNode` also gets `item`, its `role="treeitem"` element.

#### TreeNode

`new TreeNode(label, type = 'file', children = [])`

| Property | Type | Description |
|---|---|---|
| `label` | string | The node's label |
| `type` | NodeType | `'file'` or `'folder'` |
| `children` | TreeNode[] | Child nodes (folders only) |
| `expanded` | boolean | Whether a folder node is currently expanded |
| `selected` | boolean | Whether the node is currently selected |

### File Uploader

The FileUploader component provides drag-and-drop file upload functionality with progress indication. Supports file validation (size, type), multiple files, and upload cancellation. It hydrates existing markup rather than rendering its own — the container must already contain `.file-input`, `.drop-zone`, `.file-list`, and `.upload-btn`. A `div` drop zone becomes a keyboard button (`role="button"`, Tab stop, Enter/Space opens the file dialog); each file gets a named progress bar, and finished or failed uploads are announced.

``` html
<div id="my-uploader">
    <input type="file" class="file-input" multiple hidden/>
    <div class="drop-zone">
        <div class="drop-zone-content">
            <p class="primary-text">Click to upload or drag and drop</p>
            <p class="secondary-text">PNG, JPG, GIF, SVG (max 5 MB)</p>
        </div>
    </div>
    <div class="file-list"></div>
    <div class="actions">
        <button class="upload-btn" disabled>Upload Files</button>
    </div>
</div>
```

``` js
const uploader = new FileUploader('#my-uploader', {
    uploadUrl:    'https://api.example.com/upload',
    maxFileSize:  5 * 1024 * 1024,          // 5 MB in bytes
    allowedTypes: ['image/png', 'image/jpeg'],
});

// Events fired on the container element
document.getElementById('my-uploader').addEventListener('upload-completed', (e) => {
    console.log('All uploads done', e.detail); // { fileCount, files, results }
});

document.getElementById('my-uploader').addEventListener('file-validation-error', (e) => {
    console.warn('Rejected:', e.detail.file.name, '—', e.detail.reason); // 'size' | 'type'
});

uploader.destroy();
```

| Option | Type | Default | Description |
|---|---|---|---|
| `uploadUrl` | string | `'https://httpbin.org/post'` | Endpoint the files are uploaded to via XHR |
| `maxFileSize` | number | — | Max file size in bytes; larger files are rejected with a `file-validation-error` |
| `allowedTypes` | string[] | — | Allowed MIME types; other files are rejected with a `file-validation-error` |

### Virtual Dropdown

Virtual Dropdown is a performant, virtualized dropdown component that efficiently renders large option lists by only drawing visible items in the DOM. Supports single and multi-select modes, built-in search/filtering, keyboard navigation, and configurable item height and render limits — making it ideal for scenarios with hundreds or thousands of selectable options. The trigger is a combobox and the only Tab stop; the active option is tracked with `aria-activedescendant` (from the trigger, or from the search field while it has focus), so arrows, PageUp/PageDown, Home/End, type-ahead, Enter and Escape work without each option being focusable. Options carry `aria-setsize`/`aria-posinset`, since only a window of them is rendered.

``` js
const dropdown = new VirtualDropdown({
    container:    '#my-dropdown',    // CSS selector or element
    options:      [                  // array of { value, label }
        { value: 'a', label: 'Option A' },
        { value: 'b', label: 'Option B' },
        // …up to 10,000+ items
    ],
    placeholder:  'Select…',
    searchable:   true,
    multiSelect:  true,
    onSelect: (values) => console.log('Selected:', values),
});

dropdown.getValue();            // Array<string | number>
dropdown.setValue(['a', 'b']);
dropdown.clearSelection();
dropdown.destroy();
```

| Option | Type | Default | Description |
|---|---|---|---|
| `container` | HTMLElement \| string | — | Target container element or CSS selector |
| `options` | DropdownOption[] | — | Array of `{ value, label }` selectable options |
| `multiSelect` | boolean | `false` | Allow selecting more than one option |
| `searchable` | boolean | `false` | Shows a search input to filter options |
| `placeholder` | string | `'Select...'` | Trigger text shown when nothing is selected |
| `renderLimit` | number | `20` | Max options rendered into the DOM at once (virtualization window) |
| `itemHeight` | number | `40` | Row height in px, used to compute the virtual scroll |
| `onSelect` | function | — | Callback `(selectedValues) => void` fired on selection change |
| `selectedLabel` | function | `"N item(s) selected"` | Callback `(count) => string` formatting the trigger text in multi-select mode |
| `label` | string | placeholder | Accessible name of the control and its list |
| `searchPlaceholder` | string | `'Search...'` | Placeholder and accessible name of the search field |

### Group Picker

The GroupPicker component enables hierarchical group and subgroup selection. Users can either select an entire parent group (covering all subgroups) or pick individual subgroups. Groups without children are directly selectable. Selecting all subgroups automatically promotes to a parent selection. Includes debounced search with match highlighting, expand/collapse, and a chip-based selection summary. Every control is a real button: group disclosure buttons report `aria-expanded` (collapsed subgroups are `inert`), leaf groups and subgroups are toggle buttons with `aria-pressed`, and focus stays on the same control when the list re-renders after a change.

``` html
<div id="group-picker-demo"></div>
```

``` js
const data: GroupData[] = [
  {
    id: 'gruppenspiele', label: 'Gruppenspiele',
    subgroups: [
      { id: 'grossgruppe', label: 'Grossgruppenspiele' },
      { id: 'trinkspiele', label: 'Trinkspiele' },
    ]
  },
  { id: 'schach', label: 'Schach' }, // no subgroups — directly selectable
];

const picker = new GroupPicker('#group-picker-demo', data, {
  onSelectionChange: (selection) => console.log(selection),
});
```

#### GroupData

| Property | Type | Description |
|---|---|---|
| `id` | string | Unique identifier for the group |
| `label` | string | Display name |
| `subgroups` | SubgroupData[] | Optional array of `{ id, label }` child items |

#### GroupPickerOptions

| Option | Type | Default | Description |
|---|---|---|---|
| `onSelectionChange` | function | — | Callback fired on selection change with `GroupPickerSelection` |
| `searchPlaceholder` | string | `'Gruppen durchsuchen...'` | Placeholder text for the search input |
| `selectAllLabel` | string | `'Alle'` | Label for the select-all button |
| `deselectLabel` | string | `'Abwahlen'` | Label shown when a parent group is selected |
| `emptyLabel` | string | `'Keine Ergebnisse'` | Shown when search yields no results |
| `selectionPlaceholder` | string | `'Noch keine Auswahl getroffen'` | Placeholder in the selection summary area |
| `removeLabel` | function | `` (label) => `${label} entfernen` `` | Name of a chip's remove button |

#### Public API

| Method | Description |
|---|---|
| `getSelection()` | Returns `{ parentGroups: string[], subgroups: { groupId, subgroupId }[] }` |
| `setSelection(selection)` | Programmatically set the selection state |
| `clearSelection()` | Clear all selections |
| `expandAll()` | Expand all groups |
| `collapseAll()` | Collapse all groups |
| `destroy()` | Remove event listeners and clear the DOM |

### Time Span Picker

The TimeSpanPicker component provides a paired start/end time input for selecting a time range.

``` js
const picker = new TimeSpanPicker('my-container', {
    defaultStart: '09:00',
    defaultEnd:   '17:00',
    fromString:   'Von',   // optional — defaults to 'From'
    toLabel:      'Bis',   // optional — defaults to 'To'
    onChange: (start, end) => console.log(start, end),
});

picker.getValue();            // { start: '09:00', end: '17:00' }
picker.setValue('10:00', '18:00');
picker.reset();
picker.isValid();             // boolean
picker.destroy();
```

### Color Picker

The ColorPicker component renders a canvas-based HSB color picker with a hue slider and hex/RGB inputs. It builds its own DOM inside any container element and is fully mobile-friendly — drag gestures on the color field do not trigger page scroll. The colour field is also a keyboard slider (`role="slider"` with `aria-valuetext` such as "Saturation 40%, brightness 80%"; ←/→ saturation, ↑/↓ brightness, Shift for steps of 10), and every input has a name. Names can be localised with `labels: { field, fieldValue, hue, hex, red, green, blue }`.

``` js
import { ColorPicker } from '@dodlhuat/basix/js/color-picker.js';

const picker = new ColorPicker('#my-picker', {
    value: '#3d63dd',
    onChange: (hex, rgb) => {
        console.log(hex);                    // '#3d63dd'
        console.log(rgb.r, rgb.g, rgb.b);   // 61, 99, 221
    },
});

picker.getValue();           // current hex string, e.g. '#3d63dd'
picker.setValue('#ff6b6b');  // set color programmatically
picker.destroy();            // removes listeners, disconnects ResizeObserver, clears DOM
```

``` html
<!-- Any empty container works — the component builds its own markup inside -->
<div id="my-picker"></div>
```

| Option | Type | Default | Description |
|---|---|---|---|
| `value` | string | `'#ff0000'` | Initial hex color (e.g. `'#3d63dd'`). Must be a 6-digit hex string. |
| `onChange` | function | — | Called on every color change: `(hex: string, rgb: { r, g, b }) => void` |

### Select

The Select component wraps a native `<select>` element with custom Basix styling. Supports single and multi-select and disabled options. The `<select>` must sit in a `.select-group` (its `<label>` names the control). The trigger is a select-only combobox following the WAI-ARIA pattern: one Tab stop, ↓/↑/Enter/Space open the list, arrows, Home/End and PageUp/PageDown move, typing jumps to a match, Enter/Space picks (multi-select stays open), Escape closes. Focus stays on the trigger (`aria-activedescendant`).

``` html
<div class="select-group">
    <label for="my-select">Fruit</label>
    <select id="my-select">
        <option value="a">Option A</option>
        <option value="b">Option B</option>
    </select>
</div>
```

| Option | Type | Default | Description |
|---|---|---|---|
| `iconBasePath` | string | `'svg-icons/'` | Folder that holds `icons.svg` |
| `optionsLabel` | string | `'Select options'` | Heading of the full-screen list on small screens; empty text of a multi-select |
| `closeLabel` | string | `'Close'` | Name of the close icon in that heading |

``` js
const sel = new Select('#my-select', { iconBasePath: 'svg-icons/' }); // options are optional
sel.value();   // returns selected value string, or string[] for multi-select
sel.destroy(); // removes the document click listener

// Static convenience form — returns a cleanup function to remove the document listener
const cleanup = Select.init(document.querySelector('#my-select'), { iconBasePath: 'svg-icons/' });
cleanup?.(); // call when the select is removed from the DOM
```

### Code Viewer

The CodeViewer component renders syntax-highlighted code blocks inside any container. Supports JavaScript, HTML, and CSS.

``` js
const viewer = new CodeViewer('#output', '<div class="card">Hello</div>', 'html');
new CodeViewer('#output', 'const x = 42;', 'javascript');
new CodeViewer('#output', '.card { padding: 1rem; }', 'css');

// Optional 4th argument: translated texts
new CodeViewer('#output', 'const x = 42;', 'js', { labels: { copy: 'Kopieren', copied: 'Kopiert!', code: (lang) => `${lang}-Code` } });

viewer.destroy(); // removes event listeners and clears the container
```

The copy button announces "Copied!" to screen readers; the code area becomes a Tab stop while it scrolls horizontally.

### Editor

The Editor component provides a contenteditable rich-text editing area with undo/redo, word count, and an optional side panel showing the raw HTML source and a live preview. Internal elements are located by `data-editor` attributes scoped to a `root` container — no globally unique IDs required, which makes multiple editors on the same page possible.

``` html
<div class="editor" id="my-editor">
    <div class="editor-toolbar">
        <button data-editor-action="undo" title="Undo">↩</button>
        <button data-editor-action="redo" title="Redo">↪</button>
        <button data-cmd="bold">B</button>
        <button data-cmd="italic">I</button>
        <button data-editor-action="link">Link</button>
        <!-- … -->
    </div>
    <div class="editor-body">
        <div class="editor-main">
            <div data-editor="editable" class="editable" contenteditable="true"></div>
        </div>
        <!-- Full mode: add side panel with code + preview -->
        <div data-editor="side-panel" class="editor-side">
            <div class="side-tabs">
                <button class="side-tab is-active" data-tab="code-panel">HTML</button>
                <button class="side-tab" data-tab="preview-panel">Preview</button>
            </div>
            <div class="side-panels">
                <div class="side-panel is-active" data-editor="code-panel">
                    <textarea data-editor="code"></textarea>
                </div>
                <div class="side-panel" data-editor="preview-panel">
                    <div data-editor="preview" class="preview-content"></div>
                </div>
            </div>
        </div>
    </div>
    <div class="editor-footer">
        <span data-editor="wordcount">0 words</span>
    </div>
</div>
```

``` js
// Single editor
new Editor({ root: '#my-editor' });

// Simple mode — only requires [data-editor="editable"], hides the side panel
new Editor({ root: '#my-editor', simple: true });

// Multiple editors on the same page
const editor1 = new Editor({ root: '#editor-1' });
const editor2 = new Editor({ root: '#editor-2' });

editor1.destroy();
```

#### Options

| Option | Type | Default | Description |
|---|---|---|---|
| `root` | string \| HTMLElement | `document.body` | Root container. Required when multiple editors coexist on the same page. |
| `simple` | boolean | `false` | Simple mode requires only `[data-editor="editable"]`. Full mode additionally requires `code`, `preview`, `side-panel`, `code-panel`, and `preview-panel` elements. |
| `label` | string | `'Text editor'` | Accessible name of the editing area (`role="textbox"`, `aria-multiline`) unless it has `aria-label`/`aria-labelledby` |
| `toolbarLabel` | string | `'Formatting'` | Accessible name of `.editor-toolbar` (`role="toolbar"`, one Tab stop, ←/→/Home/End between buttons) |

Bold, italic, underline and strikethrough buttons report `aria-pressed`. A button with visible text such as `H1` must keep that text in its name: `aria-label="H1, Heading 1"`, not `aria-label="Heading 1"`.

#### `data-editor` elements

| Value | Element | Required |
|---|---|---|
| `editable` | `contenteditable` div — the writing area | always |
| `code` | `<textarea>` — HTML source view | full mode |
| `preview` | `<div>` — live preview | full mode |
| `side-panel` | Side panel container | full mode |
| `code-panel` | Code tab panel (matches `data-tab="code-panel"`) | full mode |
| `preview-panel` | Preview tab panel | full mode |
| `wordcount` | Word count display | optional |
| `image-file` | `<input type="file">` for image insertion | optional |

#### `data-editor-action` buttons

| Value | Description |
|---|---|
| `undo` | Triggers undo |
| `redo` | Triggers redo |
| `link` | Opens URL prompt for link insertion |
| `image` | Triggers the image file picker |
| `save` | Downloads content as an HTML file (Ctrl+S) |
| `clear` | Clears all content |
| `clean` | Strips formatting from the current selection |
| `toggle-code` | Shows / hides the HTML side panel |
| `apply-code` | Applies the HTML source panel content to the editable area |
| `sanitize-code` | Sanitizes the HTML source, then applies it to the editable area |
| `minify-code` | Minifies the HTML source (removes whitespace and newlines) |

### Custom Scrollbar

The Scrollbar component creates custom-styled scrollbars. Supports pointer/touch dragging, track clicking, and automatic thumb sizing. Can be used with any class. The `.viewport` gets `tabindex="0"` (unless it has one) so keyboard users can scroll it with the arrow and Page keys.

``` html
<div class="scroll-container" style="height: 100px">
    <div class="viewport">
        <div class="content">...</div>
        <div class="scrollbar" aria-hidden="true">
            <div class="track">
                <div class="thumb" role="presentation" aria-hidden="true"></div>
            </div>
        </div>
    </div>
</div>
```

### Chat Bubbles

The Chat Bubbles component styles messaging interfaces.

``` html
<div class="chat" role="log" aria-label="Chat with Anna">
    <div class="chat-message incoming">
        <div class="chat-avatar" aria-hidden="true">A</div>
        <div class="chat-bubble">
            <span class="visually-hidden">Anna:</span>
            <p>Hello!</p>
            <time class="chat-time">10:42</time>
        </div>
    </div>
    <div class="chat-message outgoing">
        <div class="chat-bubble">
            <span class="visually-hidden">You:</span>
            <p>Hi there!</p>
            <time class="chat-time">10:43</time>
        </div>
    </div>
</div>
```

Who wrote a message is shown only by its side, so name the sender in visually hidden text. `role="log"` reads new messages as they arrive.

### Carousel

The Carousel component creates image/content sliders with navigation buttons and dot indicators. Supports loop mode, autoplay, and touch/swipe gestures.

``` html
<div class="carousel" id="carouselIdHere">
    <div>Slide 1</div>
    <div>Slide 2</div>
    <div>Slide 3</div>
</div>
```

``` js
new Carousel('#carouselIdHere', { loop: true, autoPlay: true, label: 'Product photos' });
```

It follows the WAI-ARIA carousel pattern: the root is a `role="region"` (`aria-roledescription="carousel"`, named by `label`), each slide a labelled group ("Slide 2 of 4"), and off-screen slides are `inert`. With `autoPlay` a play/pause button comes first in the Tab order (WCAG 2.2.2); hovering or focusing the carousel pauses it too, and with `prefers-reduced-motion` it starts paused. Indicators report `aria-current` and are 24px targets.

| Option | Type | Default | Description |
|---|---|---|---|
| `loop` | boolean | `false` | Wrap from the last slide to the first |
| `autoPlay` | boolean | `false` | Advance automatically; adds a play/pause button |
| `autoPlayInterval` | number | `3000` | Milliseconds between slides |
| `iconBasePath` | string | `'svg-icons/'` | Folder that holds `icons.svg` |
| `label` | string | `'Carousel'` | Accessible name of the region (use a unique one per page) |
| `pauseLabel` / `playLabel` | string | `'Pause slideshow'` / `'Start slideshow'` | Labels of the play/pause button |
| `prevLabel` / `nextLabel` | string | `'Previous slide'` / `'Next slide'` | Labels of the arrow buttons |
| `slideLabel` | function | `` (i, n) => `Slide ${i} of ${n}` `` | Name of each slide and its indicator |

### Gallery

A responsive, infinite-scroll masonry gallery that dynamically arranges image cards into columns. The layout automatically adapts to the viewport width, redistributing items into the shortest column for a balanced, Pinterest-style grid. Cards feature lazy-loaded images with a smooth fade-in effect, titles, and descriptions. Scroll to the bottom to load more content — fetching can be throttled with a configurable reload limit to prevent runaway requests. With `enableLightbox` each card is a keyboard button (`role="button"`, `aria-haspopup="dialog"`, Enter/Space) that opens the Lightbox, and focus returns to the card when it closes.

#### Constructor Parameters

| Parameter | Type | Description |
|---|---|---|
| `containerId` | string | The `id` of the HTML element that will serve as the gallery container. Throws an error if not found in the DOM. |
| `options` | MasonryGalleryOptions | Optional configuration object to customise the gallery's layout and behaviour. Defaults to `{}`. |

#### MasonryGalleryOptions

| Option | Type | Default | Description |
|---|---|---|---|
| `minColumnWidth` | number | `250` | Minimum width (in pixels) for each masonry column. The number of columns is calculated by dividing the available container width by this value. |
| `scrollThreshold` | number | `100` | Distance from the bottom of the page (in pixels) at which the next batch of images is fetched. |
| `loaderSelector` | string | `'.loader'` | CSS selector for the loading-indicator element. Shown/hidden automatically during fetch cycles via a `hidden` class toggle. |
| `reload` | number | `2` | Maximum number of times new images can be fetched via infinite scroll. Once the limit is reached, further scroll events are ignored. |
| `fetchFunction` | `Promise<ImageData[]>` | — | A promise that resolves to an array of `ImageData` objects (`{ src, title, desc }`). Required in practice — the built-in fallback throws an error. |

---

## Utilities

### Theme Toggle

The Theme component manages light/dark mode switching. Persists preference to localStorage, respects system preference, and supports a keyboard shortcut (Ctrl/Cmd+J). The toggle is optional: pages without one still get the saved or system theme. Use a `<button>` with a fixed name; `Theme` sets `aria-pressed="true"` while dark mode is on and leaves the name alone (a toggle without a name gets `aria-label="Dark mode"`).

``` html
<!-- Toggle button (optional) -->
<button type="button" id="theme-toggle" class="theme-toggle" aria-label="Dark mode">
    <svg id="theme-icon" data-icon-light="clear_day" data-icon-dark="bedtime" aria-hidden="true" width="20" height="20">
        <use href="svg-icons/icons.svg#clear_day"/>
    </svg>
</button>
```

``` js
import { Theme } from '@dodlhuat/basix/js/theme.js';

Theme.init();                 // restore saved/system preference, wire up the toggle if present

Theme.getTheme();             // 'light' | 'dark' — current theme
Theme.setTheme('dark');       // set explicitly and persist
Theme.resetToSystem();        // clear saved preference, follow OS setting again
Theme.hasSavedPreference();   // boolean — true once the user has toggled manually
```

### Accessibility helpers

`a11y.js` contains the building blocks the overlays use. Use them for custom dialogs and composite widgets.

``` js
import { FocusTrap, RovingFocus, getFocusable, pushDismiss, announce } from '@dodlhuat/basix/js/a11y.js';

// Dialog-like panel: focus in, Tab wraps, Escape closes the topmost overlay, focus returns to the opener
const trap = new FocusTrap(panel, { initialFocus: '#name' }); // initialFocus: element | selector | null (container)
const open = () => { panel.hidden = false; trap.activate(); release = pushDismiss(close); };
const close = () => { release(); trap.deactivate(); panel.hidden = true; };
let release;

// One Tab stop for a toolbar, tab list, listbox, menu or tree
const roving = new RovingFocus(toolbar, { selector: 'button', orientation: 'horizontal', loop: true });

announce('Changes saved');             // polite live region; announce(text, 'assertive') for errors
getFocusable(container);               // visible, enabled, tabbable elements
```

`.visually-hidden` hides content on screen but keeps it for screen readers.

### Scroll Utility

The Scroll utility allows to scroll to elements in the DOM. You can scroll to any class or id element.

``` js
window.Scroll.to('#my-element');
```

---

## How to Run Locally

Building is only necessary if you want to make changes to files. Otherwise, docker is enough.

```bash
# Docker
docker compose up -d
# → http://localhost:8082

# Compile TypeScript
# One-time compilation (all .ts files in js/)
npx tsc -p js/tsconfig.json
# Watch mode (auto-recompile on changes)
npx tsc -p js/tsconfig.json --watch
# Or use the shorter alias:
tsc -p js/tsconfig.json -w

# Compile SCSS to CSS
# Install sass first: npm install -g sass
sass css:css
# Or with watch mode:
sass --watch css:css
# Or compile + minify the main bundle:
sass --style=compressed css/style.scss css/style.min.css
```
