/* VoiceRouter (V4.4) - decides, instantly and without asking the network, whether the next piece is spoken by the cloud voice
 * (Sarvam Bulbul v3) or by the free Microsoft Edge Natural voice.
 *
 * It is a small circuit breaker:
 *   CLOUD      -> the cloud voice is used.
 *   EDGE       -> the cloud refused (no key, wrong key, quota / rate limit, too slow, server says "paused") or failed repeatedly:
 *                 the Edge voice is used at once for everything, and NO request is sent to the cloud until the cool-down ends.
 *   PROBE      -> the cool-down ended: exactly ONE request may try the cloud again. Success -> CLOUD, failure -> EDGE again.
 *
 * Race-free by construction: every change of provider increases `epoch`; the server's own breaker (GET /api/v1/cloud/status ->
 * voiceBreaker) is applied only when its epoch is newer than the last one seen, so a late or repeated status can never undo
 * a newer decision. Only one probe can be in flight at a time.
 */
(function (root) {
  'use strict';

  /* A refusal: switch at once (waiting for a second try would only make the child wait). */
  var DENIAL = ['CLOUD_KEY_MISSING', 'CLOUD_KEY_INVALID', 'CLOUD_RATE_LIMIT', 'CLOUD_VOICE_PAUSED', 'CLOUD_TIMEOUT', 'CLOUD_EMPTY_AUDIO'];
  /* Not the cloud's fault: the request itself or the browser (sound blocked until a click, a language without a cloud voice). */
  var IGNORED = ['not-allowed', 'unsupported', 'CLOUD_UNSUPPORTED', 'CLOUD_BAD_REQUEST'];

  function create(env) {
    env = env || {};
    var now = env.now || function () { return Date.now(); };
    var COOLDOWN = env.cooldownMs == null ? 5 * 60 * 1000 : env.cooldownMs;
    var THRESHOLD = env.threshold || 2;                       // ordinary failures in a row before switching
    var PROBE_MS = env.probeTimeoutMs || 30000;              // a probe that never reported back (the child pressed Stop) frees itself
    var st = { mode: 'CLOUD', epoch: 0, failures: 0, until: 0, reason: '', since: now(), probing: false, probeAt: 0, serverEpoch: -1 };
    var listeners = [];

    function snapshot() {
      return { provider: st.mode === 'CLOUD' ? 'CLOUD' : 'EDGE', mode: st.mode, epoch: st.epoch, reason: st.reason, since: st.since,
               retryInMs: st.mode === 'EDGE' ? Math.max(0, st.until - now()) : 0 };
    }
    function change(mode, reason, untilMs) {
      var was = st.mode;
      st.mode = mode; st.reason = reason || ''; st.until = untilMs || 0; st.failures = 0; st.probing = false;
      if (was !== mode) { st.epoch++; st.since = now(); var s = snapshot(); listeners.slice().forEach(function (fn) { try { fn(s); } catch (e) { /* a listener must not break the switch */ } }); }
    }

    /* May the next piece use the cloud voice? Never blocks, never calls the network. */
    function allowCloud() {
      if (st.mode === 'CLOUD') return true;
      if (st.mode === 'EDGE') {
        if (now() < st.until) return false;
        st.mode = 'PROBE'; st.probing = true; st.probeAt = now();   // the cool-down is over: let exactly one request try again
        return true;
      }
      if (st.probing && now() - st.probeAt < PROBE_MS) return false;   // PROBE: one try is already running
      st.probing = true; st.probeAt = now();
      return true;
    }

    /* The same answer as allowCloud() WITHOUT taking the probe - for labels and voice lists. */
    function peek() {
      if (st.mode === 'CLOUD') return true;
      if (st.mode === 'EDGE') return now() >= st.until;
      return !st.probing || now() - st.probeAt >= PROBE_MS;
    }

    function success() {
      if (st.mode !== 'CLOUD') change('CLOUD', '', 0); else st.failures = 0;
    }

    /* opts.retryInMs: the server says how long its own pause lasts. Returns true when the provider is now EDGE. */
    function failure(code, opts) {
      if (IGNORED.indexOf(code) >= 0) { if (st.mode === 'PROBE') st.probing = false; return st.mode === 'EDGE'; }
      var wait = opts && opts.retryInMs > 0 ? opts.retryInMs : COOLDOWN;
      if (st.mode === 'PROBE' || DENIAL.indexOf(code) >= 0) { change('EDGE', code, now() + wait); return true; }
      st.failures++;
      if (st.failures >= THRESHOLD) { change('EDGE', code, now() + wait); return true; }
      return false;
    }

    /* The server's breaker (one for all children): applied only when its epoch is newer. */
    function applyServer(s) {
      if (!s || typeof s.epoch !== 'number' || s.epoch <= st.serverEpoch) return false;
      st.serverEpoch = s.epoch;
      if (s.provider === 'EDGE') { change('EDGE', s.reason || 'CLOUD_VOICE_PAUSED', now() + Math.max(1000, (s.retryInSeconds || 0) * 1000)); return true; }
      if (s.provider === 'CLOUD' && st.mode === 'EDGE' && st.reason === 'CLOUD_VOICE_PAUSED') change('CLOUD', '', 0);
      return true;
    }

    function onChange(fn) { listeners.push(fn); return function () { var k = listeners.indexOf(fn); if (k >= 0) listeners.splice(k, 1); }; }
    function reset() { change('CLOUD', '', 0); }

    return { allowCloud: allowCloud, peek: peek, success: success, failure: failure, applyServer: applyServer, snapshot: snapshot, onChange: onChange, reset: reset };
  }

  var api = { create: create, DENIAL: DENIAL.slice(), IGNORED: IGNORED.slice() };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.VoiceRouter = api;
})(typeof window !== 'undefined' ? window : this);
