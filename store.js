// Dados locais (IndexedDB) + fila offline + sincronização com o Supabase.
// Tudo é gravado primeiro no aparelho; a fila envia quando houver internet e login.
(function () {
  const C = window.CONFIG;
  // Com sinal fraco um pedido pode ficar sem resposta para sempre e travar a fila: todo pedido tem prazo,
  // e os que ficaram presos na rede antiga são cancelados quando a internet volta.
  const PRAZO = 30000, PRAZO_FOTO = 60000, PRAZO_LEITURA = 90000;
  const abertos = new Set();
  function rede(url, o = {}) {
    const u = String(url && url.url || url), c = new AbortController();
    const tipo = u.includes('/auth/v1/') ? 'auth' : u.includes('/functions/v1/') ? 'leitura' : 'dados';
    const p = { c, tipo, em: Date.now() };
    abertos.add(p);
    // o prazo cobre também o corpo da resposta; cancelar um pedido já concluído não tem efeito
    setTimeout(() => { abertos.delete(p); c.abort(); }, tipo === 'leitura' ? PRAZO_LEITURA : u.includes('/storage/v1/') ? PRAZO_FOTO : PRAZO);
    if (o.signal) { if (o.signal.aborted) c.abort(); else o.signal.addEventListener('abort', () => c.abort()); }
    return fetch(url, { ...o, signal: c.signal });
  }
  function cancela(quais) { for (const p of [...abertos]) if (p.tipo !== 'auth' && quais(p)) { abertos.delete(p); p.c.abort(); } }

  // o link do e-mail volta com a situação no endereço; o cliente abaixo limpa o endereço assim que é criado
  const volta = new URLSearchParams(location.hash.slice(1));
  const link = volta.get('type') === 'recovery' && volta.get('access_token') ? 'senha' : volta.get('error_code') || volta.get('error') ? 'vencido' : '';
  if (link === 'vencido') history.replaceState(null, '', location.pathname);
  const sb = supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true }, global: { fetch: rede } });
  // login guardado no aparelho (continua lá mesmo vencido, até a internet voltar e ele ser renovado)
  function savedSession() {
    try { const s = JSON.parse(localStorage.getItem('sb-' + new URL(C.url).hostname.split('.')[0] + '-auth-token')); return s && s.user ? s : null; } catch (e) { return null; }
  }
  const listeners = new Set();
  let dbp, syncing = false, again = false, lastError = '', retry = 0;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('multipla-sindico', 6);
      r.onupgradeneeded = () => {
        const d = r.result;
        // quem já usa o app só ganha as tabelas novas; o que está no aparelho continua
        const cria = (t, o) => { if (!d.objectStoreNames.contains(t)) d.createObjectStore(t, o); };
        for (const t of C.tables) cria(t, { keyPath: 'id' });
        cria('outbox', { keyPath: 'seq', autoIncrement: true });
        cria('files', { keyPath: 'path' }); // {path, blob, uploaded}
        cria('meta', { keyPath: 'k' });
      };
      // outra aba abriu uma versão mais nova: solta o banco para ela não ficar esperando
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; res(r.result); };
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
  // PDF de nota vai para outra pasta da nuvem (bucket), com acesso próprio.
  async function putFile(folder, blob, bucket) {
    const path = folder + '/' + uuid() + (bucket ? '.pdf' : '.jpg');
    await tx('files', 'readwrite', s => s.put({ path, blob, bucket, uploaded: false }));
    sync();
    return path;
  }
  async function fileBlob(path, bucket) {
    let f = await tx('files', 'readonly', s => req(s.get(path)));
    if (!f && navigator.onLine) {
      const { data, error } = await sb.storage.from(bucket || C.bucket).download(path);
      if (error) return null;
      f = { path, blob: data, bucket, uploaded: true };
      await tx('files', 'readwrite', s => s.put(f));
    }
    return f ? f.blob : null;
  }
  async function fileUrl(path) { const b = await fileBlob(path); return b ? URL.createObjectURL(b) : ''; }

  async function pending() {
    const [o, f] = await tx(['outbox', 'files'], 'readonly', (o, f) => Promise.all([req(o.count()), req(f.getAll())]));
    return o + f.filter(x => !x.uploaded).length;
  }

  async function sync() {
    if (syncing) { again = true; return; }
    if (!navigator.onLine) { emit(); return; }
    clearTimeout(retry);
    syncing = true; lastError = '';
    let falha = null; // erro de um item só: os outros continuam
    try {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) {
        if (savedSession()) throw new Error('Sem conexão para renovar o login');
        return;
      }
      emit();
      // 1. fotos pendentes
      const files = (await tx('files', 'readonly', s => req(s.getAll()))).filter(f => !f.uploaded);
      for (const f of files) {
        const { error } = await sb.storage.from(f.bucket || C.bucket).upload(f.path, f.blob, { contentType: f.bucket ? 'application/pdf' : 'image/jpeg', upsert: false });
        if (error && !/exists|Duplicate/i.test(error.message)) {
          if (!error.status && !error.statusCode) throw error; // sem rede: tenta tudo de novo depois
          falha = falha || error; continue;
        }
        await tx('files', 'readwrite', s => s.put({ ...f, uploaded: true }));
      }
      // 2. fila de alterações, na ordem
      const ops = await tx('outbox', 'readonly', s => req(s.getAll()));
      const parados = new Set();
      for (const op of ops) {
        if (parados.has(op.id)) continue; // mantém a ordem das alterações da mesma linha
        const { updated_at, updated_by, created_at, ...row } = op.row;
        const { error } = await sb.from(op.table).upsert(row);
        if (error) {
          if (!error.code) throw error;
          falha = falha || error; parados.add(op.id); continue;
        }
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
      if (falha) throw falha;
      await tx('meta', 'readwrite', s => s.put({ k: 'lastSync', v: new Date().toISOString() }));
    } catch (e) {
      lastError = e.message || String(e);
      console.warn('sync', e);
    } finally {
      syncing = false; emit();
      if (again) { again = false; setTimeout(sync, 300); }
      else if (lastError) retry = setTimeout(sync, 15000);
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

  // internet voltou: larga o que ficou preso na rede antiga e envia já
  window.addEventListener('online', () => { cancela(() => true); sync(); });
  window.addEventListener('offline', emit);
  setInterval(sync, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { cancela(p => p.tipo === 'dados' && Date.now() - p.em > 20000); sync(); } });
  sb.auth.onAuthStateChange(ev => { if (ev === 'TOKEN_REFRESHED') setTimeout(sync); });

  window.Store = { sb, link, savedSession, busy: () => syncing, uuid, all, get, save, remove, putFile, fileUrl, fileBlob, sync, status, on, pending, clearLocal, resync };
})();
