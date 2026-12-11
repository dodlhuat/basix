import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { root } from './helpers.mjs';
import { DatePicker } from '../js/datepicker.js';
import { Modal } from '../js/modal.js';

const axe = (await import('axe-core')).default;

// Thursday, 5 November 2026
const NOW = new Date(2026, 10, 5, 9, 0);
const d = (year, month, day) => new Date(year, month, day);
const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

let pickers = [];

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));

afterEach(() => {
    pickers.forEach((p) => p.picker.destroy());
    pickers = [];
    mock.timers.reset();
    document.documentElement.removeAttribute('data-theme');
});

const mount = (options = {}, parent = root()) => {
    const input = document.createElement('input');
    input.readOnly = true;
    parent.appendChild(input);
    const picker = new DatePicker(input, options);
    const calendar = [...document.querySelectorAll('.datepicker')].at(-1);
    const mounted = { picker, input, calendar };
    pickers.push(mounted);
    return mounted;
};

const key = (target, name, init = {}) => {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
};
const press = (name, init) => key(document.activeElement, name, init);
const openByKeyboard = ({ input }) => {
    input.focus();
    key(input, 'ArrowDown');
};
const isOpen = (calendar) => calendar.classList.contains('visible');
const focusedDate = () => document.activeElement?.dataset?.date ?? null;
const cell = (calendar, day) => calendar.querySelector(`.datepicker-day-button[data-date="${day}"]`)?.parentElement;
const button = (calendar, day) => calendar.querySelector(`.datepicker-day-button[data-date="${day}"]`);
const shownMonth = (calendar) => calendar.querySelector('.datepicker-grid')?.getAttribute('aria-label');

// ── Day markers ──────────────────────────────────────────────────────────

test('dayMarker: classes, tooltip and accessible name', () => {
    const { calendar } = mount({
        dayMarker: (date) => (date.getDate() === 24 ? { className: 'datepicker-day--muted is-holiday', label: 'Holiday: Christmas' } : null),
        initialDate: d(2026, 11, 1),
    });
    const marked = cell(calendar, '2026-12-24');
    assert.ok(marked.classList.contains('datepicker-day--marked'));
    assert.ok(marked.classList.contains('datepicker-day--muted'));
    assert.ok(marked.classList.contains('is-holiday'));
    assert.equal(marked.title, 'Holiday: Christmas');
    assert.equal(button(calendar, '2026-12-24').getAttribute('aria-label'), '24 December 2026, Holiday: Christmas');
    assert.equal(cell(calendar, '2026-12-23').classList.contains('datepicker-day--marked'), false);
    assert.equal(cell(calendar, '2026-12-23').hasAttribute('title'), false);
});

test('dayMarker: runs for leading days of the previous month and receives a copy', () => {
    const seen = [];
    const { calendar } = mount({
        dayMarker: (date) => {
            seen.push(date.getTime());
            date.setFullYear(1999);
            return { className: 'datepicker-day--accent' };
        },
    });
    // November 2026 starts on a Sunday with startDay 0: no leading days, so use Monday start.
    assert.ok(seen.includes(d(2026, 10, 30).getTime()));
    assert.equal(calendar.querySelectorAll('.datepicker-day--marked').length, 30);

    const monday = mount({ startDay: 1, dayMarker: () => ({ className: 'x' }) });
    const leading = monday.calendar.querySelectorAll('.datepicker-day.other-month');
    assert.equal(leading.length, 6);
    assert.ok([...leading].every((c) => c.classList.contains('datepicker-day--marked')));
});

test('dayMarker: disabled days behave like days outside min/max', () => {
    const onSelect = mock.fn();
    const { calendar, input } = mount({ dayMarker: (date) => (date.getDate() === 10 ? { disabled: true, label: 'Taken' } : null), onSelect });
    input.click();
    const blocked = cell(calendar, '2026-11-10');
    assert.ok(blocked.classList.contains('disabled'));
    assert.equal(button(calendar, '2026-11-10').getAttribute('aria-disabled'), 'true');
    blocked.click();
    assert.equal(onSelect.mock.callCount(), 0);
    assert.equal(input.value, '');
});

test('dayMarker: markers update on navigation', () => {
    const { calendar } = mount({ dayMarker: (date) => (date.getMonth() === 11 && date.getDate() === 25 ? { className: 'datepicker-day--muted' } : null) });
    assert.equal(calendar.querySelectorAll('.datepicker-day--marked').length, 0);
    calendar.querySelectorAll('.datepicker-nav')[1].click();
    assert.ok(cell(calendar, '2026-12-25').classList.contains('datepicker-day--muted'));
});

test('dayMarker: stays on selected, range and today cells', () => {
    const { calendar } = mount({ mode: 'range', dayMarker: () => ({ className: 'datepicker-day--striped' }) });
    cell(calendar, '2026-11-03').click();
    cell(calendar, '2026-11-09').click();
    for (const [day, state] of [
        ['2026-11-03', 'range-start'],
        ['2026-11-05', 'in-range'],
        ['2026-11-05', 'today'],
        ['2026-11-09', 'range-end'],
    ]) {
        assert.ok(cell(calendar, day).classList.contains(state), `${day} ${state}`);
        assert.ok(cell(calendar, day).classList.contains('datepicker-day--striped'), `${day} marker`);
    }
});

test('range mode: a range may span marked days but not a disabled one', () => {
    const onSelect = mock.fn();
    const { calendar } = mount({
        mode: 'range',
        onSelect,
        dayMarker: (date) => {
            if (date.getDate() === 12) return { disabled: true };
            if (date.getDate() === 8) return { className: 'datepicker-day--muted' };
            return null;
        },
    });
    cell(calendar, '2026-11-02').click();
    cell(calendar, '2026-11-10').click();
    let range = onSelect.mock.calls.at(-1).arguments[0];
    assert.equal(range.start.getDate(), 2);
    assert.equal(range.end.getDate(), 10);

    cell(calendar, '2026-11-09').click();
    cell(calendar, '2026-11-14').click();
    range = onSelect.mock.calls.at(-1).arguments[0];
    assert.equal(range.start.getDate(), 14, 'crossing a disabled day starts a new range');
    assert.equal(range.end, null);
});

test('legend renders a swatch with the class and the label as text', () => {
    const { calendar } = mount({
        legend: [
            { className: 'datepicker-day--muted', label: 'Holiday' },
            { className: 'datepicker-day--striped is-pending', label: '<b>Pending</b>' },
        ],
    });
    const items = calendar.querySelectorAll('.datepicker-legend-item');
    assert.equal(items.length, 2);
    assert.equal(items[1].textContent, '<b>Pending</b>');
    const swatch = items[1].querySelector('.datepicker-legend-swatch');
    assert.ok(swatch.classList.contains('is-pending'));
    assert.equal(swatch.getAttribute('aria-hidden'), 'true');

    calendar.querySelector('.datepicker-title-btn').click();
    assert.equal(calendar.querySelector('.datepicker-legend'), null, 'only in the day view');
});

test('without the new options the cells carry no marker classes, title or legend', () => {
    const { calendar } = mount();
    assert.equal(calendar.querySelectorAll('.datepicker-day--marked, [title], .datepicker-legend').length, 0);
    assert.equal(button(calendar, '2026-11-24').getAttribute('aria-label'), '24 November 2026');
    assert.equal(cell(calendar, '2026-11-24').textContent, '24');
});

// ── refresh() / setDayMarker() ───────────────────────────────────────────

test('refresh() re-renders with new marker data and keeps keyboard focus', () => {
    const holidays = new Map();
    const marker = (date) => holidays.get(date.getDate());
    const mounted = mount({ dayMarker: marker });
    const { picker, calendar } = mounted;
    openByKeyboard(mounted);
    press('ArrowRight');
    assert.equal(focusedDate(), '2026-11-06');

    holidays.set(26, { className: 'datepicker-day--muted', label: 'Feiertag' });
    picker.refresh();
    assert.ok(cell(calendar, '2026-11-26').classList.contains('datepicker-day--muted'));
    assert.equal(focusedDate(), '2026-11-06');
    assert.ok(isOpen(calendar));
});

test('setDayMarker() replaces the function and re-renders', () => {
    const { picker, calendar } = mount();
    picker.setDayMarker((date) => (date.getDate() === 1 ? { className: 'datepicker-day--accent' } : null));
    assert.ok(cell(calendar, '2026-11-01').classList.contains('datepicker-day--accent'));
    picker.setDayMarker(undefined);
    assert.equal(calendar.querySelectorAll('.datepicker-day--marked').length, 0);
});

test('accessible name uses locales.dayLabel', () => {
    const { calendar } = mount({
        initialDate: d(2026, 11, 1),
        locales: {
            days: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
            months: MONTHS_DE,
            dayLabel: (date) => `${date.getDate()}. ${MONTHS_DE[date.getMonth()]} ${date.getFullYear()}`,
        },
        dayMarker: (date) => (date.getDate() === 24 ? { label: 'Feiertag: Christtag' } : null),
    });
    assert.equal(button(calendar, '2026-12-24').getAttribute('aria-label'), '24. Dezember 2026, Feiertag: Christtag');
});

// ── Roles ────────────────────────────────────────────────────────────────

test('roles: dialog, grid, rows, gridcells with one tabbable day', () => {
    const { calendar } = mount({ locales: { days: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], months: MONTHS_DE, dialog: 'Datum wählen' } });
    assert.equal(calendar.getAttribute('role'), 'dialog');
    assert.equal(calendar.getAttribute('aria-modal'), 'true');
    assert.equal(calendar.getAttribute('aria-label'), 'Datum wählen');

    const grid = calendar.querySelector('[role="grid"]');
    assert.equal(grid.getAttribute('aria-label'), 'November 2026');
    assert.ok([...grid.children].every((row) => row.getAttribute('role') === 'row'));
    assert.equal(grid.querySelectorAll('[role="columnheader"]').length, 7);
    assert.equal(grid.querySelectorAll('[role="gridcell"] > button').length, 30);
    assert.equal(grid.querySelectorAll('button[tabindex="0"]').length, 1);
    assert.equal(button(calendar, '2026-11-05').getAttribute('aria-current'), 'date');
});

test('header buttons have localised names and are focusable buttons', () => {
    const { calendar } = mount({
        locales: {
            days: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
            months: MONTHS_DE,
            previous: 'Zurück',
            next: 'Weiter',
            chooseMonth: 'Monat wählen',
            chooseYear: 'Jahr wählen',
        },
    });
    const names = [...calendar.querySelectorAll('.datepicker-header button')].map((b) => b.getAttribute('aria-label'));
    assert.deepEqual(names, ['Zurück', 'November, Monat wählen', '2026, Jahr wählen', 'Weiter']);
    assert.ok([...calendar.querySelectorAll('button')].every((b) => b.type === 'button'));
});

// ── Focus on open / close ────────────────────────────────────────────────

test('open by keyboard focuses today', () => {
    const mounted = mount();
    openByKeyboard(mounted);
    assert.ok(isOpen(mounted.calendar));
    assert.equal(focusedDate(), '2026-11-05');
});

test('open by keyboard focuses the selected date before today', () => {
    const mounted = mount();
    cell(mounted.calendar, '2026-11-20').click();
    openByKeyboard(mounted);
    assert.equal(focusedDate(), '2026-11-20');
});

test('open by keyboard focuses the first enabled day when today is not shown', () => {
    const mounted = mount({ min: d(2027, 0, 4) });
    openByKeyboard(mounted);
    assert.equal(focusedDate(), '2027-01-04');
});

test('opening with Enter or Space only on a read-only input', () => {
    const mounted = mount();
    key(mounted.input, 'Enter');
    assert.ok(isOpen(mounted.calendar));

    const editable = mount();
    editable.input.readOnly = false;
    key(editable.input, ' ');
    assert.equal(isOpen(editable.calendar), false);
});

test('Escape closes and returns focus to the input', () => {
    const mounted = mount();
    openByKeyboard(mounted);
    const event = press('Escape');
    assert.equal(isOpen(mounted.calendar), false);
    assert.equal(document.activeElement, mounted.input);
    assert.ok(event.defaultPrevented);
});

test('mouse open keeps focus where it was', () => {
    const mounted = mount();
    mounted.input.focus();
    mounted.input.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    assert.ok(isOpen(mounted.calendar));
    assert.equal(document.activeElement, mounted.input);
});

// ── Keys ─────────────────────────────────────────────────────────────────

test('arrow keys move by day and week', () => {
    const mounted = mount();
    openByKeyboard(mounted);
    press('ArrowRight');
    assert.equal(focusedDate(), '2026-11-06');
    press('ArrowLeft');
    press('ArrowLeft');
    assert.equal(focusedDate(), '2026-11-04');
    press('ArrowDown');
    assert.equal(focusedDate(), '2026-11-11');
    press('ArrowUp');
    assert.equal(focusedDate(), '2026-11-04');
    assert.equal(mounted.calendar.querySelectorAll('.datepicker-day-button[tabindex="0"]').length, 1);
});

test('Home and End go to the start and end of the week (respects startDay)', () => {
    const sunday = mount();
    openByKeyboard(sunday);
    press('Home');
    assert.equal(focusedDate(), '2026-11-01');
    press('End');
    assert.equal(focusedDate(), '2026-11-07');
    press('Escape');

    const monday = mount({ startDay: 1 });
    openByKeyboard(monday);
    press('Home');
    assert.equal(focusedDate(), '2026-11-02');
    press('End');
    assert.equal(focusedDate(), '2026-11-08');
});

test('PageUp/PageDown change the month, with Shift the year', () => {
    const mounted = mount();
    openByKeyboard(mounted);
    press('PageDown');
    assert.equal(focusedDate(), '2026-12-05');
    assert.equal(shownMonth(mounted.calendar), 'December 2026');
    press('PageUp');
    press('PageUp');
    assert.equal(focusedDate(), '2026-10-05');
    press('PageDown', { shiftKey: true });
    assert.equal(focusedDate(), '2027-10-05');
    press('PageUp', { shiftKey: true });
    assert.equal(focusedDate(), '2026-10-05');
});

test('PageDown clamps to the last day of a shorter month', () => {
    const mounted = mount({ initialDate: d(2027, 0, 1) });
    cell(mounted.calendar, '2027-01-31').click();
    openByKeyboard(mounted);
    press('PageDown');
    assert.equal(focusedDate(), '2027-02-28');
});

test('moving off the visible month re-renders and keeps focus on the target', () => {
    const mounted = mount();
    openByKeyboard(mounted);
    press('Home');
    press('ArrowLeft');
    assert.equal(shownMonth(mounted.calendar), 'October 2026');
    assert.equal(focusedDate(), '2026-10-31');
    assert.ok(mounted.calendar.contains(document.activeElement));
});

test('keys do not leave the min/max months', () => {
    const mounted = mount({ min: d(2026, 10, 3), max: d(2026, 10, 20) });
    openByKeyboard(mounted);
    press('PageUp');
    assert.equal(focusedDate(), '2026-11-05');
    press('PageDown');
    assert.equal(focusedDate(), '2026-11-05');
    press('Home');
    assert.equal(focusedDate(), '2026-11-01', 'disabled days may receive focus');
});

test('Enter and Space select the focused day', () => {
    const onSelect = mock.fn();
    const mounted = mount({ onSelect });
    openByKeyboard(mounted);
    press('ArrowRight');
    press('Enter');
    assert.equal(onSelect.mock.calls.at(-1).arguments[0].getTime(), d(2026, 10, 6).getTime());
    assert.equal(isOpen(mounted.calendar), false);
    assert.equal(document.activeElement, mounted.input);

    openByKeyboard(mounted);
    assert.equal(focusedDate(), '2026-11-06');
    press('ArrowRight');
    press(' ');
    assert.equal(onSelect.mock.calls.at(-1).arguments[0].getDate(), 7);
});

test('Enter on a disabled day does nothing', () => {
    const onSelect = mock.fn();
    const mounted = mount({ onSelect, dayMarker: (date) => (date.getDate() === 6 ? { disabled: true } : null) });
    openByKeyboard(mounted);
    press('ArrowRight');
    assert.equal(focusedDate(), '2026-11-06');
    press('Enter');
    assert.equal(onSelect.mock.callCount(), 0);
    assert.ok(isOpen(mounted.calendar));
});

test('range by keyboard: first Enter sets the start, second the end', () => {
    const onSelect = mock.fn();
    const mounted = mount({ mode: 'range', onSelect });
    openByKeyboard(mounted);
    press('Enter');
    assert.ok(isOpen(mounted.calendar));
    assert.equal(focusedDate(), '2026-11-05', 'focus stays on the start');
    assert.ok(cell(mounted.calendar, '2026-11-05').classList.contains('selected'));

    press('ArrowDown');
    press('ArrowRight');
    press('Enter');
    const range = onSelect.mock.calls.at(-1).arguments[0];
    assert.equal(range.start.getDate(), 5);
    assert.equal(range.end.getDate(), 13);
    assert.equal(isOpen(mounted.calendar), false);
    assert.equal(document.activeElement, mounted.input);
});

test('Tab cycles inside the dialog', () => {
    const mounted = mount();
    openByKeyboard(mounted);
    const { calendar } = mounted;
    const tabbables = [...calendar.querySelectorAll('button:not(:disabled):not([tabindex="-1"])')];
    assert.equal(tabbables.at(-1), document.activeElement, 'the day is the last tab stop');

    press('Tab');
    assert.equal(document.activeElement, tabbables[0]);
    press('Tab', { shiftKey: true });
    assert.equal(focusedDate(), '2026-11-05');
});

test('header buttons by keyboard keep focus after re-render', () => {
    const mounted = mount();
    openByKeyboard(mounted);
    const nextBtn = mounted.calendar.querySelectorAll('.datepicker-nav')[1];
    nextBtn.focus();
    nextBtn.click();
    assert.equal(shownMonth(mounted.calendar), 'December 2026');
    assert.equal(document.activeElement.dataset.focusKey, 'next');

    const monthBtn = mounted.calendar.querySelector('[data-focus-key="month-title"]');
    monthBtn.focus();
    monthBtn.click();
    assert.ok(document.activeElement.classList.contains('datepicker-month'));
    assert.ok(document.activeElement.classList.contains('selected'));
    document.activeElement.click();
    assert.ok(focusedDate(), 'back in the day grid');
});

test('the live region announces the shown month when it changes', () => {
    const mounted = mount();
    const live = mounted.calendar.querySelector('.datepicker-live');
    assert.equal(live.getAttribute('aria-live'), 'polite');
    openByKeyboard(mounted);
    assert.equal(live.textContent, 'November 2026');
    press('PageDown');
    assert.equal(live.textContent, 'December 2026');
    assert.equal(mounted.calendar.querySelectorAll('.datepicker-live').length, 1);
});

// ── Inside modals ────────────────────────────────────────────────────────

test('inside a basix Modal: popup mounts in the modal, Escape closes only the calendar', () => {
    const modal = new Modal({ content: '<p>Form</p>' });
    modal.show();
    const wrapper = document.querySelector('.modal-wrapper');
    const mounted = mount({}, wrapper.querySelector('.modal'));
    openByKeyboard(mounted);

    const seenByPage = mock.fn();
    document.addEventListener('keydown', seenByPage);
    assert.equal(mounted.calendar.parentElement, wrapper);

    press('Escape');
    assert.equal(isOpen(mounted.calendar), false);
    assert.ok(modal.isVisible(), 'modal stays open');
    assert.equal(seenByPage.mock.callCount(), 0);
    assert.equal(document.activeElement, mounted.input);

    press('Escape');
    assert.equal(seenByPage.mock.callCount(), 1, 'next Escape reaches the modal again');

    document.removeEventListener('keydown', seenByPage);
    modal.destroy();
    wrapper.remove();
});

test('inside a <dialog>: popup mounts in the dialog and moves back to body outside it', () => {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.appendChild(dialog);
    const mounted = mount({}, dialog);
    mounted.input.click();
    assert.equal(mounted.calendar.parentElement, dialog);
    mounted.input.click();

    document.body.appendChild(mounted.input);
    mounted.input.click();
    assert.equal(mounted.calendar.parentElement, document.body);
    dialog.remove();
});

// ── axe ──────────────────────────────────────────────────────────────────

const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');

const runAxe = async (context) => {
    const result = await axe.run(context, {
        rules: {
            'label-content-name-mismatch': { enabled: true },
            // jsdom has no layout, so contrast cannot be computed here.
            'color-contrast': { enabled: false },
        },
    });
    // Skip nodes where axe itself failed (it needs a canvas for single-glyph text, which jsdom lacks).
    const nameMismatch = result.incomplete
        .filter((v) => v.id === 'label-content-name-mismatch')
        .map((v) => ({ ...v, nodes: v.nodes.filter((n) => !n.none.some((c) => c.data?.name === 'TypeError')) }))
        .filter((v) => v.nodes.length > 0);
    return [...result.violations, ...nameMismatch].map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
};

// axe cannot decide label-in-name for digit-only text, so check it directly as well.
const labelInName = (calendar) =>
    [...calendar.querySelectorAll('.datepicker-day-button')]
        .filter((b) => !b.getAttribute('aria-label').startsWith(`${b.textContent} `))
        .map((b) => b.dataset.date);

for (const theme of ['light', 'dark']) {
    test(`axe: no violations in the open calendar (${theme})`, async () => {
        mock.timers.reset();
        document.documentElement.dataset.theme = theme;
        const style = document.createElement('style');
        style.textContent = css;
        document.head.appendChild(style);

        const mounted = mount({
            mode: 'range',
            startDay: 1,
            timePicker: false,
            initialDate: d(2026, 11, 1),
            dayMarker: (date) => {
                if (date.getDate() === 24) return { className: 'datepicker-day--muted', label: 'Holiday' };
                if (date.getDate() === 9) return { className: 'datepicker-day--striped', label: 'Pending', disabled: true };
                return null;
            },
            legend: [{ className: 'datepicker-day--muted', label: 'Holiday' }],
        });
        cell(mounted.calendar, '2026-12-03').click();
        cell(mounted.calendar, '2026-12-07').click();
        openByKeyboard(mounted);

        const violations = await runAxe(mounted.calendar);
        style.remove();
        assert.deepEqual(violations, []);
        assert.deepEqual(labelInName(mounted.calendar), []);

        mounted.calendar.querySelector('[data-focus-key="month-title"]').click();
        assert.deepEqual(await runAxe(mounted.calendar), []);
    });
}
