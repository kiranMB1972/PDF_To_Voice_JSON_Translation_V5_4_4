/* V5.3.0 - NEW file. On the Admin screen of the School panel: ONE switch - "Cosmos pass-time" Enabled / Disabled. Default Disabled.
   Saved on the server (config/features.properties, cosmos-enabled). Switching it ON shows the Cosmos edge tab at once when the Cosmos service (cosmos-service, port 8106)
   is running; the launchers start that service at the next start only when the switch is on. ES5, panel.js is not changed. */
(function (root) {
  'use strict';
  var doc = root.document;
  function S() { return root.School; }
  function row(state) {
    var S0 = S(), el = S0.el, on = !!state.cosmosEnabled;
    var btn = el('button', { type: 'button', class: 'sm af-toggle' + (on ? ' on' : ''), text: on ? '✔ Enabled' : '✖ Disabled', title: 'Switch the optional Cosmos pass-time (space wonders, live tutorials) on or off' });
    btn.onclick = function () {
      btn.disabled = true;
      S0.api('PUT', '/school/api/admin/features', { cosmosEnabled: !on }).then(function (j) {
        try { doc.dispatchEvent(new root.CustomEvent('wn-features', { detail: j })); } catch (e) { /* the loader checks again by itself later */ }
        var r = doc.getElementById('czRow'); if (r && r.parentNode) r.parentNode.replaceChild(row(j), r);
      }).catch(function (e) { btn.disabled = false; S0.showError(e, 'Cosmos switch', doc.getElementById('schoolNotice')); });
    };
    return el('div', { class: 'sp-item af-row', id: 'czRow' }, [el('div', null, [el('b', { text: '🔭 Cosmos pass-time (space wonders)' }),
      el('small', { text: 'Optional, runs as its own small server. Disabled = nothing of it is shown. Enabled = a slim edge tab and sliding panels, never over the tools of the reader. Starts with the application (restart after switching on).' })]), el('div', { class: 'row' }, [btn])]);
  }
  function attach() {
    var body = doc.getElementById('schoolBody'); if (!body || !S() || doc.getElementById('czRow')) return;
    var role = body.querySelector('.sp-role'); if (!role || !/ADMIN SCREEN/.test(role.textContent || '')) return;
    var sp = body.querySelector('.sp'); if (!sp) return;
    var holder = S().el('div', { id: 'czRow' }); sp.appendChild(holder);
    S().api('GET', '/school/api/admin/features').then(function (j) { if (holder.parentNode) holder.parentNode.replaceChild(row(j), holder); })
      .catch(function () { if (holder.parentNode) holder.parentNode.removeChild(holder); });
  }
  function init() {
    var body = doc.getElementById('schoolBody'); if (!body) { root.setTimeout(init, 500); return; }
    if (root.MutationObserver) new root.MutationObserver(attach).observe(body, { childList: true, subtree: true }); else root.setInterval(attach, 1000);
    attach();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
