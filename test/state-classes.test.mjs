import { test } from 'node:test';
import assert from 'node:assert/strict';
import { root } from './helpers.mjs';
import { setState, hasState } from '../js/utils.js';
import { Tabs } from '../js/tabs.js';

test('setState sets the is-* class and the legacy class together', () => {
    const el = root();
    setState(el, 'open', true);
    assert.ok(el.classList.contains('is-open'));
    assert.ok(el.classList.contains('open'));
    setState(el, 'open', false);
    assert.ok(!el.classList.contains('is-open'));
    assert.ok(!el.classList.contains('open'));
});

test('setState and hasState accept a different legacy class name', () => {
    const el = root();
    setState(el, 'visible', true, 'show');
    assert.deepEqual([...el.classList].sort(), ['is-visible', 'show']);
    assert.ok(hasState(el, 'visible', 'show'));
});

test('hasState recognises either class, so markup written with the old class still counts', () => {
    const el = root();
    el.className = 'active';
    assert.ok(hasState(el, 'active'));
    el.className = 'is-active';
    assert.ok(hasState(el, 'active'));
    el.className = '';
    assert.ok(!hasState(el, 'active'));
});

test('Tabs marks the active tab and panel with is-active and active', () => {
    const el = root();
    el.innerHTML = `
        <div class="tabs">
            <ul class="tab-list"><li class="tab-item">A</li><li class="tab-item">B</li></ul>
            <div class="tab-panel">1</div><div class="tab-panel">2</div>
        </div>`;
    const tabs = new Tabs(el.querySelector('.tabs'));
    tabs.activateTab(1);
    const [, second] = el.querySelectorAll('.tab-item');
    const [firstPanel, secondPanel] = el.querySelectorAll('.tab-panel');
    assert.ok(second.classList.contains('is-active') && second.classList.contains('active'));
    assert.ok(secondPanel.classList.contains('is-active'));
    assert.ok(!firstPanel.classList.contains('is-active') && !firstPanel.classList.contains('active'));
});
