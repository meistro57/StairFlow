// filename: js/storage.js
// Two bins: the shared shop server (when StairFlow runs from the Go server on the LAN)
// or this browser's local storage (single machine / preview). Same API either way.

const LS = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

async function api(path, opts = {}) {
  const r = await fetch(`api/${path}`, { headers: { 'Content-Type': 'application/json' }, ...opts });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

export async function createStorage() {
  let server = false;
  try {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 1200);
    const r = await fetch('api/health', { signal: ctl.signal }); clearTimeout(tm);
    if (r.ok) { const j = await r.json(); server = j && j.ok === true; }
  } catch { server = false; }

  if (server) {
    return {
      mode: 'server', label: 'Shared server',
      async listProjects() { return (await api('projects')) || []; },
      async loadProject(id) { return api(`projects/${encodeURIComponent(id)}`); },
      async saveProject(p, summary) { await api(`projects/${encodeURIComponent(p.id)}`, { method: 'PUT', body: JSON.stringify({ project: p, summary }) }); return true; },
      async deleteProject(id) { await api(`projects/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
      async loadLibrary() { return api('library'); },
      async saveLibrary(lib) { await api('library', { method: 'PUT', body: JSON.stringify(lib) }); return true; },
      prefs: LS,
    };
  }
  return {
    mode: 'local', label: 'This browser',
    async listProjects() { return LS.get('sf.index') || []; },
    async loadProject(id) { return LS.get(`sf.p.${id}`); },
    async saveProject(p, summary) {
      const ok = LS.set(`sf.p.${p.id}`, p);
      const idx = (LS.get('sf.index') || []).filter((x) => x.id !== p.id);
      idx.unshift({ id: p.id, name: p.meta.name, client: p.meta.client, updatedAt: p.updatedAt, ...summary });
      LS.set('sf.index', idx.slice(0, 300));
      return ok;
    },
    async deleteProject(id) { LS.del(`sf.p.${id}`); LS.set('sf.index', (LS.get('sf.index') || []).filter((x) => x.id !== id)); },
    async loadLibrary() { return LS.get('sf.library'); },
    async saveLibrary(lib) { return LS.set('sf.library', lib); },
    prefs: LS,
  };
}
