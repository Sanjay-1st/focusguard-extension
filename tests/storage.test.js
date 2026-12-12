const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./fake-chrome');

const TODAY = '2026-12-12';
const YESTERDAY = '2026-12-11';
const NOON = new Date('2026-12-12T12:00:00');
const tabs = [{ id: 1, url: 'https://youtube.com/', active: true }];
const rules = { 'youtube.com': { type: 'limit' } };

test('yesterday does not count today', async () => {
  const fake = load(['src/background/background.js'], { tabs, store: { blockedSites: rules, history: { [YESTERDAY]: { 'youtube.com': 300 } } } });
  await fake.flush();
  await fake.fire('tabs.onActivated');
  assert.deepEqual(fake.updatedTabs, []);
  assert.equal(await fake.ctx.saveUsage('youtube.com', 1), 1);
});

test('migrate keeps today, even when run twice', async () => {
  const fake = load(['src/background/background.js'], { store: {
    lastDate: NOON.toLocaleDateString(), usageLog: { 'youtube.com': 120 },
    stats: { 'youtube.com': { visits: 3, totalTime: 120 } }, history: { [TODAY]: { 'youtube.com': 100 } },
  } });
  await fake.flush();
  await fake.ctx.migrate();
  await fake.ctx.migrate();
  assert.equal(fake.store.history[TODAY]['youtube.com'], 120);
  assert.equal(fake.store.visitLog[TODAY]['youtube.com'], 3);
  for (const key of ['usageLog', 'stats', 'lastDate']) assert.equal(key in fake.store, false, key);
});

test('migrate drops an old day', async () => {
  const fake = load(['src/background/background.js'], { store: { lastDate: 'some other day', usageLog: { 'youtube.com': 120 }, stats: { 'youtube.com': { visits: 3 } } } });
  await fake.flush();
  assert.equal(fake.store.history?.[TODAY], undefined);
  assert.equal(fake.store.visitLog?.[TODAY], undefined);
  assert.equal('usageLog' in fake.store, false);
});

test('migrate lowercases rule names', async () => {
  const fake = load(['src/background/background.js'], { store: { blockedSites: { 'YouTube.com': { type: 'always' } } } });
  await fake.flush();
  assert.deepEqual(Object.keys(fake.store.blockedSites), ['youtube.com']);
});

test('midnight starts from zero', async () => {
  const fake = load(['src/background/background.js'], { now: '2026-12-12T23:59:59' });
  await fake.flush();
  assert.equal(await fake.ctx.saveUsage('youtube.com', 5), 5);
  fake.setNow('2026-12-13T00:00:01');
  assert.equal(await fake.ctx.saveUsage('youtube.com', 1), 1);
});
