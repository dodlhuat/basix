import { test } from 'node:test';
import assert from 'node:assert/strict';
import { root } from './helpers.mjs';
import { Table } from '../js/table.js';
import { CodeViewer } from '../js/code-viewer.js';
import { Lightbox } from '../js/lightbox.js';

const rows = Array.from({ length: 12 }, (_, i) => ({ name: `Row ${i + 1}` }));

test('Table uses translated labels and keeps English defaults for the rest', () => {
    const el = root();
    new Table(el, {
        data: rows,
        columns: [{ key: 'name', label: 'Name' }],
        pageSize: 5,
        labels: {
            search: 'Suchen…',
            info: (from, to, total) => `${from}–${to} von ${total}`,
            previous: 'Zurück',
            page: (n) => `Seite ${n}`,
        },
    });
    assert.equal(el.querySelector('.search-input').placeholder, 'Suchen…');
    assert.equal(el.querySelector('.search-input').getAttribute('aria-label'), 'Search table');
    assert.equal(el.querySelector('.pagination-info').textContent, '1–5 von 12');
    const buttons = [...el.querySelectorAll('.page-btn')];
    assert.equal(buttons[0].textContent, 'Zurück');
    assert.equal(buttons[1].getAttribute('aria-label'), 'Seite 1');
    assert.equal(buttons.at(-1).textContent, 'Next');
});

test('CodeViewer copy button and code area take labels', () => {
    const el = root();
    new CodeViewer(el, 'let a = 1;', 'js', { labels: { copy: 'Kopieren', code: (lang) => `Code (${lang})` } });
    assert.equal(el.querySelector('.copy-button').textContent, 'Kopieren');
    assert.equal(el.querySelector('.code-content').getAttribute('aria-label'), 'Code (js)');
});

test('Lightbox dialog and buttons take labels', () => {
    const box = new Lightbox({ images: [{ src: 'a.jpg' }, { src: 'b.jpg' }], labels: { dialog: 'Bildansicht', next: 'Nächstes Bild' } });
    box.show();
    const wrapper = document.querySelector('.lightbox-wrapper');
    assert.equal(wrapper.getAttribute('aria-label'), 'Bildansicht');
    assert.equal(wrapper.querySelector('.lightbox-next').getAttribute('aria-label'), 'Nächstes Bild');
    assert.equal(wrapper.querySelector('.lightbox-prev').getAttribute('aria-label'), 'Previous image');
    box.hide();
});
