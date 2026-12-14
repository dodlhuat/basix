import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { root } from './helpers.mjs';
import { FocusTrap, RovingFocus, getFocusable, pushDismiss, announce } from '../js/a11y.js';

const key = (target, name, init = {}) => {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
};

const html = (markup) => {
    const el = root();
    el.innerHTML = markup;
    return el;
};

const cleanup = [];
afterEach(() => {
    cleanup.splice(0).forEach((fn) => fn());
    document.body.innerHTML = '';
});

// ── getFocusable ─────────────────────────────────────────────────────────

test('getFocusable skips disabled, hidden, inert and tabindex=-1 elements', () => {
    const el = html(`
        <button id="a">a</button>
        <button disabled>x</button>
        <a>no href</a>
        <a href="#" id="b">b</a>
        <input type="hidden">
        <div hidden><button>x</button></div>
        <div inert><button>x</button></div>
        <span tabindex="-1">x</span>
        <span tabindex="0" id="c">c</span>
        <button aria-hidden="true">x</button>
    `);
    assert.deepEqual(
        getFocusable(el).map((e) => e.id),
        ['a', 'b', 'c'],
    );
});

// ── FocusTrap ────────────────────────────────────────────────────────────

test('FocusTrap focuses the first focusable element and returns focus to the opener', () => {
    const page = html('<button id="opener">open</button><div id="dialog"><p>text</p><button id="first">1</button><button id="last">2</button></div>');
    const opener = page.querySelector('#opener');
    opener.focus();

    const trap = new FocusTrap(page.querySelector('#dialog'));
    trap.activate();
    assert.equal(document.activeElement.id, 'first');
    assert.equal(trap.isActive(), true);

    trap.deactivate();
    assert.equal(document.activeElement, opener);
    assert.equal(trap.isActive(), false);
});

test('FocusTrap wraps Tab and Shift+Tab at the edges', () => {
    const page = html('<div id="dialog"><button id="first">1</button><button id="last">2</button></div>');
    const trap = new FocusTrap(page.querySelector('#dialog'));
    trap.activate();
    cleanup.push(() => trap.deactivate());

    page.querySelector('#last').focus();
    const forward = key(document.activeElement, 'Tab');
    assert.equal(forward.defaultPrevented, true);
    assert.equal(document.activeElement.id, 'first');

    const back = key(document.activeElement, 'Tab', { shiftKey: true });
    assert.equal(back.defaultPrevented, true);
    assert.equal(document.activeElement.id, 'last');

    page.querySelector('#first').focus();
    const middle = key(document.activeElement, 'Tab');
    assert.equal(middle.defaultPrevented, true, 'the trap moves focus itself, so a browser that skips buttons cannot leave');
    assert.equal(document.activeElement.id, 'last');
});

test('FocusTrap treats a radio group as one Tab stop', () => {
    const page = html(`<div id="dialog">
        <button id="before">a</button>
        <input type="radio" name="size" id="s"/><input type="radio" name="size" id="m" checked/><input type="radio" name="size" id="l"/>
        <button id="after">b</button></div>`);
    const trap = new FocusTrap(page.querySelector('#dialog'));
    trap.activate();
    cleanup.push(() => trap.deactivate());

    page.querySelector('#before').focus();
    key(document.activeElement, 'Tab');
    assert.equal(document.activeElement.id, 'm', 'the checked radio is the stop');
    key(document.activeElement, 'Tab');
    assert.equal(document.activeElement.id, 'after');
    key(document.activeElement, 'Tab', { shiftKey: true });
    assert.equal(document.activeElement.id, 'm');
});

test('FocusTrap focuses the container when it has nothing focusable', () => {
    const page = html('<div id="dialog"><p>Only text</p></div>');
    const dialog = page.querySelector('#dialog');
    const trap = new FocusTrap(dialog);
    trap.activate();
    cleanup.push(() => trap.deactivate());

    assert.equal(document.activeElement, dialog);
    assert.equal(dialog.getAttribute('tabindex'), '-1');
    assert.equal(key(dialog, 'Tab').defaultPrevented, true);
});

test('FocusTrap honours initialFocus as element, selector or null', () => {
    const page = html('<div id="dialog"><button id="a">a</button><button id="b">b</button></div>');
    const dialog = page.querySelector('#dialog');

    const bySelector = new FocusTrap(dialog, { initialFocus: '#b' });
    bySelector.activate();
    assert.equal(document.activeElement.id, 'b');
    bySelector.deactivate();

    const byNull = new FocusTrap(dialog, { initialFocus: null });
    byNull.activate();
    assert.equal(document.activeElement, dialog);
    byNull.deactivate();
});

test('FocusTrap pulls focus back when it escapes, and only the topmost trap acts', () => {
    const page = html('<button id="outside">out</button><div id="outer"><button id="o1">o</button><div id="inner"><button id="i1">i</button></div></div>');
    const outer = new FocusTrap(page.querySelector('#outer'));
    outer.activate();
    const inner = new FocusTrap(page.querySelector('#inner'));
    inner.activate();
    cleanup.push(() => {
        inner.deactivate();
        outer.deactivate();
    });

    page.querySelector('#outside').focus();
    assert.equal(document.activeElement.id, 'i1', 'the inner (topmost) trap takes focus back');

    inner.deactivate();
    page.querySelector('#outside').focus();
    assert.equal(document.activeElement.id, 'o1', 'after release the outer trap is active again');
});

test('FocusTrap does not take focus back on deactivate when focus is elsewhere', () => {
    const page = html('<button id="opener">open</button><div id="first"><button>1</button></div><div id="second"><button id="s1">2</button></div>');
    page.querySelector('#opener').focus();
    const first = new FocusTrap(page.querySelector('#first'));
    first.activate();
    const second = new FocusTrap(page.querySelector('#second'));
    second.activate();
    cleanup.push(() => second.deactivate());

    first.deactivate();
    assert.equal(document.activeElement.id, 's1', 'focus stays in the trap that is still open');
});

test('FocusTrap with returnFocus: false leaves focus alone', () => {
    const page = html('<button id="opener">open</button><div id="dialog"><button id="in">1</button></div>');
    page.querySelector('#opener').focus();
    const trap = new FocusTrap(page.querySelector('#dialog'), { returnFocus: false });
    trap.activate();
    trap.deactivate();
    assert.equal(document.activeElement.id, 'in');
});

// ── pushDismiss ──────────────────────────────────────────────────────────

test('pushDismiss runs only the topmost handler and unregisters cleanly', () => {
    const calls = [];
    const releaseOuter = pushDismiss(() => calls.push('outer'));
    const releaseInner = pushDismiss(() => calls.push('inner'));

    const first = key(document.body, 'Escape');
    assert.deepEqual(calls, ['inner']);
    assert.equal(first.defaultPrevented, true);

    releaseInner();
    key(document.body, 'Escape');
    assert.deepEqual(calls, ['inner', 'outer']);

    releaseOuter();
    const none = key(document.body, 'Escape');
    assert.deepEqual(calls, ['inner', 'outer']);
    assert.equal(none.defaultPrevented, false);
});

test('pushDismiss ignores Escape that another handler already consumed', () => {
    const calls = [];
    const release = pushDismiss(() => calls.push('overlay'));
    cleanup.push(release);

    const field = html('<input>').querySelector('input');
    field.addEventListener('keydown', (e) => e.preventDefault(), { once: true });
    key(field, 'Escape');
    assert.deepEqual(calls, []);

    key(field, 'Escape');
    assert.deepEqual(calls, ['overlay']);
});

// ── RovingFocus ──────────────────────────────────────────────────────────

test('RovingFocus keeps one Tab stop and moves it with arrows, Home and End', () => {
    const list = html('<div role="toolbar"><button>a</button><button disabled>x</button><button>b</button><button>c</button></div>').firstElementChild;
    const roving = new RovingFocus(list, { selector: 'button', orientation: 'horizontal' });
    cleanup.push(() => roving.destroy());
    const [a, , b, c] = list.querySelectorAll('button');

    assert.deepEqual([a.tabIndex, b.tabIndex, c.tabIndex], [0, -1, -1]);

    a.focus();
    assert.equal(key(a, 'ArrowRight').defaultPrevented, true);
    assert.equal(document.activeElement, b, 'disabled items are skipped');
    assert.deepEqual([a.tabIndex, b.tabIndex, c.tabIndex], [-1, 0, -1]);

    key(b, 'End');
    assert.equal(document.activeElement, c);
    key(c, 'ArrowRight');
    assert.equal(document.activeElement, a, 'wraps by default');
    key(a, 'ArrowLeft');
    assert.equal(document.activeElement, c);
    key(c, 'Home');
    assert.equal(document.activeElement, a);

    assert.equal(key(a, 'ArrowDown').defaultPrevented, false, 'vertical keys are ignored for a horizontal group');
});

test('RovingFocus without loop stops at the ends and reports moves', () => {
    const list = html('<ul><li tabindex="0">a</li><li>b</li></ul>').firstElementChild;
    const moved = [];
    const roving = new RovingFocus(list, { selector: 'li', orientation: 'vertical', loop: false, onMove: (item) => moved.push(item.textContent) });
    cleanup.push(() => roving.destroy());
    const [a, b] = list.querySelectorAll('li');

    a.focus();
    key(a, 'ArrowUp');
    assert.equal(document.activeElement, a);
    key(a, 'ArrowDown');
    key(b, 'ArrowDown');
    assert.equal(document.activeElement, b);
    assert.deepEqual(moved, ['a', 'b', 'b']);
});

test('RovingFocus follows focus set by mouse or code', () => {
    const list = html('<div><button>a</button><button>b</button></div>').firstElementChild;
    const roving = new RovingFocus(list, { selector: 'button' });
    cleanup.push(() => roving.destroy());
    const [a, b] = list.querySelectorAll('button');

    b.focus();
    assert.deepEqual([a.tabIndex, b.tabIndex], [-1, 0]);
});

// ── announce ─────────────────────────────────────────────────────────────

test('announce writes into a shared, visually hidden live region', async () => {
    announce('Saved');
    const region = document.querySelector('.visually-hidden[aria-live="polite"]');
    assert.ok(region);
    assert.equal(region.getAttribute('aria-atomic'), 'true');
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(region.textContent, 'Saved');

    announce('Failed', 'assertive');
    assert.ok(document.querySelector('.visually-hidden[aria-live="assertive"]'));
    assert.equal(document.querySelectorAll('.visually-hidden[aria-live="polite"]').length, 1);
});
