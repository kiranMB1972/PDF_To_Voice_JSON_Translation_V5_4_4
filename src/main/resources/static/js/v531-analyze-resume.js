/* V5.3.1 - "ANALYZE WHILE IT IS READING" fix (own file; nothing existing is changed).
   Bug: while "Translate JSON & speak" was reading aloud, pressing Analyze loaded the document again - loadDoc() calls stop() - the screen changed to the Analyze panels and the
   voice went silent; only a manual Play brought it back. Now: if the voice WAS playing when Analyze is pressed by a person, Play is pressed again by itself as soon as
   the fresh pages are ready (same page position as the reader chooses, in the language that is selected). Stop / Pause pressed by hand in between cancels it.
   Cost: one 300 ms check that exists ONLY between an Analyze press and the resume (max 3 minutes); nothing runs at any other time. ES5 (old Edge). */
(function (root) {
  'use strict';
  var doc = root.document, timer = null, armed = false;
  function $(id) { return doc.getElementById(id); }
  function st() { var h = root.PDFVOICE_hooks; try { return h && h.state ? h.state() : null; } catch (e) { return null; } }
  function say(t) { try { if (root.WNMessages && root.WNMessages.post) root.WNMessages.post('buttons', t, 'info'); } catch (e) { /* optional */ } }
  function stopWatch() { armed = false; if (timer) { root.clearInterval(timer); timer = null; } }
  function watch() {
    var t0 = Date.now(), seenBusy = false;
    if (timer) root.clearInterval(timer);
    timer = root.setInterval(function () {
      var a = $('analyzeBtn'), busy = !!(a && a.classList.contains('busy')), s = st();
      if (!armed || !s) { stopWatch(); return; }
      if (busy) seenBusy = true;
      if (!busy && (seenBusy || Date.now() - t0 > 1500) && s.hasDoc && s.garbled > 0 && s.garbled >= s.readable) { stopWatch(); return; }   // V5.3.3.1: mostly picture / old-font pages - no Play on them
      if (!busy && (seenBusy || Date.now() - t0 > 1500) && s.hasDoc && s.readable > 0 && !s.playing) {
        stopWatch();
        var p = $('playBtn'); if (p && !p.disabled) { say('Analyze is done - the reading continues by itself.'); p.click(); }
        return;
      }
      if (!busy && Date.now() - t0 > 6000 && !(s.hasDoc && s.readable > 0)) { stopWatch(); return; }     // Analyze ended with an error / no text: nothing to resume
      if (Date.now() - t0 > 180000) stopWatch();
    }, 300);
  }
  doc.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('button') : null; if (!t) return;
    if (t.id === 'analyzeBtn' && e.isTrusted !== false) {
      var s = st();
      if (s && s.playing && !t.disabled) { armed = true; watch(); }
    } else if (armed && (t.id === 'stopBtn' || t.id === 'playBtn') && e.isTrusted !== false) { stopWatch(); }     // the person took over by hand
  }, true);
})(window);
