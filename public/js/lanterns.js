/* Project shelf: one lantern open at a time (hover with a real mouse movement, focus, click or tap),
   screenshots on demand, eyes and facet stars that follow the pointer, no looping motion off screen. */
(function () {
  'use strict';
  var root = document.getElementById('projects'), main = document.getElementById('main');
  if (!root || !main) return;
  var tiles = root.querySelectorAll('[data-tile]');
  var timer = 0, next = null;

  function still() {
    return document.documentElement.classList.contains('motion-calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function loadShot(t) {
    var img = t.querySelector('img[data-src]');
    if (!img) return;
    img.src = img.getAttribute('data-src');
    img.removeAttribute('data-src');
  }
  function open(t) {
    if (!t || t.classList.contains('open')) return;
    loadShot(t);
    Array.prototype.forEach.call(tiles, function (x) {
      x.classList.toggle('open', x === t);
      x.querySelector('button').setAttribute('aria-expanded', String(x === t));
    });
  }
  function wait(t) {
    clearTimeout(timer);
    next = t;
    if (t) timer = setTimeout(function () { next = null; open(t); }, 120);
  }
  function tileOf(e) { return e.target.closest('[data-tile]'); }

  // No hover on phones; only a real mouse movement counts, so a tile that scrolls under a resting pointer stays closed.
  root.addEventListener('mousemove', function (e) {
    if (matchMedia('(max-width:759px)').matches || (!e.movementX && !e.movementY)) return;
    var t = tileOf(e), n = t && !t.classList.contains('open') ? t : null;
    if (n !== next) wait(n);
  });
  root.addEventListener('mouseout', function (e) {
    var t = tileOf(e);
    if (t && !t.contains(e.relatedTarget)) wait(null);
  });
  function pick(e) { wait(null); open(tileOf(e)); }
  root.addEventListener('focusin', pick);
  root.addEventListener('click', pick);

  // The kitty on the side bar's 3D button is the Bolívar one. Its <defs> stay with the original (ids stay unique).
  var spot = document.querySelector('.rail-3d'), kit = root.querySelector('[data-tile="secop"] .kit svg');
  if (spot && kit) {
    var cat = kit.cloneNode(true);
    Array.prototype.forEach.call(cat.querySelectorAll('defs'), function (d) { d.remove(); });
    cat.setAttribute('class', 'rail-cat');
    cat.removeAttribute('style');
    spot.appendChild(cat);
  }

  var x = 0, y = 0, raf = 0;
  function look() {
    raf = 0;
    main.style.setProperty('--dx', (0.5 - x / innerWidth) * 14 + 'px');
    main.style.setProperty('--dy', (0.5 - y / innerHeight) * 14 + 'px');
    Array.prototype.forEach.call(main.querySelectorAll('[data-pupil]'), function (p) {
      var r = p.getBoundingClientRect();
      var dx = x - (r.x + r.width / 2), dy = y - (r.y + r.height / 2);
      var d = Math.hypot(dx, dy) || 1, k = Math.min(6, d / 20) / d;
      p.style.transform = 'translate(' + dx * k + 'px,' + dy * k + 'px)';
    });
  }
  main.addEventListener('mousemove', function (e) {
    if (still()) return;
    x = e.clientX; y = e.clientY;
    if (!raf) raf = requestAnimationFrame(look);
  });

  function loadAll() { Array.prototype.forEach.call(tiles, loadShot); }
  if (!('IntersectionObserver' in window)) { loadAll(); return; }
  var pause = new IntersectionObserver(function (es) {
    es.forEach(function (e) { e.target.classList.toggle('off', !e.isIntersecting); });
  });
  pause.observe(root);
  var intro = document.getElementById('intro');
  if (intro) pause.observe(intro);
  // "Near" = the visitor has scrolled it a quarter of the screen up, so the first screen stays light.
  var near = new IntersectionObserver(function (es) {
    if (!es.some(function (e) { return e.isIntersecting; })) return;
    near.disconnect();
    if (window.requestIdleCallback) requestIdleCallback(loadAll); else setTimeout(loadAll, 200);
  }, { rootMargin: '0px 0px -25% 0px' });
  near.observe(root);
})();
