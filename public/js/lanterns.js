/* Project shelf: one lantern open at a time (hover with a real mouse movement, focus, click or tap),
   screenshots on demand, eyes and facet stars that follow the pointer, no looping motion off screen. */
(function () {
  'use strict';
  var root = document.getElementById('projects'), main = document.getElementById('main');
  if (!root || !main) return;
  var tiles = root.querySelectorAll('[data-tile]');
  var timer = 0, next = null;
  var running = [], mx = -1, my = -1, hoverAt = null, was = null;
  var scrolled = -1e4, rest = null, jumped = -1e4, hushed = 0;

  function still() {
    return document.documentElement.classList.contains('motion-calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function loadShot(t) {
    var img = t.querySelector('img[data-src]');
    if (!img) return;
    img.src = img.getAttribute('data-src');
    img.removeAttribute('data-src');
  }
  function navH() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 0; }
  function box(e) { return e.getBoundingClientRect(); }
  function measure(t) {
    return {
      lamps: Array.prototype.map.call(tiles, box),
      kit: box(t.querySelector('.kit')),
      rows: Array.prototype.map.call(root.querySelectorAll('.row'), function (r) { return box(r).bottom; })
    };
  }
  // One instant scroll: the card's bottom edge stays where the lantern's was, then the smallest change that shows the whole card.
  function keep(t, old) {
    var r = box(t), head = navH(), d = r.bottom - old.bottom, y = box(t.querySelector('.kit')).top, room = innerHeight - head - 16;
    if (r.bottom - y > room) y = r.top; // The kitty on top counts when it fits too.
    var top = y - d;
    if (r.bottom - y <= room) {
      if (top < head + 8) d = y - head - 8;
      else if (r.bottom - d > innerHeight - 8) d = r.bottom - innerHeight + 8;
    } else if (top < head) d = r.top - head - 8;
    // A pointer that was on the lantern stays inside the card.
    if (mx >= old.left && mx <= old.right && my >= old.top && my <= old.bottom) d = Math.max(r.top - my, Math.min(r.bottom - my - 1, d));
    if (d) { jumped = performance.now(); scrollBy({ top: d, behavior: 'instant' }); }
  }
  function move(el, from, pseudo) {
    if (!el.animate) return;
    var o = { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' };
    if (pseudo) o.pseudoElement = pseudo;
    running.push(el.animate([{ transform: from }, { transform: 'none' }], o));
  }
  function shift(x, y) { return 'translate(' + x + 'px,' + y + 'px)'; }
  function glide(t, a, b) {
    var rows = root.querySelectorAll('.row'), inRows = getComputedStyle(rows[0]).display !== 'contents';
    Array.prototype.forEach.call(tiles, function (x, i) {
      var p = a.lamps[i], q = b.lamps[i];
      if (x === t) {
        var from = shift(p.left - q.left, p.top - q.top) + ' scale(' + p.width / q.width + ',' + p.height / q.height + ')';
        move(x.querySelector('.back'), from);
        move(x.querySelector('.win'), from);
        move(x.querySelector('.kit'), shift(a.kit.left - b.kit.left, a.kit.top - b.kit.top));
      } else if (inRows) {
        move(x, shift(p.left + p.width / 2 - q.left - q.width / 2, p.bottom - q.bottom));
      }
    });
    if (inRows) Array.prototype.forEach.call(rows, function (r, i) { move(r, shift(0, a.rows[i] - b.rows[i]), '::after'); });
  }
  function open(t) {
    if (!t || t.classList.contains('open')) return;
    loadShot(t);
    running.forEach(function (a) { a.cancel(); });
    running = [];
    var a = measure(t), old = a.lamps[Array.prototype.indexOf.call(tiles, t)];
    Array.prototype.forEach.call(tiles, function (x) {
      x.classList.toggle('open', x === t);
      x.querySelector('button').setAttribute('aria-expanded', String(x === t));
    });
    keep(t, old);
    if (!still()) glide(t, a, measure(t));
  }
  // After a tap on a narrow screen: the card goes to the middle of the space under the header.
  function centre(t) {
    var r = box(t), head = navH(), space = innerHeight - head;
    var top = r.height > space ? head + 8 : head + (space - r.height) / 2;
    var min = box(root).top + scrollY - head; // page snapping starts above this
    scrollTo({ top: Math.max(min, scrollY + r.top - top), behavior: still() ? 'instant' : 'smooth' });
  }
  function wait(t) {
    clearTimeout(timer);
    next = t;
    if (t) timer = setTimeout(function () {
      next = null;
      hoverAt = { x: mx, y: my };
      open(t);
    }, 120);
  }
  function tileOf(e) { return e.target.closest('[data-tile]'); }

  // No hover on phones; only a real mouse movement counts, so a tile that scrolls under a resting pointer stays closed.
  root.addEventListener('mousemove', function (e) {
    mx = e.clientX; my = e.clientY;
    if (matchMedia('(max-width:47.4375em)').matches || (!e.movementX && !e.movementY)) return;
    if (hoverAt && Math.hypot(mx - hoverAt.x, my - hoverAt.y) < 40) return;
    hoverAt = null;
    // A hand on the wheel shakes the mouse: after a scroll, wait for 250 ms of rest and then a movement of 6 px.
    if (performance.now() - scrolled < 250) return;
    if (rest === true) rest = { x: mx, y: my };
    if (rest && Math.hypot(mx - rest.x, my - rest.y) < 6) return;
    rest = null;
    var t = tileOf(e), n = t && !t.classList.contains('open') ? t : null;
    if (n !== next) wait(n);
  });
  // The ~390 looping star, glint and cat animations are a layer each: together they halve the frame rate of a scroll.
  // They stand still from the start of a scroll (or of the glide in intro.js) until 400 ms after it.
  function hush() {
    if (!hushed) document.documentElement.classList.add('scrolling');
    clearTimeout(hushed);
    hushed = setTimeout(function () { hushed = 0; document.documentElement.classList.remove('scrolling'); }, 400);
  }
  addEventListener('glidestart', hush);
  addEventListener('scroll', function () {
    scrolled = performance.now(); rest = true; wait(null);
    if (scrolled - jumped > 100) hush(); // not for the small jump of an opening card
  }, { passive: true });
  root.addEventListener('mouseout', function (e) {
    var t = tileOf(e);
    if (t && !t.contains(e.relatedTarget)) wait(null);
  });
  function pick(e) { wait(null); open(tileOf(e)); }
  root.addEventListener('focusin', pick);
  root.addEventListener('pointerdown', function (e) {
    mx = e.clientX; my = e.clientY;
    was = root.querySelector('[data-tile].open');
  });
  root.addEventListener('click', function (e) {
    var t = tileOf(e), before = was;
    was = null;
    pick(e);
    if (t && before && before !== t && !e.target.closest('a') && matchMedia('(max-width:47.4375em)').matches) centre(t);
  });

  // The kitty on the side bar's 3D button is the Bolívar one. Its <defs> stay with the original (ids stay unique).
  var spot = document.querySelector('.rail-3d'), kit = root.querySelector('[data-tile="secop"] .kit svg');
  if (spot && kit) {
    var cat = kit.cloneNode(true);
    Array.prototype.forEach.call(cat.querySelectorAll('defs'), function (d) { d.remove(); });
    cat.setAttribute('class', 'rail-cat');
    cat.removeAttribute('style');
    spot.appendChild(cat);
  }

  // Eyes of the cats on screen follow the pointer; the stars drift only in the lantern under it. Nothing moves during a scroll.
  var x = 0, y = 0, raf = 0, lit = null, cats = [], sees = null;
  Array.prototype.forEach.call(main.querySelectorAll('[data-pupil]'), function (p) {
    var svg = p.closest('svg'), c = cats.filter(function (o) { return o.svg === svg; })[0];
    if (!c) cats.push(c = { svg: svg, seen: !('IntersectionObserver' in window), pupils: [] });
    c.pupils.push(p);
  });
  if ('IntersectionObserver' in window) {
    sees = new IntersectionObserver(function (es) {
      es.forEach(function (e) { cats.forEach(function (c) { if (c.svg === e.target) c.seen = e.isIntersecting; }); });
    });
    cats.forEach(function (c) { sees.observe(c.svg); });
  }
  function part(v) { return Math.max(-7, Math.min(7, v)); }
  function drift(t) {
    if (!t) { lit = null; return; }
    if (!lit || lit.t !== t) lit = { t: t, x: x, y: y, dx: t.driftX || 0, dy: t.driftY || 0 };
    t.driftX = part(lit.dx + (lit.x - x) / innerWidth * 14);
    t.driftY = part(lit.dy + (lit.y - y) / innerHeight * 14);
    var fx = t.querySelector('.fx');
    fx.style.setProperty('--dx', t.driftX + 'px');
    fx.style.setProperty('--dy', t.driftY + 'px');
  }
  function look() {
    raf = 0;
    if (performance.now() - scrolled < 150) return;
    var todo = [];
    // First read every position, then write: one layout per frame.
    cats.forEach(function (c) { if (c.seen) c.pupils.forEach(function (p) { todo.push([p, box(p)]); }); });
    todo.forEach(function (o) {
      var r = o[1], dx = x - (r.x + r.width / 2), dy = y - (r.y + r.height / 2);
      var d = Math.hypot(dx, dy) || 1, k = Math.min(6, d / 20) / d;
      o[0].style.transform = 'translate(' + dx * k + 'px,' + dy * k + 'px)';
    });
    drift(over);
  }
  var over = null;
  main.addEventListener('mousemove', function (e) {
    if (still() || performance.now() - scrolled < 150) return;
    x = e.clientX; y = e.clientY; over = tileOf(e);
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
