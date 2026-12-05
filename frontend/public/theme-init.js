// Applies the saved theme before first paint to avoid a light/dark flash.
// External file (not inline) so it works under a strict Content-Security-Policy.
;(function () {
  var pref = 'system'
  try {
    pref = localStorage.getItem('gewm.theme') || 'system'
  } catch (e) {}
  var dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
})()
