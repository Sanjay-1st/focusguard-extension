// Follow the dark mode switch from the settings page
const applyTheme = (dark) => document.body.classList.toggle('dark', !!dark);
chrome.storage.local.get('darkMode').then(({ darkMode }) => applyTheme(darkMode));
chrome.storage.onChanged.addListener((changes) => {
  if (changes.darkMode) applyTheme(changes.darkMode.newValue);
});
