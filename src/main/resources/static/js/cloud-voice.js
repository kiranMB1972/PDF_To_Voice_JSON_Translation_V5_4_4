/* CloudVoice - speaks text with Sarvam Bulbul v3 through the app's own server (POST /api/v1/cloud/tts; the key never reaches the browser).
 *
 * Throughput: the text is cut into short pieces (about 300 characters). While piece k is playing, pieces k+1 .. k+AHEAD are ALREADY being
 * synthesised in parallel, so there is no gap between pieces and a slow network is hidden behind the playing audio.
 * Same shape as EdgeSpeech.create(): speak(text, {speaker, lang, rate, onChunk(i,n,text), onEnd(), onError({code,message,hint,guide,started})}), stop().
 * onError carries started=false when nothing was played yet, so the page can fall back to the Edge voice for that text without a repeat.
 *
 * V4.4 - denial detection + seamless hand-over:
 *  - every request has a time limit (timeoutMs, default 12 s): a slow cloud is treated like a refusal (code CLOUD_TIMEOUT);
 *  - onError also carries chunk = the piece that could not be played and status = the HTTP status, so the page can continue
 *    with the Edge voice from EXACTLY that piece (opts.startChunk), mid-text, without repeating or skipping anything;
 *  - pieces are cut like the Edge voice and the on-screen highlight (220 characters), so piece numbers always match.
 */
(function (root) {
  'use strict';

  function create(env) {
    env = env || {};
    var fetchFn = env.fetch || (root.fetch ? root.fetch.bind(root) : null);
    var AudioCtor = env.Audio || root.Audio;
    var ES = env.EdgeSpeech || root.EdgeSpeech;
    var AHEAD = env.ahead == null ? 2 : env.ahead, MAX_CHUNK = env.maxChunk || 220;
    var TIMEOUT_MS = env.timeoutMs == null ? 12000 : env.timeoutMs;
    var AbortCtor = env.AbortController || root.AbortController;
    var setT = env.setTimeout || (root.setTimeout ? root.setTimeout.bind(root) : setTimeout);
    var clearT = env.clearTimeout || (root.clearTimeout ? root.clearTimeout.bind(root) : clearTimeout);
    var inflight = [];                                                         // controllers of the requests still running
    var token = 0, current = null;

    function supported() { return !!(AudioCtor && fetchFn && ES); }

    function synth(text, lang, speaker) {
      var ctl = AbortCtor ? new AbortCtor() : null, timedOut = false, timer = null;
      var init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, lang: lang, speaker: speaker || null, pace: 1 }) };
      if (ctl) { init.signal = ctl.signal; inflight.push(ctl); }
      if (TIMEOUT_MS > 0) timer = setT(function () { timedOut = true; if (ctl) { try { ctl.abort(); } catch (e) { /* ignore */ } } }, TIMEOUT_MS);
      function done() { if (timer) clearT(timer); if (ctl) { var k = inflight.indexOf(ctl); if (k >= 0) inflight.splice(k, 1); } }
      var p = fetchFn('/api/v1/cloud/tts', init)
        .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* not JSON */ } return { ok: r.ok, status: r.status, json: j }; }); })
        .then(function (o) {
          done();
          if (timedOut) throw timeoutError();
          var mime = (o.json && o.json.mime) || 'audio/wav';
          if (o.ok && o.json && o.json.audio && /^audio\//.test(mime)) return 'data:' + mime + ';base64,' + o.json.audio;
          var e = new Error((o.json && o.json.error) || (o.ok ? 'The voice service sent no playable audio.' : 'The voice service answered HTTP ' + o.status));
          e.code = (o.json && o.json.code) || (o.ok ? 'CLOUD_EMPTY_AUDIO' : 'CLOUD_ENGINE_ERROR'); e.status = o.status;
          e.hint = o.json && o.json.userGuidance; e.guide = o.json && o.json.guide;
          if (o.json && o.json.retryInSeconds > 0) e.retryInMs = o.json.retryInSeconds * 1000;    // the server's breaker says how long it pauses
          throw e;
        }, function () {
          done();
          if (timedOut) throw timeoutError();
          var e = new Error('The voice request did not reach the server.'); e.code = 'NETWORK'; e.hint = 'Check that the application is running.'; throw e;
        });
      return p;
    }
    function timeoutError() {
      var e = new Error('The cloud voice did not answer within ' + Math.round(TIMEOUT_MS / 1000) + ' seconds.');
      e.code = 'CLOUD_TIMEOUT'; e.hint = 'The Edge voice takes over; the cloud voice is tried again later.'; return e;
    }

    function stop() {
      token++;
      if (current) { try { current.pause(); } catch (e) { /* ignore */ } current = null; }
      inflight.splice(0).forEach(function (c) { try { c.abort(); } catch (e) { /* ignore */ } });   // late audio of an old run can never play
    }

    function speak(text, opts) {
      opts = opts || {};
      if (!supported()) { if (opts.onError) opts.onError({ code: 'unsupported', message: 'This browser cannot play the cloud voice.', started: false }); return { cancel: stop }; }
      var chunks = ES.chunkText(text, MAX_CHUNK);
      stop();
      var my = token, started = false, pending = {}, at = Math.max(0, Math.min(chunks.length, (opts.startChunk | 0)));
      if (!chunks.length) { setTimeout(function () { if (my === token && opts.onEnd) opts.onEnd(); }, 0); return { cancel: stop }; }

      function fetchAudio(i) {
        if (i >= chunks.length) return null;
        if (!pending[i]) { pending[i] = synth(chunks[i], opts.lang, opts.speaker); pending[i].catch(function () { /* handled where it is awaited */ }); }
        return pending[i];
      }
      function fail(e) {
        if (my !== token) return;
        stop();
        if (opts.onError) opts.onError({ code: e.code || 'CLOUD_ENGINE_ERROR', message: e.message, hint: e.hint, guide: e.guide, status: e.status, retryInMs: e.retryInMs,
                                         started: started, chunk: at, total: chunks.length });
      }
      function playFrom(i) {
        if (my !== token) return;
        if (i >= chunks.length) { if (opts.onEnd) opts.onEnd(); return; }
        at = i;
        var first = fetchAudio(i);
        for (var k = 1; k <= AHEAD; k++) fetchAudio(i + k);                     // the next pieces are synthesised while this one plays
        first.then(function (url) {
          if (my !== token) return;
          var a = new AudioCtor(url);
          current = a;
          a.playbackRate = opts.rate || 1;
          try { a.preservesPitch = true; } catch (e) { /* older browsers */ }
          a.onplay = function () { if (my !== token) return; started = true; if (opts.onChunk) opts.onChunk(i, chunks.length, chunks[i]); };
          a.onended = function () { if (my !== token) return; delete pending[i]; playFrom(i + 1); };
          a.onerror = function () { fail({ code: 'CLOUD_AUDIO', message: 'The browser could not play the audio it received.' }); };
          var pr = a.play();
          if (pr && typeof pr.catch === 'function') pr.catch(function (e) {
            fail(e && e.name === 'NotAllowedError' ? { code: 'not-allowed', message: 'The browser blocks sound until you click a button on the page. Click Play again.' } : { code: 'CLOUD_AUDIO', message: (e && e.message) || 'The audio could not start.' });
          });
        }, fail);
      }
      playFrom(at);
      return { cancel: stop };
    }

    return { supported: supported, speak: speak, stop: stop };
  }

  var api = { create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CloudVoice = api;
})(typeof window !== 'undefined' ? window : this);
