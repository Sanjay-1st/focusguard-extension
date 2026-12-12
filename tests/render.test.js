const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

// Website names and quotes are typed by people, so they must never be read as HTML
test('no typed text in innerHTML', () => {
  for (const file of ['options/rules.js', 'options/quotes.js', 'options/gauges.js', 'popup/popup.js']) {
    const source = fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');
    const markup = (source.match(/`[^`]*`/g) || []).filter((t) => t.includes('<'));
    for (const template of markup) {
      assert.doesNotMatch(template, /\$\{(domain|quote)\}/, file);
    }
  }
});
