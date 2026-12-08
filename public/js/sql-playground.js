/* SQL playground: loads the SECOP database into sql.js (in a worker) and runs read-only SQL.
   Every cell and message is written with textContent; no HTML is ever built from data. */
(function () {
  'use strict';
  var PRESETS = {
    "01": "-- Q1a. Which public bodies award the most direct contracts (contrataci\u00f3n directa)?\n-- Top 15 by number of direct contracts, with their share of all their contracts.\nSELECT\n  nombre_entidad                                              AS entidad,\n  COUNT(*)                                                    AS contratos,\n  SUM(modalidad_familia = 'Directa')                          AS directa,\n  ROUND(100.0 * SUM(modalidad_familia = 'Directa') / COUNT(*), 1) AS pct_directa,\n  ROUND(SUM(CASE WHEN modalidad_familia = 'Directa' AND NOT flag_valor_no_positivo\n                 THEN valor_del_contrato END) / 1e9, 1)        AS directa_cop_mm\nFROM contratos\nGROUP BY nit_entidad\nORDER BY directa DESC\nLIMIT 15;",
    "02": "-- Q1b. Share of contract VALUE awarded directly, for bodies with at least 300 contracts.\n-- Count share and value share differ: many direct contracts are small service contracts.\nWITH e AS (\n  SELECT\n    nombre_entidad,\n    COUNT(*) AS contratos,\n    SUM(CASE WHEN NOT flag_valor_no_positivo THEN valor_del_contrato END) AS valor,\n    SUM(CASE WHEN modalidad_familia = 'Directa' AND NOT flag_valor_no_positivo\n             THEN valor_del_contrato END) AS valor_directa,\n    SUM(modalidad_familia = 'Directa') AS directa\n  FROM contratos\n  GROUP BY nit_entidad\n  HAVING COUNT(*) >= 300\n)\nSELECT\n  nombre_entidad AS entidad,\n  contratos,\n  ROUND(100.0 * directa / contratos, 1)       AS pct_directa_conteo,\n  ROUND(valor / 1e9, 1)                       AS valor_cop_mm,\n  ROUND(100.0 * valor_directa / valor, 1)     AS pct_directa_valor\nFROM e\nORDER BY pct_directa_valor DESC\nLIMIT 15;",
    "03": "-- Q2a. How often do contracts grow through value additions, by modality family?\n-- pct_con_adicion counts additions that clearly add money; pct_max also counts\n-- additions whose text does not say whether they add money or time (upper bound).\nWITH m AS (\n  SELECT id_contrato,\n         SUM(clase = 'adicion_valor') AS n_valor,\n         SUM(clase IN ('adicion_valor', 'adicion_sin_detalle')) AS n_max\n  FROM adiciones GROUP BY id_contrato\n)\nSELECT\n  c.modalidad_familia                                        AS modalidad,\n  COUNT(*)                                                   AS contratos,\n  SUM(COALESCE(m.n_valor, 0) > 0)                            AS con_adicion,\n  ROUND(100.0 * SUM(COALESCE(m.n_valor, 0) > 0) / COUNT(*), 1) AS pct_con_adicion,\n  ROUND(100.0 * SUM(COALESCE(m.n_max, 0) > 0) / COUNT(*), 1)   AS pct_max,\n  ROUND(AVG(NULLIF(m.n_valor, 0)), 2)                        AS adiciones_por_contrato_adicionado,\n  ROUND(100.0 * SUM(c.dias_adicionados > 0) / COUNT(*), 1)   AS pct_con_prorroga\nFROM contratos c\nLEFT JOIN m ON m.id_contrato = c.id_contrato\nGROUP BY c.modalidad_familia\nORDER BY contratos DESC;",
    "04": "-- Q2b. Bodies (300+ contracts) where contracts most often get value additions.\nWITH n_adic AS (\n  SELECT id_contrato, COUNT(*) AS n FROM adiciones WHERE clase = 'adicion_valor' GROUP BY id_contrato\n)\nSELECT\n  c.nombre_entidad                                          AS entidad,\n  COUNT(*)                                                  AS contratos,\n  ROUND(100.0 * SUM(c.modalidad_familia = 'Directa') / COUNT(*), 1) AS pct_directa,\n  SUM(a.n IS NOT NULL)                                      AS con_adicion,\n  ROUND(100.0 * SUM(a.n IS NOT NULL) / COUNT(*), 1)         AS pct_con_adicion\nFROM contratos c\nLEFT JOIN n_adic a ON a.id_contrato = c.id_contrato\nGROUP BY c.nit_entidad\nHAVING COUNT(*) >= 300\nORDER BY pct_con_adicion DESC\nLIMIT 15;",
    "05": "-- Context for Q1: the legal ground given for direct contracts.\nSELECT\n  justificacion_modalidad_de                                 AS justificacion,\n  COUNT(*)                                                   AS contratos,\n  ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM contratos WHERE modalidad_familia = 'Directa'), 1) AS pct\nFROM contratos\nWHERE modalidad_familia = 'Directa'\nGROUP BY justificacion_modalidad_de\nORDER BY contratos DESC\nLIMIT 8;",
    "06": "-- Trend by signing year (recent years have had less time to be amended).\n-- Their addition rate is a floor, not a final figure.\nWITH n_adic AS (\n  SELECT id_contrato, COUNT(*) AS n FROM adiciones WHERE clase = 'adicion_valor' GROUP BY id_contrato\n)\nSELECT\n  c.anio_firma                                              AS anio,\n  COUNT(*)                                                  AS contratos,\n  ROUND(100.0 * SUM(c.modalidad_familia = 'Directa') / COUNT(*), 1) AS pct_directa,\n  ROUND(100.0 * SUM(a.n IS NOT NULL) / COUNT(*), 1)         AS pct_con_adicion\nFROM contratos c\nLEFT JOIN n_adic a ON a.id_contrato = c.id_contrato\nGROUP BY c.anio_firma\nORDER BY c.anio_firma;"
  };
  var TIMEOUT_MS = 5000;
  var N_CONTRACTS = 102146, N_ADDITIONS = 101570;

  var $ = function (id) { return document.getElementById(id); };
  var loadBtn = $('sqlp-load'), statusEl = $('sqlp-status'), sqlEl = $('sqlp-sql'), runBtn = $('sqlp-run'), outEl = $('sqlp-out');
  if (!loadBtn || !statusEl || !sqlEl || !runBtn || !outEl) return;

  var bytes = null, worker = null, loaded = false, loading = null, lastResult = null, runId = 0, timer = null;
  var state = null; // current status: { name, params }
  var emptyEl = outEl.querySelector('.sqlp-empty');

  var lang = function () { return window.I18N ? window.I18N.lang : 'en'; };
  var t = function (key, fb) { return window.I18N ? window.I18N.t(key, fb) : fb; };
  var nf = function (opts) { return new Intl.NumberFormat(lang() === 'es' ? 'es-CO' : 'en-US', opts || { maximumFractionDigits: 2 }); };

  var MSG = {
    loading: ['q.s.loading', 'Loading the data…'],
    ready: ['q.s.ready', 'Ready: {c} contracts and {a} modifications.'],
    fail: ['q.s.fail', 'Could not load the data. Check your connection and try again.'],
    running: ['q.s.running', 'Running…'],
    done: ['q.s.done', 'Done.'],
    error: ['q.s.error', 'SQL error: {m}'],
    readonly: ['q.s.readonly', 'This copy is read-only: only SELECT queries run here.'],
    timeout: ['q.s.timeout', 'Stopped after 5 seconds. Add a LIMIT or a WHERE.']
  };

  function setStatus(name, params) { state = { name: name, params: params || {} }; renderStatus(); }
  function renderStatus() {
    if (!state) { statusEl.textContent = ''; return; }
    var m = MSG[state.name], p = state.params;
    var text = t(m[0], m[1]).replace(/\{(\w+)\}/g, function (_, k) {
      var v = p[k];
      return typeof v === 'number' ? nf({ maximumFractionDigits: 0 }).format(v) : String(v);
    });
    if (statusEl.textContent !== text) statusEl.textContent = text;
  }

  function startWorker() {
    if (worker) { try { worker.terminate(); } catch (e) {} }
    worker = new Worker('./public/js/sql-worker.js');
    return worker;
  }

  function gunzipIfNeeded(buf) {
    var u = new Uint8Array(buf);
    if (u.length > 2 && u[0] === 0x1f && u[1] === 0x8b) {
      return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
        .then(function (b) { return new Uint8Array(b); });
    }
    return Promise.resolve(u);
  }

  function load() {
    if (loaded) return Promise.resolve();
    if (loading) return loading;
    loadBtn.disabled = true;
    loadBtn.setAttribute('aria-busy', 'true');
    setStatus('loading');
    loading = fetch('./public/data/secop-bolivar.sqlite.gz')
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
      .then(gunzipIfNeeded)
      .then(function (u) {
        bytes = u;
        return new Promise(function (resolve, reject) {
          var w = startWorker();
          w.onmessage = function (e) {
            if (e.data.type === 'opened') resolve();
            else if (e.data.type === 'error') reject(new Error(e.data.message));
          };
          w.onerror = function () { reject(new Error('worker')); };
          w.postMessage({ type: 'open', bytes: bytes.slice() });
        });
      })
      .then(function () {
        loaded = true;
        worker.onmessage = onMessage;
        worker.onerror = null;
        loadBtn.hidden = true;
        loadBtn.removeAttribute('aria-busy');
        setStatus('ready', { c: N_CONTRACTS, a: N_ADDITIONS });
      })
      .catch(function () {
        loading = null;
        if (worker) { try { worker.terminate(); } catch (e) {} worker = null; }
        loadBtn.disabled = false;
        loadBtn.removeAttribute('aria-busy');
        setStatus('fail');
        throw new Error('load failed');
      });
    loading.catch(function () {}); // callers handle the failure themselves
    return loading;
  }

  function clearOut() {
    lastResult = null;
    outEl.textContent = '';
    if (emptyEl) outEl.appendChild(emptyEl);
  }

  function onMessage(e) {
    var m = e.data;
    if (m.type === 'opened' || m.id !== runId) return; // late reply from an older run
    clearTimeout(timer);
    if (m.type === 'result') {
      lastResult = m;
      renderResult();
      setStatus('done');
    } else if (m.type === 'error') {
      clearOut();
      if (/readonly/i.test(m.message)) setStatus('readonly');
      else setStatus('error', { m: m.message });
    }
  }

  function run(sql) {
    var go = loaded ? Promise.resolve() : load();
    return go.then(function () {
      var id = ++runId;
      clearTimeout(timer);
      setStatus('running');
      worker.postMessage({ type: 'run', id: id, sql: sql });
      timer = setTimeout(function () {
        if (id !== runId) return;
        runId++; // ignore anything the old worker might still send
        var w = startWorker();
        w.onmessage = onMessage;
        w.postMessage({ type: 'open', bytes: bytes.slice() });
        clearOut();
        setStatus('timeout');
      }, TIMEOUT_MS);
    }, function () { /* the load failure is already shown in the status line */ });
  }

  function renderResult() {
    var r = lastResult;
    outEl.textContent = '';
    var table = document.createElement('table');
    var cap = document.createElement('caption');
    var fmt = nf({ maximumFractionDigits: 0 });
    if (!r.columns.length) {
      cap.textContent = t('q.cap.none', 'The query ran. It returned no rows.');
      table.appendChild(cap);
      outEl.appendChild(table);
      return;
    }
    cap.textContent = (r.truncated
      ? t('q.cap.trunc', 'First 200 rows shown · {ms} ms')
      : t('q.cap.rows', '{n} rows · {ms} ms')).replace('{n}', fmt.format(r.rows.length)).replace('{ms}', fmt.format(r.ms));
    table.appendChild(cap);
    var thead = document.createElement('thead'), hr = document.createElement('tr');
    var plain = r.columns.map(function (c) { return c === 'id_contrato' || c === 'nit_entidad' || c.indexOf('anio') !== -1; });
    r.columns.forEach(function (c) {
      var th = document.createElement('th');
      th.scope = 'col';
      th.textContent = c;
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    var numFmt = nf();
    var tbody = document.createElement('tbody');
    r.rows.forEach(function (row) {
      var tr = document.createElement('tr');
      row.forEach(function (v, i) {
        var td = document.createElement('td');
        if (v === null) { td.textContent = 'NULL'; td.className = 'null'; }
        else if (typeof v === 'number') {
          td.className = 'num';
          td.textContent = plain[i] ? String(v) : numFmt.format(v);
        } else td.textContent = String(v);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    outEl.appendChild(table);
  }

  loadBtn.addEventListener('click', function () { load().catch(function () {}); });
  runBtn.addEventListener('click', function () { run(sqlEl.value); });
  sqlEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(sqlEl.value); }
  });
  var presetBtns = Array.prototype.slice.call(document.querySelectorAll('.sqlp-preset'));
  presetBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      presetBtns.forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
      sqlEl.value = PRESETS[b.getAttribute('data-q')];
      run(sqlEl.value);
    });
  });

  if (window.I18N) {
    window.I18N.onChange(function () {
      if (lastResult) renderResult();
      renderStatus();
    });
  }
})();
