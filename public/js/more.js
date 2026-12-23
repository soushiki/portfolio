/* Phone "More" buttons: clamps long paragraphs to 3 lines at <= 600px and adds a toggle.
   Strings: i18n keys more.btn / less.btn (English defaults here). */
(function () {
  'use strict';
  var SEL = ['.card-body > p', '.drive-cta p', '.contact > p', '.skills-proof', '.earlier-list li > span:not(.earlier-links)',
    '.offer p', '.example p', '.steps span', '.contact-box > p', '.section-sub', '.promise', '.lead:not([data-i18n-sized])',
    '.demo-step > p', '.demo-why', '.cs-hero .lead'].join(',');
  var mq = window.matchMedia('(max-width: 37.5em), (max-height: 31.25em) and (max-width: 56.25em)');
  var lastW = -1, n = 0, timer;
  function t(k, f) { return window.I18N ? window.I18N.t(k, f) : f; }
  function build() {
    var y = window.scrollY;
    document.querySelectorAll('.more-btn').forEach(function (b) { b.remove(); });
    document.querySelectorAll('.is-clamped').forEach(function (e) { e.classList.remove('is-clamped'); });
    lastW = window.innerWidth;
    if (!mq.matches) return;
    document.querySelectorAll(SEL).forEach(function (el) {
      if (!el.offsetParent) return;
      el.classList.add('is-clamped');
      if (el.scrollHeight <= el.clientHeight + 1) { el.classList.remove('is-clamped'); return; }
      if (!el.id) el.id = 'more-' + (++n);
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'more-btn';
      b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', el.id);
      b.textContent = t('more.btn', 'More');
      b.addEventListener('click', function () {
        var open = b.getAttribute('aria-expanded') !== 'true';
        b.setAttribute('aria-expanded', open ? 'true' : 'false');
        el.classList.toggle('is-clamped', !open);
        b.textContent = open ? t('less.btn', 'Less') : t('more.btn', 'More');
      });
      el.insertAdjacentElement('afterend', b);
    });
    // WebKit scrolls up while the buttons are gone (the page is shorter for a moment): go back.
    if (window.scrollY !== y) window.scrollTo({ top: y, behavior: 'instant' });
  }
  function later() { clearTimeout(timer); timer = setTimeout(build, 60); }
  window.addEventListener('resize', function () { if (window.innerWidth !== lastW) later(); });
  window.addEventListener('load', later);
  document.addEventListener('toggle', later, true);
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[role="tab"], .lang-toggle')) later(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(later);
  if (window.I18N) window.I18N.onChange(later);
  build();
})();
