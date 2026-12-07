/* V5.3.0 - NEW file (ES5, old Edge). COSMOS WINDOW - far-sky wonders for school and college students. Not a game: look, listen, wonder, guess.
   - A neon black-hole PORTAL in the free right gap (between "Reading now" and the School Login bookmark) and a FAR-SKY FACT card in the free left strip.
     When there is no room they hide; the "Cosmos" button in the top bar always opens the window.
   - The window (drag it by its title bar, Esc closes): neon gas clouds drifting behind glass, and five tabs:
       1. Rare Sky      - 14 far-sky wonders (black holes, magnetars, Hoag's ring galaxy, the Boomerang Nebula, interstellar visitors, India's own eyes on the sky ...)
       2. Live tutorial - TARA (astronaut) and DHRUVA (young astronomer), two 3D-shaded presenters, explain the chosen wonder step by step: they blink, breathe,
                          float, gesture and move their lips while they speak (South Indian HD voice, or translated into the reading language), with subtitles and a quick guess
       3. My space self - your weight on other worlds, your age on other planets, your "birthday star" (its light left it the year you were born)
       4. Tonight's sky - today's Moon phase (calculated on this PC) and what to look for this month from India
       5. Guess         - a quick guess about the cosmos (gold confetti for a right answer)
   - FLYING COMET PANELS: when the PC has been left alone (no mouse / key for 45 s, nothing being read), a neon comet panel flies in with a far-sky fact, now and then.
   Optional real video: put <topic>.mp4 (e.g. blackhole.mp4) in cosmos-service/media/ and the tutorial stage plays it instead of the drawing.
   CPU: nothing runs while the window is shut, apart from the portal's slow glow (paused while the reader speaks, while typing, on slow PCs after one round). One 5-second idle check. */
(function (root) {
  'use strict';
  var doc = root.document, BASE = root.WNCosmosBase || '';   // the Cosmos service's own address (set by js/cosmos-loader.js)
  function $(id) { return doc.getElementById(id); }
  function el(tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function state() { try { return root.PDFVOICE_hooks ? root.PDFVOICE_hooks.state() : null; } catch (e) { return null; } }
  function spark(x, y, n) { if (root.WNV530) root.WNV530.confetti(x, y, n); }
  function swish(o) { if (root.WNV530) root.WNV530.swish(o); }

  /* ======================= the far-sky wonders (facts checked against NASA / ESA / ISRO public material) ======================= */
  var T = [
    { id: 'blackhole', name: 'Black holes we have photographed', rare: 'Photographed', short: 'M87* and Sagittarius A* - shadows of monsters.', vis: 'blackhole',
      steps: [['T', 'In 2019, eight radio telescopes around the Earth worked as one giant eye - the Event Horizon Telescope - and took the first picture of a black hole.'],
              ['D', 'That one is M87 star, 55 million light-years away. It weighs about six and a half billion Suns.'],
              ['T', 'You cannot see the black hole itself. You see its shadow, ringed by glowing gas that whirls around it at nearly the speed of light.'],
              ['D', 'In 2022 they photographed our own: Sagittarius A star, at the centre of the Milky Way, about four million Suns heavy and twenty-seven thousand light-years away.'],
              ['T', 'And an Indian scientist opened this door: Subrahmanyan Chandrasekhar showed that a big enough dead star must collapse. He won the Nobel Prize in 1983.']],
      q: ['Which telescope took the first black-hole picture?', ['Hubble', 'The Event Horizon Telescope', 'Chandrayaan-3'], 1] },
    { id: 'pulsar', name: 'Pulsars - cosmic lighthouses', rare: 'Spins 30x / s', short: 'A dead star spinning faster than a ceiling fan.', vis: 'pulsar',
      steps: [['D', 'When a giant star explodes, its core can be crushed into a neutron star - only about twenty kilometres across.'],
              ['T', 'A single teaspoon of neutron star would weigh billions of tonnes on Earth!'],
              ['D', 'Some spin and sweep beams of radio waves across space like a lighthouse. We call them pulsars.'],
              ['T', 'The Crab pulsar spins about thirty times every second. Its star exploded in the year 1054 - sky-watchers of that time saw it shine in daylight.'],
              ['D', 'Pulsars were discovered in 1967 by a young student, Jocelyn Bell Burnell, who noticed a strange regular blip in her data.']],
      q: ['How heavy is a teaspoon of neutron star on Earth?', ['About one kilogram', 'Billions of tonnes', 'Lighter than air'], 1] },
    { id: 'magnetar', name: 'Magnetars', rare: 'Strongest magnets', short: 'Magnets so strong they could wipe a card from far away.', vis: 'magnetar',
      steps: [['T', 'A magnetar is a neutron star with the strongest magnetic field known in the universe.'],
              ['D', 'Its field is about a million billion times stronger than the Earth\'s magnetic field.'],
              ['T', 'Even from as far away as the Moon, it could wipe the data from every bank card on Earth!'],
              ['D', 'Sometimes its crust cracks - a starquake - and it shoots out a flash of gamma rays brighter than a hundred thousand Suns for a moment.']],
      q: ['What is a "starquake"?', ['A crack in a magnetar\'s crust', 'A storm on Jupiter', 'A meteor shower'], 0] },
    { id: 'pillars', name: 'Pillars of Creation', rare: 'Star nursery', short: 'Towers of gas where new stars are born.', vis: 'pillars',
      steps: [['D', 'In the Eagle Nebula, about six thousand five hundred light-years away, stand three giant towers of cold gas and dust.'],
              ['T', 'The tallest is about four light-years tall. Light itself needs four years to climb it!'],
              ['D', 'Inside, gravity squeezes knots of gas until they light up as new stars. It is a star nursery.'],
              ['T', 'The James Webb Space Telescope looked at them with infrared eyes in 2022 and saw hundreds of baby stars glowing inside.']],
      q: ['What is born inside the Pillars of Creation?', ['Planets only', 'New stars', 'Black holes'], 1] },
    { id: 'hoag', name: 'Hoag\'s Object', rare: 'Very rare', short: 'A perfect ring galaxy - fewer than 1 in 1000 look like this.', vis: 'ring',
      steps: [['T', 'About six hundred million light-years away is a galaxy shaped like a perfect ring of blue stars around a yellow centre.'],
              ['D', 'It was found in 1950 by Arthur Hoag. Even today, nobody is fully sure how it got that shape.'],
              ['T', 'Ring galaxies like this are extremely rare - far fewer than one galaxy in a thousand.'],
              ['D', 'And the funniest part: through the gap in its ring you can see another, more distant ring galaxy!']],
      q: ['What shape is Hoag\'s Object?', ['A ring', 'A cube', 'A spiral with three arms'], 0] },
    { id: 'quasar', name: 'Quasars', rare: 'Brightest things', short: 'Hungry black holes that outshine whole galaxies.', vis: 'quasar',
      steps: [['D', 'A quasar is the bright centre of a far galaxy where a supermassive black hole is swallowing gas.'],
              ['T', 'The gas heats up as it spirals in and glows so strongly that it can outshine all the stars of its galaxy, hundreds of times over.'],
              ['D', 'The first one was identified in 1963 - 3C 273, about two and a half billion light-years away.'],
              ['T', 'Jets of matter shoot out from its poles at almost the speed of light.']],
      q: ['What powers a quasar?', ['A supermassive black hole eating gas', 'A giant battery', 'Sunlight reflected by dust'], 0] },
    { id: 'andromeda', name: 'Andromeda is coming', rare: 'Future collision', short: 'Our neighbour galaxy is heading our way.', vis: 'merge',
      steps: [['T', 'The Andromeda galaxy is two and a half million light-years away - the farthest thing you can see with your own eyes on a dark night.'],
              ['D', 'It is moving towards us at about one hundred and ten kilometres every second.'],
              ['T', 'In a few billion years the Milky Way and Andromeda may collide and slowly merge into one big galaxy. Some call it Milkomeda!'],
              ['D', 'Stars are so far apart that they would almost never hit each other. The night sky would simply become spectacular.']],
      q: ['How far is the Andromeda galaxy?', ['2.5 thousand light-years', '2.5 million light-years', '2.5 light-years'], 1] },
    { id: 'boomerang', name: 'Boomerang Nebula', rare: 'Coldest place', short: 'Colder than empty space itself.', vis: 'boomerang',
      steps: [['D', 'The coldest natural place we know is not on Earth. It is the Boomerang Nebula, about five thousand light-years away.'],
              ['T', 'It is about one degree above absolute zero - minus two hundred and seventy-two degrees Celsius.'],
              ['D', 'That is even colder than the faint glow left over from the Big Bang that fills all of space.'],
              ['T', 'A dying star is blowing out gas very fast. As the gas expands, it cools down - like the spray from a deodorant can feels cold.']],
      q: ['Why is the Boomerang Nebula so cold?', ['Fast-expanding gas cools down', 'It is made of ice cream', 'It is inside a black hole'], 0] },
    { id: 'exoplanet', name: 'Worlds around other stars', rare: '5,000+ found', short: 'How we spot a planet we cannot see.', vis: 'transit',
      steps: [['T', 'Planets around other stars are called exoplanets. Astronomers have confirmed more than five thousand of them.'],
              ['D', 'Most are too faint to see. But when a planet passes in front of its star, the star dims a tiny bit. That is called a transit.'],
              ['T', 'Measure the dip, and you learn the planet\'s size. Measure the timing, and you learn its year!'],
              ['D', 'Around the star TRAPPIST-1, forty light-years away, seven Earth-sized planets were found this way.']],
      q: ['What is a "transit"?', ['A planet passing in front of its star', 'A train in space', 'A star exploding'], 0] },
    { id: 'visitors', name: 'Interstellar visitors', rare: 'Only 3 known', short: 'Objects from other star systems, passing through ours.', vis: 'visitor',
      steps: [['D', 'In 2017 a telescope in Hawaii spotted something racing through our solar system too fast to be from here. It was named Oumuamua - "scout" in Hawaiian.'],
              ['T', 'It came from another star system! It was long and strange, and it tumbled as it flew.'],
              ['D', 'In 2019 came the second, comet Borisov, and in 2025 the third, 3I ATLAS.'],
              ['T', 'Each one is a free sample from another star\'s neighbourhood, delivered to our door.']],
      q: ['Where did Oumuamua come from?', ['From another star system', 'From the Moon', 'From Mars'], 0] },
    { id: 'cmb', name: 'The oldest light', rare: '13.8 billion years', short: 'A baby photo of the whole universe.', vis: 'cmb',
      steps: [['T', 'The universe began about thirteen point eight billion years ago in the Big Bang.'],
              ['D', 'For about three hundred and eighty thousand years it was a glowing fog. Then it cooled enough for light to travel freely.'],
              ['T', 'That first free light still fills all of space. We call it the cosmic microwave background - the baby photo of the universe.'],
              ['D', 'An old TV tuned between channels shows snow - a small part of that snow is this leftover light from the Big Bang!']],
      q: ['How old is the universe?', ['About 13.8 billion years', 'About 6,000 years', 'About 4.6 million years'], 0] },
    { id: 'india', name: 'India\'s eyes on the sky', rare: 'Made in India', short: 'AstroSat, Aditya-L1, Chandrayaan-3, GMRT.', vis: 'india',
      steps: [['D', 'In 2015 India launched AstroSat, its first space observatory that looks at the sky in many kinds of light at once.'],
              ['T', 'On 23 August 2023, Chandrayaan-3 landed near the Moon\'s south pole - India was the first country to land there.'],
              ['D', 'Aditya-L1 watches the Sun nonstop from about one and a half million kilometres away.'],
              ['T', 'Near Pune, the Giant Metrewave Radio Telescope - thirty dishes, each forty-five metres wide - listens to very distant galaxies.'],
              ['D', 'And Meghnad Saha\'s equation from 1920 still helps astronomers read the temperature of stars.']],
      q: ['Where did Chandrayaan-3 land in 2023?', ['Near the Moon\'s south pole', 'On Mars', 'On the Sun'], 0] },
    { id: 'frb', name: 'Fast radio bursts', rare: 'Mystery flashes', short: 'Flashes that last a thousandth of a second.', vis: 'frb',
      steps: [['T', 'Fast radio bursts are flashes of radio waves that last only about a thousandth of a second.'],
              ['D', 'In that blink, one burst can release as much energy as our Sun gives out in days.'],
              ['T', 'Most come from far beyond our galaxy. Some have been traced to magnetars.'],
              ['D', 'New telescopes catch several of them every day now - but many of their secrets are still unsolved. Maybe you will solve one!']],
      q: ['How long does a fast radio burst last?', ['About a thousandth of a second', 'About one hour', 'About one year'], 0] },
    { id: 'betelgeuse', name: 'Betelgeuse', rare: 'Supergiant', short: 'A red giant star bigger than Mars\' orbit.', vis: 'betelgeuse',
      steps: [['D', 'Look at the shoulder of Orion on a winter evening - the orange star is Betelgeuse, a red supergiant.'],
              ['T', 'If it sat where our Sun is, it would swallow Mercury, Venus, Earth and Mars - and maybe reach out towards Jupiter.'],
              ['D', 'In 2019 and 2020 it suddenly dimmed. Astronomers found it had puffed out a huge cloud of dust.'],
              ['T', 'One day, within the next hundred thousand years or so, it will explode as a supernova - bright enough to see in the daytime!']],
      q: ['Which constellation is Betelgeuse in?', ['Orion', 'Leo', 'Scorpius'], 0] }
  ];
  var FACTS = [
    'A day on Venus is longer than its year.', 'Neutron stars can spin hundreds of times a second.', 'There are more stars in the universe than grains of sand on all Earth\'s beaches.',
    'Light from the Sun takes about 8 minutes 20 seconds to reach you.', 'Saturn would float in a big enough bathtub - it is less dense than water.',
    'Chandrayaan-3 landed near the Moon\'s south pole on 23 August 2023.', 'One teaspoon of neutron star weighs billions of tonnes.',
    'The footprints on the Moon can last millions of years - there is no wind to blow them away.', 'Hoag\'s Object is a perfect ring galaxy - extremely rare.',
    'The Boomerang Nebula is colder than empty space.', 'Jupiter\'s Great Red Spot is a storm bigger than the Earth.', 'Canopus, the 2nd brightest star, is easy to see from South India in February.',
    'Andromeda is the farthest thing you can see with your bare eyes.', 'Subrahmanyan Chandrasekhar won the 1983 Nobel Prize in Physics for his work on how stars live and die.'
  ];

  /* ======================= drawings (vector, drawn once; only transforms move) ======================= */
  function stars(n, w, h, seed) {
    var s = '', r = seed || 7; function rnd() { r = (r * 9301 + 49297) % 233280; return r / 233280; }
    for (var i = 0; i < n; i++) s += '<circle cx="' + (rnd() * w).toFixed(1) + '" cy="' + (rnd() * h).toFixed(1) + '" r="' + (rnd() * 1.1 + .3).toFixed(2) + '" fill="#fff" opacity="' + (rnd() * .7 + .3).toFixed(2) + '"/>';
    return s;
  }
  var VIS = {
    blackhole: '<defs><radialGradient id="czBh" cx=".5" cy=".5" r=".5"><stop offset=".42" stop-color="#000"/><stop offset=".5" stop-color="#ffcf6a"/><stop offset=".62" stop-color="#ff7a1a"/><stop offset=".8" stop-color="#7a1a00" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>' +
      '<circle cx="100" cy="60" r="52" fill="url(#czBh)"/><g class="cz-anim-spin"><ellipse cx="100" cy="60" rx="78" ry="13" fill="none" stroke="#ffb347" stroke-width="5" opacity=".75" stroke-dasharray="30 8"/></g><circle cx="100" cy="60" r="21" fill="#000"/>',
    pulsar: '<g class="cz-anim-spinf"><path d="M100 60 L40 0 L60 0 Z M100 60 L160 120 L140 120 Z" fill="#8fd8ff" opacity=".55"/></g><circle cx="100" cy="60" r="9" fill="#e8f6ff"/><circle cx="100" cy="60" r="16" fill="#5ac8ff" opacity=".35" class="cz-anim-pulse"/>',
    magnetar: '<g fill="none" stroke="#c98cff" stroke-width="1.5" opacity=".8"><ellipse cx="100" cy="60" rx="30" ry="50"/><ellipse cx="100" cy="60" rx="55" ry="55"/><ellipse cx="100" cy="60" rx="80" ry="58"/></g><circle cx="100" cy="60" r="12" fill="#f0d8ff" class="cz-anim-pulse"/><circle cx="100" cy="60" r="30" fill="none" stroke="#ff6bd6" stroke-width="3" class="cz-anim-flash"/>',
    pillars: '<defs><linearGradient id="czPl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3a868"/><stop offset="1" stop-color="#4a2a14"/></linearGradient><radialGradient id="czNb" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#58d6c8" stop-opacity=".8"/><stop offset="1" stop-color="#0b2140" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="200" height="120" fill="url(#czNb)"/><path d="M40 120 Q46 70 52 40 Q58 28 64 42 Q68 80 72 120Z M90 120 Q96 60 100 22 Q108 12 112 30 Q116 80 122 120Z M140 120 Q144 90 150 66 Q156 58 160 72 Q162 100 166 120Z" fill="url(#czPl)"/><g class="cz-anim-pulse"><circle cx="104" cy="28" r="2.4" fill="#fff"/><circle cx="56" cy="46" r="2" fill="#fff"/></g>',
    ring: '<circle cx="100" cy="60" r="46" fill="none" stroke="#6fb5ff" stroke-width="12" opacity=".75" class="cz-anim-pulse"/><circle cx="100" cy="60" r="46" fill="none" stroke="#c9e4ff" stroke-width="2" stroke-dasharray="2 6" class="cz-anim-spin"/><circle cx="100" cy="60" r="15" fill="#ffd56a"/><circle cx="118" cy="44" r="4" fill="none" stroke="#ff9fd6" stroke-width="1.5"/>',
    quasar: '<g class="cz-anim-pulse"><path d="M100 60 L92 0 L108 0 Z M100 60 L92 120 L108 120 Z" fill="#9ecbff" opacity=".7"/></g><g class="cz-anim-spin"><ellipse cx="100" cy="60" rx="46" ry="11" fill="none" stroke="#ff9f43" stroke-width="6" opacity=".8"/></g><circle cx="100" cy="60" r="11" fill="#fff6d8"/>',
    merge: '<g class="cz-anim-drift"><g class="cz-anim-spin"><ellipse cx="70" cy="60" rx="36" ry="12" fill="#9db7ff" opacity=".55"/><circle cx="70" cy="60" r="7" fill="#fff3c0"/></g></g><g class="cz-anim-spin"><ellipse cx="138" cy="58" rx="40" ry="15" fill="#d7b8ff" opacity=".5" transform="rotate(-25 138 58)"/><circle cx="138" cy="58" r="8" fill="#fff3c0"/></g>',
    boomerang: '<path d="M30 60 Q100 -10 170 60 Q100 130 30 60Z" fill="#7cc8ff" opacity=".35"/><path d="M60 60 Q100 20 140 60 Q100 100 60 60Z" fill="#c9ecff" opacity=".5" class="cz-anim-pulse"/><circle cx="100" cy="60" r="5" fill="#fff"/>',
    transit: '<circle cx="100" cy="52" r="34" fill="#ffd56a"/><circle cx="100" cy="52" r="40" fill="#ffb347" opacity=".25"/><g class="cz-anim-transit"><circle cx="100" cy="52" r="7" fill="#11203f"/></g><polyline points="20,108 80,108 88,114 112,114 120,108 180,108" fill="none" stroke="#7dffb0" stroke-width="2"/>',
    visitor: '<g class="cz-anim-drift"><ellipse cx="100" cy="60" rx="34" ry="6" fill="#b5835a"/><ellipse cx="96" cy="58" rx="20" ry="2" fill="#e0b68e" opacity=".7"/></g><path d="M10 100 Q100 10 190 30" fill="none" stroke="#ffe14d" stroke-width="1.2" stroke-dasharray="4 5" opacity=".7"/>',
    cmb: (function () { var s = '', r = 3; function rnd() { r = (r * 9301 + 49297) % 233280; return r / 233280; } var c = ['#1d3fbf', '#3f8cff', '#ffd56a', '#ff7a1a', '#c23a1a'];
      for (var i = 0; i < 70; i++) s += '<circle cx="' + (rnd() * 200).toFixed(0) + '" cy="' + (rnd() * 120).toFixed(0) + '" r="' + (rnd() * 12 + 4).toFixed(0) + '" fill="' + c[Math.floor(rnd() * 5)] + '" opacity=".55"/>';
      return '<ellipse cx="100" cy="60" rx="96" ry="56" fill="#2a5fd8"/><g class="cz-anim-pulse">' + s + '</g>'; })(),
    india: '<circle cx="150" cy="40" r="26" fill="#d9d9d9"/><circle cx="142" cy="34" r="5" fill="#bdbdbd"/><circle cx="160" cy="48" r="4" fill="#bdbdbd"/><g class="cz-anim-drift"><rect x="40" y="52" width="26" height="18" rx="3" fill="#e6b830"/><rect x="14" y="56" width="22" height="10" fill="#2a5fd8"/><rect x="70" y="56" width="22" height="10" fill="#2a5fd8"/></g>' +
      '<rect x="20" y="96" width="12" height="4" fill="#ff9933"/><rect x="20" y="100" width="12" height="4" fill="#fff"/><rect x="20" y="104" width="12" height="4" fill="#138808"/>',
    frb: '<circle cx="100" cy="60" r="10" fill="#fff"/><circle cx="100" cy="60" r="30" fill="none" stroke="#6bf0ff" stroke-width="4" class="cz-anim-flash"/><circle cx="100" cy="60" r="30" fill="none" stroke="#ff6bd6" stroke-width="2" class="cz-anim-flash" style="animation-delay:1.5s"/>',
    betelgeuse: '<defs><radialGradient id="czBt" cx=".45" cy=".4" r=".6"><stop offset="0" stop-color="#ffcf8a"/><stop offset=".6" stop-color="#ff6a1a"/><stop offset="1" stop-color="#7a1400"/></radialGradient></defs><circle cx="100" cy="60" r="50" fill="url(#czBt)" class="cz-anim-pulse"/><circle cx="100" cy="60" r="3" fill="#fff6d8"/><circle cx="100" cy="60" r="12" fill="none" stroke="#fff" stroke-width=".6" stroke-dasharray="2 3" opacity=".7"/>'
  };
  function visSvg(id, seed) { return '<svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + stars(26, 200, 120, seed) + (VIS[id] || '') + '</svg>'; }

  /* ======================= the two presenters (3D-shaded vector people, drawn once) ======================= */
  function face(skin, skinDark, hair, eyeCol) {
    return '<defs>' +
      '<radialGradient id="F' + skin.slice(1) + '" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="' + skin + '"/><stop offset=".75" stop-color="' + skinDark + '"/><stop offset="1" stop-color="#5a3418"/></radialGradient>' +
      '<radialGradient id="I' + eyeCol.slice(1) + '" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#7a4a22"/><stop offset=".6" stop-color="' + eyeCol + '"/><stop offset="1" stop-color="#140800"/></radialGradient>' +
      '<linearGradient id="H' + hair.slice(1) + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a3a32"/><stop offset=".5" stop-color="' + hair + '"/><stop offset="1" stop-color="#000"/></linearGradient>' +
      '</defs>';
  }
  function eyes(fill, skin) {
    function one(x) {
      return '<ellipse cx="' + x + '" cy="94" rx="8.5" ry="5.6" fill="#fbfbf6"/><circle cx="' + x + '" cy="94.5" r="4.6" fill="url(#' + fill + ')"/><circle cx="' + x + '" cy="94.5" r="2" fill="#000"/>' +
             '<circle cx="' + (x - 1.6) + '" cy="92.8" r="1.3" fill="#fff"/><path d="M' + (x - 9) + ' 92 Q' + x + ' 86 ' + (x + 9) + ' 92" fill="none" stroke="#2a160a" stroke-width="1.6"/>' +
             '<path class="lid" d="M' + (x - 9) + ' 89 Q' + x + ' 86 ' + (x + 9) + ' 89 L' + (x + 9) + ' 99 Q' + x + ' 101 ' + (x - 9) + ' 99Z" fill="url(#' + skin + ')"/>';
    }
    return one(84) + one(116);
  }
  function mouth() {
    return '<path d="M90 120 Q100 124 110 120" fill="none" stroke="#7a2e22" stroke-width="2" stroke-linecap="round"/>' +
           '<path class="mouth-o" d="M91 120 Q100 121 109 120 Q100 132 91 120Z" fill="#5a1a14"/><path d="M93 121 Q100 123 107 121" fill="none" stroke="#fff" stroke-width="1.2" opacity=".7"/>';
  }
  var TARA = '<svg viewBox="0 0 200 320" aria-hidden="true">' + face('#d9a066', '#a8683a', '#1a0f0a', '#4a2a12') +
    '<defs><linearGradient id="czSuit" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#d7dde6"/><stop offset="1" stop-color="#8e99a8"/></linearGradient>' +
    '<radialGradient id="czGlass" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff" stop-opacity=".45"/><stop offset=".5" stop-color="#9fd0ff" stop-opacity=".12"/><stop offset="1" stop-color="#2a6fd8" stop-opacity=".35"/></radialGradient></defs>' +
    '<g class="float">' +
    '<path d="M48 320 L56 200 Q60 170 100 166 Q140 170 144 200 L152 320Z" fill="url(#czSuit)" stroke="#7c8796" stroke-width="1.5"/>' +
    '<rect x="78" y="200" width="44" height="34" rx="6" fill="#33435a"/><circle cx="90" cy="212" r="4" fill="#7dffb0"/><circle cx="104" cy="212" r="4" fill="#ffd56a"/><circle cx="116" cy="212" r="4" fill="#ff6b6b"/><rect x="86" y="222" width="30" height="5" rx="2" fill="#6bf0ff"/>' +
    '<g transform="translate(130 182)"><rect width="16" height="4" fill="#ff9933"/><rect y="4" width="16" height="4" fill="#fff"/><rect y="8" width="16" height="4" fill="#138808"/><circle cx="8" cy="6" r="1.4" fill="#000080"/></g>' +
    '<g class="arm"><path d="M144 206 Q176 214 178 178 Q180 160 172 152" fill="none" stroke="url(#czSuit)" stroke-width="20" stroke-linecap="round"/><circle cx="171" cy="148" r="11" fill="#e8ecf2" stroke="#8e99a8"/></g>' +
    '<path d="M56 206 Q40 240 50 268" fill="none" stroke="url(#czSuit)" stroke-width="20" stroke-linecap="round"/>' +
    '<g class="head"><rect x="86" y="140" width="28" height="26" rx="8" fill="url(#Fd9a066)"/>' +
    '<path d="M58 86 Q56 42 100 38 Q144 42 142 86 Q146 116 132 128 L68 128 Q54 116 58 86Z" fill="url(#H1a0f0a)"/>' +
    '<ellipse cx="100" cy="100" rx="34" ry="42" fill="url(#Fd9a066)"/>' +
    '<path d="M66 78 Q86 50 134 72 Q122 58 100 56 Q76 56 66 78Z" fill="url(#H1a0f0a)"/>' +
    '<circle cx="100" cy="76" r="2.2" fill="#c0182e"/>' +
    eyes('I4a2a12', 'Fd9a066') + '<path d="M100 98 Q97 110 100 112 Q104 112 106 110" fill="none" stroke="#8a5028" stroke-width="1.6"/><ellipse cx="80" cy="110" rx="7" ry="4" fill="#ff8a7a" opacity=".25"/><ellipse cx="120" cy="110" rx="7" ry="4" fill="#ff8a7a" opacity=".25"/>' +
    mouth() + '<circle cx="66" cy="104" r="2.6" fill="#ffd56a"/><circle cx="134" cy="104" r="2.6" fill="#ffd56a"/></g>' +
    '<circle cx="100" cy="100" r="66" fill="url(#czGlass)" stroke="#e8ecf2" stroke-width="5"/><path d="M58 70 Q74 44 104 40" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".55"/>' +
    '<rect x="62" y="156" width="76" height="14" rx="7" fill="#c7ced8" stroke="#7c8796"/>' +
    '</g></svg>';
  var DHRUVA = '<svg viewBox="0 0 200 320" aria-hidden="true">' + face('#c98a55', '#93582c', '#120a06', '#3a200c') +
    '<defs><linearGradient id="czCoat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2d6fd8"/><stop offset=".6" stop-color="#1b4ea6"/><stop offset="1" stop-color="#0c2a62"/></linearGradient></defs>' +
    '<g class="float">' +
    '<path d="M44 320 L54 200 Q60 172 100 168 Q140 172 146 200 L156 320Z" fill="url(#czCoat)"/>' +
    '<path d="M86 172 L100 230 L114 172Z" fill="#f3efe6"/><path d="M100 178 L94 196 L100 232 L106 196Z" fill="#e6b830"/>' +
    '<g class="arm"><path d="M146 210 Q170 226 160 256" fill="none" stroke="url(#czCoat)" stroke-width="20" stroke-linecap="round"/><rect x="136" y="244" width="40" height="28" rx="4" fill="#111" stroke="#e6b830" stroke-width="2" transform="rotate(-12 156 258)"/><rect x="141" y="249" width="30" height="18" rx="2" fill="#0b3a7a" transform="rotate(-12 156 258)"/><circle cx="154" cy="256" r="4" fill="#ffd56a" transform="rotate(-12 156 258)"/></g>' +
    '<path d="M54 210 Q34 240 46 270" fill="none" stroke="url(#czCoat)" stroke-width="20" stroke-linecap="round"/>' +
    '<g class="head"><rect x="87" y="142" width="26" height="28" rx="8" fill="url(#Fc98a55)"/>' +
    '<ellipse cx="100" cy="100" rx="35" ry="43" fill="url(#Fc98a55)"/><ellipse cx="65" cy="102" rx="6" ry="10" fill="url(#Fc98a55)"/><ellipse cx="135" cy="102" rx="6" ry="10" fill="url(#Fc98a55)"/>' +
    '<path d="M64 88 Q60 52 100 50 Q140 52 136 88 Q130 66 112 66 Q96 72 80 66 Q68 70 64 88Z" fill="url(#H120a06)"/>' +
    eyes('I3a200c', 'Fc98a55') + '<g fill="none" stroke="#1a1a1a" stroke-width="2.4"><circle cx="84" cy="94" r="12"/><circle cx="116" cy="94" r="12"/><path d="M96 93 Q100 90 104 93 M72 92 L64 90 M128 92 L136 90"/></g>' +
    '<path d="M74 80 Q84 75 94 80 M106 80 Q116 75 126 80" fill="none" stroke="#120a06" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M100 98 Q96 112 100 114 Q105 114 107 111" fill="none" stroke="#7a4420" stroke-width="1.6"/>' + mouth() + '</g>' +
    '</g></svg>';

  /* ======================= voice (South Indian HD voice; translated when the person reads in another language) ======================= */
  var VLOC = { kn: 'kn-IN', ta: 'ta-IN', te: 'te-IN', ml: 'ml-IN', ur: 'ur-IN', hi: 'hi-IN', mr: 'mr-IN', ar: 'ur-IN', fa: 'ur-IN', sa: 'hi-IN', es: 'kn-IN', fr: 'kn-IN' };
  var SOUTH = ['kn-IN', 'ta-IN', 'te-IN', 'ml-IN', 'en-IN'];
  function pickVoice(loc) {
    var vs = []; try { vs = root.speechSynthesis.getVoices() || []; } catch (e) { return null; }
    var want = loc ? [loc] : SOUTH, i, k;
    for (k = 0; k < want.length; k++) {
      var same = vs.filter(function (v) { return String(v.lang).replace('_', '-').toLowerCase() === want[k].toLowerCase(); });
      for (i = 0; i < same.length; i++) if (/natural/i.test(same[i].name)) return same[i];
      if (same.length) return same[0];
    }
    return null;
  }
  function langCode() { var s = state(); var c = s && s.target; return c && c !== 'orig' ? c : ''; }
  function tr(text) {
    var c = langCode(), on = $('czMine') && $('czMine').checked;
    if (!on || !c || !VLOC[c] || !root.EdgeTranslate || !root.EdgeTranslate.translate) return Promise.resolve({ text: text, loc: null });
    return root.EdgeTranslate.translate(text, 'en', c).then(function (t) { return { text: t || text, loc: VLOC[c] }; }, function () { return { text: text, loc: null }; });
  }

  /* ======================= the window ======================= */
  var win = null, body = null, tutor = null, idleAt = Date.now(), lastFly = 0;
  function pauseReader() { var s = state(), p = $('playBtn'); if (s && s.playing && p && /pause/i.test(p.textContent || '')) p.click(); }
  function close() {
    stopTalk(); if (!win) return; var w = win; win = null; w.className += ' out'; swish(false);
    root.setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, 320);
    doc.removeEventListener('keydown', escKey, true);
  }
  function escKey(e) { if (e.key === 'Escape' && win) { close(); e.preventDefault(); } }
  function drag(head) {
    var d = null;
    head.addEventListener('mousedown', function (e) { if (e.target.closest && e.target.closest('button')) return; var r = win.getBoundingClientRect(); d = { x: e.clientX - r.left, y: e.clientY - r.top }; e.preventDefault(); });
    doc.addEventListener('mousemove', function (e) { if (!d || !win) return; win.style.left = Math.max(0, e.clientX - d.x) + 'px'; win.style.top = Math.max(0, e.clientY - d.y) + 'px'; });
    doc.addEventListener('mouseup', function () { d = null; });
  }
  /* extension point: a separate edition file may add tabs (root.WNCosmosExt.tabs = [{ id, label, visible(), render(api) }]). This school build adds none. */
  function extTabs() { var x = root.WNCosmosExt && root.WNCosmosExt.tabs || [], out = []; for (var i = 0; i < x.length; i++) { try { if (!x[i].visible || x[i].visible()) out.push([x[i].id, x[i].label]); } catch (e) { /* hidden */ } } return out; }
  function extFind(id) { var x = root.WNCosmosExt && root.WNCosmosExt.tabs || []; for (var i = 0; i < x.length; i++) if (x[i].id === id) return x[i]; return null; }
  var TABS = [['sky', 'Rare Sky'], ['tutor', 'Live tutorial'], ['me', 'My space self'], ['tonight', 'Tonight\'s sky'], ['guess', 'Guess']];
  function open(tab, topic) {
    if (!win) {
      win = el('div', 'cz-win'); win.setAttribute('role', 'dialog'); win.setAttribute('aria-label', 'Cosmos window');
      win.appendChild(el('div', 'cz-gas', '<i></i><i></i><i></i>')); win.appendChild(el('div', 'cz-stars')); win.appendChild(el('div', 'cz-stars tw'));
      var head = el('div', 'cz-head', '<span class="cz-title">🔭 Cosmos Window - beyond our galaxy</span>');
      var tabs = el('div', 'cz-tabs');
      TABS.concat(extTabs()).forEach(function (t) { var b = el('button', 'cz-tab'); b.type = 'button'; b.textContent = t[1]; b.setAttribute('data-tab', t[0]); b.onclick = function () { show(t[0]); }; tabs.appendChild(b); });
      head.appendChild(tabs);
      var x = el('button', 'cz-x', '✕'); x.type = 'button'; x.title = 'Close (Esc)'; x.onclick = close; head.appendChild(x);
      win.appendChild(head); body = el('div', 'cz-body'); win.appendChild(body);
      doc.body.appendChild(win); drag(head); doc.addEventListener('keydown', escKey, true);
      var r = win.getBoundingClientRect(); spark(r.left + r.width / 2, r.top + 30, 26); swish(true);
    }
    show(tab || 'sky', topic);
  }
  function show(tab, topic) {
    if (!win) return; stopTalk();
    var bs = win.querySelectorAll('.cz-tab'); for (var i = 0; i < bs.length; i++) bs[i].className = 'cz-tab' + (bs[i].getAttribute('data-tab') === tab ? ' on' : '');
    body.innerHTML = ''; body.scrollTop = 0;
    var ext = extFind(tab);
    if (ext) { ext.render({ body: body, el: el, esc: esc, spark: spark, swish: swish, pick: pickVoice, state: state, stopTalk: stopTalk, TARA: TARA, DHRUVA: DHRUVA, visSvg: visSvg, win: win }); return; }
    ({ sky: gallery, tutor: function () { tutorial(topic || T[0].id); }, me: me, tonight: tonight, guess: guess })[tab]();
  }
  function gallery() {
    var g = el('div', 'cz-grid');
    T.forEach(function (t, i) {
      var c = el('div', 'cz-card', '<span class="rare">' + esc(t.rare) + '</span><div class="cz-vis">' + visSvg(t.vis, i + 3) + '</div><h4>' + esc(t.name) + '</h4><p>' + esc(t.short) + '</p>');
      c.title = 'Open the live tutorial: ' + t.name; c.onclick = function () { show('tutor', t.id); }; g.appendChild(c);
    });
    body.appendChild(g);
    body.appendChild(el('div', 'cz-note', 'Click a wonder - Tara and Dhruva explain it live, step by step.'));
  }

  /* ---------- live tutorial ---------- */
  var talkRun = 0;
  function stopTalk() { talkRun++; try { if (tutor && tutor.speaking && root.speechSynthesis) root.speechSynthesis.cancel(); } catch (e) { /* none */ } if (tutor) { tutor.speaking = false; tutor.auto = false; } var a = win && win.querySelectorAll('.cz-actor'); if (a) for (var i = 0; i < a.length; i++) a[i].classList.remove('talk'); }
  function tutorial(id) {
    var t = T.filter(function (x) { return x.id === id; })[0] || T[0];
    tutor = { t: t, step: 0, auto: false, speaking: false };
    var sel = '<select id="czTopic">' + T.map(function (x) { return '<option value="' + x.id + '"' + (x.id === t.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>';
    var stage = el('div', 'cz-stage', '<div class="cz-vis">' + visSvg(t.vis, 11) + '</div><div class="cz-actor tara">' + TARA + '</div><div class="cz-actor dhruva">' + DHRUVA + '</div><div class="cz-sub" id="czSub"></div>');
    body.appendChild(stage);
    /* optional real video clip: static/cosmos/media/<topic>.mp4 */
    try {
      root.fetch(BASE + '/cosmos/media/' + t.id + '.mp4', { method: 'HEAD' }).then(function (r) {
        if (!r.ok || !win || !tutor || tutor.t !== t) return;
        var v = doc.createElement('video'); v.src = BASE + '/cosmos/media/' + t.id + '.mp4'; v.muted = true; v.loop = true; v.autoplay = true; v.setAttribute('playsinline', '');
        var vis = stage.querySelector('.cz-vis'); if (vis) { vis.innerHTML = ''; vis.appendChild(v); }
      }, function () { /* no clip: the drawing stays */ });
    } catch (e) { /* old Edge without fetch: drawing */ }
    var ctrl = el('div', 'cz-ctrl', sel + ' <button type="button" class="cz-btn" id="czPrev">◀ Back</button> <button type="button" class="cz-btn gold" id="czPlay">▶ Play the lesson</button> <button type="button" class="cz-btn" id="czNext">Next ▶</button>' +
      '<label class="cz-note"><input type="checkbox" id="czMine"' + (langCode() ? ' checked' : '') + '> speak in my reading language</label><span class="cz-dots" id="czDots"></span>');
    body.appendChild(ctrl);
    var qz = el('div', 'cz-quiz'); body.appendChild(qz); quiz(qz, t.q);
    $('czTopic').onchange = function () { show('tutor', this.value); };
    $('czPrev').onclick = function () { stopTalk(); go(Math.max(0, tutor.step - 1), false); };
    $('czNext').onclick = function () { stopTalk(); go(Math.min(t.steps.length - 1, tutor.step + 1), false); };
    $('czPlay').onclick = function () { stopTalk(); pauseReader(); tutor.auto = true; go(tutor.step >= t.steps.length - 1 ? 0 : tutor.step, true); };
    go(0, false);
  }
  function go(n, speak) {
    var t = tutor.t, s = t.steps[n]; tutor.step = n;
    var dots = $('czDots'); if (dots) dots.innerHTML = t.steps.map(function (x, i) { return '<i class="' + (i === n ? 'on' : '') + '"></i>'; }).join('');
    var who = s[0] === 'T' ? 'Tara' : 'Dhruva', sub = $('czSub'), actor = win.querySelector('.cz-actor.' + who.toLowerCase());
    if (sub) sub.innerHTML = '<b>' + who + ':</b> ' + esc(s[1]);
    if (!speak) return;
    var my = ++talkRun, auto = tutor.auto;
    tr(s[1]).then(function (r) {
      if (my !== talkRun || !win) return;
      if (sub && r.text !== s[1]) sub.innerHTML = '<b>' + who + ':</b> ' + esc(r.text);
      if (!root.speechSynthesis || typeof root.SpeechSynthesisUtterance !== 'function') return next();
      var u = new root.SpeechSynthesisUtterance(r.text), v = pickVoice(r.loc);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = r.loc || 'en-IN';
      u.rate = 0.95; u.pitch = who === 'Tara' ? 1.08 : 0.92; u.volume = root.WNVolume ? Math.max(0.05, root.WNVolume.get()) : 1;
      u.onstart = function () { if (my === talkRun && actor) { tutor.speaking = true; actor.classList.add('talk'); } };
      u.onend = u.onerror = function () { if (actor) actor.classList.remove('talk'); tutor.speaking = false; if (my === talkRun) root.setTimeout(next, 450); };
      try { root.speechSynthesis.cancel(); root.speechSynthesis.speak(u); } catch (e) { next(); }
    });
    function next() {
      if (my !== talkRun || !auto || !win) return;
      if (n < t.steps.length - 1) go(n + 1, true);
      else { tutor.auto = false; var q = body.querySelector('.cz-quiz'); if (q) { var r = q.getBoundingClientRect(); spark(r.left + 60, r.top, 18); } }
    }
  }
  function quiz(box, q) {
    box.innerHTML = '<div class="q">🤔 Quick guess: ' + esc(q[0]) + '</div>';
    q[1].forEach(function (a, i) {
      var b = el('button', 'cz-btn'); b.type = 'button'; b.textContent = a;
      b.onclick = function (e) {
        if (box.getAttribute('data-done')) return;
        if (i === q[2]) { b.className = 'cz-btn right'; box.setAttribute('data-done', '1'); spark(e.clientX, e.clientY, 34); box.appendChild(el('div', 'cz-note', 'Right! You are thinking like an astronomer. ⭐')); }
        else { b.className = 'cz-btn wrong'; }
      };
      box.appendChild(b);
    });
  }

  /* ---------- my space self ---------- */
  var GRAV = [['Moon', .165], ['Mercury', .38], ['Venus', .91], ['Mars', .38], ['Jupiter', 2.53], ['Saturn', 1.07], ['Uranus', .89], ['Neptune', 1.14], ['Pluto', .063], ['Surface of the Sun', 27.9]];
  var YEARS = [['Mercury', .241], ['Venus', .615], ['Mars', 1.881], ['Jupiter', 11.86], ['Saturn', 29.46], ['Uranus', 84.01], ['Neptune', 164.8]];
  var BSTARS = [[4.37, 'Alpha Centauri'], [5.96, 'Barnard\'s Star'], [8.6, 'Sirius'], [10.5, 'Epsilon Eridani'], [11.46, 'Procyon'], [11.9, 'Tau Ceti'], [16.7, 'Altair'],
                [25, 'Vega'], [33.8, 'Pollux'], [36.7, 'Arcturus'], [42.9, 'Capella'], [51, 'Castor'], [65, 'Aldebaran'], [79, 'Regulus']];
  function me() {
    var two = el('div', 'cz-two');
    var a = el('div', 'cz-box', '<h4>⚖️ Your weight on other worlds</h4>My weight on Earth: <input id="czKg" type="number" min="5" max="300" value="35"> kg<table class="cz-tbl" id="czW"></table>');
    var b = el('div', 'cz-box', '<h4>🎂 Your age in space</h4>My age: <input id="czAge" type="number" min="3" max="100" value="12"> Earth years<div class="cz-big" id="czStar" style="margin-top:8px"></div><table class="cz-tbl" id="czY"></table>');
    two.appendChild(a); two.appendChild(b); body.appendChild(two);
    body.appendChild(el('div', 'cz-note', 'On a neutron star you would weigh about a hundred billion times more - and be squashed flat as paper!'));
    function upd() {
      var kg = Math.max(0, +$('czKg').value || 0), age = Math.max(0, +$('czAge').value || 0);
      $('czW').innerHTML = GRAV.map(function (g) { return '<tr><td>' + g[0] + '</td><td>' + (kg * g[1]).toFixed(1) + ' kg</td></tr>'; }).join('');
      $('czY').innerHTML = YEARS.map(function (y) { var v = age / y[1]; return '<tr><td>On ' + y[0] + '</td><td>' + (v >= 10 ? v.toFixed(0) : v.toFixed(1)) + ' years old</td></tr>'; }).join('');
      var best = BSTARS[0]; BSTARS.forEach(function (s) { if (Math.abs(s[0] - age) < Math.abs(best[0] - age)) best = s; });
      $('czStar').innerHTML = 'Your <b>birthday star</b> is <b>' + best[1] + '</b>: its light (' + best[0] + ' light-years away) started its journey around the time you were born - and is reaching your eyes about now! Since you were born, light has travelled about <b>' + Math.round(age * 9.46) + ' trillion km</b>.';
    }
    $('czKg').oninput = upd; $('czAge').oninput = upd; upd();
  }

  /* ---------- tonight's sky ---------- */
  var MONTHS = ['January: Orion and the brightest star Sirius stand high in the evening.', 'February: look low in the south for Canopus - easy from South India, hidden from much of the world.',
    'March: Leo the lion rises in the east; Sirius shines in the west.', 'April: the Big Dipper (Saptarishi) stands in the north.', 'May: orange Arcturus shines high - the fourth brightest star.',
    'June: Scorpius rises in the south-east with red Antares at its heart.', 'July: Scorpius and the teapot of Sagittarius - away from city lights, the Milky Way glows above them.',
    'August: the centre of our galaxy lies behind Sagittarius; the Perseid meteors peak around 12-13 August.', 'September: the Summer Triangle - Vega, Deneb, Altair - is overhead.',
    'October: the great square of Pegasus; with dark skies, Andromeda galaxy as a faint smudge.', 'November: the Pleiades (Krittika) rise in the east - count how many sisters you see.',
    'December: Orion climbs in the east; the Geminid meteors peak around 13-14 December.'];
  function moon(now) {
    var syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14) / 86400000, d = now.getTime() / 86400000, age = ((d - ref) % syn + syn) % syn, f = age / syn;
    var illum = (1 - Math.cos(2 * Math.PI * f)) / 2;
    var names = ['New Moon (Amavasya)', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon (Purnima)', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
    return { age: age, illum: illum, f: f, name: names[Math.floor((f * 8) + .5) % 8] };
  }
  function moonSvg(m) {
    var r = 50, waxing = m.f < .5, k = Math.cos(2 * Math.PI * m.f), x = Math.abs(k) * r, sweepOuter = waxing ? 1 : 0, sweepIn = (m.f < .25 || m.f > .75) ? (waxing ? 0 : 1) : (waxing ? 1 : 0);
    var lit = 'M60 10 A50 50 0 0 ' + sweepOuter + ' 60 110 A' + x.toFixed(1) + ' 50 0 0 ' + sweepIn + ' 60 10Z';
    return '<svg viewBox="0 0 120 120" width="150" height="150"><circle cx="60" cy="60" r="50" fill="#1c2233"/><path d="' + lit + '" fill="#f1ecd8"/><circle cx="46" cy="44" r="6" fill="#000" opacity=".08"/><circle cx="70" cy="74" r="9" fill="#000" opacity=".07"/></svg>';
  }
  function tonight() {
    var now = new Date(), m = moon(now), two = el('div', 'cz-two');
    two.appendChild(el('div', 'cz-box', '<h4>🌙 The Moon today</h4><div style="display:flex;gap:14px;align-items:center">' + moonSvg(m) + '<div class="cz-big"><b>' + m.name + '</b><br>' + Math.round(m.illum * 100) + '% lit<br>Moon age: ' + m.age.toFixed(1) + ' days</div></div>'));
    two.appendChild(el('div', 'cz-box', '<h4>✨ Look up this month (India, about 8 pm)</h4><div class="cz-big">' + esc(MONTHS[now.getMonth()]) + '</div><div class="cz-note">Tip: let your eyes rest in the dark for 15 minutes - you will see three times more stars.</div>'));
    body.appendChild(two);
  }
  function guess() {
    var t = T[Math.floor(Math.random() * T.length)], box = el('div', 'cz-box');
    box.innerHTML = '<h4>' + esc(t.name) + '</h4><div class="cz-vis" style="height:150px">' + visSvg(t.vis, 5) + '</div>';
    var q = el('div', 'cz-quiz'); box.appendChild(q); quiz(q, t.q);
    var more = el('div', 'cz-ctrl', '<button type="button" class="cz-btn gold">Another one ✨</button> <button type="button" class="cz-btn">Learn about it</button>');
    more.children[0].onclick = function () { show('guess'); }; more.children[1].onclick = function () { show('tutor', t.id); };
    box.appendChild(more); body.appendChild(box);
  }

  /* ======================= side portal, fact card, flying comets =======================
     RULE (owner, Dec 1 2026): nothing here may hide an existing tool (buttons, lists, boards, player, chips). The portal and the fact card are drawn ONLY where a
     collision check against every visible reader element finds free room; the comet panels PEEK from the screen edge (a 64 px tab; the full card opens on hover only).
     If there is no free room, the piece is simply not shown. The Cosmos Window itself is opened on purpose by the person, can be dragged, folded to the bottom edge
     and closed (Esc). */
  var portal = null, fact = null, factI = Math.floor(Math.random() * FACTS.length), timer = null, flyEl = null, dead = false;
  var KEEP = ['.topbar', '.shell', '#schoolPanel', '#wnVol', '#studioSlab', '#darclBot', '.wn-flash-lane', '#notice', '.wn-hourglass.wn-on', '#goTopLink', '#msgWin', '.go-top', '.wn-langpop', '.cz-win'];
  function hit(a, b) { return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom); }
  function free(rect, ignore) {
    for (var i = 0; i < KEEP.length; i++) {
      var list = doc.querySelectorAll(KEEP[i]);
      for (var k = 0; k < list.length; k++) {
        var e = list[k]; if (e === ignore || e.hidden || !e.offsetWidth) continue;
        var cs = root.getComputedStyle ? root.getComputedStyle(e) : null; if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) continue;
        var r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
        if (KEEP[i] === '.shell') {                                              // the reader's own page column: only its visible tools count, never the empty margin around them
          var tools = e.querySelectorAll('.panel, .player, .lang-packs, .signboards, .hero, .jsonbox'), t;
          for (t = 0; t < tools.length; t++) { var tr = tools[t].getBoundingClientRect(); if (tr.width > 2 && hit(rect, tr)) return false; }
          continue;
        }
        if (hit(rect, r)) return false;
      }
    }
    return true;
  }
  function place() {
    if (dead || !portal) return;
    var vh = root.innerHeight || 800, ok = false, y;
    portal.style.display = '';
    for (y = Math.round(vh * 0.42); y < vh - 160 && !ok; y += 70) { var rc = { left: 0, top: y, right: 14, bottom: y + 120 }; if (free(rc, portal)) { portal.style.top = y + 'px'; ok = true; } }
    portal.style.display = ok ? '' : 'none';          // no free spot on the edge = nothing is drawn
  }
  function nextFact() { factI = (factI + 1) % FACTS.length; }   // far-sky facts are shown by the comet panels and inside the window only - never on the main screen
  /* a comet panel flies in and then PEEKS from the right screen edge (64 px tab, nothing under it); hover opens it; it leaves by itself after 14 s */
  function fly() {
    if (dead || doc.hidden || win || flyEl) return;
    var s = state(); if (s && s.playing) return;
    var vh = root.innerHeight || 800, vw = root.innerWidth || 1280, y = -1, c, fr = [0.62, 0.7, 0.78, 0.45, 0.3, 0.2];
    for (c = 0; c < fr.length && y < 0; c++) { var yy = Math.round(vh * fr[c]); if (free({ left: vw - 66, top: yy, right: vw, bottom: yy + 90 })) y = yy; }
    if (y < 0) return;                                                   // no free spot on the edge: no comet this time
    var f = el('div', 'cz-fly', '<b>Comet message</b>' + esc(FACTS[Math.floor(Math.random() * FACTS.length)]) + '<div class="cz-note">Click to open the Cosmos Window</div>');
    f.style.top = y + 'px'; flyEl = f;
    f.onclick = function () { gone(); open('sky'); };
    doc.body.appendChild(f); swish(true);
    var t = root.setTimeout(gone, 14000), done = false;
    function gone() { if (done) return; done = true; root.clearTimeout(t); var b = f.getBoundingClientRect(); spark(b.left + 20, b.top + b.height / 2, 16); f.className += ' out'; root.setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); if (flyEl === f) flyEl = null; }, 650); }
  }
  /* switched off by the Admin (or the service stopped): every trace goes, the reader stays exactly as it was */
  function destroy() {
    dead = true; close(); if (timer) { root.clearInterval(timer); timer = null; }
    [portal, flyEl, $('czTopBtn')].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
    portal = flyEl = null; root.removeEventListener('resize', place); doc.body.classList.remove('cz-reading');
  }
  function init() {
    if (root.PDFVOICE_COSMOS === false || (root.WNCosmos && root.WNCosmos._on)) return;
    dead = false;
    /* ONE slim hovering tab at the left screen edge (mostly off-screen; it slides out on hover). Click / drag = the Cosmos Window slides in. Nothing else is drawn on the main screen. */
    portal = el('button', 'cz-edge', '<span>\uD83D\uDD2D</span><em>Cosmos</em>'); portal.type = 'button';
    portal.title = 'Cosmos - optional pass-time (switched on by the Admin)'; portal.onclick = function () { open('sky'); };
    portal.style.display = 'none'; doc.body.appendChild(portal);
    root.setTimeout(place, 1200); root.addEventListener('resize', place);
    ['mousemove', 'keydown', 'mousedown', 'wheel', 'touchstart'].forEach(function (ev) { doc.addEventListener(ev, function () { idleAt = Date.now(); }, { passive: true, capture: true }); });
    var tick = 0;
    timer = root.setInterval(function () {                                              // one cheap check every 5 s (nothing at all while the tab is hidden)
      if (doc.hidden) return;
      tick++; var s = state(), reading = !!(s && s.playing);
      doc.body.classList.toggle('cz-reading', reading);
      if (tick % 3 === 0) place();
      if (tick % 12 === 0 && !reading) nextFact();                                      // a new fact every minute
      if (!reading && Date.now() - idleAt > 45000 && Date.now() - lastFly > 240000) { lastFly = Date.now(); fly(); }
    }, 5000);
    if (api) api._on = true;
  }
  var api = { open: open, close: close, destroy: destroy, init: init, topics: T, facts: FACTS, moon: moon, _fly: fly, _free: free, _on: false };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.WNCosmos = api; if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init(); }
})(typeof window !== 'undefined' ? window : this);
