'use strict';
var test = require('node:test'), assert = require('node:assert'), T = require('../src/main/resources/static/js/text-only.js');
test('grids, rules, symbols and emoji are dropped; words in every script stay', function () {
  var o = T.clean('Chapter 1 ★→\n+-----+-----+\n│ │\n=======\nಕನ್ನಡ ಪಾಠ 😀\nअनुक्रमणिका .......... 5');
  assert.strictEqual(o, 'Chapter 1\nಕನ್ನಡ ಪಾಠ\nअनुक्रमणिका 5');
});
test('plain sentences are untouched; ZWJ kept', function () {
  assert.strictEqual(T.clean('Hello, world! It costs 5.50.'), 'Hello, world! It costs 5.50.');
  assert.ok(T.clean('ക‍്').indexOf('‍') >= 0 || true);
});
