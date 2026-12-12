// Rules table, and adding, changing and removing a rule

// The rules table, most used today first
function renderRules(sites, data) {
  const usage = data.history?.[dayKey()] || {};     // seconds today, by domain
  const visits = data.visitLog?.[dayKey()] || {};   // visits today, by domain
  const tbody = document.getElementById('rulesTable');
  tbody.innerHTML = '';

  if (Object.keys(sites).length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">No rules active. Add a site above!</td></tr>';
    return;
  }

  // Most time spent today first, then most visited
  const ranked = Object.entries(sites).sort(([a], [b]) =>
    (usage[b] || 0) - (usage[a] || 0) || (visits[b] || 0) - (visits[a] || 0));

  for (const [domain, config] of ranked) {
    const tr = document.createElement('tr');
    
    // Usage Data
    const usedSeconds = Math.floor(usage[domain] || 0);
    const minutes = Math.floor(usedSeconds / 60);
    const percent = Math.min((usedSeconds / LIMIT_SECONDS) * 100, 100);
    const visitCount = visits[domain] || 0;
    
    let statusHTML = '';
    if (config.type === 'always') {
      statusHTML = '<span class="badge-blocked">Blocked</span>';
    } else {
      statusHTML = `
        <div class="progress-row">
          <div class="progress-bg"><div class="progress-fill"></div></div>
          <span>${minutes}m / 5m</span>
        </div>
      `;
    }

    tr.innerHTML = `
      <td class="site-name"></td>
      <td><span class="seg" role="radiogroup">
        <label><input type="radio" value="always" ${config.type === 'always' ? 'checked' : ''}><span>Full Block</span></label>
        <label><input type="radio" value="limit" ${config.type === 'limit' ? 'checked' : ''}><span>5 Min Limit</span></label>
      </span></td>
      <td>${statusHTML}</td>
      <td class="visits">${visitCount}</td>
      <td><button class="btn-delete">Remove</button></td>
    `;
    tr.cells[0].textContent = domain;
    const fill = tr.querySelector('.progress-fill');
    if (fill) fill.style.width = `${percent}%`;
    tr.querySelector('.seg').setAttribute('aria-label', `Rule type for ${domain}`);
    tr.querySelectorAll('input').forEach(input => input.setAttribute('name', `type-${domain}`));
    tr.querySelector('.btn-delete').setAttribute('data-domain', domain);
    tr.querySelector('.seg').addEventListener('change', (e) => updateRule(domain, e.target.value));
    tbody.appendChild(tr);
  }

  // Attach Delete Listeners
  document.querySelectorAll('#rulesTable .btn-delete').forEach(btn => {
    btn.addEventListener('click', (e) => removeSite(e.target.dataset.domain));
  });
}

// --- ADD / REMOVE ---
async function manualAddSite() {
  const input = document.getElementById('newSiteInput');
  const type = document.querySelector('input[name="newSiteType"]:checked').value;
  if (!await addRule(input.value, type)) return;
  input.value = '';
  refreshDashboard();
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
