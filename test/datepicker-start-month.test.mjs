import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { root } from './helpers.mjs';
import { DatePicker } from '../js/datepicker.js';

const NOW = new Date(2026, 10, 6, 14, 37);
const d = (year, month, day) => new Date(year, month, day);

let pickers = [];

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));

afterEach(() => {
    pickers.forEach((p) => p.picker.destroy());
    pickers = [];
    mock.timers.reset();
});

const mount = (options = {}) => {
    const input = document.createElement('input');
    root().appendChild(input);
    const picker = new DatePicker(input, options);
    const calendar = [...document.querySelectorAll('.datepicker')].at(-1);
    const mounted = { picker, input, calendar };
    pickers.push(mounted);
    return mounted;
};

const shownMonth = (calendar) => [...calendar.querySelectorAll('.datepicker-title-btn')].map((b) => b.textContent).join(' ');
const dayCell = (calendar, day) => [...calendar.querySelectorAll('.datepicker-day:not(.other-month)')].find((c) => c.textContent === String(day));
const nav = (calendar, index) => calendar.querySelectorAll('.datepicker-nav')[index].click();
const next = (calendar) => nav(calendar, 1);
const open = ({ input }) => input.click();
const close = ({ input }) => input.click();

// ── Start month ──────────────────────────────────────────────────────────

test('today before min: opens the month of min', () => {
    const { calendar } = mount({ min: d(2026, 11, 5), max: d(2026, 11, 18) });
    assert.equal(shownMonth(calendar), 'December 2026');
    assert.equal(dayCell(calendar, 5).classList.contains('disabled'), false);
    assert.equal(dayCell(calendar, 4).classList.contains('disabled'), true);
});

test('today after max: opens the month of max', () => {
    const { calendar } = mount({ min: d(2026, 0, 10), max: d(2026, 2, 20) });
    assert.equal(shownMonth(calendar), 'March 2026');
});

test('only min or only max set: the single limit still applies', () => {
    assert.equal(shownMonth(mount({ min: d(2027, 1, 1) }).calendar), 'February 2027');
    assert.equal(shownMonth(mount({ max: d(2025, 4, 31) }).calendar), 'May 2025');
});

test('today inside the range: opens the current month', () => {
    const { calendar } = mount({ min: d(2026, 8, 1), max: d(2027, 0, 31) });
    assert.equal(shownMonth(calendar), 'November 2026');
});

test('today in the month of min but before it: stays in that month', () => {
    const { calendar } = mount({ min: d(2026, 10, 20), max: d(2026, 11, 20) });
    assert.equal(shownMonth(calendar), 'November 2026');
});

test('no limits and no initialDate: opens the current month', () => {
    const { calendar } = mount();
    assert.equal(shownMonth(calendar), 'November 2026');
    assert.equal(dayCell(calendar, 6).classList.contains('today'), true);
});

// ── initialDate ──────────────────────────────────────────────────────────

test('initialDate: opens that month', () => {
    const { calendar } = mount({ initialDate: d(2027, 2, 15) });
    assert.equal(shownMonth(calendar), 'March 2027');
});

test('initialDate inside the range wins over the clamped today', () => {
    const { calendar } = mount({ initialDate: d(2027, 1, 1), min: d(2026, 11, 5), max: d(2027, 2, 18) });
    assert.equal(shownMonth(calendar), 'February 2027');
});

test('initialDate before min is moved to the month of min', () => {
    const { calendar } = mount({ initialDate: d(2026, 0, 1), min: d(2026, 11, 5), max: d(2026, 11, 18) });
    assert.equal(shownMonth(calendar), 'December 2026');
});

test('initialDate after max is moved to the month of max', () => {
    const { calendar } = mount({ initialDate: d(2030, 0, 1), min: d(2026, 11, 5), max: d(2026, 11, 18) });
    assert.equal(shownMonth(calendar), 'December 2026');
});

test('invalid initialDate falls back to today', () => {
    const { calendar } = mount({ initialDate: new Date('nope') });
    assert.equal(shownMonth(calendar), 'November 2026');
});

// ── Selected date ────────────────────────────────────────────────────────

test('selected date: reopening shows its month, not the last navigated one', () => {
    const mounted = mount();
    const { calendar } = mounted;
    open(mounted);
    dayCell(calendar, 12).click();
    open(mounted);
    next(calendar);
    next(calendar);
    assert.equal(shownMonth(calendar), 'January 2027');
    close(mounted);
    open(mounted);
    assert.equal(shownMonth(calendar), 'November 2026');
    assert.equal(dayCell(calendar, 12).classList.contains('selected'), true);
});

test('selected date wins over initialDate', () => {
    const mounted = mount({ initialDate: d(2027, 2, 1) });
    const { calendar } = mounted;
    open(mounted);
    next(calendar);
    dayCell(calendar, 3).click();
    assert.equal(shownMonth(calendar), 'April 2027');
    open(mounted);
    calendar.querySelectorAll('.datepicker-nav')[0].click();
    close(mounted);
    open(mounted);
    assert.equal(shownMonth(calendar), 'April 2027');
});

test('range mode: reopening shows the month of the range start', () => {
    const mounted = mount({ mode: 'range' });
    const { calendar } = mounted;
    open(mounted);
    dayCell(calendar, 10).click();
    next(calendar);
    dayCell(calendar, 20).click();
    open(mounted);
    assert.equal(shownMonth(calendar), 'November 2026');
});

test('no selection: reopening keeps the last navigated month', () => {
    const mounted = mount();
    const { calendar } = mounted;
    open(mounted);
    next(calendar);
    close(mounted);
    open(mounted);
    assert.equal(shownMonth(calendar), 'December 2026');
});

// ── Year view, time and today ────────────────────────────────────────────

test('yearRangeStart matches the start year, also across a 12-year page', () => {
    const { picker, calendar } = mount({ min: d(2035, 5, 1) });
    assert.equal(picker.yearRangeStart, 2028);
    calendar.querySelectorAll('.datepicker-title-btn')[1].click();
    assert.equal(calendar.querySelector('.datepicker-title span').textContent, '2028 - 2039');
    assert.equal(calendar.querySelector('.datepicker-year.selected').textContent, '2035');
});

test('time defaults stay at the current time when the start month moves', () => {
    const { calendar } = mount({ timePicker: true, initialDate: d(2027, 2, 15), min: d(2027, 0, 1) });
    assert.equal(shownMonth(calendar), 'March 2027');
    const [hours, minutes] = [...calendar.querySelectorAll('.datepicker-clock-display-segment')].map((s) => s.textContent);
    assert.equal(hours, '14');
    assert.equal(minutes, '37');
});

test('today marker stays on the real today', () => {
    const { calendar } = mount({ min: d(2026, 11, 5), max: d(2026, 11, 18) });
    assert.equal(calendar.querySelector('.datepicker-day.today'), null);
    const nowMonth = mount({ initialDate: d(2026, 10, 1) });
    assert.equal(nowMonth.calendar.querySelector('.datepicker-day.today').textContent, '6');
});

test('navigation is bounded in the clamped month', () => {
    const { calendar } = mount({ min: d(2026, 11, 5), max: d(2026, 11, 18) });
    const [prev, nextBtn] = calendar.querySelectorAll('.datepicker-nav');
    assert.equal(prev.disabled, true);
    assert.equal(nextBtn.disabled, true);
});

// ── Limits changed after creation ────────────────────────────────────────

test('mutated min Date: opening moves the view back into the range', () => {
    const min = d(2026, 8, 1);
    const mounted = mount({ min });
    const { calendar } = mounted;
    assert.equal(shownMonth(calendar), 'November 2026');
    min.setFullYear(2027, 1, 10);
    open(mounted);
    assert.equal(shownMonth(calendar), 'February 2027');
    assert.equal(dayCell(calendar, 9).classList.contains('disabled'), true);
    assert.equal(dayCell(calendar, 10).classList.contains('disabled'), false);
});

test('mutated max Date inside the shown month: disabled days are refreshed', () => {
    const max = d(2026, 11, 31);
    const mounted = mount({ max });
    const { calendar } = mounted;
    max.setMonth(10, 20);
    open(mounted);
    assert.equal(shownMonth(calendar), 'November 2026');
    assert.equal(dayCell(calendar, 21).classList.contains('disabled'), true);
});
