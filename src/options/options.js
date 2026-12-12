document.addEventListener('DOMContentLoaded', () => {
  refreshDashboard();
  renderQuotes();
  setupNavigation();
  document.querySelector('.history-head').addEventListener('change', refreshDashboard);
  window.addEventListener('resize', refreshDashboard);
  setupDarkToggle();
  // Re-render as time and visits change, so the table stays current
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.history || changes.visitLog || changes.blockedSites) refreshDashboard();
  });
  
  document.getElementById('addNewSiteBtn').addEventListener('click', manualAddSite);
  document.getElementById('addQuoteBtn').addEventListener('click', addQuote);
});

// --- DARK MODE ---
// theme.js applies the colors; this keeps the switch in step and saves the choice
async function setupDarkToggle() {
  const toggle = document.getElementById('darkToggle');
  const { darkMode } = await chrome.storage.local.get('darkMode');
  toggle.checked = !!darkMode;
  toggle.addEventListener('change', () => chrome.storage.local.set({ darkMode: toggle.checked }));
}

// --- NAVIGATION ---
function setupNavigation() {
  const menuDashboard = document.getElementById('menuDashboard');
  const menuQuotes = document.getElementById('menuQuotes');
  const secDashboard = document.getElementById('sectionDashboard');
  const secQuotes = document.getElementById('sectionQuotes');

  menuDashboard.addEventListener('click', () => {
    menuDashboard.classList.add('active');
    menuQuotes.classList.remove('active');
    secDashboard.classList.remove('hidden');
    secQuotes.classList.add('hidden');
    refreshDashboard(); // Refresh data when switching back
  });

  menuQuotes.addEventListener('click', () => {
    menuQuotes.classList.add('active');
    menuDashboard.classList.remove('active');
    secQuotes.classList.remove('hidden');
    secDashboard.classList.add('hidden');
  });
}

// --- MAIN DASHBOARD LOGIC ---
async function refreshDashboard() {
  const data = await chrome.storage.local.get(['blockedSites', 'history', 'visitLog']);
  const sites = data.blockedSites || {};

  renderTotals(data);
  renderGauges(sites, data);
  renderPeriods(Object.keys(sites), data);
  renderHistory(Object.keys(sites), data);
  renderRules(sites, data);
}

// Today's visits, time and most visited website
function renderTotals(data) {
  const usage = data.history?.[dayKey()] || {};     // seconds today, by domain
  const visits = data.visitLog?.[dayKey()] || {};   // visits today, by domain

  const totalV = Object.values(visits).reduce((a, b) => a + b, 0);
  const totalSeconds = Object.values(usage).reduce((a, b) => a + b, 0);
  const topSiteName = Object.keys(visits).sort((a, b) => visits[b] - visits[a])[0] || '-';

  document.getElementById('totalVisits').innerText = totalV;
  document.getElementById('totalTime').innerText = formatTime(totalSeconds);
  document.getElementById('topSite').innerText = topSiteName;
}
