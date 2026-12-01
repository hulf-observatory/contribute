// Water supply reports (1 Dec 2026): a map (wards shaded by reports, dots for reports whose senders allowed a spot,
// summary cards and the ward table) or a list, newest first, as the tanker orders page. "Don't know" answers are not
// answers: left out of medians and shares. Data: contribute-api /water-supply/reports.json.
const C = window.CONTRIBUTE;
const $ = (id) => document.getElementById(id);
const esc = Contribute.esc;
const fmt = (n) => n.toLocaleString('en-IN');
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (n, d) => d ? Math.round(n / d * 100) + '%' : '–';
const ARR = '<svg class="arr" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';
const DOT = '#111827', WARD_DOT = '#7FA6CE';

// answers, in order: how long it ran (as a rank for the median) and how often it comes
const RUN = ['lt30', '30-60', '1-2', '2-4', 'gt4', 'always'];
const RUN_TXT = { lt30: 'under 30 min', '30-60': '30 min–1 hr', '1-2': '1–2 hrs', '2-4': '2–4 hrs', gt4: 'over 4 hrs', always: 'all the time' };
const OFTEN = ['daily', '2nd_day', '3rd_day', 'weekly'];
const OFTEN_TXT = { daily: 'every day', '2nd_day': 'every 2nd day', '3rd_day': 'every 3rd day', weekly: 'weekly or less' };
const FLOW_TXT = { strong: 'strong flow', slow: 'slow flow', trickle: 'a trickle', varied: 'flow kept changing' };
const FILL_TXT = { full: 'filled the sump', partly: 'sump partly filled', no: "didn't fill the sump", no_tank: 'no sump or tank' };
const SAME_TXT = { yes: 'same time each time', roughly: 'roughly the same time', no: 'time changes' };
const BANDS = [[0, 360, 'Before 6 am'], [360, 540, '6–9 am'], [540, 720, '9 am–12 noon'], [720, 1080, '12–6 pm'], [1080, 1440, 'After 6 pm']];

const [areas, data] = await Promise.all([fetch(C.AREAS_URL).then(r => r.json()).catch(() => ({ wards: [] })),
  fetch(`${C.API}/water-supply/reports.json`, { credentials: 'omit', cache: 'no-cache' }).then(r => r.json()).catch(() => null)]);
if (!data) { $('loadmsg').hidden = false; $('loadmsg').textContent = "The reports couldn't load just now. Please try again later."; }
const wards = areas.wards || [];
const mins = (t) => { const m = /^(\d\d):(\d\d)$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const reports = (data ? data.features : []).map(f => {
  const p = f.properties;
  return { id: p.id, ward: p.ward, point: f.geometry ? f.geometry.coordinates : null, detail: p.place_detail, place: p.place,
    day: p.came_on, start: mins(p.start_time), run: p.duration, often: p.often, flow: p.flow, filled: p.filled, same: p.same_time,
    at: Date.parse(p.observed_at) };
}).sort((a, b) => b.at - a.at);
const now = Date.now();

const clock = (m) => { if (m == null) return null; m = Math.round(m / 15) * 15 % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };
const day = (iso) => new Date(iso + 'T12:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const placeName = (r) => r.detail === 'area' && r.place && r.place !== r.ward ? r.place : r.ward || 'Outside the corporation wards';
// typical values over a group of reports: the median start time, the middle duration, the most common "how often"
const typStart = (l) => clock(median(l.map(r => r.start).filter(x => x != null)));
// the middle answer itself (the lower of the two middle ones), never a band between two answers nobody gave
const typRun = (l) => { const s = l.map(r => RUN.indexOf(r.run)).filter(i => i >= 0).sort((a, b) => a - b); return s.length ? RUN_TXT[RUN[s[(s.length - 1) >> 1]]] : null; };
const typOften = (l) => { const c = {}; for (const r of l) if (OFTEN.includes(r.often)) c[r.often] = (c[r.often] || 0) + 1;
  const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return best ? OFTEN_TXT[best[0]] : null; };

let period = 30;
const PERIODS = [[30, 'Last 30 days'], [90, 'Last 3 months'], [0, 'All']];
const chips = (el, list, curv, set) => { el.innerHTML = list.map(([v, l]) => `<button type="button" class="chip" aria-pressed="${v === curv}" data-v="${v}">${l}</button>`).join('');
  el.onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; set(+b.dataset.v); }; };
const sel = () => reports.filter(r => !period || r.at >= now - period * 86400000);

let rs = [], per = new Map();
function draw() {
  chips($('period'), PERIODS, period, (v) => { period = v; shownN = 30; draw(); });
  rs = sel();
  per = new Map();
  for (const r of rs) { if (!r.ward) continue; if (!per.has(r.ward)) per.set(r.ward, []); per.get(r.ward).push(r); }
  $('counts').innerHTML = [`${fmt(rs.length)} report${rs.length === 1 ? '' : 's'} in ${fmt(per.size)} ward${per.size === 1 ? '' : 's'}`,
    '<a href="../">Tell us about yours</a>', '<a href="../download/">Download</a>'].join(' · ');
  const oft = rs.filter(r => OFTEN.includes(r.often)), st = rs.filter(r => r.start != null);
  $('cards').innerHTML = `
    <div class="card"><p class="eyebrow">How often it comes</p><ul class="rows-s">${OFTEN.map(o => `<li>${OFTEN_TXT[o].replace(/^./, c => c.toUpperCase())} <b>${pct(oft.filter(r => r.often === o).length, oft.length)}</b></li>`).join('')}</ul><span>${fmt(oft.length)} report${oft.length === 1 ? '' : 's'} with an answer</span></div>
    <div class="card"><p class="eyebrow">When it starts</p><ul class="rows-s">${BANDS.map(([a, b, l]) => `<li>${l} <b>${pct(st.filter(r => r.start >= a && r.start < b).length, st.length)}</b></li>`).join('')}</ul><span>${fmt(st.length)} report${st.length === 1 ? '' : 's'} with a time</span></div>
    <div class="card"><p class="eyebrow">How long it runs</p><b>${typRun(rs) || '–'}</b><span>the middle answer of ${fmt(rs.filter(r => RUN.includes(r.run)).length)} reports</span></div>`;
  const rows = [...per].map(([w, l]) => ({ w, n: l.length, s: typStart(l), run: typRun(l), o: typOften(l) })).sort((a, b) => b.n - a.n);
  $('wards').innerHTML = rows.slice(0, 30).map(r => `<tr data-w="${esc(r.w)}"><td>${esc(r.w)}</td><td class="n">${r.n}</td><td class="n">${r.s || '–'}</td><td class="n">${r.run || '–'}</td><td class="n">${r.o || '–'}</td></tr>`).join('')
    || '<tr><td colspan="5" class="empty">No reports in this period yet.</td></tr>';
  drawList(); drawMap();
}
const whenTxt = (r) => `${r.start != null ? clock(r.start) + ', ' : ''}${day(r.day)}`;

// ── the list: newest first; a tap shows the report on the map ──
let mode = 'map', shownN = 30;
function drawList() {
  if (mode !== 'list') return;
  $('rows').innerHTML = rs.slice(0, shownN).map(r => `<li><button type="button" class="row" data-id="${esc(r.id)}"><i class="dot" style="background:${r.point ? DOT : WARD_DOT}"></i><span class="t">
    <b>${esc(placeName(r))}</b>
    <span class="m">${[`came ${whenTxt(r)}`, OFTEN_TXT[r.often], r.point ? null : 'ward only'].filter(Boolean).join(' · ')}</span>
    <span class="f">${[RUN_TXT[r.run] ? (r.run === 'always' ? 'runs all the time' : 'ran ' + RUN_TXT[r.run]) : null, FLOW_TXT[r.flow], FILL_TXT[r.filled]].filter(Boolean).join(' · ') || '&nbsp;'}</span></span>${ARR}</button>
    <button type="button" class="fb" data-id="${esc(r.id)}">Give feedback</button></li>`).join('')
    || '<li class="empty">No reports in this period yet. <a href="../">Be the first to tell us when water comes</a>.</li>';
  $('more').hidden = rs.length <= shownN;
}
$('more').onclick = () => { shownN += 30; drawList(); };
$('rows').addEventListener('click', (e) => {
  const b = e.target.closest('.row'); if (!b) return;
  const r = reports.find(x => x.id === b.dataset.id); if (!r) return;
  setMode('map');
  if (r.point) { map.jumpTo({ center: r.point, zoom: 14 }); reportPopup(r); }
  else { const w = wards.find(x => x.name === r.ward); if (w) { map.fitBounds(w.bounds, { padding: 40, duration: 0 }); wardPopup(w.name, [(w.bounds[0] + w.bounds[2]) / 2, (w.bounds[1] + w.bounds[3]) / 2]); } }
  $('map').scrollIntoView({ block: 'center' });
});
function setMode(m) {
  mode = m;
  $('seg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === m));
  $('v-map').hidden = m !== 'map'; $('v-list').hidden = m !== 'list';
  $('side').hidden = m !== 'map'; $('layout').classList.toggle('list', m === 'list');
  if (m === 'map') map.resize(); else drawList();
  history.replaceState(null, '', location.pathname + location.search + (m === 'list' ? '#list' : ''));
}
$('seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setMode(b.dataset.v); });

// ── map ──
const STEPS = [['#E4EDF6', 1], ['#B7CDE4', 3], ['#7FA6CE', 6], ['#3F76B0', 10], ['#123F70', 15]];
$('legend').innerHTML = 'Reports per ward: ' + STEPS.map(([c, n], i) => `<span><i style="background:${c}"></i>${n}${i === STEPS.length - 1 ? '+' : (STEPS[i + 1][1] - 1 > n ? '–' + (STEPS[i + 1][1] - 1) : '')}</span>`).join('') + ` <span><i class="dot" style="background:${DOT}"></i>a report</span>`;
const ringsToGeo = (poly) => ({ type: 'Polygon', coordinates: poly.map(r => { const c = []; for (let i = 0; i < r.length; i += 2) c.push([r[i], r[i + 1]]); return c; }) });
const map = new maplibregl.Map({ container: 'map', style: 'https://tiles.openfreemap.org/styles/positron', center: [78.44, 17.41], zoom: 10.3, minZoom: 9, maxZoom: 17,
  maxBounds: [77.6, 16.6, 79.5, 18.3], attributionControl: { compact: true }, cooperativeGestures: matchMedia('(max-width: 767px)').matches });
map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
let ready = false;
map.on('load', () => {
  map.addSource('wards', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'wards', type: 'fill', source: 'wards', paint: { 'fill-color': ['step', ['get', 'n'], 'rgba(0,0,0,0)', 1, STEPS[0][0], 3, STEPS[1][0], 6, STEPS[2][0], 10, STEPS[3][0], 15, STEPS[4][0]], 'fill-opacity': .7 } });
  map.addLayer({ id: 'ward-lines', type: 'line', source: 'wards', paint: { 'line-color': '#9CA3AF', 'line-width': .4 } });
  map.addSource('reports', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'reports', type: 'circle', source: 'reports', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2.5, 15, 6], 'circle-color': DOT, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } });
  map.on('click', 'wards', (e) => { if (map.queryRenderedFeatures(e.point, { layers: ['reports'] }).length) return; wardPopup(e.features[0].properties.name, e.lngLat); });
  map.on('click', 'reports', (e) => { const r = reports.find(x => x.id === e.features[0].properties.id); if (r) reportPopup(r); });
  for (const l of ['wards', 'reports']) {
    map.on('mouseenter', l, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', l, () => { map.getCanvas().style.cursor = ''; });
  }
  document.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
  ready = true; drawMap();
});
function drawMap() {
  if (!ready) return;
  map.getSource('wards').setData({ type: 'FeatureCollection', features: wards.map(w => ({ type: 'Feature', properties: { name: w.name, n: (per.get(w.name) || []).length }, geometry: ringsToGeo(w.poly || []) })) });
  map.getSource('reports').setData({ type: 'FeatureCollection', features: rs.filter(r => r.point).map(r => ({ type: 'Feature', properties: { id: r.id }, geometry: { type: 'Point', coordinates: r.point } })) });
}
let pop = null;
function wardPopup(name, at) {
  const l = per.get(name) || [];
  if (pop) pop.remove();
  pop = new maplibregl.Popup({ offset: 6 }).setLngLat(at).setHTML(`<div class="pop"><b>${esc(name)}</b><span class="ctx">${l.length} report${l.length === 1 ? '' : 's'} in this period</span>
    <table><tr><td>Usually starts</td><td>${typStart(l) || '–'}</td></tr><tr><td>Runs</td><td>${typRun(l) || '–'}</td></tr><tr><td>Comes</td><td>${typOften(l) || '–'}</td></tr></table></div>`).addTo(map);
}
function reportPopup(r) {
  if (pop) pop.remove();
  pop = new maplibregl.Popup({ offset: 8 }).setLngLat(r.point).setHTML(`<div class="pop"><b>Came ${esc(whenTxt(r))}</b>
    <span class="ctx">${esc(placeName(r))}</span>
    <table><tr><td>Ran</td><td>${RUN_TXT[r.run] || 'not known'}</td></tr><tr><td>Comes</td><td>${OFTEN_TXT[r.often] || 'not known'}</td></tr>
    <tr><td>Flow</td><td>${({ strong: 'strong', slow: 'slow', trickle: 'a trickle', varied: 'kept changing' })[r.flow] || 'not known'}</td></tr>
    <tr><td>Sump or tank</td><td>${({ full: 'filled', partly: 'partly', no: 'not filled', no_tank: 'none' })[r.filled] || 'not known'}</td></tr>
    <tr><td>Same time</td><td>${({ yes: 'yes', roughly: 'roughly', no: 'no' })[r.same] || 'not known'}</td></tr></table></div>`).addTo(map);
}
$('wards').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-w]'); if (!tr) return; const w = wards.find(x => x.name === tr.dataset.w); if (!w) return;
  map.fitBounds(w.bounds, { padding: 40 }); wardPopup(w.name, [(w.bounds[0] + w.bounds[2]) / 2, (w.bounds[1] + w.bounds[3]) / 2]); $('map').scrollIntoView({ behavior: 'smooth', block: 'center' }); });

// ── feedback on a report (wrong / spam), counted once per phone ──
let kind = null, target = null;
const dlg = $('dlg'), check = Contribute.spamCheck($('ts-fb'));
$('rows').addEventListener('click', (e) => {
  const b = e.target.closest('.fb'); if (!b) return;
  target = b.dataset.id; kind = null; $('fb-note').value = ''; $('fb-msg').hidden = true;
  $('fbopts').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', false));
  $('fb-send').disabled = true; $('fb-send').textContent = 'Send'; dlg.showModal();
});
$('fbopts').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; kind = b.dataset.k; $('fbopts').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('fb-send').disabled = false; });
$('fb-cancel').onclick = () => dlg.close();
$('fb-send').onclick = async () => {
  $('fb-send').disabled = true; $('fb-send').textContent = 'Sending…'; $('fb-msg').hidden = true;
  try {
    const token = await check.token();
    if (token === null) throw Object.assign(new Error('The spam check did not finish. Please try again.'), { server: true });
    const r = await Contribute.post(`/water-supply/reports/${target}/feedback`, { kind, note: $('fb-note').value.trim() || null, device: Contribute.device(), token, website: $('fb-trap').value }, check);
    $('fb-msg').textContent = r.accepted ? 'Thank you. We look at every flag; three spam flags hide a report until we check.' : 'You already sent this from this phone. Thank you.';
    $('fb-msg').hidden = false; $('fb-send').textContent = 'Sent'; setTimeout(() => dlg.close(), 1800);
  } catch (err) {
    $('fb-msg').textContent = err.status === 429 ? 'Too many tries from this connection just now. Please wait a minute.' : err.server ? err.message : "That didn't go through; please try again.";
    $('fb-msg').hidden = false; $('fb-send').disabled = false; $('fb-send').textContent = 'Send';
  } finally { check.reset(); }
};

draw();
if (location.hash === '#list') setMode('list');
