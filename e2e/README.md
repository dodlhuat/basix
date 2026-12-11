# e2e audit

Real-browser tests for the docs pages, run with Playwright (Chromium) in three projects: `desktop-light`, `desktop-dark` (1280×800) and `mobile` (Pixel 7 emulation, 412px, touch).

```sh
make e2e            # build, run everything, write e2e/.results/SUMMARY.md
make e2e-baseline   # accept the current page findings as the new baseline
npx playwright show-report e2e/.report
```

`e2e/server.mjs` serves the repo on port 4173 (override with `E2E_PORT`); Playwright starts it.

## What runs

**`pages.spec.mjs`** opens every page under `docs/` and records:

- console errors, uncaught exceptions and failed requests,
- horizontal overflow,
- axe violations (WCAG 2.0–2.2 A/AA plus best practices, `label-content-name-mismatch` enabled). Unlike the jsdom unit tests, colour contrast is checked here,
- a Tab walk through the content area: every stop must show a visible focus indicator (CSS check, confirmed by comparing screenshots with and without focus), must not sit on an invisible element, and must not trap focus.

Findings are compared with `e2e/baseline.json`. Known findings pass; anything new fails. After fixing something, run `make e2e-baseline` to lock in the improvement. The per-page details are in `e2e/.results/<project>/*.json`.

**`components.spec.mjs`** clicks through interactive components and checks them against the WAI-ARIA Authoring Practices: dialog semantics, where focus goes on open and close, Tab containment, Escape, arrow keys, named controls. Tests for defects that are known and planned are marked with `known('Phase …: reason')`. Playwright then expects them to fail. When a fix lands, the test reports "Expected to fail, but passed": remove the `known()` line. `E2E_STRICT=1` runs every test as a plain expectation.

## Manual screen-reader checklist

Automated checks cannot tell how a component sounds. Before a release that touches a component, try it with VoiceOver (macOS: Cmd+F5, Safari) and, if possible, NVDA (Windows, Firefox or Chrome):

1. Navigate to the component with Tab and with the virtual cursor (VO+arrows / NVDA browse mode). Is every control announced with role, name and state (expanded, selected, checked, disabled)?
2. Operate it with the keys listed on its docs page. Does the screen reader follow focus and announce the new state?
3. Open and close overlays. Is the dialog name read on open? Does focus land on something sensible, and return to the trigger on close?
4. Trigger dynamic changes (toast, month change in the date picker, sorting, validation). Are they announced once, without stealing focus?
5. Zoom the page to 200% and to 400% (reflow at 320 CSS px). Nothing should be cut off or need horizontal scrolling, except data tables and code.
6. Turn on "Reduce motion" and the high-contrast / increased-contrast setting. Do animations stop, and do borders and focus rings stay visible?
