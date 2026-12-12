const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./fake-chrome');

test('normalizeDomain', () => {
  const { ctx } = load(['src/shared/shared.js']);
  assert.equal(ctx.normalizeDomain(' https://WWW.YouTube.com/watch?v=1 '), 'youtube.com');
  assert.equal(ctx.normalizeDomain('foo.www.example.com'), 'foo.www.example.com');
  assert.equal(ctx.normalizeDomain('   '), null);
  assert.equal(ctx.normalizeDomain('not a site'), null);
});

test('addRule saves and tells the background', async () => {
  const fake = load(['src/shared/shared.js']);
  assert.equal(await fake.ctx.addRule('YouTube.com', 'always'), true);
  assert.equal(fake.store.blockedSites['youtube.com'].type, 'always');
  assert.deepEqual(fake.messages, [{ action: 'update_rules' }]);
});

test('addRule refuses a name that is not a website', async () => {
  const fake = load(['src/shared/shared.js']);
  assert.equal(await fake.ctx.addRule('not a site', 'limit'), false);
  assert.equal(fake.store.blockedSites, undefined);
});
