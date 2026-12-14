// filename: web/js/ui/forms.js  (FlowCore)
// Tiny form kit: field renderers that emit HTML with data-bind paths, plus one
// delegated binder that writes edits back into the store.

import { ftIn, inch, parseLen, esc, getPath } from '../util.js';

let _p = null; // project being rendered
export const useProject = (p) => { _p = p; };
const val = (path, dflt) => { const v = getPath(_p, path); return v === undefined ? dflt : v; };
export const fmtLen = (v) => (!isFinite(v) ? '' : Math.abs(v) < 24 ? inch(v) : ftIn(v));
const id = (path) => 'f_' + path.replace(/[^a-z0-9]/gi, '_');

export function fLen(path, label, o = {}) {
  const v = val(path, o.dflt);
  return `<div class="q"><label for="${id(path)}">${esc(label)}${o.right ? `<span class="val">${o.right}</span>` : ''}</label>
    <div class="len" data-bind="${path}" data-kind="len" data-min="${o.min ?? -1e9}" data-max="${o.max ?? 1e9}">
      <button type="button" data-step="-${o.step ?? 1}" aria-label="Less">−</button>
      <input class="inp" id="${id(path)}" value="${esc(fmtLen(v))}" inputmode="decimal" autocomplete="off" spellcheck="false">
      <button type="button" data-step="${o.step ?? 1}" aria-label="More">+</button>
    </div>${o.help ? `<div class="help">${o.help}</div>` : ''}</div>`;
}
export function fNum(path, label, o = {}) {
  const v = val(path, o.dflt);
  return `<div class="q"><label for="${id(path)}">${esc(label)}${o.suffix ? `<span class="val">${esc(o.suffix)}</span>` : ''}</label>
    <input class="inp num" id="${id(path)}" data-bind="${path}" data-kind="${o.int ? 'int' : 'num'}" type="number" inputmode="decimal" value="${v ?? ''}" ${o.min != null ? `min="${o.min}"` : ''} ${o.max != null ? `max="${o.max}"` : ''} step="${o.step ?? 'any'}">
    ${o.help ? `<div class="help">${o.help}</div>` : ''}</div>`;
}
export function fText(path, label, o = {}) {
  return `<div class="q"><label for="${id(path)}">${esc(label)}</label><input class="inp" id="${id(path)}" data-bind="${path}" data-kind="text" value="${esc(val(path, ''))}" placeholder="${esc(o.placeholder || '')}" autocomplete="off"></div>`;
}
export function fArea(path, label, o = {}) {
  return `<div class="q"><label for="${id(path)}">${esc(label)}</label><textarea class="inp" id="${id(path)}" data-bind="${path}" data-kind="text" rows="${o.rows || 4}" placeholder="${esc(o.placeholder || '')}">${esc(val(path, ''))}</textarea>${o.help ? `<div class="help">${o.help}</div>` : ''}</div>`;
}
export function fSelect(path, label, options, o = {}) {
  const v = val(path, o.dflt);
  return `<div class="q"><label for="${id(path)}">${esc(label)}${o.right ? `<span class="val">${o.right}</span>` : ''}</label><select class="inp" id="${id(path)}" data-bind="${path}" data-kind="select" ${o.num ? 'data-numeric="1"' : ''}>${options.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>${o.help ? `<div class="help">${o.help}</div>` : ''}</div>`;
}
export function fSeg(path, label, options, o = {}) {
  const v = val(path, o.dflt);
  return `<div class="q">${label ? `<div class="ql">${esc(label)}</div>` : ''}<div class="seg" role="group" aria-label="${esc(label || '')}" data-bind="${path}" data-kind="seg" ${o.num ? 'data-num="1"' : ''}>${options.map(([k, l]) => `<button type="button" data-v="${esc(k)}" aria-pressed="${String(k) === String(v)}">${esc(l)}</button>`).join('')}</div>${o.help ? `<div class="help">${o.help}</div>` : ''}</div>`;
}
export function fToggle(path, label, o = {}) {
  const v = !!val(path, o.dflt);
  return `<div class="toggle" role="switch" tabindex="0" aria-checked="${v}" data-bind="${path}" data-kind="toggle"><span>${esc(label)}${o.help ? `<small>${o.help}</small>` : ''}</span><i class="sw"></i></div>`;
}
export function fRange(path, label, o = {}) {
  const v = val(path, o.dflt);
  const shown = o.fmt ? o.fmt(v) : v;
  return `<div class="q"><div class="ql">${esc(label)}</div><div class="range"><input type="range" data-bind="${path}" data-kind="range" min="${o.min}" max="${o.max}" step="${o.step ?? 1}" value="${v}" aria-label="${esc(label)}" data-fmt="${o.fmtKey || ''}"><span class="num" data-out="${path}">${esc(String(shown))}</span></div>${o.help ? `<div class="help">${o.help}</div>` : ''}</div>`;
}
export function cards(path, items, o = {}) {
  const v = val(path);
  return `<div class="${o.cls || 'cards'}" data-bind="${path}" data-kind="seg" role="group">${items.map((it) => `<button type="button" class="card" data-v="${esc(it.v)}" aria-pressed="${String(it.v) === String(v)}">${it.thumb ? `<div class="thumb">${it.thumb}</div>` : ''}${it.price ? `<em class="price">${esc(it.price)}</em>` : ''}<b>${esc(it.title)}</b>${it.blurb ? `<span>${esc(it.blurb)}</span>` : ''}</button>`).join('')}</div>`;
}

const FMT = { inch: (v) => inch(+v), pct: (v) => `${v}%`, ftin: (v) => ftIn(+v) };

/** One delegated binder for a container. onCommit(path, value, kind) after any committed change. */
export function bindForm(root, store, { onCommit, onAction } = {}) {
  const commit = (path, value, kind, coalesce = false) => { store.set(path, value, { coalesce }); onCommit?.(path, value, kind); };
  root.addEventListener('input', (e) => {
    const el = e.target.closest('[data-bind]'); if (!el || !root.contains(el)) return;
    const k = el.dataset.kind, path = el.dataset.bind;
    if (k === 'range') {
      const v = +el.value; store.set(path, v, { coalesce: true });
      const out = root.querySelector(`[data-out="${CSS.escape(path)}"]`); if (out) out.textContent = FMT[el.dataset.fmt]?.(v) ?? v;
    } else if (k === 'text') store.set(path, el.value, { coalesce: true });
  });
  root.addEventListener('change', (e) => {
    const el = e.target.closest('[data-bind]'); if (!el || !root.contains(el)) return;
    const k = el.dataset.kind, path = el.dataset.bind;
    if (k === 'len') {
      const inp = el.querySelector('input'); const v = parseLen(inp.value);
      if (!isFinite(v)) { inp.classList.add('bad'); return; }
      const c = Math.min(+el.dataset.max, Math.max(+el.dataset.min, v));
      inp.classList.remove('bad'); inp.value = fmtLen(c); commit(path, c, k);
    } else if (k === 'lenc') {
      const v = parseLen(el.value);
      if (!isFinite(v)) { el.classList.add('bad'); return; }
      el.classList.remove('bad'); el.value = fmtLen(v); commit(path, v, k);
    } else if (k === 'num' || k === 'int') {
      let v = parseFloat(el.value); if (!isFinite(v)) return; if (k === 'int') v = Math.round(v);
      if (el.min !== '') v = Math.max(+el.min, v); if (el.max !== '') v = Math.min(+el.max, v);
      commit(path, v, k);
    } else if (k === 'select') {
      const opt = el.value; commit(path, /^-?\d+(\.\d+)?$/.test(opt) && el.dataset.numeric ? +opt : opt, k);
    } else if (k === 'range') onCommit?.(path, +el.value, k);
    else if (k === 'text') onCommit?.(path, el.value, k, true);
  });
  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]');
    if (act && root.contains(act)) { onAction?.(act.dataset.act, act.dataset.arg, act, e); return; }
    const step = e.target.closest('[data-step]');
    if (step) {
      const box = step.closest('[data-bind]'); const inp = box.querySelector('input');
      const cur = parseLen(inp.value); const v = Math.min(+box.dataset.max, Math.max(+box.dataset.min, (isFinite(cur) ? cur : 0) + parseFloat(step.dataset.step)));
      inp.value = fmtLen(v); commit(box.dataset.bind, v, 'len', true); return;
    }
    const opt = e.target.closest('[data-v]');
    if (opt) {
      const box = opt.closest('[data-bind]'); if (!box || !root.contains(box)) return;
      const v = box.dataset.num ? +opt.dataset.v : opt.dataset.v;
      box.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-pressed', String(b === opt)));
      commit(box.dataset.bind, v, 'seg'); return;
    }
    const tg = e.target.closest('[data-kind="toggle"]');
    if (tg && root.contains(tg)) { const v = tg.getAttribute('aria-checked') !== 'true'; tg.setAttribute('aria-checked', String(v)); commit(tg.dataset.bind, v, 'toggle'); }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('.len input, input.num, [data-kind="lenc"]')) { e.target.blur(); }
    if ((e.key === ' ' || e.key === 'Enter') && e.target.matches('[data-kind="toggle"]')) { e.preventDefault(); e.target.click(); }
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && e.target.matches('.len input')) {
      e.preventDefault(); const box = e.target.closest('[data-bind]'); const btn = box.querySelectorAll('[data-step]')[e.key === 'ArrowUp' ? 1 : 0]; btn.click();
    }
  });
}

/** Compact feet-inch input for tables (no stepper buttons). */
export function lenc(path, value, o = {}) {
  return `<input class="inp num" data-bind="${path}" data-kind="lenc" value="${esc(fmtLen(value))}" inputmode="decimal" autocomplete="off" aria-label="${esc(o.label || 'Length')}" ${o.placeholder ? `placeholder="${esc(o.placeholder)}"` : ''}>`;
}
