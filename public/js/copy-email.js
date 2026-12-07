(function () {
  'use strict';
  var status = document.getElementById('copy-status');

  function t(key, fallback) {
    return window.I18N ? window.I18N.t(key, fallback) : fallback;
  }

  function fallbackCopy(text) {
    var ok = false;
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.readOnly = true;
    ta.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0';
    document.body.appendChild(ta);
    try {
      ta.select();
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function setup(btn) {
    var timer = null;
    btn.hidden = false;
    btn.addEventListener('click', async function () {
      var text = btn.dataset.copy;
      var ok = false;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          ok = true;
        } catch (e) {
          ok = false;
        }
      }
      if (!ok) ok = fallbackCopy(text);
      btn.focus();
      clearTimeout(timer);
      if (ok) {
        btn.dataset.state = 'done';
        if (status) status.textContent = t('copy.status', 'Email address copied');
      } else {
        btn.dataset.state = 'fail';
        if (status) status.textContent = t('copy.fail', 'Could not copy. The address is') + ' ' + text;
      }
      timer = setTimeout(function () {
        delete btn.dataset.state;
        if (status) status.textContent = '';
      }, ok ? 2000 : 4000);
    });
  }

  document.querySelectorAll('button.copy-email[data-copy]').forEach(setup);
})();
