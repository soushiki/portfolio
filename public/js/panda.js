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
  function ghosts(sel, texts) {
    var p = tile.querySelector(sel);
    if (!p) return;
    texts.forEach(function (t) {
      if (!t) return;
      var g = document.createElement('span');
      g.className = 'size-ghost';
      g.setAttribute('aria-hidden', 'true');
      g.textContent = t;
      p.appendChild(g);
    });
  }
  ghosts('.tile-sub.tile-sized', ['One of my 13 cats, as a tiny game. His meters empty in real time: food in 6 hours, like his real feeding times.', ES['pet.sub']]);
  ghosts('.tile-foot.tile-sized', ['The real Panda: 2 years old, rescued at 3 days old. Lazy, playful and cuddly, and he loves being brushed. Find all 13 cats in the 3D tour', (ES['pet.fact'] || '') + ' ' + (ES['pet.link'] || '')]);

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
