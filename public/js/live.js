(function () {
  'use strict';

  var OWNER = 'soushiki';
  var RUN_REPOS = ['minoscreto', 'api-tests-nyc311', 'secop-bolivar'];
  var CACHE_KEY = 'gh-live-v2';
  var TTL = 15 * 60 * 1000;
  var API = 'https://api.github.com/repos/' + OWNER + '/';
  var GH = 'https://github.com/';

  var root = document.querySelector('.tile-checks');
  if (!root) return;
  var checks = root.querySelector('.checks');
  if (!checks) return;

  var state = 'idle'; // idle | wait | done
  var data = { runs: null };

  function t(key, en) {
    return window.I18N ? window.I18N.t(key, en) : en;
  }

  function relTime(iso) {
    var ms = new Date(iso).getTime();
    if (isNaN(ms)) return '';
    var diff = (ms - Date.now()) / 1000;
    var a = Math.abs(diff);
    var unit, val;
    if (a < 3600) { unit = 'minute'; val = diff / 60; }
    else if (a < 86400) { unit = 'hour'; val = diff / 3600; }
    else if (a < 30 * 86400) { unit = 'day'; val = diff / 86400; }
    else if (a < 365 * 86400) { unit = 'month'; val = diff / (30 * 86400); }
    else { unit = 'year'; val = diff / (365 * 86400); }
    try {
      return new Intl.RelativeTimeFormat(window.I18N ? window.I18N.lang : 'en', { numeric: 'auto' }).format(Math.round(val), unit);
    } catch (e) {
      return '';
    }
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function clear(n) {
    while (n.firstChild) n.removeChild(n.firstChild);
  }

  function renderChecks() {
    var items = checks.querySelectorAll('li[data-repo]');
    Array.prototype.forEach.call(items, function (li) {
      var repo = li.getAttribute('data-repo');
      var status = li.querySelector('.ck-status');
      var link = li.querySelector('.ck-link');
      var linkText = li.querySelector('.ck-link-text');
      var run = state === 'done' && data.runs ? data.runs[repo] : null;
      clear(status);
      if (state === 'wait') {
        status.textContent = t('checks.wait', 'Checking…');
        link.setAttribute('href', GH + OWNER + '/' + repo + '/actions');
        linkText.textContent = t('checks.see', 'See runs');
        return;
      }
      if (!run) {
        link.setAttribute('href', GH + OWNER + '/' + repo + '/actions');
        linkText.textContent = t('checks.see', 'See runs');
        return;
      }
      var icon = el('i');
      icon.setAttribute('aria-hidden', 'true');
      var label;
      if (run.conclusion === 'success') { icon.className = 'fa-solid fa-circle-check'; label = t('checks.pass', 'Passed'); }
      else if (run.conclusion === 'failure') { icon.className = 'fa-solid fa-circle-xmark'; label = t('checks.fail', 'Failed'); }
      else { icon.className = 'fa-solid fa-circle-minus'; label = t('checks.other', 'Did not finish'); }
      status.appendChild(icon);
      status.appendChild(document.createTextNode(' ' + label + '  ·  ' + relTime(run.updated_at)));
      var url = typeof run.html_url === 'string' && run.html_url.indexOf(GH) === 0
        ? run.html_url : GH + OWNER + '/' + repo + '/actions';
      link.setAttribute('href', url);
      linkText.textContent = t('checks.details', 'Run details');
    });
  }

  function render() {
    if (state === 'idle') return;
    renderChecks();
    if (state === 'done') checks.removeAttribute('aria-busy');
    else checks.setAttribute('aria-busy', 'true');
  }

  function getJson(url) {
    return fetch(url, { headers: { Accept: 'application/vnd.github+json' } }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }

  function load() {
    var ok = true;
    var runPromises = RUN_REPOS.map(function (repo) {
      return getJson(API + repo + '/actions/runs?branch=main&status=completed&per_page=1').then(function (j) {
        var r = j && j.workflow_runs && j.workflow_runs[0];
        return r ? { conclusion: r.conclusion, html_url: r.html_url, updated_at: r.updated_at } : null;
      }).catch(function () { ok = false; return null; });
    });
    return Promise.all(runPromises).then(function (res) {
      var runs = {};
      RUN_REPOS.forEach(function (repo, i) { runs[repo] = res[i]; });
      return { ok: ok, runs: runs };
    });
  }

  function start() {
    var cached = null;
    try {
      var raw = sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p.t === 'number' && Date.now() - p.t < TTL) cached = p;
      }
    } catch (e) { cached = null; }
    if (cached) {
      data = { runs: cached.runs };
      state = 'done';
      render();
      return;
    }
    state = 'wait';
    render();
    load().then(function (res) {
      data = { runs: res.runs };
      state = 'done';
      render();
      if (res.ok) {
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), runs: res.runs }));
        } catch (e) { /* storage unavailable */ }
      }
    }).catch(function () {
      state = 'done';
      data = { runs: null };
      render();
    });
  }

  if (window.I18N) window.I18N.onChange(render);

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        io.disconnect();
        start();
      }
    }, { rootMargin: '200px' });
    io.observe(root);
  } else {
    start();
  }
})();
