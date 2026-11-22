// Runs before the home page paints. Kept out of the HTML so the content security policy can refuse every
// inline script. Applies the colours picked on the last visit (only names and values that look like CSS
// colours or sizes: nothing stored here can smuggle in url(…) or other CSS), then flags motion as ready.
(function () {
  try {
    var v = JSON.parse(localStorage.getItem('room-planner:theme-vars') || 'null')
    var okKey = /^--[a-z0-9-]{1,40}$/i
    var okVal = /^(#[0-9a-f]{3,8}|rgba?\([0-9.,%\s/]+\)|-?[0-9.]+(px|em|rem|%)?)$/i
    if (v && typeof v === 'object') for (var k in v) if (okKey.test(k) && typeof v[k] === 'string' && okVal.test(v[k])) document.documentElement.style.setProperty(k, v[k])
  } catch (e) { /* first visit, or storage blocked: the default colours stand */ }
  var html = document.documentElement
  html.classList.add('m-enter', 'mo-js')
  setTimeout(function () { html.classList.add('m-enter-done') }, 700)
  setTimeout(function () { html.classList.add('mo-safe') }, 2500)
})()
