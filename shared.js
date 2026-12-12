// Rules used by every part of the extension
const LIMIT_SECONDS = 300; // 5 minutes per website per day

// 'https://WWW.YouTube.com/watch' -> 'youtube.com'. Returns null if it is not a website name.
function normalizeDomain(input) {
  const text = String(input || '').trim();
  if (!text) return null;
  try {
    const { hostname } = new URL(text.includes('://') ? text : 'https://' + text);
    return hostname.replace(/^www\./, '') || null;
  } catch (e) {
    return null;
  }
}

// YYYY-MM-DD in local time
function dayKey(date = new Date()) {
  return date.toLocaleDateString('en-CA');
}

function formatTime(seconds) {
  if (seconds < 60) return seconds + "s";
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return mins + "m";
  const hrs = Math.floor(mins / 60);
  return hrs + "h " + (mins % 60) + "m";
}

async function addRule(input, type) {
  const domain = normalizeDomain(input);
  if (!domain) return false;
  const { blockedSites = {} } = await chrome.storage.local.get('blockedSites');
  blockedSites[domain] = { type, addedDate: new Date().toLocaleDateString() };
  await chrome.storage.local.set({ blockedSites });
  chrome.runtime.sendMessage({ action: "update_rules" });
  return true;
}
