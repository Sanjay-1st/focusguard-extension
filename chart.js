// History chart on the dashboard: stacked columns, lines, or a calendar heatmap

// Seconds spent on a domain on one date. usageLog also covers today's time counted before history was saved.
function secondsOn(domain, date, { history = {}, usageLog = {}, lastDate }) {
  const saved = history[date.toLocaleDateString('en-CA')]?.[domain] || 0;
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  return isToday && lastDate === now.toLocaleDateString() ? Math.max(saved, usageLog[domain] || 0) : saved;
}

const daysAgo = (n) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
};
const shortDate = (d) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

// Oldest first. Days: last 14. Weeks: last 8 blocks of 7 days ending today. Months: last 6 calendar months.
function timeBuckets(period) {
  if (period === 'day') {
    return Array.from({ length: 14 }, (_, i) => ({ label: shortDate(daysAgo(13 - i)), dates: [daysAgo(13 - i)] }));
  }
  if (period === 'week') {
    return Array.from({ length: 8 }, (_, i) => {
      const dates = Array.from({ length: 7 }, (_, j) => daysAgo((7 - i) * 7 + 6 - j));
      return { label: shortDate(dates[0]), dates };
    });
  }
  return Array.from({ length: 6 }, (_, i) => {
    const first = new Date(new Date().getFullYear(), new Date().getMonth() - (5 - i), 1, 12);
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const dates = Array.from({ length: count }, (_, j) => new Date(first.getFullYear(), first.getMonth(), j + 1, 12));
    return { label: first.toLocaleDateString(undefined, { month: 'short' }), dates };
  });
}

function svgEl(parent, tag, attrs, text) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  if (text !== undefined) el.textContent = text;
  parent.appendChild(el);
  return el;
}

// One series per website. A site keeps its color; the sixth and later share "Other".
function buildSeries(domains, buckets, data) {
  const series = [];
  const other = { name: 'Other', color: 'var(--muted)', values: buckets.map(() => 0) };
  domains.forEach((domain, index) => {
    const values = buckets.map(b => b.dates.reduce((sum, d) => sum + secondsOn(domain, d, data), 0));
    if (!values.some(Boolean)) return;
    if (index < 5) series.push({ name: domain, color: `var(--series-${index + 1})`, values });
    else values.forEach((v, i) => other.values[i] += v);
  });
  if (other.values.some(Boolean)) series.push(other);
  return series;
}

function drawAxisChart(svg, type, buckets, series, width, height) {
  const left = 40, top = 16, bottom = 22;
  const plotW = width - left - 4, plotH = height - top - bottom;
  const totals = buckets.map((_, i) => series.reduce((sum, s) => sum + s.values[i], 0));
  const peak = type === 'columns' ? Math.max(...totals) : Math.max(...series.flatMap(s => s.values));
  const max = Math.max(peak, 60);
  const y = (v) => top + plotH - (v / max) * plotH;
  const step = plotW / buckets.length;
  const x = (i) => left + step * (i + 0.5);

  [0, 0.5, 1].forEach(f => {
    svgEl(svg, 'line', { x1: left, x2: width - 4, y1: y(max * f), y2: y(max * f), class: 'grid' });
    svgEl(svg, 'text', { x: left - 6, y: y(max * f) + 4, 'text-anchor': 'end' }, f ? formatTime(Math.round(max * f)) : '0');
  });
  // Skip labels that would collide
  const every = Math.ceil(46 / step);
  buckets.forEach((b, i) => {
    if ((buckets.length - 1 - i) % every === 0) svgEl(svg, 'text', { x: x(i), y: height - 6, 'text-anchor': 'middle' }, b.label);
  });

  if (type === 'columns') {
    const barW = Math.min(step * 0.6, 34);
    buckets.forEach((b, i) => {
      let used = 0;
      series.forEach(s => {
        const v = s.values[i];
        if (!v) return;
        // 2px gap between stacked parts
        const h = Math.max((v / max) * plotH - 2, 1);
        const rect = svgEl(svg, 'rect', { x: x(i) - barW / 2, y: y(used + v), width: barW, height: h, rx: 2, style: `fill:${s.color}` });
        svgEl(rect, 'title', {}, `${b.label}: ${s.name} ${formatTime(v)}`);
        used += v;
      });
    });
  } else {
    series.forEach(s => {
      svgEl(svg, 'polyline', { points: s.values.map((v, i) => `${x(i)},${y(v)}`).join(' '), style: `fill:none;stroke:${s.color};stroke-width:2` });
      s.values.forEach((v, i) => {
        const dot = svgEl(svg, 'circle', { cx: x(i), cy: y(v), r: 4, style: `fill:${s.color}` });
        svgEl(dot, 'title', {}, `${buckets[i].label}: ${s.name} ${formatTime(v)}`);
      });
    });
  }
}

// Rows are calendar weeks (Monday first), darker means more time on all websites together
function drawHeatmap(svg, domains, data, width, height) {
  const weeks = 8, left = 56, top = 16;
  const cellW = (width - left) / 7, cellH = (height - top) / weeks;
  const sinceMonday = (new Date().getDay() + 6) % 7;
  const count = (weeks - 1) * 7 + sinceMonday + 1;
  const days = Array.from({ length: count }, (_, i) => daysAgo(count - 1 - i));
  const totals = days.map(d => domains.reduce((sum, domain) => sum + secondsOn(domain, d, data), 0));
  const max = Math.max(...totals, 1);

  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((name, i) =>
    svgEl(svg, 'text', { x: left + cellW * (i + 0.5), y: 10, 'text-anchor': 'middle' }, name));
  days.forEach((date, i) => {
    const col = i % 7, row = Math.floor(i / 7);
    if (col === 0) svgEl(svg, 'text', { x: 0, y: top + cellH * (row + 0.5) + 4 }, shortDate(date));
    const style = totals[i] ? `fill:var(--used);fill-opacity:${0.25 + 0.75 * totals[i] / max}` : 'fill:var(--line)';
    const cell = svgEl(svg, 'rect', { x: left + cellW * col + 1, y: top + cellH * row + 1, width: cellW - 2, height: cellH - 2, rx: 3, style });
    svgEl(cell, 'title', {}, `${shortDate(date)}: ${formatTime(totals[i])}`);
  });
}

function renderHistory(domains, data) {
  const box = document.getElementById('historyChart');
  const legend = document.getElementById('historyLegend');
  const type = document.querySelector('input[name="chartType"]:checked').value;
  const period = document.querySelector('input[name="chartPeriod"]:checked').value;
  // The heatmap is always one square per day
  document.getElementById('periodSwitch').classList.toggle('hidden', type === 'heat');

  const width = box.clientWidth || 800;
  const height = 200;
  box.innerHTML = '';
  legend.innerHTML = '';

  const buckets = timeBuckets(period);
  const series = buildSeries(domains, buckets, data);
  if (type !== 'heat' && !series.length) {
    box.innerHTML = '<p class="chart-empty">No time recorded yet. Visit a site on the 5 Min Limit and it will appear here.</p>';
    return;
  }

  const svg = svgEl(box, 'svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', height, role: 'img', 'aria-label': 'Time spent over time. The numbers are in the Time spent table.' });
  if (type === 'heat') {
    drawHeatmap(svg, domains, data, width, height);
    legend.textContent = 'Lighter: less time. Darker: more time.';
    return;
  }
  drawAxisChart(svg, type, buckets, series, width, height);
  series.forEach(s => {
    const item = document.createElement('span');
    item.className = 'legend-item';
    item.innerHTML = '<i></i>';
    item.firstChild.style.background = s.color;
    item.append(s.name);
    legend.appendChild(item);
  });
}
