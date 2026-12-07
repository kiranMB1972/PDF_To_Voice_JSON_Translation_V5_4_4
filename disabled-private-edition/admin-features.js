/* AdminFeatures (V5.0.1) - NEW file. On the Admin screen of the School panel (School Login -> Admin login) a switch for the
   "Deep Voiced Female" + Adults (18+) combo button: Enabled / Disabled for this application. Saved on the server (config/features.properties);
   the main page (js/deep-female.js) follows it within seconds. panel.js is not changed: this file adds its row when the Admin screen is drawn. ES5. */
(function (root) {
  'use strict';
  var doc = root.document;
  function S() { return root.School; }

  function row(state) {
    var S0 = S(), el = S0.el, on = !!state.deepFemaleAdults;
    var btn = el('button', { type: 'button', class: 'sm af-toggle' + (on ? ' on' : ''), text: on ? '✔ Enabled' : '✖ Disabled',
      title: 'Switch the "Deep Voiced Female" + Adults (18+) combo button on or off for this application' });
    btn.onclick = function () {
      btn.disabled = true;
      S0.api('PUT', '/school/api/admin/features', { deepFemaleAdults: !on }).then(function (j) {
        try { doc.dispatchEvent(new CustomEvent('wn-features', { detail: j })); } catch (e) { /* old browser: the main page polls */ }
        var r = doc.getElementById('afRow'); if (r && r.parentNode) r.parentNode.replaceChild(row(j), r);
      }).catch(function (e) { btn.disabled = false; S0.showError(e, 'Deep Voiced Female switch', doc.getElementById('schoolNotice')); });
    };
    var r = el('div', { class: 'sp-item af-row', id: 'afRow' }, [el('div', null, [el('b', { text: '🎙 Deep Voiced Female + Adults (18+)' }),
      el('small', { text: 'The combo button in the top line of the reader. Disabled = nobody can choose it.' })]), el('div', { class: 'row' }, [btn])]);
    return r;
  }

  function attach() {
    var body = doc.getElementById('schoolBody'); if (!body || !S() || doc.getElementById('afRow')) return;
    var role = body.querySelector('.sp-role'); if (!role || !/ADMIN SCREEN/.test(role.textContent || '')) return;
    var sp = body.querySelector('.sp'); if (!sp) return;
    var holder = S().el('div', { id: 'afRow' }); sp.appendChild(holder);          // placeholder: never added twice
    S().api('GET', '/school/api/admin/features').then(function (j) { if (holder.parentNode) holder.parentNode.replaceChild(row(j), holder); })
      .catch(function () { if (holder.parentNode) holder.parentNode.removeChild(holder); });
  }

  function init() {
    var body = doc.getElementById('schoolBody');
    if (!body) { root.setTimeout(init, 500); return; }
    if (root.MutationObserver) new root.MutationObserver(attach).observe(body, { childList: true, subtree: true });
    else root.setInterval(attach, 1000);
    attach();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
