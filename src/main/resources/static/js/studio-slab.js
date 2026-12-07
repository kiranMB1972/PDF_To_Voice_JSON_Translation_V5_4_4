/* StudioSlab (V4.4.4.4.4) - NEW file. Shows Edition Studio (port 8100) as a 3D metal slab inside THIS page, in the empty right side, so the administrator sees ONE
   Microsoft Edge window instead of two. Only when the address has ?studio=1 (Run_All.bat opens it so; remembered for this tab). Client editions never show it.
   The slab starts OPEN; the metal handle slides it away and back. ES5 for old Edge, no libraries. */
(function (root) {
  'use strict';

  function wanted(win) {
    var s = '';
    try { s = win.location.search || ''; } catch (e) { s = ''; }
    if (/[?&]studio=1(&|$)/.test(s)) { try { win.sessionStorage.setItem('pdfvoice.studio', '1'); } catch (e1) { /* private window */ } return true; }
    try { return win.sessionStorage.getItem('pdfvoice.studio') === '1'; } catch (e2) { return false; }
  }

  function studioUrl(win) { return win.location.protocol + '//' + win.location.hostname + ':8100/'; }

  function init(win) {
    win = win || root;
    var doc = win.document;
    if (!doc || !doc.body || doc.getElementById('studioSlab') || !wanted(win)) return null;
    var url = studioUrl(win);
    var slab = doc.createElement('aside');
    slab.id = 'studioSlab';
    slab.setAttribute('aria-label', 'Edition Studio');
    slab.innerHTML = '<button type="button" id="studioHandle" title="Slide the Studio away / back" aria-expanded="true">STUDIO</button>' +
      '<span class="screw s1"></span><span class="screw s2"></span><span class="screw s3"></span><span class="screw s4"></span>' +
      '<div class="plate">EDITION STUDIO</div>' +
      '<div class="screen"><iframe id="studioFrame" title="Edition Studio" src="' + url + '?embed=1"></iframe>' +
      '<div class="down">Edition Studio is not running yet.<br>Start it with Run_All.bat.</div></div>';
    doc.body.appendChild(slab);
    var handle = doc.getElementById('studioHandle');
    function toggle(open) {
      var isOpen = typeof open === 'boolean' ? open : slab.className.indexOf('closed') >= 0;
      slab.className = slab.className.replace(/\s*closed/g, '') + (isOpen ? '' : ' closed');
      handle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }
    handle.onclick = function () { toggle(); };
    if ((win.innerWidth || 1400) < 1100) toggle(false);                 // a narrow screen has no empty right side: start slid away
    // is Studio answering? (no-cors: only "reachable or not" is needed)
    function ping() {
      if (!win.fetch) return;
      win.fetch(url, { mode: 'no-cors' }).then(function () { slab.className = slab.className.replace(/\s*off/g, ''); },
        function () { if (slab.className.indexOf('off') < 0) slab.className += ' off'; });
    }
    ping();
    var t = win.setInterval(ping, 6000);
    return { slab: slab, toggle: toggle, stop: function () { win.clearInterval(t); } };
  }

  var api = { init: init, wanted: wanted };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.StudioSlab = api;
  if (root.document && !(typeof module !== 'undefined' && module.exports)) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', function () { init(root); }); else init(root);
  }
}(typeof window !== 'undefined' ? window : this));
