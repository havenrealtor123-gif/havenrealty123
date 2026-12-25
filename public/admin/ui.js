'use strict';
/*
 * HAVEN Signature, Platform Admin edition: the building blocks of every page.
 * Loaded before admin.js; styles are in admin.css. Nothing here is shared with the agent CRM.
 */
const $ = s => document.querySelector(s);

/* ---------- Formats ---------- */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(v || 0);
/** Same amount, without ".00" where space is short (charts). */
const moneyShort = v => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }).format(v || 0);
const date = v => v ? new Date(v).toLocaleDateString('fr-FR') : '—';
const initials = n => String(n).split(' ').slice(0, 2).map(s => s[0]).join('').toUpperCase();
const future = () => { let d = new Date(); d.setDate(d.getDate() + 30); return d.toISOString().slice(0, 10) };

/* ---------- Icons: 24 px grid, same stroke as the agent CRM ---------- */
const icons = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9"/><circle cx="9" cy="7" r="4"/><path d="M16 3.2a4 4 0 0 1 0 7.6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h2m4 0h2M8 11h2m4 0h2M8 15h2m4 0h2M10 21v-3h4v3"/>',
  card: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M2 9h20M6 15h4"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',
  tag: '<path d="M3 4v7l10 10 8-8L11 3H4z"/><circle cx="7.5" cy="7.5" r="1.4"/>',
  receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6m-6 4h6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
  chart: '<path d="M3 3v18h18M7 16v-4m5 4V8m5 8V5"/>',
  pulse: '<path d="M2 12h4l3-8 5 16 3-8h5"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/><path d="m8 12 3 3 5-6"/>',
  settings: '<path d="M4 7h8m6 0h2M4 17h2m6 0h8"/><circle cx="15" cy="7" r="3"/><circle cx="9" cy="17" r="3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3c-1 1-1 1-1 3m0 3h.01"/>',
  plug: '<path d="M8 3v6m8-6v6M6 9h12v3a6 6 0 0 1-12 0zm6 9v4"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1"/>',
  database: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  moon: '<path d="M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2m0-14-2 2M7 17l-2 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  external: '<path d="M13 3h8v8m0-8-11 11m9 0v7H3V5h7"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  logout: '<path d="M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  alert: '<path d="M12 3 2 20h20zM12 10v4m0 3h.01"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  edit: '<path d="m4 16 12-12 4 4L8 20H4zM14 6l4 4"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5M5 8a8 8 0 0 1 14-2m0 10a8 8 0 0 1-14 2"/>',
  dollar: '<path d="M12 2v20m5-16H9a4 4 0 0 0 0 8h6a4 4 0 0 1 0 8H6" transform="translate(0 -1)"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
};
const I = n => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n] || icons.grid}</svg>`;
/** Haven's double roofline, and the skyline drawn in one stroke of the empty states. */
const MARK = '<svg class="haven-mark" viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="haven-mark-roof" d="M4 19 20 6l16 13" stroke-width="2.6"/><path class="haven-mark-house" d="M9 22v12h22V22L20 13.2z" stroke-width="2"/><path class="haven-mark-door" d="M20 34v-8" stroke-width="2.6"/></svg>';
const ROOFLINE = '<svg class="roofline" viewBox="0 0 220 56" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" d="M2 54h26V34l20-16 20 16v20h14V26l30-22 30 22v28h14V38l18-14 18 14v16h26"/></svg>';
const BRAND = `${MARK}<span class="brand-name">HAVEN<small>Platform Admin</small></span>`;

/* ---------- Buttons and links ---------- */
const btn = (label, action, icon = '', cls = '') => `<button type="button" class="btn ${cls}" data-act="${esc(action)}">${icon ? I(icon) : ''}<span>${esc(label)}</span></button>`;
const ib = (icon, action, label, cls = '') => `<button type="button" class="icon-btn ${cls}" data-act="${esc(action)}" title="${esc(label)}" aria-label="${esc(label)}">${I(icon)}</button>`;
const link = (label, url, cls = '') => `<a class="btn ${cls}" href="${esc(url)}" target="_blank" rel="noopener">${I('external')}<span>${esc(label)}</span></a>`;
/** A quiet link in the head of a card. */
const more = (label, route) => `<a class="a-link" href="#${route}">${esc(label)}${I('arrow')}</a>`;
const themeSwitch = () => `<button type="button" role="switch" aria-checked="${document.body.classList.contains('dark')}" class="theme-switch" data-act="theme" title="Thème" aria-label="Mode sombre">${I('sun')}${I('moon')}</button>`;

/* ---------- Status: red calls for an action, grey is closed or off ---------- */
const TONES = {
  Actif: 'green', Payée: 'green', Résolu: 'green', Connecté: 'green', Disponible: 'green', Activé: 'green', Vérifié: 'green',
  Suspendu: 'red', Impayé: 'red', Urgente: 'red',
  Essai: 'amber', 'En attente': 'amber', Ouvert: 'amber', 'En cours': 'amber', 'DNS à configurer': 'amber', Haute: 'amber',
  Premium: 'gold plain', Team: 'cold plain', Standard: 'gray plain',
};
const badge = s => `<span class="badge ${TONES[s] || 'gray'}">${esc(s)}</span>`;
const av = n => `<span class="avatar" aria-hidden="true">${esc(initials(n))}</span>`;
const person = (name, sub, extra = '') => `<div class="inline">${av(name)}<div class="grow"><strong>${esc(name)}</strong>${sub ? `<div class="small muted">${sub}</div>` : ''}${extra}</div></div>`;

/* ---------- Page structure ---------- */
const empty = s => `<div class="a-empty">${ROOFLINE}<p>${esc(s)}</p></div>`;
const card = (title, body, act = '', cls = '') => `<section class="card pad ${cls}"><div class="card-head"><h2>${esc(title)}</h2>${act}</div>${body}</section>`;
const head = (title, sub, actions = '', extra = '') => `<header class="page-head"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p>${extra}</div>${actions ? `<div class="actions">${actions}</div>` : ''}</header>`;
const note = (html, icon = 'shield') => `<div class="a-note">${I(icon)}<div>${html}</div></div>`;
const detail = items => `<dl class="a-detail">${items.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;
const alertRow = (icon, tone, title, sub, action = '') => `<div class="list-row"><span class="kpi-icon ${tone}">${I(icon)}</span><div class="grow"><strong>${esc(title)}</strong>${sub ? `<div class="small muted">${esc(sub)}</div>` : ''}</div>${action}</div>`;

/* ---------- Fields ---------- */
const field = (label, name, value = '', type = 'text', extra = '') => `<div class="a-field"><label for="a-${name}">${esc(label)}</label><input id="a-${name}" name="${name}" type="${type}" value="${esc(value)}" ${extra}></div>`;
const sel = (label, name, opts, value) => `<div class="a-field"><label for="a-${name}">${esc(label)}</label><select id="a-${name}" name="${name}">${opts.map(o => `<option value="${esc(o)}" ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
const textarea = (label, name, v = '') => `<div class="a-field"><label for="a-${name}">${esc(label)}</label><textarea id="a-${name}" name="${name}">${esc(v)}</textarea></div>`;

/* ---------- Data grid ----------
 * cols: 'Label' or ['Label', 'num']. The first column names the row, "Actions" closes it.
 * paging: { page, size } cuts long lists; without it every row is shown. */
function table(cols, rows, tools = '', paging = null) {
  const heads = cols.map((c, i) => { const [label, cls = ''] = Array.isArray(c) ? c : [c]; return { label, cls: `${cls} ${label === 'Actions' ? 'cell-go' : i ? '' : 'cell-main'}`.trim() } });
  const total = rows.length, pages = paging ? Math.max(1, Math.ceil(total / paging.size)) : 1, page = paging ? Math.min(Math.max(1, paging.page), pages) : 1;
  const start = paging ? (page - 1) * paging.size : 0, shown = paging ? rows.slice(start, start + paging.size) : rows;
  const body = shown.length
    ? shown.map(r => `<tr>${r.map((c, i) => `<td class="${heads[i].cls}" data-label="${esc(heads[i].label)}">${c}</td>`).join('')}</tr>`).join('')
    : `<tr class="none"><td colspan="${cols.length}">${empty('Aucun résultat')}</td></tr>`;
  const foot = paging && total ? `<footer class="table-foot"><span class="muted small">${pages > 1 ? `${start + 1} à ${start + shown.length} sur ${total}` : `${total} ligne${total > 1 ? 's' : ''}`}</span>${pager(page, pages)}</footer>` : '';
  return `<section class="card a-grid">${tools}<div class="admin-table" tabindex="0" role="region" aria-label="Tableau"><table><thead><tr>${heads.map(h => `<th scope="col" class="${h.cls}">${esc(h.label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>${foot}</section>`;
}
function pager(page, pages) {
  if (pages < 2) return '';
  const near = [...new Set([1, page - 1, page, page + 1, pages])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
  return `<nav class="pager" aria-label="Pages">${page > 1 ? ib('left', 'page:' + (page - 1), 'Page précédente') : ''}${near.map((n, i) => `${i && n - near[i - 1] > 1 ? '<i>…</i>' : ''}<button type="button" class="btn ${n === page ? 'primary' : ''}" data-act="page:${n}" aria-label="Page ${n}" ${n === page ? 'aria-current="page"' : ''}>${n}</button>`).join('')}${page < pages ? ib('chevron', 'page:' + (page + 1), 'Page suivante') : ''}</nav>`;
}

/* ---------- Figures and charts ---------- */
/** A key figure; `href` makes it a link to the page that explains it. */
const figure = (label, value, sub, icon, href = '', tone = '') => `<${href ? 'a' : 'div'} class="card kpi" ${href ? `href="${href}"` : ''}><span class="kpi-icon ${tone}">${I(icon)}</span><span class="value">${esc(value)}</span><span class="kpi-label">${esc(label)}</span><span class="tiny muted">${esc(sub)}</span>${href ? `<span class="kpi-go">${I('chevron')}</span>` : ''}</${href ? 'a' : 'div'}>`;
/** Vertical bars from zero, each with its figure; the tallest sets the scale. */
function barChart(vals, labels, format = String, subs = []) {
  const max = Math.max(1, ...vals);
  return `<ul class="bars">${vals.map((v, i) => `<li><strong>${esc(format(v))}</strong><span class="bar-track" aria-hidden="true"><i style="height:${v / max * 100}%"></i></span><span class="bar-label">${esc(labels[i])}${subs[i] ? `<small>${esc(subs[i])}</small>` : ''}</span></li>`).join('')}</ul>`;
}
/** Horizontal bars. `share`: part of the whole; otherwise compared with the largest. */
function progressRows(rows, share = true) {
  const total = rows.reduce((a, [, v]) => a + v, 0) || 1, max = Math.max(1, ...rows.map(x => x[1]));
  return `<ul class="rank-bars">${rows.map(([n, v]) => { const part = share ? v / total : v / max; return `<li><span>${esc(n)}</span><span class="rank-value"><strong>${v}</strong>${share ? ` <span class="small muted">${Math.round(part * 100)} %</span>` : ''}</span><span class="progress" aria-hidden="true"><i style="width:${part * 100}%"></i></span></li>` }).join('')}</ul>`;
}

/* ---------- Messages ---------- */
function toast(msg, bad = false) {
  const e = document.createElement('div'); e.className = 'a-toast' + (bad ? ' refused' : '');
  e.innerHTML = I(bad ? 'alert' : 'check') + `<span>${esc(msg)}</span>`; $('#toast').append(e); setTimeout(() => e.remove(), bad ? 7000 : 4300);
}
