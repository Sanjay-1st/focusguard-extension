// Runs the real extension scripts in a sandbox with a fake `chrome`, clock and timers.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const flush = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };

function load(files, { store = {}, tabs = [], focused = true, now = '2026-12-12T12:00:00', session: saved = {} } = {}) {
  const state = { store: copy(store), tabs, focused, now: new Date(now).getTime(), messages: [], updatedTabs: [] };
  const listeners = {};
  const session = copy(saved);
  const intervals = new Map();
  const alarms = new Map();
  let nextId = 1;

  const event = (name) => ({ addListener: (fn) => (listeners[name] ||= []).push(fn) });
  const fire = async (name, ...args) => {
    (listeners[name] || []).forEach((fn) => fn(...args));
    await flush();
  };

  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [state.now])); }
    static now() { return state.now; }
  }

  const answer = (value, callback) => (callback ? callback(value) : Promise.resolve(value));
  const chrome = {
    storage: {
      session: {
        get: async (key) => (key in session ? { [key]: copy(session[key]) } : {}),
        set: async (values) => { Object.assign(session, copy(values)); },
        remove: async (key) => { delete session[key]; },
      },
      local: {
        get: async (keys) => {
          const wanted = keys === null || keys === undefined ? Object.keys(state.store) : [].concat(keys);
          return Object.fromEntries(wanted.filter((k) => k in state.store).map((k) => [k, copy(state.store[k])]));
        },
        set: async (values) => { Object.assign(state.store, copy(values)); },
        remove: async (keys) => { [].concat(keys).forEach((k) => delete state.store[k]); },
      },
      onChanged: event('storage.onChanged'),
    },
    tabs: {
      query: (query, callback) => answer(state.tabs.filter((t) => t.active), callback),
      get: async (id) => state.tabs.find((t) => t.id === id),
      update: async (id, change) => {
        state.updatedTabs.push({ id, ...change });
        const tab = state.tabs.find((t) => t.id === id);
        if (tab) Object.assign(tab, change);
      },
      onActivated: event('tabs.onActivated'),
      onUpdated: event('tabs.onUpdated'),
    },
    windows: {
      WINDOW_ID_NONE: -1,
      getLastFocused: async () => ({ id: 1, focused: state.focused }),
      onFocusChanged: event('windows.onFocusChanged'),
    },
    alarms: {
      create: (name, info) => alarms.set(name, info),
      clear: (name) => alarms.delete(name),
      onAlarm: event('alarms.onAlarm'),
    },
    runtime: {
      getURL: (p) => 'chrome-extension://focusguard/' + p,
      sendMessage: (message) => { state.messages.push(copy(message)); },
      openOptionsPage() {},
      onMessage: event('runtime.onMessage'),
      onStartup: event('runtime.onStartup'),
      onInstalled: event('runtime.onInstalled'),
    },
  };

  const sandbox = {
    chrome, URL, URLSearchParams, console, Date: FakeDate,
    setInterval: (fn, ms) => { intervals.set(nextId, { fn, ms }); return nextId++; },
    clearInterval: (id) => intervals.delete(id),
  };
  const ctx = vm.createContext(sandbox);
  const run = (file) => {
    // Like Chrome, importScripts paths start from the folder of the script
    sandbox.importScripts = (...names) => names.forEach((name) => run(path.posix.join(path.posix.dirname(file), name)));
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });
  };
  files.forEach(run);

  // Moves the clock one second at a time, running interval callbacks
  const advance = async (seconds) => {
    for (let i = 0; i < seconds; i++) {
      state.now += 1000;
      [...intervals.values()].forEach(({ fn }) => fn());
      await flush();
    }
  };
  const setNow = (when) => { state.now = new Date(when).getTime(); };

  return { ctx, fire, flush, advance, setNow, state, intervals,
    get store() { return state.store; }, get messages() { return state.messages; }, get updatedTabs() { return state.updatedTabs; } };
}

module.exports = { load };
