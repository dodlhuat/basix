// Aggregates e2e/.results into a findings summary; with --update-baseline also writes e2e/baseline.json.
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const RESULTS = join(ROOT, 'e2e/.results');
const update = process.argv.includes('--update-baseline');

if (!existsSync(RESULTS)) {
    console.error('No results yet: run `make e2e` first.');
    process.exit(1);
}

const baseline = {};
const byRule = new Map();
const lines = [];

// Only project folders; SUMMARY.md from an earlier run sits next to them.
const projects = readdirSync(RESULTS)
    .filter((name) => statSync(join(RESULTS, name)).isDirectory())
    .sort();
for (const project of projects) {
    baseline[project] = {};
    const pages = readdirSync(join(RESULTS, project))
        .filter((f) => f.endsWith('.json'))
        .map((f) => JSON.parse(readFileSync(join(RESULTS, project, f), 'utf8')));

    lines.push(`\n## ${project}\n`);
    lines.push('| Page | axe nodes | rules | focus stops | no indicator | hidden focus | overflow px |');
    lines.push('|---|---|---|---|---|---|---|');

    for (const r of pages.sort((a, b) => a.page.localeCompare(b.page))) {
        baseline[project][r.page] = {
            problems: r.problems,
            overflowPx: Math.max(0, r.overflowPx),
            axeCounts: r.axeCounts,
            focus: { noIndicator: r.focus.noIndicator.length, hidden: r.focus.hidden.length },
        };
        const nodes = Object.values(r.axeCounts).reduce((a, b) => a + b, 0);
        lines.push(
            `| ${r.page.replace('docs/', '')} | ${nodes} | ${Object.keys(r.axeCounts).join(', ')} | ${r.focus.stops}${r.focus.loop ? ' (loop)' : ''} | ${r.focus.noIndicator.length} | ${r.focus.hidden.length} | ${Math.max(0, r.overflowPx)} |`,
        );
        for (const v of r.axe) {
            const entry = byRule.get(v.id) ?? { impact: v.impact, help: v.help, pages: new Set(), nodes: 0, examples: [] };
            entry.pages.add(r.page);
            entry.nodes += v.nodes.length;
            if (entry.examples.length < 4) entry.examples.push(`${r.page.replace('docs/', '')}: ${v.nodes[0].target}`);
            byRule.set(v.id, entry);
        }
    }
}

const rules = [...byRule.entries()].sort((a, b) => b[1].pages.size - a[1].pages.size);
const head = ['# e2e audit summary', '', '## axe rules (all projects)', '', '| Rule | Impact | Pages | Nodes | Help | Examples |', '|---|---|---|---|---|---|'];
for (const [id, e] of rules) head.push(`| ${id} | ${e.impact} | ${e.pages.size} | ${e.nodes} | ${e.help} | ${e.examples.join('<br>')} |`);

writeFileSync(join(ROOT, 'e2e/.results/SUMMARY.md'), [...head, ...lines].join('\n') + '\n');
console.log(`Summary written to e2e/.results/SUMMARY.md (${rules.length} axe rules)`);

if (update) {
    writeFileSync(join(ROOT, 'e2e/baseline.json'), JSON.stringify(baseline, null, 2) + '\n');
    console.log('Baseline written to e2e/baseline.json');
}
