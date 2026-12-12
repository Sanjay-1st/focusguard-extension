const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./fake-chrome');

const TODAY = '2026-12-12';
const NONE = -1;

// A browser with one YouTube tab open and a 5 minute rule for it
async function open({ used = 0, type = 'limit' } = {}) {
  const fake = load(['src/background/background.js'], {
    tabs: [{ id: 1, url: 'https://youtube.com/', active: true }],
    store: { blockedSites: { 'youtube.com': { type } }, history: { [TODAY]: { 'youtube.com': used } } },
  });
  await fake.flush();
  await fake.fire('tabs.onActivated');
  return fake;
}
const seconds = (fake) => fake.store.history[TODAY]['youtube.com'];
const visits = (fake) => fake.store.visitLog[TODAY]['youtube.com'];
const focus = async (fake, focused) => {
  fake.state.focused = focused;
  await fake.fire('windows.onFocusChanged', focused ? 1 : NONE);
};

test('losing focus stops counting', async () => {
  const fake = await open();
  await focus(fake, false);
  await fake.advance(10);
  assert.equal(seconds(fake), 0);
});

test('coming back is not a new visit', async () => {
  const fake = await open();
  await focus(fake, false);
  await focus(fake, true);
  await fake.advance(3);
  assert.equal(seconds(fake), 3);
  assert.equal(visits(fake), 1);
});

test('blocks on the last second', async () => {
  const fake = await open({ used: 299 });
  await fake.advance(1);
  assert.equal(seconds(fake), 300);
  assert.equal(fake.updatedTabs.at(-1)?.url, 'chrome-extension://focusguard/src/blocked/blocked.html?reason=limit');
});

test('two events at once: one counter, one visit', async () => {
  const fake = load(['src/background/background.js'], {
    tabs: [{ id: 1, url: 'https://youtube.com/', active: true }],
    store: { blockedSites: { 'youtube.com': { type: 'limit' } }, history: { [TODAY]: { 'youtube.com': 0 } } },
  });
  await fake.flush();
  await Promise.all([fake.ctx.checkCurrentTab(), fake.ctx.checkCurrentTab()]);
  assert.equal(fake.intervals.size, 1); // two counters would hide behind the same total
  await fake.advance(5);
  assert.equal(seconds(fake), 5);
  assert.equal(visits(fake), 1);
});

test('removed rule stops counting', async () => {
  const fake = await open();
  fake.store.blockedSites = {};
  await fake.fire('runtime.onMessage', { action: 'update_rules' });
  await fake.advance(5);
  assert.equal(seconds(fake), 0);
});

test('changed to Full Block blocks the open tab', async () => {
  const fake = await open();
  fake.store.blockedSites = { 'youtube.com': { type: 'always' } };
  await fake.fire('runtime.onMessage', { action: 'update_rules' });
  assert.equal(fake.updatedTabs.at(-1)?.url, 'chrome-extension://focusguard/src/blocked/blocked.html?reason=block');
});

test('alarm spares another site', async () => {
  const fake = await open();
  fake.state.tabs[0].url = 'https://example.com/';
  await fake.fire('alarms.onAlarm', { name: 'limit_reached' });
  assert.deepEqual(fake.updatedTabs, []);
});

test('a new day is not blocked by yesterday\'s alarm', async () => {
  const fake = load(['src/background/background.js'], {
    now: '2026-12-12T23:59:30',
    tabs: [{ id: 1, url: 'https://youtube.com/', active: true }],
    store: { blockedSites: { 'youtube.com': { type: 'limit' } }, history: { [TODAY]: { 'youtube.com': 250 } } },
  });
  await fake.flush();
  await fake.fire('tabs.onActivated');
  await fake.advance(50);
  await fake.fire('alarms.onAlarm', { name: 'limit_reached' });
  assert.deepEqual(fake.updatedTabs, []);
});

test('alarm after a restart resumes counting without a new visit', async () => {
  const fake = load(['src/background/background.js'], {
    session: { tracked: { tabId: 1, domain: 'youtube.com' } },
    tabs: [{ id: 1, url: 'https://youtube.com/', active: true }],
    store: { blockedSites: { 'youtube.com': { type: 'limit' } }, history: { [TODAY]: { 'youtube.com': 100 } },
      visitLog: { [TODAY]: { 'youtube.com': 1 } } },
  });
  await fake.flush();
  await fake.fire('alarms.onAlarm', { name: 'limit_reached' });
  await fake.advance(3);
  assert.deepEqual(fake.updatedTabs, []);
  assert.equal(seconds(fake), 103);
  assert.equal(visits(fake), 1);
});
