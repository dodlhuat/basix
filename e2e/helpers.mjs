import { readdirSync, readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const AXE_PATH = join(ROOT, 'node_modules/axe-core/axe.min.js');
const RESULTS_DIR = join(ROOT, 'e2e/.results');
const BASELINE_PATH = join(ROOT, 'e2e/baseline.json');

const listDocsPages = () => {
    const out = [];
    const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const full = join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.name.endsWith('.html') && !entry.name.startsWith('_')) out.push(relative(ROOT, full));
        }
    };
    walk(join(ROOT, 'docs'));
    return out.sort();
};

const baseline = existsSync(BASELINE_PATH) ? JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) : null;

const baselineFor = (project, page) => baseline?.[project]?.[page] ?? null;

const writeResult = (project, page, result) => {
    const dir = join(RESULTS_DIR, project);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, page.replaceAll('/', '__') + '.json'), JSON.stringify({ page, ...result }, null, 2));
};

// Opens a page and records console errors, uncaught exceptions and failed requests.
const openPage = async (page, path) => {
    const problems = [];
    page.on('console', (msg) => {
        if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
    page.on('response', (res) => {
        if (res.status() >= 400) problems.push(`http ${res.status()}: ${new URL(res.url()).pathname}`);
    });
    await page.goto(`/${path}`);
    await page.waitForLoadState('networkidle');
    return problems;
};

const runAxe = async (page, context = 'document') => {
    if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ path: AXE_PATH });
    return page.evaluate(async (ctx) => {
        const target = ctx === 'document' ? document : document.querySelector(ctx);
        const result = await window.axe.run(target, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
            rules: { 'label-content-name-mismatch': { enabled: true } },
        });
        return result.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            help: v.help,
            nodes: v.nodes.map((n) => ({ target: n.target.join(' '), summary: n.failureSummary?.split('\n')[1]?.trim() ?? '' })),
        }));
    }, context);
};

// Describes the focused element and whether it shows a focus indicator.
const describeFocus = (page) =>
    page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        window.__e2eSeq ??= 0;
        el.dataset.e2eId ??= String(++window.__e2eSeq);
        const label = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
        const id = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : ''}`;
        const hasRing = (node) => {
            const s = getComputedStyle(node);
            const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
            return outline || (s.boxShadow !== 'none' && s.boxShadow !== '');
        };
        // A ring may be drawn on a wrapper (e.g. :has(:focus-visible)) or a following sibling label.
        const indicator = hasRing(el) || (el.parentElement && hasRing(el.parentElement)) || (el.nextElementSibling && hasRing(el.nextElementSibling));
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        // An element fading in (running animation from opacity 0) counts as visible.
        const fadingIn = style.opacity === '0' && el.getAnimations().some((a) => a.playState === 'running');
        const visible = rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && (style.opacity !== '0' || fadingIn);
        const content = document.querySelector('.docs-content');
        // Popups appended to <body> (pickers, menus) still count as part of the content walk.
        const inContent = !content || content.contains(el) || !document.querySelector('.sidebar-layout')?.contains(el);
        const multiField = el.tagName === 'INPUT' && ['date', 'time', 'datetime-local', 'month', 'week'].includes(el.type);
        return { uid: el.dataset.e2eId, tag: el.tagName.toLowerCase(), multiField, id, label, indicator, visible, inContent };
    });

// Ground truth for ambiguous stops: does the area around the focused element look different unfocused?
const focusChangesPixels = async (page) => {
    const clip = await page.evaluate(() => {
        const el = document.activeElement;
        const rects = [el.getBoundingClientRect()];
        // Visually hidden inputs show their state on the label or wrapper.
        if (el.parentElement) rects.push(el.parentElement.getBoundingClientRect());
        if (el.id) document.querySelectorAll(`label[for="${CSS.escape(el.id)}"]`).forEach((l) => rects.push(l.getBoundingClientRect()));
        const r = rects.filter((x) => x.width > 0 && x.height > 0);
        if (!r.length) return null;
        const pad = 6;
        const x = Math.max(0, Math.min(...r.map((q) => q.left)) - pad);
        const y = Math.max(0, Math.min(...r.map((q) => q.top)) - pad);
        const w = Math.min(innerWidth - x, Math.max(...r.map((q) => q.right)) + pad - x);
        const h = Math.min(innerHeight - y, Math.max(...r.map((q) => q.bottom)) + pad - y);
        return w > 0 && h > 0 ? { x, y, width: w, height: h } : null;
    });
    if (!clip) return false;
    const focused = await page.screenshot({ clip, animations: 'disabled', caret: 'hide' });
    await page.evaluate(() => {
        window.__e2eLast = document.activeElement;
        document.activeElement.blur();
    });
    const blurred = await page.screenshot({ clip, animations: 'disabled', caret: 'hide' });
    await page.evaluate(() => window.__e2eLast?.focus());
    return !focused.equals(blurred);
};

// Walks Tab through the content area (starting at its h1) until focus leaves it.
const tabWalk = async (page, maxSteps = 150) => {
    await page.evaluate(() => {
        const start = document.querySelector('.docs-content h1') ?? document.querySelector('h1') ?? document.body;
        start.setAttribute('tabindex', '-1');
        start.focus();
    });
    const stops = [];
    const seen = new Map();
    for (let i = 0; i < maxSteps; i++) {
        await page.keyboard.press('Tab');
        const info = await describeFocus(page);
        if (!info || !info.inContent) break;
        if (info.tag === 'iframe') info.indicator = true;
        else if ((!info.indicator || !info.visible) && !seen.has(info.uid)) info.indicator = await focusChangesPixels(page);
        else if (seen.has(info.uid)) info.indicator = true;
        const key = info.uid;
        seen.set(key, (seen.get(key) ?? 0) + 1);
        // Native date/time inputs and iframes hold several Tab stops inside one element.
        const limit = info.tag === 'iframe' ? 40 : info.multiField ? 6 : 2;
        if (seen.get(key) > limit) {
            stops.push({ ...info, loop: true });
            break;
        }
        stops.push(info);
    }
    return stops;
};

export { listDocsPages, openPage, runAxe, tabWalk, describeFocus, writeResult, baselineFor };
