document.addEventListener('DOMContentLoaded', async () => {
  // background.js says why the site was stopped
  const blocked = new URLSearchParams(location.search).get('reason') === 'block';
  document.getElementById('reasonText').innerText = blocked ? 'This website is blocked.' : 'You have reached your limit.';

  document.getElementById('openDashboardBtn').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
    // Close this blocked tab to clean up
    window.close();
  });

  // Show one of the user's quotes, or a default one
  const data = await chrome.storage.local.get('customQuotes');
  const customQuotes = data.customQuotes || [];

  const defaultQuotes = [
    "Focus on being productive instead of busy.",
    "The secret of getting ahead is getting started.",
    "Lost time is never found again.",
    "Don't let yesterday take up too much of today.",
    "You can do anything, but not everything."
  ];

  const allQuotes = customQuotes.length > 0 ? customQuotes : defaultQuotes;
  const randomQuote = allQuotes[Math.floor(Math.random() * allQuotes.length)];
  
  document.getElementById('quoteDisplay').innerText = `"${randomQuote}"`;
});