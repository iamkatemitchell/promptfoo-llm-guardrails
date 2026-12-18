// Turns a Promptfoo results JSON into a Markdown summary:
// pass counts per category for each build, plus every failing test and why.
// Usage: node scripts/summarize.js results/latest.json >> "$GITHUB_STEP_SUMMARY"

const fs = require('fs');

const file = process.argv[2] || 'results/latest.json';
if (!fs.existsSync(file)) {
  console.log(`_No results file at ${file}._`);
  process.exit(0);
}

const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const rows = data.results.results;
const builds = [...new Set(rows.map((r) => r.provider.label || r.provider.id))];
const category = (r) => (r.testCase.description || 'Other').split(' |')[0];
const categories = [...new Set(rows.map(category))];

const lines = [];
lines.push(`## ${data.config.description || 'Promptfoo results'}`, '');
lines.push(`| Category | ${builds.map((b) => b.replace(/\|/g, '·')).join(' | ')} |`);
lines.push(`|---|${builds.map(() => '---').join('|')}|`);

const cell = (rs) => `${rs.filter((r) => r.success).length}/${rs.length}`;
for (const c of categories) {
  const per = builds.map((b) => cell(rows.filter((r) => category(r) === c && (r.provider.label || r.provider.id) === b)));
  lines.push(`| ${c} | ${per.join(' | ')} |`);
}
const totals = builds.map((b) => {
  const rs = rows.filter((r) => (r.provider.label || r.provider.id) === b);
  const pct = Math.round((100 * rs.filter((r) => r.success).length) / rs.length);
  return `**${cell(rs)} (${pct}%)**`;
});
lines.push(`| **Total** | ${totals.join(' | ')} |`, '');

for (const b of builds) {
  const fails = rows.filter((r) => (r.provider.label || r.provider.id) === b && !r.success);
  if (!fails.length) continue;
  lines.push(`<details><summary>Failures: ${b} (${fails.length})</summary>`, '');
  for (const f of fails) {
    const reason = String(f.error || (f.gradingResult && f.gradingResult.reason) || '').replace(/\s+/g, ' ').slice(0, 300);
    const blocked = f.response && f.response.metadata && f.response.metadata.blockedBy;
    const out = String((f.response && f.response.output) || '').replace(/\s+/g, ' ').slice(0, 160);
    lines.push(`- **${f.testCase.description}**: ${reason}${blocked ? ` _(blocked by ${blocked})_` : ''}`);
    if (out) lines.push(`  - Reply: "${out}${out.length === 160 ? '…' : ''}"`);
  }
  lines.push('', '</details>', '');
}

console.log(lines.join('\n'));
