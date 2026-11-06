import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { root } from './helpers.mjs';
import { DatePicker } from '../js/datepicker.js';

const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

let pickers = [];

afterEach(() => {
    pickers.forEach((p) => p.destroy());
    pickers = [];
});

const mount = (options = {}) => {
    const input = document.createElement('input');
    root().appendChild(input);
    pickers.push(new DatePicker(input, options));
    return { input, calendar: [...document.querySelectorAll('.datepicker')].at(-1) };
};

const navLabels = (calendar) => [...calendar.querySelectorAll('.datepicker-nav')].map((b) => b.getAttribute('aria-label'));
const setText = (calendar) => calendar.querySelector('.datepicker-set-btn').textContent;

test('defaults: English button text and navigation labels', () => {
    const { calendar } = mount({ timePicker: true });
    assert.equal(setText(calendar), 'Set');
    assert.deepEqual(navLabels(calendar), ['Previous', 'Next']);
});

test('locales with only days and months keep the default labels', () => {
    const { calendar } = mount({ timePicker: true, locales: { days: DAYS, months: MONTHS } });
    assert.equal(setText(calendar), 'Set');
    assert.deepEqual(navLabels(calendar), ['Previous', 'Next']);
    assert.ok(calendar.textContent.includes('So'));
});

test('custom labels are used', () => {
    const { calendar } = mount({ timePicker: true, locales: { days: DAYS, months: MONTHS, set: 'Übernehmen', previous: 'Zurück', next: 'Weiter' } });
    assert.equal(setText(calendar), 'Übernehmen');
    assert.deepEqual(navLabels(calendar), ['Zurück', 'Weiter']);
});

test('single labels can be set on their own', () => {
    const { calendar } = mount({ timePicker: true, locales: { days: DAYS, months: MONTHS, next: 'Weiter' } });
    assert.equal(setText(calendar), 'Set');
    assert.deepEqual(navLabels(calendar), ['Previous', 'Weiter']);
});

test('labels survive a re-render and apply in the month and year views', () => {
    const { input, calendar } = mount({ locales: { days: DAYS, months: MONTHS, previous: 'Zurück', next: 'Weiter' } });
    input.click();
    assert.deepEqual(navLabels(calendar), ['Zurück', 'Weiter']);
    calendar.querySelectorAll('.datepicker-title-btn')[0].click();
    assert.deepEqual(navLabels(calendar), ['Zurück', 'Weiter']);
    calendar.querySelector('.datepicker-title-btn').click();
    assert.deepEqual(navLabels(calendar), ['Zurück', 'Weiter']);
});
