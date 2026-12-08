/* sql.js worker: opens the database and runs read-only SQL. */
importScripts('../vendor/sql.js-1.17.0/sql-wasm.js');
const ready = initSqlJs({ locateFile: (f) => '../vendor/sql.js-1.17.0/' + f });
let db = null;
const CAP = 200;

function cell(v) {
  if (v instanceof Uint8Array) return '[blob ' + v.length + ' bytes]';
  return v;
}

function run(sql) {
  const t0 = performance.now();
  let columns = [], rows = [], truncated = false;
  for (const stmt of db.iterateStatements(sql)) {
    try {
      const names = stmt.getColumnNames();
      const got = [];
      let more = false;
      while (stmt.step()) {
        if (names.length === 0) continue;
        if (got.length >= CAP) { more = true; break; }
        got.push(stmt.get().map(cell));
      }
      if (names.length) { columns = names; rows = got; truncated = more; }
    } finally {
      stmt.free();
    }
  }
  return { columns, rows, truncated, ms: Math.round(performance.now() - t0) };
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    const SQL = await ready;
    if (m.type === 'open') {
      db = new SQL.Database(m.bytes);
      db.exec('PRAGMA query_only=ON');
      self.postMessage({ type: 'opened' });
    } else if (m.type === 'run') {
      const r = run(m.sql);
      self.postMessage({ type: 'result', id: m.id, columns: r.columns, rows: r.rows, truncated: r.truncated, ms: r.ms });
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: m.id, message: String((err && err.message) || err) });
  }
};
