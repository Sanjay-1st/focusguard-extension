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
    div.innerHTML = `<span style="font-style:italic; color:#555;"></span> <button class="btn-delete" data-index="${index}">Delete</button>`;
    div.querySelector('span').textContent = `"${quote}"`;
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
