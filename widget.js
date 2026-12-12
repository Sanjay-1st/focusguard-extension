// Floating countdown for sites on the 5 Min Limit. Time is counted by background.js.
const LIMIT_SECONDS = 300;
const domain = location.hostname.replace('www.', '');
let host = null;
let timeText = null;
let dragging = false;

// Position is kept as distance from the bottom-right corner, and never leaves the window
function place(box, { right, bottom }) {
  const view = document.documentElement;
  const clamp = (v, max) => Math.min(Math.max(v, 0), Math.max(max, 0));
  box.style.right = clamp(right, view.clientWidth - box.offsetWidth) + 'px';
  box.style.bottom = clamp(bottom, window.innerHeight - box.offsetHeight) + 'px';
}

function makeDraggable(box) {
  let start = null;
  box.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    box.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY, right: parseFloat(box.style.right), bottom: parseFloat(box.style.bottom) };
    dragging = true;
  });
  box.addEventListener('pointermove', (e) => {
    if (start) place(box, { right: start.right - (e.clientX - start.x), bottom: start.bottom - (e.clientY - start.y) });
  });
  const drop = () => {
    if (!start) return;
    start = null;
    dragging = false;
    chrome.storage.local.set({ widgetPos: { right: parseFloat(box.style.right), bottom: parseFloat(box.style.bottom) } });
  };
  box.addEventListener('pointerup', drop);
  box.addEventListener('pointercancel', drop);
}

async function renderWidget() {
  const { blockedSites = {}, usageLog = {}, darkMode, widgetPos = { right: 20, bottom: 20 } } =
    await chrome.storage.local.get(['blockedSites', 'usageLog', 'darkMode', 'widgetPos']);

  if (blockedSites[domain]?.type !== 'limit') {
    host?.remove();
    host = null;
    return;
  }

  if (!host) {
    // Shadow DOM keeps the website's styles away from the widget
    host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        .box { position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; padding: 10px 16px; border-radius: 14px;
               background: #fff; color: #172033; border: 1px solid #dde2ec; font: 12px/1.3 'Segoe UI', system-ui, sans-serif; text-align: center;
               box-shadow: 0 6px 20px rgba(0,0,0,0.35); cursor: grab; user-select: none; touch-action: none; }
        .box:active { cursor: grabbing; }
        .time { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
        .dark { background: #191f2e; color: #e8ecf5; border-color: #2e374b; }
        .low { background: #b3362b; border-color: #b3362b; color: #fff; }
      </style>
      <div class="box" role="timer" title="Drag to move"><div class="time"></div>left today</div>`;
    timeText = root.querySelector('.time');
    document.documentElement.appendChild(host);
    makeDraggable(root.querySelector('.box'));
  }

  const left = Math.max(LIMIT_SECONDS - (usageLog[domain] || 0), 0);
  timeText.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  timeText.parentElement.classList.toggle('low', left <= 60);
  timeText.parentElement.classList.toggle('dark', !!darkMode);
  if (!dragging) place(timeText.parentElement, widgetPos);
}

chrome.storage.onChanged.addListener((changes) => {
  if (changes.usageLog || changes.blockedSites || changes.darkMode || changes.widgetPos) renderWidget();
});
window.addEventListener('resize', renderWidget);
renderWidget();
