/* Meet Panda: small virtual pet. State = last-action timestamps in localStorage. */
(function () {
  'use strict';
  var tile = document.querySelector('.tile-pet');
  if (!tile) return;
  var play = tile.querySelector('.pet-play');
  var actions = tile.querySelector('.pet-actions');
  var msg = tile.querySelector('.pet-msg');
  var svg = tile.querySelector('.pet-svg');
  var mood = tile.querySelector('.pet-mood');
  [play, actions, msg].forEach(function (el) { if (el) el.hidden = false; });

  // Both languages sit hidden in the same grid cell as the visible text, so a language switch never changes the height.
  var ES = window.I18N_ES || {};
  if (window.I18N && window.I18N.ghosts) {
    window.I18N.ghosts(tile.querySelector('.tile-sub.tile-sized'), ['One of my 13 cats, as a tiny game. His meters empty in real time: food in 6 hours, like his real feeding times.', ES['pet.sub']]);
    window.I18N.ghosts(tile.querySelector('.tile-foot.tile-sized'), ['The real Panda: 2 years old, rescued at 3 days old. Lazy, playful and cuddly, and he loves being brushed. Find all 13 cats in the 3D tour', (ES['pet.fact'] || '') + ' ' + (ES['pet.link'] || '')]);
  }

  var H = 3600 * 1000;
  var DECAY = { food: 6 * H, fun: 4 * H, brush: 12 * H };
  var KEYS = ['food', 'fun', 'brush'];
  var STORE = 'p2d-panda';
  var EN = {
    'pet.mood.food': 'Panda is hungry.', 'pet.mood.fun': 'Panda is bored.',
    'pet.mood.brush': 'Panda wants a brush.', 'pet.mood.ok': 'Panda is happy.',
    'pet.no.food': 'Panda is full. He walks away.', 'pet.no.fun': 'Panda is too tired to play.',
    'pet.no.brush': 'Panda is already shiny.',
    'pet.ok.food': 'Panda ate it all. Food 100%.', 'pet.ok.fun': 'Panda chased the feather. Fun 100%.',
    'pet.ok.brush': 'Panda purrs. Brushed 100%.'
  };
  function tr(key) { return window.I18N ? window.I18N.t(key, EN[key]) : EN[key]; }

  function load() {
    var now = Date.now(), raw = null, o = null;
    try { raw = localStorage.getItem(STORE); } catch (e) {}
    try { o = raw ? JSON.parse(raw) : null; } catch (e) { o = null; }
    if (!o || typeof o !== 'object') o = {};
    var st = {};
    KEYS.forEach(function (k) {
      var v = o[k];
      if (typeof v !== 'number' || !isFinite(v)) st[k] = now - DECAY[k] / 2;
      else st[k] = Math.min(v, now);
    });
    return st;
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} }
  var state = load();
  save();

  function value(k) {
    var v = Math.round(100 - (Date.now() - state[k]) / DECAY[k] * 100);
    return Math.max(0, Math.min(100, v));
  }

  /* Cartoon Panda. draw(pose) returns the inner markup of .pet-cat; index.html holds draw('happy'). */
  var F = '#262338', W = '#F4EFEA', SH = '#DDD3DC', EY = '#D3E36B', PK = '#E9A3B4';
  var HEAD = 'M40 84C40 50 66 37 100 37C134 37 160 50 160 84C160 113 132 127 100 127C68 127 40 113 40 84Z';
  var EAR = 'M44 74C40 46 42 24 48 15C51 10 57 11 61 15C70 24 80 34 88 44Z';
  var BODY = 'M64 112C48 134 42 160 46 180C48 190 56 193 66 193L134 193C144 193 152 190 154 180C158 160 152 134 136 112Z';

  function mir(s) { return '<g transform="translate(200 0) scale(-1 1)">' + s + '</g>'; }
  function bowl(food) {
    return '<g>' + (food ? '<path d="M66 178C70 164 130 164 134 178Z" fill="#B97A4A"/><g fill="#D79A63"><circle cx="82" cy="173" r="4"/><circle cx="95" cy="169" r="4.500"/><circle cx="109" cy="170" r="4.500"/><circle cx="121" cy="174" r="4"/></g>' : '') +
      '<path d="M56 177L44 172Q48 186 62 188ZM144 177L156 172Q152 186 138 188Z" fill="#1F6FE0"/><path d="M54 176H146C145 196 130 201 100 201C70 201 55 196 54 176Z" fill="#2F86F6"/>' +
      '<ellipse cx="100" cy="177" rx="46" ry="' + (food ? 4 : 6) + '" fill="' + (food ? 'none' : '#1553B5') + '"/><path d="M66 186Q70 193 80 195" stroke="#A9D0FF" stroke-width="3.500" fill="none" stroke-linecap="round"/></g>';
  }
  function spark(x, y, s) {
    return '<path transform="translate(' + x + ' ' + y + ') scale(' + s + ')" d="M0-10L2.500-2.500L10 0L2.500 2.500L0 10L-2.500 2.500L-10 0L-2.500-2.500Z" fill="#FFE08A"/>';
  }
  var FEATHER = '<path d="M200 4L176 50" stroke="#B98B5E" stroke-width="4" stroke-linecap="round"/><path d="M178 44C160 52 156 74 164 92C178 84 188 64 178 44Z" fill="#7FE9F5"/><path d="M178 46Q170 66 165 90" stroke="#0E7C96" stroke-width="2" fill="none"/>';
  var BRUSH = '<g transform="rotate(28 160 40)"><rect x="132" y="26" width="42" height="15" rx="7" fill="#FF8FB8"/><rect x="170" y="29" width="32" height="9" rx="4.500" fill="#D9648F"/><path d="M138 41V50M145 41V50M152 41V50M159 41V50M166 41V50" stroke="#FFE3EE" stroke-width="3" stroke-linecap="round"/></g>';

  var POSES = {
    happy: { mouth: 'smile', tilt: -3 },
    hungry: { mouth: 'open', brow: 'sad', look: [0, -3], pupil: 10.5, extra: bowl(false), tail: 'low' },
    bored: { mouth: 'flat', eyes: 'half', ear: 14, tail: 'low', look: [3, 2], pupil: 8 },
    scruffy: { mouth: 'wavy', eyes: 'wince', tufts: true, tail: 'low' },
    eat: { mouth: 'chew', eyes: 'closed', blush: true, extra: bowl(true) },
    play: { mouth: 'grin', look: [3, -3], pupil: 12, paw: true, tilt: 5, extra: FEATHER },
    brushed: { mouth: 'smile', eyes: 'closed', blush: true, tilt: -4, extra: BRUSH + spark(26, 46, 1) + spark(16, 76, 0.6) + spark(180, 92, 0.7) }
  };
  var MOUTHS = {
    smile: '<path d="M100 105V108M100 108C97 114 89 114 87 109M100 108C103 114 111 114 113 109"/>',
    open: '<path d="M100 105V107M91 109C94 106 106 106 109 109C109 119 91 119 91 109Z" fill="#B4506A"/>',
    flat: '<path d="M100 105V110M92 112Q100 108 108 112"/>',
    grin: '<path d="M88 107C94 110 106 110 112 107C111 121 89 121 88 107Z" fill="#B4506A"/>',
    wavy: '<path d="M100 105V109M88 112Q92 108 96 112T104 112T112 111"/>',
    chew: '<path d="M100 105V108M100 108C98 111 93 111 92 109M100 108C102 111 107 111 108 109"/>'
  };

  function draw(pose) {
    var o = POSES[pose];
    var lean = o.tilt || 0, er = o.ear || 0;
    var tail = o.tail === 'low' ? 'M140 182C164 190 184 184 188 170' : 'M142 180C172 184 186 160 176 140C171 130 174 120 182 118';
    var ear = '<g transform="rotate(' + -er + ' 66 58)"><path d="' + EAR + '" class="pet-ol"/><path d="' + EAR + '" fill="' + F + '"/><path d="M52 56C50 40 51 30 54 25C61 31 68 38 74 46Z" fill="' + PK + '"/><path d="M56 57C56 50 58 45 61 41M62 53C63 49 65 46 67 44" stroke="' + W + '" stroke-width="2" fill="none" stroke-linecap="round" opacity=".75"/></g>';
    function eye(x, k) {
      var dx = (o.look || [0, 0])[0], dy = (o.look || [0, 0])[1];
      if (o.eyes === 'closed') return '<path d="M' + (x - 12) + ' 88Q' + x + ' 73 ' + (x + 12) + ' 88" fill="none" stroke="' + EY + '" stroke-width="4.5" stroke-linecap="round"/>';
      if (o.eyes === 'wince' && k === 0) return '<path d="M' + (x - 9) + ' 77L' + (x + 8) + ' 85L' + (x - 9) + ' 93" fill="none" stroke="' + EY + '" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>';
      var pr = o.pupil || 9.5;
      var s = '<ellipse cx="' + x + '" cy="84" rx="14" ry="14.5" fill="' + EY + '"/><ellipse cx="' + (x + dx) + '" cy="' + (84 + dy) + '" rx="' + pr + '" ry="' + (pr + 1.5) + '" fill="#0F0D1A"/><circle cx="' + (x + dx - 3.5) + '" cy="' + (79 + dy) + '" r="3.8" fill="#fff"/><circle cx="' + (x + dx + 4) + '" cy="' + (89 + dy) + '" r="1.9" fill="#fff"/>';
      if (o.eyes === 'half') s = '<g clip-path="url(#panda-e' + k + ')">' + s + '</g><path d="M' + (x - 15) + ' 83H' + (x + 15) + '" stroke="#6B6684" stroke-width="3.5" stroke-linecap="round"/>';
      return s;
    }
    var browY = o.eyes === 'half' ? 66 : 62;
    var brow = o.brow === 'sad' ? '<path d="M62 64Q70 58 80 60M138 64Q130 58 120 60" transform="translate(0 0)" stroke="#8D88A8" stroke-width="4" fill="none" stroke-linecap="round"/>'
      : '<ellipse cx="71" cy="' + browY + '" rx="7" ry="3" fill="#6B6684" transform="rotate(-10 71 62)"/><ellipse cx="129" cy="' + browY + '" rx="7" ry="3" fill="#6B6684" transform="rotate(10 129 62)"/>';
    var T1 = 'M82 44C82 34 80 28 76 23C84 24 90 27 94 31C95 24 98 18 104 13C105 20 107 25 110 29C114 25 120 22 126 22C121 28 119 34 119 44Z', T2 = 'M42 78C36 77 30 74 26 70C28 78 32 83 36 86C32 89 27 91 22 91C28 97 36 100 46 100Z';
    var tufts = o.tufts ? '<g fill="none" stroke="var(--accent)" stroke-width="7" stroke-linejoin="round"><path d="' + T1 + '"/><path d="' + T2 + '"/>' + mir('<path d="' + T2 + '"/>') + '</g><path d="' + T1 + '" fill="' + F + '"/><path d="' + T2 + '" fill="' + F + '"/>' + mir('<path d="' + T2 + '" fill="' + F + '"/>') : '';
    var whiskers = '<g stroke="var(--pet-wh)" stroke-width="2.2" fill="none" stroke-linecap="round"><path d="M72 106Q46 102 22 107M72 110Q48 112 28 121M74 114Q56 121 42 133M128 106Q154 102 178 107M128 110Q152 112 172 121M126 114Q144 121 158 133"/></g>';
    var arm = 'M118 150C134 150 150 138 160 116';
    var legR = o.paw ? '<path d="' + arm + '" fill="none" stroke="' + F + '" stroke-width="29" stroke-linecap="round"/><path d="' + arm + '" fill="none" stroke="' + W + '" stroke-width="24" stroke-linecap="round"/><circle cx="112" cy="150" r="14" fill="' + W + '"/><path d="M157 106L160 112M165 108L166 114" stroke="' + F + '" stroke-width="2.2" stroke-linecap="round"/>'
      : '<path d="M104 140V178C100 194 130 195 127 178L126 140Z" fill="' + W + '"/><path d="M104 158V178C100 194 130 195 127 178L126.500 158" fill="none" stroke="' + F + '" stroke-width="2.6" stroke-linecap="round"/><path d="M111 190V184M119 190V184" stroke="' + F + '" stroke-width="2.2" stroke-linecap="round"/>';
    return '<defs><clipPath id="panda-h"><path d="' + HEAD + '"/></clipPath><clipPath id="panda-b"><path d="' + BODY + '"/></clipPath>' +
      '<clipPath id="panda-e0"><rect x="50" y="83" width="46" height="22"/></clipPath><clipPath id="panda-e1"><rect x="104" y="83" width="46" height="22"/></clipPath></defs>' +
      '<path d="' + tail + '" fill="none" stroke="var(--accent)" stroke-width="22" stroke-linecap="round"/>' +
      '<path d="' + BODY + '" class="pet-ol"/>' + (o.paw ? '<path d="' + arm + '" fill="none" stroke="var(--accent)" stroke-width="36" stroke-linecap="round"/>' : '') + '<path d="' + tail + '" fill="none" stroke="' + F + '" stroke-width="15" stroke-linecap="round"/>' +
      '<path d="' + BODY + '" fill="' + F + '"/>' +
      '<g clip-path="url(#panda-b)"><path d="M62 106C62 126 74 142 80 160L88 187H112L124 160C134 146 142 130 140 106Z" fill="' + W + '"/></g>' +
      '<path d="M50 192C46 180 72 178 72 192ZM150 192C154 180 128 178 128 192Z" fill="' + W + '"/>' +
      '<path d="M96 140V178C100 194 70 195 73 178L74 140Z" fill="' + W + '"/>' +
      '<path d="M50 128C58 122 70 124 78 132C90 143 99 154 97 163C95 171 84 173 74 170C60 166 48 146 50 128Z" fill="' + F + '"/>' +
      '<path d="M96 160V178C100 194 70 195 73 178L73.500 169" fill="none" stroke="' + F + '" stroke-width="2.6" stroke-linecap="round"/><path d="M81 190V184M89 190V184" stroke="' + F + '" stroke-width="2.2" stroke-linecap="round"/>' +
      (o.paw ? '' : legR) +
      '<g transform="rotate(' + lean + ' 100 118)">' + ear + mir(ear) +
      '<path d="' + HEAD + '" class="pet-ol"/>' + tufts + '<path d="' + HEAD + '" fill="' + F + '"/>' +
      '<g clip-path="url(#panda-h)"><path d="M109 45C111 57 114 66 114 80C114 97 126 109 162 108V134H38V100C54 104 78 104 86 93C89 80 98 60 109 45Z" fill="' + W + '"/><path d="M38 118Q100 140 162 118V134H38Z" fill="' + SH + '" opacity=".75"/><path d="M94 86C98 82 105 82 108 86C108 92 106 96 100 96C95 96 93 92 94 86Z" fill="' + PK + '" opacity=".35"/></g>' +
      '<path d="M86 92Q90 96 88 101Q83 98 83 94Z" fill="' + F + '"/>' +
      brow + eye(71, 0) + eye(129, 1) +
      (o.blush ? '<ellipse cx="68" cy="110" rx="8" ry="4.500" fill="' + PK + '" opacity=".7"/><ellipse cx="133" cy="114" rx="8" ry="4.500" fill="' + PK + '" opacity=".7"/>' : '') +
      whiskers +
      '<path d="M91.500 98C94 95 106 95 108.500 98C108 103 103 106 100 106C97 106 92 103 91.500 98Z" fill="#17141F"/><path d="M95.500 98.500Q98 97.300 101 97.600" stroke="#8D88A8" stroke-width="1.600" fill="none" stroke-linecap="round"/>' +
      '<g fill="none" stroke="#17141F" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round">' + MOUTHS[o.mouth || 'smile'] + '</g></g>' +
      (o.paw ? legR : '') + (o.extra || '');
  }

  function show(pose) {
    if (svg.getAttribute('data-pose') === pose) return;
    svg.setAttribute('data-pose', pose);
    svg.querySelector('.pet-cat').innerHTML = draw(pose);
  }

  var MOOD_POSE = { food: 'hungry', fun: 'bored', brush: 'scruffy' };
  var REACT_POSE = { food: 'eat', fun: 'play', brush: 'brushed' };
  var reaction = null, reactionTimer = 0;
  function react(k) {
    clearTimeout(reactionTimer);
    reaction = REACT_POSE[k];
    reactionTimer = setTimeout(function () { reaction = null; render(); }, 2000);
  }

  function render() {
    var es = window.I18N && window.I18N.lang === 'es';
    var low = null, lowV = 101;
    KEYS.forEach(function (k) {
      var v = value(k);
      var m = tile.querySelector('#pm-' + k);
      m.value = v;
      m.parentNode.querySelector('.pm-val').textContent = v + (es ? ' %' : '%');
      if (v < lowV) { lowV = v; low = k; }
    });
    mood.textContent = tr(lowV < 50 ? 'pet.mood.' + low : 'pet.mood.ok');
    show(reaction || (lowV < 50 ? MOOD_POSE[low] : 'happy'));
  }

  function say(text) {
    msg.textContent = '';
    setTimeout(function () { msg.textContent = text; }, 50);
  }

  function bounce() {
    if (document.documentElement.classList.contains('motion-calm')) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    svg.classList.add('is-bounce');
    var done = function () { svg.classList.remove('is-bounce'); svg.removeEventListener('animationend', done); };
    svg.addEventListener('animationend', done);
    setTimeout(done, 300);
  }

  actions.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.pet-btn') : null;
    if (!b || !actions.contains(b)) return;
    var k = b.getAttribute('data-act');
    if (KEYS.indexOf(k) < 0) return;
    if (value(k) >= 90) { say(tr('pet.no.' + k)); return; }
    state[k] = Date.now();
    save();
    react(k);
    render();
    bounce();
    say(tr('pet.ok.' + k));
  });

  render();
  setInterval(render, 60000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') render();
  });
  if (window.I18N) window.I18N.onChange(function () { msg.textContent = ''; render(); });
})();
