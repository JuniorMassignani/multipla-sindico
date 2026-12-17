// Dados locais (IndexedDB) + fila offline + sincronização com o Supabase.
// Tudo é gravado primeiro no aparelho; a fila envia quando houver internet e login.
(function () {
  const C = window.CONFIG;
  const sb = supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true } });
  const listeners = new Set();
  let dbp, syncing = false, again = false, lastError = '';

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('multipla-sindico', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        for (const t of C.tables) d.createObjectStore(t, { keyPath: 'id' });
        d.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
        d.createObjectStore('files', { keyPath: 'path' }); // {path, blob, uploaded}
        d.createObjectStore('meta', { keyPath: 'k' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function tx(stores, mode, fn) {
    const d = await open();
    const t = d.transaction(stores, mode);
    const out = await fn(...[].concat(stores).map(s => t.objectStore(s)));
    await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
    return out;
  }

  const uuid = () => crypto.randomUUID ? crypto.randomUUID() :
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });

  async function all(table) {
    const rows = await tx(table, 'readonly', s => req(s.getAll()));
    return rows.filter(r => !r.deleted);
  }
  async function get(table, id) { return tx(table, 'readonly', s => req(s.get(id))); }

  // Salva (cria ou altera) uma linha: grava local e coloca na fila.
  async function save(table, row) {
    row = { ...row };
    if (!row.id) row.id = uuid();
    row._local = new Date().toISOString();
    const { _local, ...send } = row;
    await tx([table, 'outbox'], 'readwrite', (s, o) => { s.put(row); o.add({ table, id: row.id, row: send }); });
    emit(); sync();
    return row;
  }
  async function remove(table, id) {
    const row = await get(table, id);
    if (!row) return;
    return save(table, { ...row, deleted: true });
  }

  // Fotos: guarda o arquivo no aparelho e envia depois.
  async function putFile(folder, blob) {
    const path = folder + '/' + uuid() + '.jpg';
    await tx('files', 'readwrite', s => s.put({ path, blob, uploaded: false }));
    sync();
    return path;
  }
  async function fileUrl(path) {
    let f = await tx('files', 'readonly', s => req(s.get(path)));
    if (!f && navigator.onLine) {
      const { data, error } = await sb.storage.from(C.bucket).download(path);
      if (error) return '';
      f = { path, blob: data, uploaded: true };
      await tx('files', 'readwrite', s => s.put(f));
    }
    return f ? URL.createObjectURL(f.blob) : '';
  }

  async function pending() {
    const [o, f] = await tx(['outbox', 'files'], 'readonly', (o, f) => Promise.all([req(o.count()), req(f.getAll())]));
    return o + f.filter(x => !x.uploaded).length;
  }

  async function sync() {
    if (syncing) { again = true; return; }
    if (!navigator.onLine) { emit(); return; }
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return;
    syncing = true; lastError = ''; emit();
    try {
      // 1. fotos pendentes
      const files = (await tx('files', 'readonly', s => req(s.getAll()))).filter(f => !f.uploaded);
      for (const f of files) {
        const { error } = await sb.storage.from(C.bucket).upload(f.path, f.blob, { contentType: 'image/jpeg', upsert: false });
        if (error && !/exists|Duplicate/i.test(error.message)) throw error;
        await tx('files', 'readwrite', s => s.put({ ...f, uploaded: true }));
      }
      // 2. fila de alterações, na ordem
      const ops = await tx('outbox', 'readonly', s => req(s.getAll()));
      for (const op of ops) {
        const { updated_at, updated_by, created_at, ...row } = op.row;
        const { error } = await sb.from(op.table).upsert(row);
        if (error) throw error;
        await tx('outbox', 'readwrite', s => s.delete(op.seq));
      }
      // 3. baixa o que mudou na nuvem
      for (const t of C.tables) {
        const m = await tx('meta', 'readonly', s => req(s.get('since:' + t)));
        let since = m ? m.v : '1970-01-01T00:00:00Z';
        for (;;) {
          const { data, error } = await sb.from(t).select('*').gt('updated_at', since).order('updated_at').limit(500);
          if (error) throw error;
          if (!data.length) break;
          const waiting = new Set((await tx('outbox', 'readonly', s => req(s.getAll()))).map(o => o.id));
          await tx([t, 'meta'], 'readwrite', (s, mm) => {
            for (const r of data) if (!waiting.has(r.id)) s.put(r);
            since = data[data.length - 1].updated_at;
            mm.put({ k: 'since:' + t, v: since });
          });
          if (data.length < 500) break;
        }
      }
      await tx('meta', 'readwrite', s => s.put({ k: 'lastSync', v: new Date().toISOString() }));
    } catch (e) {
      lastError = e.message || String(e);
      console.warn('sync', e);
    } finally {
      syncing = false; emit();
      if (again) { again = false; setTimeout(sync, 300); }
    }
  }

  async function status() {
    const p = await pending();
    const m = await tx('meta', 'readonly', s => req(s.get('lastSync')));
    return { online: navigator.onLine, syncing, pending: p, error: lastError, lastSync: m && m.v };
  }

  function emit() { for (const f of listeners) try { f(); } catch (e) { console.warn(e); } }
  function on(f) { listeners.add(f); }

  async function clearLocal() {
    const d = await open(); d.close(); dbp = null;
    await req(indexedDB.deleteDatabase('multipla-sindico'));
  }

  // baixa tudo de novo (ex.: mudaram os condomínios que a pessoa pode ver); a fila de envio é mantida
  async function resync() {
    const waiting = new Set((await tx('outbox', 'readonly', s => req(s.getAll()))).map(o => o.id));
    const keep = {};
    for (const t of C.tables) keep[t] = (await tx(t, 'readonly', s => req(s.getAll()))).filter(r => waiting.has(r.id));
    await tx([...C.tables, 'meta'], 'readwrite', (...st) => {
      const mm = st.pop();
      C.tables.forEach((t, i) => { st[i].clear(); for (const r of keep[t]) st[i].put(r); mm.delete('since:' + t); });
    });
    return sync();
  }

  window.addEventListener('online', sync);
  window.addEventListener('offline', emit);
  setInterval(sync, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

  window.Store = { sb, uuid, all, get, save, remove, putFile, fileUrl, sync, status, on, pending, clearLocal, resync };
})();
