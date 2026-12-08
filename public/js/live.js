(function () {
  'use strict';

  var OWNER = 'soushiki';
  var RUN_REPOS = ['minoscreto', 'api-tests-nyc311', 'secop-bolivar'];
  var LOG_REPOS = ['portfolio', 'minoscreto', 'secop-bolivar', 'api-tests-nyc311'];
  var CACHE_KEY = 'gh-live-v1';
  var TTL = 15 * 60 * 1000;
  var API = 'https://api.github.com/repos/' + OWNER + '/';
  var GH = 'https://github.com/';

  var root = document.getElementById('now');
  if (!root) return;
  var checks = root.querySelector('.checks');
  var log = root.querySelector('.log');
  if (!checks || !log) return;

  var state = 'idle'; // idle | wait | done
  var data = { runs: null, commits: null };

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
      status.appendChild(document.createTextNode(' ' + label + ' · ' + relTime(run.updated_at)));
      var url = typeof run.html_url === 'string' && run.html_url.indexOf(GH) === 0
        ? run.html_url : GH + OWNER + '/' + repo + '/actions';
      link.setAttribute('href', url);
      linkText.textContent = t('checks.details', 'Run details');
    });
  }

  function fallbackLi() {
    var li = el('li', 'log-fallback');
    var a = el('a', '', t('log.see', 'See my code on GitHub'));
    a.setAttribute('href', GH + OWNER);
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener');
    li.appendChild(a);
    return li;
  }

  function renderLog() {
    clear(log);
    if (state === 'wait') {
      for (var i = 0; i < 5; i++) {
        var w = el('li');
        w.appendChild(el('span'));
        w.appendChild(el('span'));
        w.appendChild(el('span'));
        w.appendChild(el('span', 'log-msg', t('log.wait', 'Checking…')));
        log.appendChild(w);
      }
      return;
    }
    var commits = state === 'done' ? data.commits : null;
    if (!commits || !commits.length) {
      log.appendChild(fallbackLi());
      return;
    }
    commits.forEach(function (c) {
      var li = el('li');
      var a = el('a', 'log-sha', String(c.sha).slice(0, 7));
      var url = typeof c.url === 'string' && c.url.indexOf(GH) === 0 ? c.url : GH + OWNER + '/' + c.repo;
      a.setAttribute('href', url);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
      a.appendChild(el('span', 'sr-only', t('log.commit', ': commit on GitHub')));
      li.appendChild(a);
      li.appendChild(el('span', 'log-repo', c.repo));
      li.appendChild(el('span', 'log-time', relTime(c.date)));
      var first = String(c.msg || '').split('\n')[0];
      if (first.length > 60) first = first.slice(0, 59) + '…';
      li.appendChild(el('span', 'log-msg', first));
      log.appendChild(li);
    });
  }

  function render() {
    if (state === 'idle') return;
    renderChecks();
    renderLog();
    if (state === 'done') {
      checks.removeAttribute('aria-busy');
      log.removeAttribute('aria-busy');
    } else {
      checks.setAttribute('aria-busy', 'true');
      log.setAttribute('aria-busy', 'true');
    }
  }

  function getJson(url) {
    return fetch(url, { headers: { Accept: 'application/vnd.github+json' } }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }

  function isBot(s) {
    return typeof s === 'string' && /\[bot\]$/.test(s);
  }

  function load() {
    var ok = true;
    var runPromises = RUN_REPOS.map(function (repo) {
      return getJson(API + repo + '/actions/runs?branch=main&status=completed&per_page=1').then(function (j) {
        var r = j && j.workflow_runs && j.workflow_runs[0];
        return r ? { conclusion: r.conclusion, html_url: r.html_url, updated_at: r.updated_at } : null;
      }).catch(function () { ok = false; return null; });
    });
    var commitPromises = LOG_REPOS.map(function (repo) {
      return getJson(API + repo + '/commits?per_page=10').then(function (list) {
        return list.map(function (c) {
          return {
            repo: repo,
            sha: c.sha,
            url: c.html_url,
            msg: c.commit && c.commit.message,
            date: c.commit && c.commit.committer && c.commit.committer.date,
            login: c.author && c.author.login,
            name: c.commit && c.commit.author && c.commit.author.name
          };
        });
      }).catch(function () { ok = false; return null; });
    });
    return Promise.all([Promise.all(runPromises), Promise.all(commitPromises)]).then(function (res) {
      var runs = {};
      RUN_REPOS.forEach(function (repo, i) { runs[repo] = res[0][i]; });
      var all = [];
      res[1].forEach(function (l) { if (l) all = all.concat(l); });
      all = all.filter(function (c) { return !isBot(c.login) && !isBot(c.name); });
      all.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
      var commits = all.length ? all.slice(0, 5) : null;
      return { ok: ok, runs: runs, commits: commits };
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
      data = { runs: cached.runs, commits: cached.commits };
      state = 'done';
      render();
      return;
    }
    state = 'wait';
    render();
    load().then(function (res) {
      data = { runs: res.runs, commits: res.commits };
      state = 'done';
      render();
      if (res.ok) {
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), runs: res.runs, commits: res.commits }));
        } catch (e) { /* storage unavailable */ }
      }
    }).catch(function () {
      state = 'done';
      data = { runs: null, commits: null };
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

/* ID card clock: Bogota local time, updated every minute */
(function () {
  'use strict';
  var clock = document.querySelector('.id-clock');
  if (!clock) return;

  function render() {
    try {
      var lang = window.I18N ? window.I18N.lang : 'en';
      var now = new Date();
      var time = new Intl.DateTimeFormat(lang, { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' }).format(now);
      var label = window.I18N ? window.I18N.t('id.local', 'local time') : 'local time';
      clock.textContent = time;
      var tail = document.createElement('span');
      tail.className = 'id-local';
      tail.textContent = ' ' + label;
      clock.appendChild(tail);
      clock.setAttribute('datetime', now.toISOString());
    } catch (e) { /* keep the "UTC−5" markup text */ }
  }

  render();
  setTimeout(function () {
    render();
    setInterval(render, 60000);
  }, 60000 - (Date.now() % 60000));

  // i18n.js swaps the text of [data-i18n] nodes, then calls listeners; defer so this runs last.
  if (window.I18N) window.I18N.onChange(function () { render(); setTimeout(render, 0); });
})();

/* Hero info line: show one ID row at a time, rotate every 4 s, pause button */
(function () {
  'use strict';
  var line = document.querySelector('.id-line');
  if (!line) return;
  var rows = line.querySelectorAll('.id-card > div');
  var btn = line.querySelector('.id-pause');
  if (!rows.length || !btn) return;
  var icon = btn.querySelector('i');
  var index = 0;
  var hoverPaused = false;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var userPaused = !!reduce;

  function show(i) {
    for (var k = 0; k < rows.length; k++) rows[k].classList.remove('is-active');
    rows[i].classList.add('is-active');
  }

  function setLabel() {
    var es = window.I18N && window.I18N.lang === 'es';
    var text;
    if (userPaused) text = window.I18N ? window.I18N.t('id.play', 'Play the info line') : 'Play the info line';
    else text = window.I18N ? window.I18N.t('id.pause', 'Pause the info line') : 'Pause the info line';
    if (!es) text = userPaused ? 'Play the info line' : 'Pause the info line';
    btn.setAttribute('aria-label', text);
    if (icon) icon.className = 'fa-solid ' + (userPaused ? 'fa-play' : 'fa-pause');
  }

  setInterval(function () {
    if (userPaused || hoverPaused || document.hidden) return;
    index = (index + 1) % rows.length;
    show(index);
  }, 4000);

  line.addEventListener('mouseenter', function () { hoverPaused = true; });
  line.addEventListener('mouseleave', function () { hoverPaused = false; });
  line.addEventListener('focusin', function () { hoverPaused = true; });
  line.addEventListener('focusout', function (e) {
    if (!e.relatedTarget || !line.contains(e.relatedTarget)) hoverPaused = false;
  });
  btn.addEventListener('click', function () { userPaused = !userPaused; setLabel(); });

  setLabel();
  if (window.I18N) window.I18N.onChange(function () { setLabel(); setTimeout(setLabel, 0); });
})();
