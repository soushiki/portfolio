/* Header menu button (all pages). Escape and a click outside close the panel; Escape gives focus back to the button. */
(function () {
  'use strict';
  var b = document.querySelector('.nav-toggle'), l = document.getElementById('nav-links');
  if (!b || !l) return;
  function open() { return b.getAttribute('aria-expanded') === 'true'; }
  function set(o) { b.setAttribute('aria-expanded', o ? 'true' : 'false'); l.classList.toggle('open', o); }
  b.addEventListener('click', function () { set(!open()); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && open()) { set(false); b.focus(); }
  });
  document.addEventListener('click', function (e) {
    if (open() && !b.contains(e.target) && (!l.contains(e.target) || e.target.closest('a'))) set(false);
  });
})();
