// Applies the saved theme and look before first paint to avoid a flash.
// External file (not inline) so it works under a strict Content-Security-Policy.
;(function () {
  var pref = 'system'
  var look = 'classic'
  try {
    pref = localStorage.getItem('gewm.theme') || 'system'
    look = localStorage.getItem('gewm.look') || 'classic'
  } catch (e) {}
  var dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
  if (/^(flat|tonal|glass|bold)$/.test(look)) document.documentElement.setAttribute('data-look', look)
})()
