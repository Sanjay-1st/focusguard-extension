// Gauges and the time spent table

// A half-circle gauge for every website, and one column for all limited sites together
function renderGauges(sites, data) {
  const usage = data.history?.[dayKey()] || {};     // seconds today, by domain
  const box = document.getElementById('gauges');
  const allBox = document.getElementById('allLimits');
  allBox.innerHTML = '';
  const all = Object.keys(sites).sort((a, b) => (usage[b] || 0) - (usage[a] || 0));
  const domains = all.filter(d => sites[d].type === 'limit');
  if (!all.length) {
    box.innerHTML = '<p class="chart-empty">Add a website to see its gauge.</p>';
    return;
  }

  const used = d => Math.min(usage[d] || 0, LIMIT_SECONDS);
  const total = domains.reduce((sum, d) => sum + used(d), 0);
  const allPercent = Math.round(total / (domains.length * LIMIT_SECONDS) * 100);

  box.innerHTML = '';
  allBox.innerHTML = !domains.length ? '' : `
    <div class="gauge ${allPercent >= 80 ? 'high' : ''}">
      <div class="gauge-name">All limits</div>
      <div class="column">
        <div class="column-scale"><span>100%</span><span>50%</span><span>0%</span></div>
        <div class="column-track"><div class="column-fill" style="height:${allPercent}%"></div></div>
        <strong>${allPercent}%</strong>
      </div>
      <div class="gauge-note">${formatTime(total)} of ${formatTime(domains.length * LIMIT_SECONDS)}</div>
    </div>`;

  all.forEach(domain => {
    const blocked = sites[domain].type === 'always';
    const percent = blocked ? 100 : Math.round(used(domain) / LIMIT_SECONDS * 100);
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
      <div class="gauge-note">${blocked ? 'Full Block' : percent >= 100 ? 'Limit reached' : formatTime(LIMIT_SECONDS - used(domain)) + ' left'}</div>`;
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
