// background.js - Analytics & Tracking

importScripts('shared.js');

let currentSite = null;
let startTime = null;
let timerInterval = null;
const ready = migrate(); // tracking waits for this

// EVENT LISTENERS
chrome.tabs.onActivated.addListener(checkCurrentTab);
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.active) {
    checkCurrentTab();
  }
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'limit_reached') blockCurrentTab();
});

chrome.runtime.onMessage.addListener((request) => {
  if (request.action === "update_rules") checkCurrentTab();
});

// CORE LOGIC
async function checkCurrentTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tabs.length === 0 || !tabs[0].url) return;

  const domain = getDomain(tabs[0].url);
  
  // Detect if we switched sites (to stop tracking old one)
  if (currentSite && currentSite !== domain) {
    await stopTracking();
  }

  if (!domain) return;

  await ready;
  const data = await chrome.storage.local.get(['blockedSites', 'history']);

  const config = (data.blockedSites || {})[domain];
  
  // TRACKING LOGIC: If this is a monitored site (limit or block)
  if (config) {
    // If we just arrived at this domain (and weren't already there), count a visit
    if (currentSite !== domain) {
      await trackVisit(domain);
    }

    if (config.type === 'always') {
      blockCurrentTab();
      return;
    }

    if (config.type === 'limit') {
      const used = data.history?.[dayKey()]?.[domain] || 0;
      const remaining = LIMIT_SECONDS - used;

      if (remaining <= 0) {
        blockCurrentTab();
      } else if (currentSite !== domain) {
        startTracking(domain, remaining);
      }
    }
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

function startTracking(domain, remainingSeconds) {
  currentSite = domain;
  
  chrome.alarms.clear('limit_reached');
  if (timerInterval) clearInterval(timerInterval);

  chrome.alarms.create('limit_reached', { when: Date.now() + (remainingSeconds * 1000) });

  timerInterval = setInterval(() => {
    remainingSeconds--;
    if (remainingSeconds <= 0) {
      clearInterval(timerInterval);
      return;
    }
    saveUsage(domain, 1); 
  }, 1000);
}

async function stopTracking() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  chrome.alarms.clear('limit_reached');
  currentSite = null;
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

function blockCurrentTab() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs.length > 0) {
      chrome.tabs.update(tabs[0].id, { url: chrome.runtime.getURL("blocked.html") });
    }
  });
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
