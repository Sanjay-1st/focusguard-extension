const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const exists = (file) => assert.ok(fs.existsSync(path.join(root, file)), `missing: ${file}`);

// A wrong path only shows up in Chrome as a blank page or a dead extension
test('every file the manifest and pages point to exists', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const pages = [manifest.action.default_popup, manifest.options_ui.page, 'src/blocked/blocked.html'];
  [...pages, manifest.background.service_worker, ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon), ...manifest.content_scripts.flatMap((c) => c.js)].forEach(exists);
  for (const page of pages) {
    for (const [, ref] of read(page).matchAll(/(?:src|href)="([^"]+)"/g)) exists(path.posix.join(path.posix.dirname(page), ref));
  }
});
