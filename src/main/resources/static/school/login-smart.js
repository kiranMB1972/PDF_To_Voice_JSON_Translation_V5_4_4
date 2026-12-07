/* V5.2 - NEW file (ES5, old Edge). SMART LOGIN: Admin login is prioritised.
   Before: typing an Admin's user name + password under "Student login" showed the red "Wrong door" card and the person had to click "Admin login" and type again.
   Now: when the user name + password are correct for an ADMIN account, the "Admin login" button slides in for a moment (a short animation) and the person is logged in as Admin at once.
   Only the "wrong door" refusal is handled here - and only after the server has already accepted the password. A wrong password still shows the normal red card; a student typing
   under "Admin login" still gets the normal "Wrong door" card; the Student screen (/student/) is not touched. School.login is wrapped, school/panel.js is unchanged. */
(function (root) {
  'use strict';
  var S = root.School;
  if (!S || S.smartLogin || typeof S.login !== 'function') return;
  var orig = S.login, doc = root.document, FLIP_MS = 750;

  function isAdminDoor(e) {
    if (!e || e.status !== 403) return false;
    var code = e.json && e.json.code;
    return code === 'WRONG_PORTAL' || /is an? ADMIN account/i.test(String(e.message || ''));
  }
  function panelTabs() {
    var host = doc.getElementById('schoolPanel') || doc;
    return host.querySelector ? host.querySelector('.sp-tabs') : null;
  }
  /* the short "button switch" animation: Student fades back, Admin pops forward and takes the gold */
  function flip() {
    var tabs = panelTabs(); if (!tabs) return function () { };
    var b = tabs.querySelectorAll('button'), stu = b[0], adm = b[1];
    if (!stu || !adm) return function () { };
    var note = doc.createElement('div');
    note.className = 'wn-flip-note'; note.textContent = '✔ Admin account recognised - switching to Admin login...';
    tabs.classList.add('wn-flip');
    stu.classList.add('wn-leave'); adm.classList.add('wn-enter');
    if (tabs.parentNode) tabs.parentNode.insertBefore(note, tabs.nextSibling);
    root.setTimeout(function () { stu.classList.remove('on'); adm.classList.add('on'); }, 260);
    return function done() {
      try { tabs.classList.remove('wn-flip'); stu.classList.remove('wn-leave'); adm.classList.remove('wn-enter'); if (note.parentNode) note.parentNode.removeChild(note); } catch (e) { /* the panel was already redrawn */ }
    };
  }
  function wait(ms) { return new Promise(function (r) { root.setTimeout(r, ms); }); }

  S.login = function (username, password, loginAs) {
    return orig.call(S, username, password, loginAs).catch(function (e) {
      if (String(loginAs || '').toUpperCase() !== 'STUDENT' || !isAdminDoor(e)) throw e;
      var done = flip();
      return wait(FLIP_MS).then(function () { return orig.call(S, username, password, 'ADMIN'); }).then(function (j) { done(); return j; }, function (e2) { done(); throw e2; });
    });
  };
  S.smartLogin = true;
  S._smartLoginIsAdminDoor = isAdminDoor;      // used by the tests
})(window);
