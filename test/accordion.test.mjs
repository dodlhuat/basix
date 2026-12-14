import { test } from 'node:test';
import assert from 'node:assert/strict';
import { root } from './helpers.mjs';
import { Accordion } from '../js/accordion.js';

const markup = (type) => `
    <div class="accordion">
        <div class="accordion-item">
            <input type="${type}" name="g" id="a1" class="accordion-toggle" checked/>
            <label class="accordion-header" for="a1">First</label>
            <div class="accordion-content"><div class="accordion-body"><p>1</p></div></div>
        </div>
        <div class="accordion-item">
            <input type="${type}" name="g" id="a2" class="accordion-toggle"/>
            <label class="accordion-header" for="a2"><strong>Second</strong></label>
            <div class="accordion-content"><div class="accordion-body"><p>2</p></div></div>
        </div>
    </div>`;

const mount = (type) => {
    const el = root();
    el.innerHTML = markup(type);
    return { el, accordion: new Accordion(el.querySelector('.accordion')) };
};

test('headers become buttons with aria-expanded and aria-controls; inputs leave the tab order', () => {
    const { el, accordion } = mount('checkbox');
    const buttons = el.querySelectorAll('button.accordion-header');
    assert.equal(buttons.length, 2);
    assert.equal(el.querySelectorAll('label.accordion-header').length, 0);
    assert.deepEqual([...buttons].map((b) => b.getAttribute('aria-expanded')), ['true', 'false']);
    assert.equal(buttons[1].querySelector('strong')?.textContent, 'Second', 'label content is kept');
    const panel = document.getElementById(buttons[0].getAttribute('aria-controls'));
    assert.ok(panel?.classList.contains('accordion-content'));
    assert.equal(el.querySelector('#a1').tabIndex, -1);
    assert.equal(el.querySelector('#a1').getAttribute('aria-hidden'), 'true');
    accordion.destroy();
});

test('clicking a checkbox header toggles only that section', () => {
    const { el, accordion } = mount('checkbox');
    const [first, second] = el.querySelectorAll('button.accordion-header');
    second.click();
    assert.equal(el.querySelector('#a2').checked, true);
    assert.deepEqual([first.getAttribute('aria-expanded'), second.getAttribute('aria-expanded')], ['true', 'true']);
    first.click();
    assert.equal(first.getAttribute('aria-expanded'), 'false');
    accordion.destroy();
});

test('radio accordions keep one section open and the open one can be closed', () => {
    const { el, accordion } = mount('radio');
    const [first, second] = el.querySelectorAll('button.accordion-header');
    second.click();
    assert.deepEqual([first.getAttribute('aria-expanded'), second.getAttribute('aria-expanded')], ['false', 'true']);
    second.click();
    assert.equal(second.getAttribute('aria-expanded'), 'false');
    assert.equal(el.querySelector('#a2').checked, false);
    accordion.toggle(0, true);
    assert.equal(first.getAttribute('aria-expanded'), 'true');
    accordion.destroy();
});

test('destroy restores the CSS-only markup', () => {
    const { el, accordion } = mount('checkbox');
    accordion.destroy();
    assert.equal(el.querySelectorAll('label.accordion-header').length, 2);
    assert.equal(el.querySelectorAll('button.accordion-header').length, 0);
    assert.equal(el.querySelector('#a1').hasAttribute('tabindex'), false);
});
