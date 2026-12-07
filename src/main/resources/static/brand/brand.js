/* V4.4.4.5 - WebNine Technology logo + footer on every screen (see brand.css). One file for all screens: a screen only adds
   <link rel="stylesheet" href=".../brand/brand.css"> and <script src=".../brand/brand.js"></script>. Written in ES5 (old Edge). */
(function () {
  'use strict';
  var me = document.currentScript, base = me && me.src ? me.src.replace(/brand\.js(\?.*)?$/, '') : 'brand/';
  var ALT_LOGO = 'WebNine Technology - get life to your dreams - IT training and job assistance';
  var ALT_FOOT = 'WebNine Technology - Call +91 8277279392 / 9986100110 / 8277279392 - WebNine Location: 7/248-O, RamaChandra Mission Road, Kollegal - 571440';
  function img(file, cls, alt) { var i = document.createElement('img'); i.src = base + file; i.className = cls; i.alt = alt; i.setAttribute('draggable', 'false'); return i; }
  function place() {
    if (!document.body || document.getElementById('wnFooter')) return;
    var top = document.querySelector('[data-wn-logo-top]');          // V4.4.4.4.2: a screen with a top-bar spot (main screen: beside "Check voices") gets the logo THERE
    var host = document.documentElement.className.indexOf('wn-game') >= 0 || top ? null : (document.querySelector('[data-wn-logo]') || document.querySelector('.hero'));
    var logo = img('webnine-logo.png', 'wn-logo wn-carve', ALT_LOGO); logo.id = 'wnLogo';
    if (top) { logo.className += ' wn-logo-top'; top.appendChild(logo); }
    else if (host) { host.className += ' wn-has-logo'; host.appendChild(logo); }
    else { var c = document.createElement('div'); c.className = 'wn-corner'; c.appendChild(logo); document.body.insertBefore(c, document.body.firstChild); }
    var f = document.createElement('footer'); f.id = 'wnFooter'; f.className = 'wn-footer'; f.setAttribute('role', 'contentinfo');
    f.appendChild(img('webnine-footer.png', 'wn-carve', ALT_FOOT));
    document.body.appendChild(f);
  }
  /* a full-window game includes this file at the START of <body> with data-wn-game: the footer is placed at once (before the game sizes its playfield) */
  if (me && me.hasAttribute && me.hasAttribute('data-wn-game')) { document.documentElement.className += ' wn-game'; place(); return; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place); else place();
})();
