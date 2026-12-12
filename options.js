document.addEventListener('DOMContentLoaded', () => {
  refreshDashboard();
  renderQuotes();
  setupNavigation();
  document.querySelector('.history-head').addEventListener('change', refreshDashboard);
  window.addEventListener('resize', refreshDashboard);
  setupDarkMode();
  // Re-render as time and visits change, so the table stays current
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.usageLog || changes.stats || changes.blockedSites) refreshDashboard();
  });
  
  document.getElementById('addNewSiteBtn').addEventListener('click', manualAddSite);
  document.getElementById('addQuoteBtn').addEventListener('click', addQuote);
});

// --- DARK MODE ---
async function setupDarkMode() {
  const toggle = document.getElementById('darkToggle');
  const { darkMode } = await chrome.storage.local.get('darkMode');
  toggle.checked = !!darkMode;
  document.body.classList.toggle('dark', toggle.checked);
  toggle.addEventListener('change', () => {
    document.body.classList.toggle('dark', toggle.checked);
    chrome.storage.local.set({ darkMode: toggle.checked });
  });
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
  const data = await chrome.storage.local.get(['blockedSites', 'usageLog', 'stats', 'history', 'lastDate']);
  const sites = data.blockedSites || {};
  const usage = data.usageLog || {};
  const stats = data.stats || {};
  
  // 1. Calculate Stats
  let totalV = 0;
  let totalSeconds = 0;
  let topSiteName = '-';
  let maxVisits = -1;

  for (const [domain, s] of Object.entries(stats)) {
    totalV += s.visits;
    totalSeconds += s.totalTime;
    if (s.visits > maxVisits) {
      maxVisits = s.visits;
      topSiteName = domain;
    }
  }

  document.getElementById('totalVisits').innerText = totalV;
  document.getElementById('totalTime').innerText = formatTime(totalSeconds);
  document.getElementById('topSite').innerText = topSiteName;

  renderGauges(usage, sites);
  renderPeriods(Object.keys(sites), data);
  renderHistory(Object.keys(sites), data);

  // 2. Render Table
  const tbody = document.getElementById('rulesTable');
  tbody.innerHTML = '';

  if (Object.keys(sites).length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:30px; color:#6b777c;">No rules active. Add a site above!</td></tr>';
    return;
  }

  // Most time spent today first, then most visited
  const ranked = Object.entries(sites).sort(([a], [b]) =>
    (usage[b] || 0) - (usage[a] || 0) || (stats[b]?.visits || 0) - (stats[a]?.visits || 0));

  for (const [domain, config] of ranked) {
    const tr = document.createElement('tr');
    
    // Usage Data
    const usedSeconds = Math.floor(usage[domain] || 0);
    const minutes = Math.floor(usedSeconds / 60);
    const percent = Math.min((usedSeconds / 300) * 100, 100);
    const visitCount = stats[domain] ? stats[domain].visits : 0;
    
    let statusHTML = '';
    if (config.type === 'always') {
      statusHTML = '<span style="color:#fff; font-weight:bold; background:var(--danger); padding:4px 8px; border-radius:4px;">Blocked</span>';
    } else {
      const color = percent >= 100 ? '#e74c3c' : '#27ae60';
      statusHTML = `
        <div style="display:flex; align-items:center;">
          <div class="progress-bg"><div class="progress-fill" style="width:${percent}%; background:${color}"></div></div>
          <span style="font-size:12px; color:#5f6c72; font-weight:600;">${minutes}m / 5m</span>
        </div>
      `;
    }

    tr.innerHTML = `
      <td style="font-weight:600;">${domain}</td>
      <td><span class="seg" role="radiogroup" aria-label="Rule type for ${domain}">
        <label><input type="radio" name="type-${domain}" value="always" ${config.type === 'always' ? 'checked' : ''}><span>Full Block</span></label>
        <label><input type="radio" name="type-${domain}" value="limit" ${config.type === 'limit' ? 'checked' : ''}><span>5 Min Limit</span></label>
      </span></td>
      <td>${statusHTML}</td>
      <td style="text-align:center;">${visitCount}</td>
      <td><button class="btn-delete" data-domain="${domain}">Remove</button></td>
    `;
    tr.querySelector('.seg').addEventListener('change', (e) => updateRule(domain, e.target.value));
    tbody.appendChild(tr);
  }

  // Attach Delete Listeners
  document.querySelectorAll('#rulesTable .btn-delete').forEach(btn => {
    btn.addEventListener('click', (e) => removeSite(e.target.dataset.domain));
  });
}

// A half-circle gauge for every website, and one column for all limited sites together
function renderGauges(usage, sites) {
  const box = document.getElementById('gauges');
  const allBox = document.getElementById('allLimits');
  allBox.innerHTML = '';
  const all = Object.keys(sites).sort((a, b) => (usage[b] || 0) - (usage[a] || 0));
  const domains = all.filter(d => sites[d].type === 'limit');
  if (!all.length) {
    box.innerHTML = '<p class="chart-empty">Add a website to see its gauge.</p>';
    return;
  }

  const used = d => Math.min(usage[d] || 0, 300);
  const total = domains.reduce((sum, d) => sum + used(d), 0);
  const allPercent = Math.round(total / (domains.length * 300) * 100);

  box.innerHTML = '';
  allBox.innerHTML = !domains.length ? '' : `
    <div class="gauge ${allPercent >= 80 ? 'high' : ''}">
      <div class="gauge-name">All limits</div>
      <div class="column">
        <div class="column-scale"><span>100%</span><span>50%</span><span>0%</span></div>
        <div class="column-track"><div class="column-fill" style="height:${allPercent}%"></div></div>
        <strong>${allPercent}%</strong>
      </div>
      <div class="gauge-note">${formatTime(total)} of ${formatTime(domains.length * 300)}</div>
    </div>`;

  all.forEach(domain => {
    const blocked = sites[domain].type === 'always';
    const percent = blocked ? 100 : Math.round(used(domain) / 300 * 100);
    const gauge = document.createElement('div');
    gauge.className = percent >= 80 ? 'gauge high' : 'gauge';
    gauge.innerHTML = `
      <div class="gauge-name"></div>
      <div class="gauge-value">${blocked ? 'Blocked' : formatTime(used(domain))}</div>
      <svg viewBox="0 0 120 68" role="img" aria-label="${blocked ? 'Fully blocked' : percent + '% of limit used'}">
        <path class="track" d="M10 62 A50 50 0 0 1 110 62"/>
        <path class="fill" d="M10 62 A50 50 0 0 1 110 62" pathLength="100" stroke-dasharray="${percent} 100"/>
        <text x="60" y="60">${blocked ? '' : percent + '%'}</text>
      </svg>
      <div class="gauge-note">${blocked ? 'Full Block' : percent >= 100 ? 'Limit reached' : formatTime(300 - used(domain)) + ' left'}</div>`;
    gauge.querySelector('.gauge-name').textContent = domain;
    gauge.querySelector('.gauge-name').title = domain;
    box.appendChild(gauge);
  });
}

// Time per website for today, the last 7 days and the last 30 days
function renderPeriods(domains, data) {
  const secondsFor = (domain, days) =>
    Array.from({ length: days }, (_, i) => secondsOn(domain, daysAgo(i), data)).reduce((a, b) => a + b, 0);

  const rows = domains
    .map(domain => [domain, secondsFor(domain, 1), secondsFor(domain, 7), secondsFor(domain, 30)])
    .sort((a, b) => b[3] - a[3]);

  const toRow = ([name, ...times]) => {
    const tr = document.createElement('tr');
    [name, ...times.map(formatTime)].forEach(text => tr.insertCell().textContent = text);
    return tr;
  };

  const body = document.getElementById('periodTable');
  const foot = document.getElementById('periodTotal');
  body.replaceChildren(...rows.map(toRow));
  foot.replaceChildren();
  if (rows.length) {
    foot.appendChild(toRow(['Total', ...[1, 2, 3].map(i => rows.reduce((sum, row) => sum + row[i], 0))]));
  } else {
    body.innerHTML = '<tr><td colspan="4" class="chart-empty">Add a website to see its time.</td></tr>';
  }
}

function formatTime(seconds) {
  if (seconds < 60) return seconds + "s";
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return mins + "m";
  const hrs = Math.floor(mins / 60);
  return hrs + "h " + (mins % 60) + "m";
}

// --- ADD / REMOVE ---
async function manualAddSite() {
  const input = document.getElementById('newSiteInput');
  const rawUrl = input.value.trim();

  if (!rawUrl) return;

  const domain = rawUrl.replace(/^https?:\/\//, '').replace('www.', '').split('/')[0];
  const type = document.querySelector('input[name="newSiteType"]:checked').value;

  const data = await chrome.storage.local.get('blockedSites');
  let blockedSites = data.blockedSites || {};

  blockedSites[domain] = { type: type, addedDate: new Date().toLocaleDateString() };

  await chrome.storage.local.set({ blockedSites });
  input.value = '';
  
  // Refresh UI & Notify Background
  refreshDashboard();
  chrome.runtime.sendMessage({ action: "update_rules" });
}

async function removeSite(domain) {
  if (!confirm(`Remove the rule for ${domain}?`)) return;
  const data = await chrome.storage.local.get('blockedSites');
  const blockedSites = data.blockedSites;
  delete blockedSites[domain];
  await chrome.storage.local.set({ blockedSites });
  
  refreshDashboard();
  chrome.runtime.sendMessage({ action: "update_rules" });
}

// --- EDIT ---
async function updateRule(domain, type) {
  const { blockedSites = {} } = await chrome.storage.local.get('blockedSites');
  if (blockedSites[domain]) {
    blockedSites[domain].type = type;
    await chrome.storage.local.set({ blockedSites });
    chrome.runtime.sendMessage({ action: "update_rules" });
  }
  refreshDashboard();
}

// --- QUOTES ---
async function addQuote() {
  const input = document.getElementById('newQuoteInput');
  const text = input.value.trim();
  if (!text) return;

  const data = await chrome.storage.local.get('customQuotes');
  let quotes = data.customQuotes || [];
  quotes.push(text);

  await chrome.storage.local.set({ customQuotes: quotes });
  input.value = '';
  renderQuotes();
}

async function renderQuotes() {
  const data = await chrome.storage.local.get('customQuotes');
  const quotes = data.customQuotes || [];
  const list = document.getElementById('quotesList');
  list.innerHTML = '';

  if (quotes.length === 0) {
    list.innerHTML = '<p style="text-align:center; color:#6b777c; margin-top:20px;">No custom quotes. Default quotes will appear.</p>';
    return;
  }

  quotes.forEach((quote, index) => {
    const div = document.createElement('div');
    div.className = 'quote-item';
    div.innerHTML = `<span style="font-style:italic; color:#555;">"${quote}"</span> <button class="btn-delete" data-index="${index}">Delete</button>`;
    list.appendChild(div);
  });

  document.querySelectorAll('.quote-item .btn-delete').forEach(btn => {
    btn.addEventListener('click', (e) => removeQuote(e.target.dataset.index));
  });
}

async function removeQuote(index) {
  if (!confirm('Delete this quote?')) return;
  const data = await chrome.storage.local.get('customQuotes');
  let quotes = data.customQuotes || [];
  quotes.splice(index, 1);
  await chrome.storage.local.set({ customQuotes: quotes });
  renderQuotes();
}