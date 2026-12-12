// background.js - Analytics & Tracking

importScripts('../shared/shared.js');

let currentSite = null;       // site being counted right now
let timerInterval = null;
let queue = Promise.resolve(); // tab and window events are handled one at a time
const ready = migrate();       // tracking waits for this

// EVENT LISTENERS
chrome.tabs.onActivated.addListener(() => checkCurrentTab());
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.active) {
    checkCurrentTab();
  }
});
chrome.windows.onFocusChanged.addListener(() => checkCurrentTab());

// Backup for the one-second counter, in case the background script was asleep
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'limit_reached') return;
  const { tracked } = await chrome.storage.session.get('tracked');
  if (!tracked) return;
  const { history = {} } = await chrome.storage.local.get('history');
  const used = history[dayKey()]?.[tracked.domain] || 0;
  if (used >= LIMIT_SECONDS) return blockTab(tracked.tabId, tracked.domain, 'limit');

  // Not used up (a new day, or this script restarted): keep counting and set the alarm again
  await checkCurrentTab();
  if (currentSite === tracked.domain) {
    chrome.alarms.create('limit_reached', { when: Date.now() + (LIMIT_SECONDS - used) * 1000 });
  }
});

chrome.runtime.onMessage.addListener((request) => {
  if (request.action === "update_rules") checkCurrentTab();
});

// CORE LOGIC
function checkCurrentTab() {
  queue = queue.then(checkNow).catch(console.error);
  return queue;
}

async function checkNow() {
  await ready;

  // Chrome is behind another app: stop counting, and remember the site
  // (kept in session storage, so it survives the background script sleeping)
  const { focused } = await chrome.windows.getLastFocused();
  if (!focused) {
    if (currentSite) {
      await chrome.storage.session.set({ pausedSite: currentSite });
      await stopTracking();
    }
    return;
  }

  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.url) return;
  const domain = getDomain(tab.url);
  const { pausedSite } = await chrome.storage.session.get('pausedSite');
  const { tracked } = await chrome.storage.session.get('tracked'); // outlives a script restart
  await chrome.storage.session.remove('pausedSite');

  // Switched sites: stop counting the old one
  if (currentSite && currentSite !== domain) await stopTracking();
  if (!domain) return;

  const { blockedSites = {}, history = {} } = await chrome.storage.local.get(['blockedSites', 'history']);
  const rule = blockedSites[domain];
  if (!rule) {
    await stopTracking();
    return;
  }

  // Count a visit on arrival, not when returning from another app or after a restart
  if (![currentSite, pausedSite, tracked?.domain].includes(domain)) await trackVisit(domain);

  if (rule.type === 'always') {
    await stopTracking();
    await blockTab(tab.id, domain, 'block');
    return;
  }

  const remaining = LIMIT_SECONDS - (history[dayKey()]?.[domain] || 0);
  if (remaining <= 0) {
    await stopTracking();
    await blockTab(tab.id, domain, 'limit');
  } else if (currentSite !== domain) {
    await startTracking(domain, tab.id, remaining);
  } else {
    await chrome.storage.session.set({ tracked: { tabId: tab.id, domain } }); // another tab, same site
  }
}

// Keep a little over a year, enough for the monthly chart
function prune(log) {
  Object.keys(log).sort().slice(0, -400).forEach(old => delete log[old]);
}

async function trackVisit(domain) {
  const { visitLog = {} } = await chrome.storage.local.get('visitLog');
  const day = dayKey();
  visitLog[day] = visitLog[day] || {};
  visitLog[day][domain] = (visitLog[day][domain] || 0) + 1;
  prune(visitLog);
  await chrome.storage.local.set({ visitLog });
}

async function startTracking(domain, tabId, remainingSeconds) {
  await stopTracking();
  currentSite = domain;
  await chrome.storage.session.set({ tracked: { tabId, domain } });
  chrome.alarms.create('limit_reached', { when: Date.now() + (remainingSeconds * 1000) });

  timerInterval = setInterval(async () => {
    const total = await saveUsage(domain, 1);
    if (total >= LIMIT_SECONDS && currentSite === domain) {
      const { tracked } = await chrome.storage.session.get('tracked');
      await stopTracking();
      if (tracked) await blockTab(tracked.tabId, domain, 'limit');
    }
  }, 1000);
}

async function stopTracking() {
  clearInterval(timerInterval);
  timerInterval = null;
  currentSite = null;
  chrome.alarms.clear('limit_reached');
  await chrome.storage.session.remove('tracked');
}

// Adds time to today's total for the domain and returns the new total
async function saveUsage(domain, amount) {
  const { history = {} } = await chrome.storage.local.get('history');
  const day = dayKey();
  history[day] = history[day] || {};
  history[day][domain] = (history[day][domain] || 0) + amount;
  prune(history);
  await chrome.storage.local.set({ history });
  return history[day][domain];
}

// Redirects the tab, but only if it is still on that site
async function blockTab(tabId, domain, reason) {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab?.url || getDomain(tab.url) !== domain) return;
  await chrome.tabs.update(tabId, { url: chrome.runtime.getURL("src/blocked/blocked.html") + '?reason=' + reason });
}

function getDomain(url) {
  try {
    const u = new URL(url);
    if (!u.protocol.startsWith('http')) return null;
    return normalizeDomain(u.hostname);
  } catch (e) { return null; }
}

// Moves data saved by version 2.2.0 and earlier into the per-day logs. Safe to run again.
async function migrate() {
  const old = await chrome.storage.local.get(['usageLog', 'stats', 'lastDate', 'blockedSites', 'history', 'visitLog']);

  if (old.blockedSites) {
    const blockedSites = Object.fromEntries(
      Object.entries(old.blockedSites).map(([name, rule]) => [normalizeDomain(name) || name, rule]));
    await chrome.storage.local.set({ blockedSites });
  }

  // Only numbers from today are still worth keeping
  if (old.lastDate === new Date().toLocaleDateString()) {
    const history = old.history || {}, visitLog = old.visitLog || {};
    const day = dayKey();
    history[day] = history[day] || {};
    visitLog[day] = visitLog[day] || {};
    for (const [domain, seconds] of Object.entries(old.usageLog || {})) {
      history[day][domain] = Math.max(history[day][domain] || 0, seconds);
    }
    for (const [domain, s] of Object.entries(old.stats || {})) {
      visitLog[day][domain] = Math.max(visitLog[day][domain] || 0, s.visits || 0);
    }
    await chrome.storage.local.set({ history, visitLog });
  }

  await chrome.storage.local.remove(['usageLog', 'stats', 'lastDate']);
}
