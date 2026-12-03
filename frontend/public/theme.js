// Apply the theme before rendering to avoid a light flash.
try {
  var theme = localStorage.getItem('theme')
  if (!theme) theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  document.documentElement.dataset.theme = theme
} catch {}
