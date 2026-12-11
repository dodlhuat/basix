import { test, expect } from '@playwright/test';
import { listDocsPages, openPage, runAxe, tabWalk, writeResult, baselineFor } from './helpers.mjs';

const UPDATE = !!process.env.UPDATE_BASELINE;

for (const path of listDocsPages()) {
    test.describe(path, () => {
        test('loads without errors, audits axe, focus and overflow', async ({ page }, testInfo) => {
            const problems = await openPage(page, path);

            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            const axe = await runAxe(page);
            const stops = await tabWalk(page);

            const result = {
                problems,
                overflowPx: overflow,
                axe,
                axeCounts: Object.fromEntries(axe.map((v) => [v.id, v.nodes.length])),
                focus: {
                    stops: stops.length,
                    noIndicator: stops.filter((s) => s.visible && !s.indicator).map((s) => `${s.id} "${s.label}"`),
                    hidden: stops.filter((s) => !s.visible).map((s) => `${s.id} "${s.label}"`),
                    loop: stops.some((s) => s.loop),
                },
            };
            writeResult(testInfo.project.name, path, result);

            const base = baselineFor(testInfo.project.name, path);
            const knownProblems = UPDATE ? problems : (base?.problems ?? []);
            expect(
                problems.filter((p) => !knownProblems.includes(p)),
                'console errors, exceptions or failed requests',
            ).toEqual([]);

            if (UPDATE || !base) return;

            // Ratchet: known findings are recorded in e2e/baseline.json; anything new fails.
            expect.soft(overflow, 'horizontal overflow (px)').toBeLessThanOrEqual(base.overflowPx);
            for (const [rule, count] of Object.entries(result.axeCounts)) {
                expect.soft(count, `axe ${rule}`).toBeLessThanOrEqual(base.axeCounts[rule] ?? 0);
            }
            expect.soft(result.focus.noIndicator.length, 'focus stops without visible indicator').toBeLessThanOrEqual(base.focus.noIndicator);
            expect.soft(result.focus.hidden.length, 'focus stops on invisible elements').toBeLessThanOrEqual(base.focus.hidden);
        });
    });
}
