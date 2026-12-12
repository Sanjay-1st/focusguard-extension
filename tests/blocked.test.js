const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

async function messageFor(search) {
  assert.match(read('src/blocked/blocked.html'), /id="reasonText"/);
  const elements = {};
  let ready;
  const document = {
    addEventListener: (name, fn) => { ready = fn; },
    getElementById: (id) => (elements[id] ||= { addEventListener() {} }),
  };
  const chrome = { storage: { local: { get: async () => ({}) } } };
  vm.runInNewContext(read('src/blocked/blocked.js'), { document, chrome, location: { search }, URLSearchParams });
  await ready();
  return elements.reasonText?.innerText;
}

test('a fully blocked site says it is blocked', async () => {
  assert.strictEqual(await messageFor('?reason=block'), 'This website is blocked.');
});

test('a used-up limit says the limit is reached', async () => {
  assert.strictEqual(await messageFor('?reason=limit'), 'You have reached your limit.');
});
