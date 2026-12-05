'use strict';

function themeToggleButton(place) {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const next = theme === 'dark' ? 'terang' : 'gelap';
  return '<button class="iconbtn theme-toggle theme-toggle-' + place + '" type="button" data-action="theme-toggle" aria-label="Aktifkan tema ' + next + '" title="Aktifkan tema ' + next + '">' +
    icon(theme === 'dark' ? 'moon' : 'sun') + '</button>';
}

function setTheme(theme) {
  const activeTheme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = activeTheme;
  sset('spas1-theme', activeTheme);
  const next = activeTheme === 'dark' ? 'terang' : 'gelap';
  $$('.theme-toggle').forEach(button => {
    button.innerHTML = icon(activeTheme === 'dark' ? 'moon' : 'sun');
    button.setAttribute('aria-label', 'Aktifkan tema ' + next);
    button.title = 'Aktifkan tema ' + next;
  });
  const themeColor = $('meta[name="theme-color"]');
  if (themeColor) themeColor.content = activeTheme === 'dark' ? '#101A20' : '#007FFF';
}

function toggleTheme() {
  setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
}

setTheme(sget('spas1-theme', 'light'));
