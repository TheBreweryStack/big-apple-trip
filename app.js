/* Big Apple Trip: a no-build, no-key trip planner for New York.
   Map: Leaflet + OpenStreetMap tiles. Search: Nominatim. Routes: OSRM (routing.openstreetmap.de).
   Nearby: Overpass API. Events: Ticketmaster Discovery API (free key, optional).
   All trip data lives in localStorage on this device. */
(() => {
'use strict';

/* ---------- config ---------- */
const NYC = { lat: 40.7549, lon: -73.984 };
const NYC_VIEWBOX = '-74.26,40.92,-73.68,40.49';
const API = {
  search: 'https://nominatim.openstreetmap.org/search',
  route: p => `https://routing.openstreetmap.de/routed-${p}/route/v1/driving/`,
  overpass: 'https://overpass-api.de/api/interpreter',
  tm: 'https://app.ticketmaster.com/discovery/v2/events.json'
};
const KEY = 'bigapple.v1';
const ALERT_COOLDOWN = 3 * 3600e3;

/* ---------- state ---------- */
const blank = () => ({
  trip: { name: 'My New York trip', start: '', end: '' },
  hotel: null,
  places: [],
  friends: [],
  settings: { alerts: true, radius: 300, tmKey: '', myName: '' },
  alerted: {}
});
let S = load();
let me = null;            // {lat, lon, acc, t}
let watchId = null;
let selectedId = null;
let selectedMode = 'walk';
const routeCache = new Map();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return Object.assign(blank(), JSON.parse(raw));
  } catch (e) { /* private mode */ }
  return blank();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Could not save on this device'); }
}

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10);
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(String(c)));
  return n;
}
function haversine(a, b) {
  const R = 6371e3, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
function fmtDist(m) {
  const mi = m / 1609.34;
  if (mi < 0.1) return `${Math.round(m * 3.281)} ft`;
  return `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`;
}
function fmtDur(s) {
  const m = Math.max(1, Math.round(s / 60));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim();
}
function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}
function dayLabel(iso) {
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}
function tripDays() {
  const { start, end } = S.trip;
  if (!start) return [];
  const out = [];
  const d = new Date(start + 'T12:00:00'), e = new Date((end || start) + 'T12:00:00');
  for (let i = 0; d <= e && i < 60; i++) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 1); }
  return out;
}
function origin() {
  if (me) return { lat: me.lat, lon: me.lon, label: 'your location' };
  if (S.hotel) return { lat: S.hotel.lat, lon: S.hotel.lon, label: S.hotel.name || 'your hotel' };
  return null;
}
let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 3200);
}
async function getJSON(url, opts) {
  const r = await fetch(url, opts);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/* ---------- map ---------- */
const map = L.map('map', { zoomControl: false }).setView([NYC.lat, NYC.lon], 13);
L.control.zoom({ position: 'bottomright' }).addTo(map);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, subdomains: 'abc',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);
const layers = { places: L.layerGroup().addTo(map), near: L.layerGroup().addTo(map), route: L.layerGroup().addTo(map), friends: L.layerGroup().addTo(map) };
let meMarker = null, meCircle = null;
const icon = (cls, txt) => L.divIcon({ className: '', html: `<div class="pin ${cls}"><b>${txt}</b></div>`, iconSize: [30, 30], iconAnchor: cls.includes('hotel') || cls.includes('friend') ? [15, 15] : [15, 30] });
const escTxt = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function drawPlaces() {
  layers.places.clearLayers();
  if (S.hotel) {
    L.marker([S.hotel.lat, S.hotel.lon], { icon: icon('hotel', 'H'), zIndexOffset: 500 })
      .bindTooltip(escTxt(S.hotel.name || 'Hotel')).addTo(layers.places);
  }
  const days = tripDays();
  S.places.forEach(p => {
    const n = p.day ? (S.places.filter(q => q.day === p.day).indexOf(p) + 1) : '★';
    const cls = p.done ? 'done' : p.day ? '' : 'wish';
    L.marker([p.lat, p.lon], { icon: icon(cls, p.done ? '✓' : n) })
      .bindTooltip(escTxt(p.name) + (p.day && days.length ? ' · ' + escTxt(dayLabel(p.day)) : ''))
      .on('click', () => openDetail(p.id)).addTo(layers.places);
  });
}
function drawFriends() {
  layers.friends.clearLayers();
  S.friends.forEach(f => {
    L.marker([f.lat, f.lon], { icon: icon('friend', escTxt((f.name || '?')[0].toUpperCase())) })
      .bindTooltip(`${escTxt(f.name || 'Friend')} · ${escTxt(ago(f.t))}`).addTo(layers.friends);
  });
}
function fitAll() {
  const pts = S.places.map(p => [p.lat, p.lon]);
  if (S.hotel) pts.push([S.hotel.lat, S.hotel.lon]);
  if (me) pts.push([me.lat, me.lon]);
  if (pts.length > 1) map.fitBounds(pts, { padding: [40, 40], maxZoom: 15 });
  else if (pts.length) map.setView(pts[0], 15);
}

/* ---------- location ---------- */
function startLocation() {
  if (!('geolocation' in navigator)) { toast('This browser cannot share location'); return; }
  $('#locBtn').textContent = 'Finding you…';
  watchId = navigator.geolocation.watchPosition(onPos, err => {
    // Only a refusal ends tracking; timeouts and weak GPS in the city just mean "try again on the next fix".
    if (err.code === 1) { toast('Location is blocked. Allow it in your browser settings.'); stopLocation(); }
    else if (!me) toast('Still looking for GPS…');
  }, { enableHighAccuracy: true, maximumAge: 15000 });
}
function stopLocation() {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = null; me = null;
  if (meMarker) { meMarker.remove(); meCircle.remove(); meMarker = meCircle = null; }
  $('#locBtn').textContent = 'Show my location';
  $('#locBtn').setAttribute('aria-pressed', 'false');
  renderAll();
}
let firstFix = true;
function onPos(pos) {
  const prev = me;
  me = { lat: pos.coords.latitude, lon: pos.coords.longitude, acc: pos.coords.accuracy, t: Date.now() };
  $('#locBtn').textContent = 'Location on';
  $('#locBtn').setAttribute('aria-pressed', 'true');
  const ll = [me.lat, me.lon];
  if (!meMarker) {
    meMarker = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), zIndexOffset: 1000 }).bindTooltip('You').addTo(map);
    meCircle = L.circle(ll, { radius: me.acc, color: '#1e7bff', weight: 1, fillOpacity: .08 }).addTo(map);
  } else { meMarker.setLatLng(ll); meCircle.setLatLng(ll).setRadius(me.acc); }
  if (firstFix) { map.setView(ll, 15); firstFix = false; }
  checkProximity();
  // Refresh distances only when moved meaningfully, to spare the routing server.
  if (!prev || haversine(prev, me) > 40) { routeCache.clear(); renderLists(); if (selectedId) openDetail(selectedId, true); }
}

/* ---------- proximity alerts ---------- */
function checkProximity() {
  if (!me || !S.settings.alerts) return;
  const now = Date.now();
  const hits = S.places
    .filter(p => !p.done)
    .map(p => ({ p, d: haversine(me, p) }))
    .filter(x => x.d <= S.settings.radius && (!S.alerted[x.p.id] || now - S.alerted[x.p.id] > ALERT_COOLDOWN))
    .sort((a, b) => a.d - b.d);
  if (!hits.length) return;
  const { p, d } = hits[0];
  S.alerted[p.id] = now; save();
  const kind = p.day ? `on your plan for ${dayLabel(p.day)}` : 'on your wishlist';
  showBanner(p, `${p.name} is ${fmtDist(d)} away`, `It is ${kind}.`);
  if ('vibrate' in navigator) navigator.vibrate([120, 60, 120]);
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification(`${p.name} is nearby`, { body: `${fmtDist(d)} away, ${kind}.`, tag: p.id }); } catch (e) { /* some mobile browsers need a service worker */ }
  }
}
function showBanner(p, title, body) {
  const b = $('#alertBanner');
  b.replaceChildren(
    el('div', { class: 'bt' }, el('b', { text: title }), body),
    el('button', { class: 'go', type: 'button', onclick: () => { b.hidden = true; openDetail(p.id); } }, 'Go'),
    el('button', { type: 'button', onclick: () => (b.hidden = true) }, 'Later')
  );
  b.hidden = false;
}

/* ---------- routing ---------- */
async function route(profile, from, to) {
  const k = `${profile}|${from.lat.toFixed(4)},${from.lon.toFixed(4)}|${to.lat.toFixed(5)},${to.lon.toFixed(5)}`;
  if (routeCache.has(k)) return routeCache.get(k);
  const p = (async () => {
    try {
      const j = await getJSON(`${API.route(profile)}${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`);
      const r = j.routes && j.routes[0];
      if (!r) throw new Error('no route');
      return { dur: r.duration, dist: r.distance, geo: r.geometry, est: false };
    } catch (e) {
      // Fallback: straight-line distance with a Manhattan grid factor and typical city speeds.
      const dist = haversine(from, to) * 1.3;
      const speed = profile === 'foot' ? 1.3 : 5.5; // m/s: ~3 mph walking, ~12 mph midtown traffic
      return { dur: dist / speed, dist, geo: null, est: true };
    }
  })();
  routeCache.set(k, p);
  return p;
}
function uberEstimate(drive) {
  // Rough UberX guess for NYC: base + per mile + per minute + fees. Real prices surge.
  const wait = 5 * 60;
  const mi = drive.dist / 1609.34, min = drive.dur / 60;
  const fare = Math.max(12, 3 + 1.75 * mi + 0.75 * min + 3.25);
  return { dur: drive.dur + wait, lo: Math.round(fare * 0.85), hi: Math.round(fare * 1.35), est: drive.est };
}
function uberLink(p) {
  const q = new URLSearchParams({ action: 'setPickup', pickup: 'my_location', 'dropoff[latitude]': p.lat, 'dropoff[longitude]': p.lon, 'dropoff[nickname]': p.name });
  return `https://m.uber.com/ul/?${q}`;
}
const gmapsLink = (p, mode) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}&travelmode=${mode}`;

/* ---------- search ---------- */
async function searchPlaces(q) {
  const u = new URLSearchParams({ q, format: 'jsonv2', limit: '6', addressdetails: '1', viewbox: NYC_VIEWBOX, bounded: '0', countrycodes: 'us' });
  const j = await getJSON(`${API.search}?${u}`, { headers: { 'Accept-Language': 'en' } });
  return j.map(r => ({
    name: r.name || r.display_name.split(',')[0],
    address: shortAddr(r),
    lat: +r.lat, lon: +r.lon,
    cat: r.type || r.category || ''
  }));
}
function shortAddr(r) {
  const a = r.address || {};
  const parts = [[a.house_number, a.road].filter(Boolean).join(' '), a.neighbourhood || a.suburb, a.city || a.borough || a.town].filter(Boolean);
  return parts.length ? parts.join(', ') : r.display_name.split(',').slice(1, 4).join(',').trim();
}
function wireSearch(formSel, inputSel, outSel, defaultDay) {
  $(formSel).addEventListener('submit', async e => {
    e.preventDefault();
    const q = $(inputSel).value.trim();
    const out = $(outSel);
    if (!q) { out.replaceChildren(); return; }
    out.replaceChildren(el('div', { class: 'spin' }, 'Searching…'));
    try {
      const res = await searchPlaces(q);
      if (!res.length) { out.replaceChildren(el('p', { class: 'hint' }, 'No matches. Try adding the street or neighborhood.')); return; }
      out.replaceChildren(el('div', { class: 'results' }, res.map(r => resultCard(r, defaultDay, () => { out.replaceChildren(); $(inputSel).value = ''; }))));
    } catch (err) {
      out.replaceChildren(el('p', { class: 'err' }, 'Search is not reachable right now. Check your connection and try again.'));
    }
  });
}
function resultCard(r, defaultDay, done) {
  const days = tripDays();
  const sel = el('select', { 'aria-label': 'Add to day' },
    el('option', { value: '' }, 'Wishlist (any day)'),
    days.map(d => el('option', { value: d }, dayLabel(d))));
  if (defaultDay !== null && days.length) sel.value = defaultDay || days[0];
  const o = origin();
  return el('div', { class: 'res' },
    el('div', { class: 't' }, r.name),
    el('div', { class: 's' }, [r.address, o ? `${fmtDist(haversine(o, r))} from ${o.label}` : ''].filter(Boolean).join(' · ')),
    el('div', { class: 'acts' }, days.length ? sel : null,
      el('button', { type: 'button', class: 'primary', onclick: () => { addPlace(r, days.length ? sel.value || null : null); done(); } }, 'Add'),
      el('button', { type: 'button', onclick: () => map.setView([r.lat, r.lon], 16) }, 'Show on map')));
}
function addPlace(r, day, quiet) {
  if (S.places.some(p => Math.abs(p.lat - r.lat) < 1e-5 && Math.abs(p.lon - r.lon) < 1e-5)) { if (!quiet) toast('Already on your list'); return; }
  const p = { id: uid(), name: r.name, address: r.address || '', lat: r.lat, lon: r.lon, cat: r.cat || '', notes: '', day: day || null, done: false, added: Date.now() };
  S.places.push(p); save(); renderAll();
  if (!quiet) toast(day ? `Added to ${dayLabel(day)}` : 'Added to your wishlist');
  return p;
}

/* ---------- lists ---------- */
function itemRow(p, idx) {
  const o = origin();
  const d = o ? fmtDist(haversine(o, p)) : '';
  const badge = p.done ? el('span', { class: 'badge done' }, '✓') : el('span', { class: 'badge' + (p.day ? '' : ' wish') }, p.day ? String(idx + 1) : '★');
  return el('button', { type: 'button', class: 'item' + (p.done ? ' isdone' : ''), onclick: () => openDetail(p.id) },
    badge,
    el('div', {}, el('div', { class: 't' }, p.name), el('div', { class: 's' }, p.notes || p.address || p.cat)),
    el('div', { class: 'd' }, d));
}
function renderPlan() {
  const out = $('#planList');
  const days = tripDays();
  const kids = [];
  if (S.hotel) {
    kids.push(el('button', { type: 'button', class: 'item', onclick: () => { map.setView([S.hotel.lat, S.hotel.lon], 16); } },
      el('span', { class: 'badge hotel' }, 'H'),
      el('div', {}, el('div', { class: 't' }, S.hotel.name || 'Hotel'), el('div', { class: 's' }, S.hotel.address || '')),
      el('div', { class: 'd' }, me ? fmtDist(haversine(me, S.hotel)) : '')));
  }
  if (!S.hotel && !S.places.length) {
    kids.push(el('div', { class: 'empty' },
      el('h3', {}, 'Start your trip'),
      el('p', { class: 'hint' }, 'Add your dates and hotel in the Trip tab, then search for places above. Or load a sample New York trip to look around.'),
      el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: 'primary', onclick: () => switchTab('trip') }, 'Add hotel and dates'),
        el('button', { type: 'button', onclick: loadSample }, 'Load sample trip'))));
  } else if (!days.length) {
    kids.push(el('div', { class: 'empty' }, el('p', { class: 'hint' }, 'Add your arrival and leaving dates in the Trip tab to plan by day. Until then, places go to your wishlist.')));
  }
  days.forEach(day => {
    const items = S.places.filter(p => p.day === day);
    kids.push(el('div', { class: 'day' },
      el('div', { class: 'dayhead' }, el('h3', {}, dayLabel(day)), el('span', {}, items.length ? `${items.length} ${items.length === 1 ? 'stop' : 'stops'}` : '')),
      items.length ? items.map(itemRow) : el('div', { class: 'dropzone' }, 'Nothing planned. Search above or move a wishlist place here.')));
  });
  const orphans = S.places.filter(p => p.day && !days.includes(p.day));
  if (orphans.length) kids.push(el('div', { class: 'day' }, el('div', { class: 'dayhead' }, el('h3', {}, 'Outside your dates')), orphans.map(itemRow)));
  out.replaceChildren(...kids);
}
function renderWish() {
  const items = S.places.filter(p => !p.day);
  const o = origin();
  if (o) items.sort((a, b) => (a.done - b.done) || haversine(o, a) - haversine(o, b));
  $('#wishList').replaceChildren(...(items.length
    ? [el('p', { class: 'hint' }, o ? `Closest to ${o.label} first.` : 'Turn on your location to sort by distance.'), ...items.map(itemRow)]
    : [el('div', { class: 'empty' }, el('h3', {}, 'Your wishlist is empty'), el('p', { class: 'hint' }, 'Add the places you would like to see if you happen to be nearby. Search above, or add them from the Nearby tab.'))]));
}
function renderLists() { renderPlan(); renderWish(); renderFriends(); }
function renderHeader() {
  $('#tripName').textContent = S.trip.name || 'My New York trip';
  const days = tripDays();
  const bits = [];
  if (days.length) bits.push(`${new Date(days[0] + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} to ${new Date(days[days.length - 1] + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`);
  if (S.hotel) bits.push(S.hotel.name);
  const wish = S.places.filter(p => !p.day && !p.done).length;
  if (wish) bits.push(`${wish} on wishlist`);
  $('#tripSub').textContent = bits.join(' · ') || 'Add your hotel to get started';
}
function renderAll() { renderHeader(); renderLists(); drawPlaces(); drawFriends(); }

/* ---------- detail ---------- */
async function openDetail(id, refresh) {
  const p = S.places.find(x => x.id === id);
  if (!p) return closeDetail();
  selectedId = id;
  const box = $('#detail');
  document.querySelectorAll('.view[data-view]').forEach(v => (v.hidden = true));
  box.hidden = false;
  if (!refresh) { $('.views').scrollTop = 0; map.setView([p.lat, p.lon], Math.max(map.getZoom(), 15)); }
  const days = tripDays();
  const o = origin();
  const modes = el('div', { class: 'modes' });
  const daySel = el('select', { 'aria-label': 'Day', onchange: e => { p.day = e.target.value || null; save(); renderAll(); openDetail(id, true); } },
    el('option', { value: '' }, 'Wishlist (any day)'),
    days.map(d => el('option', { value: d }, dayLabel(d))));
  daySel.value = p.day || '';
  const notes = el('textarea', { class: 'notes', placeholder: 'Notes: tickets, opening hours, who recommended it', 'aria-label': 'Notes' });
  notes.value = p.notes || '';
  notes.addEventListener('change', () => { p.notes = notes.value; save(); renderLists(); });
  const sameDay = p.day ? S.places.filter(q => q.day === p.day) : [];
  const move = dir => { const all = S.places; const i = all.indexOf(p); const sib = sameDay[sameDay.indexOf(p) + dir]; if (!sib) return; const j = all.indexOf(sib); [all[i], all[j]] = [all[j], all[i]]; save(); renderAll(); openDetail(id, true); };
  box.replaceChildren(el('div', { class: 'detail' },
    el('button', { type: 'button', class: 'back', onclick: closeDetail }, '‹ Back'),
    el('div', {}, el('h2', {}, p.name), el('p', { class: 'addr' }, [p.address, p.cat].filter(Boolean).join(' · '))),
    o ? el('div', { class: 'from' }, `Travel times from ${o.label}`) : el('div', { class: 'empty' }, el('p', { class: 'hint' }, 'Turn on your location or add your hotel to see travel times.')),
    o ? modes : null,
    el('div', { class: 'acts2' },
      el('a', { href: gmapsLink(p, 'transit'), target: '_blank', rel: 'noopener' }, 'Subway directions'),
      el('a', { href: uberLink(p), target: '_blank', rel: 'noopener' }, 'Open in Uber'),
      el('a', { href: gmapsLink(p, 'walking'), target: '_blank', rel: 'noopener' }, 'Walk in Maps')),
    el('div', { class: 'card form' },
      el('label', {}, 'Plan for', daySel),
      sameDay.length > 1 ? el('div', { class: 'row' },
        el('button', { type: 'button', onclick: () => move(-1), disabled: sameDay[0] === p }, 'Move earlier'),
        el('button', { type: 'button', onclick: () => move(1), disabled: sameDay[sameDay.length - 1] === p }, 'Move later')) : null,
      el('label', {}, 'Notes', notes),
      el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: p.done ? '' : 'primary', onclick: () => { p.done = !p.done; save(); renderAll(); openDetail(id, true); } }, p.done ? 'Mark not visited' : 'Mark visited'),
        el('button', { type: 'button', class: 'danger', onclick: e => confirmDelete(e.currentTarget, p) }, 'Remove')))));
  if (!o) return;
  modes.replaceChildren(el('div', { class: 'spin' }, 'Working out travel times…'));
  const [walk, drive] = await Promise.all([route('foot', o, p), route('car', o, p)]);
  if (selectedId !== id) return;
  const uber = uberEstimate(drive);
  const card = (key, k, v, x) => el('div', { class: 'mode' + (selectedMode === key ? ' sel' : ''), role: 'button', tabindex: '0', onclick: () => { selectedMode = key; openDetail(id, true); } },
    el('span', { class: 'k' }, k), el('span', { class: 'v' }, v), el('span', { class: 'x' }, x));
  modes.replaceChildren(
    card('walk', 'Walk', fmtDur(walk.dur), fmtDist(walk.dist) + (walk.est ? ' · estimate' : '')),
    card('drive', 'Drive', fmtDur(drive.dur), fmtDist(drive.dist) + (drive.est ? ' · estimate' : '') + ' · no traffic'),
    card('uber', 'Uber', fmtDur(uber.dur), `About $${uber.lo} to $${uber.hi} · incl. 5 min pickup`),
    card('straight', 'As the crow flies', fmtDist(haversine(o, p)), 'Straight line'));
  layers.route.clearLayers();
  const geo = selectedMode === 'walk' ? walk.geo : (selectedMode === 'drive' || selectedMode === 'uber') ? drive.geo : null;
  if (geo) L.geoJSON(geo, { style: { color: selectedMode === 'walk' ? '#1e7bff' : '#ff5a36', weight: 5, opacity: .85, dashArray: selectedMode === 'walk' ? '2 8' : null, lineCap: 'round' } }).addTo(layers.route);
  else L.polyline([[o.lat, o.lon], [p.lat, p.lon]], { color: '#646b7d', weight: 2, dashArray: '4 6' }).addTo(layers.route);
  if (!refresh) map.fitBounds([[o.lat, o.lon], [p.lat, p.lon]], { padding: [50, 50], maxZoom: 16 });
}
function confirmDelete(btn, p) {
  if (btn.dataset.armed) { S.places = S.places.filter(x => x !== p); delete S.alerted[p.id]; save(); closeDetail(); renderAll(); toast('Removed'); return; }
  btn.dataset.armed = '1'; btn.textContent = 'Tap again to remove';
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = 'Remove'; } }, 3000);
}
function closeDetail() {
  selectedId = null; layers.route.clearLayers();
  $('#detail').hidden = true;
  showView(currentTab);
}

/* ---------- tabs ---------- */
let currentTab = 'plan';
function showView(t) { document.querySelectorAll('.view[data-view]').forEach(v => (v.hidden = v.dataset.view !== t)); }
function switchTab(t) {
  currentTab = t;
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  $('#detail').hidden = true; selectedId = null; layers.route.clearLayers();
  showView(t);
  if (t !== 'near') layers.near.clearLayers();
}
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));

/* ---------- nearby (Overpass) ---------- */
const CATS = {
  sights: ['nwr["tourism"~"attraction|museum|gallery|viewpoint|artwork"]', 'nwr["historic"~"monument|memorial|building"]'],
  food: ['nwr["amenity"~"restaurant|fast_food"]'],
  coffee: ['nwr["amenity"="cafe"]'],
  bars: ['nwr["amenity"~"bar|pub"]'],
  parks: ['nwr["leisure"~"park|garden"]'],
  shops: ['nwr["shop"~"mall|department_store|books|gift|clothes|music"]']
};
async function findNearby() {
  const o = origin() || { ...NYC, label: 'Midtown' };
  const cat = $('#nearCat').value;
  const out = $('#nearList');
  out.replaceChildren(el('div', { class: 'spin' }, `Looking around ${o.label}…`));
  const R = 900;
  const q = `[out:json][timeout:20];(${CATS[cat].map(s => `${s}["name"](around:${R},${o.lat},${o.lon});`).join('')});out center 80;`;
  try {
    const j = await getJSON(API.overpass, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    const seen = new Set();
    const res = j.elements.map(e => {
      const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon, t = e.tags || {};
      return { name: t.name, lat, lon, cat: (t.tourism || t.amenity || t.leisure || t.shop || t.historic || '').replace(/_/g, ' '), address: [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '), web: t.website };
    }).filter(r => r.name && r.lat && !seen.has(r.name) && seen.add(r.name))
      .map(r => ({ ...r, d: haversine(o, r) })).sort((a, b) => a.d - b.d).slice(0, 40);
    layers.near.clearLayers();
    if (!res.length) { out.replaceChildren(el('p', { class: 'hint' }, 'Nothing found close by. Try another kind of place.')); return; }
    res.forEach(r => L.marker([r.lat, r.lon], { icon: L.divIcon({ className: '', html: '<div class="pin near"><b>•</b></div>', iconSize: [24, 24], iconAnchor: [12, 24] }) }).bindTooltip(escTxt(r.name)).addTo(layers.near));
    out.replaceChildren(el('p', { class: 'hint' }, `${res.length} places within about ${fmtDist(R)} of ${o.label}.`),
      ...res.map(r => {
        const on = S.places.some(p => p.name === r.name && haversine(p, r) < 30);
        return el('div', { class: 'res' },
          el('div', { class: 't' }, r.name),
          el('div', { class: 's' }, [r.cat, r.address, `${fmtDist(r.d)} · about ${fmtDur(r.d * 1.3 / 1.3 /* grid factor over walking speed (m/s) */)} walk`].filter(Boolean).join(' · ')),
          el('div', { class: 'acts' },
            el('button', { type: 'button', class: on ? '' : 'primary', disabled: on, onclick: e => { addPlace(r, null); e.currentTarget.disabled = true; e.currentTarget.textContent = 'On wishlist'; e.currentTarget.className = ''; } }, on ? 'On your list' : 'Add to wishlist'),
            el('button', { type: 'button', onclick: () => map.setView([r.lat, r.lon], 17) }, 'Show')));
      }));
    map.fitBounds(res.map(r => [r.lat, r.lon]).concat([[o.lat, o.lon]]), { padding: [30, 30], maxZoom: 16 });
  } catch (e) {
    out.replaceChildren(el('p', { class: 'err' }, 'The places service is busy. Wait a few seconds and try again.'));
  }
}
$('#nearBtn').addEventListener('click', findNearby);

/* ---------- events (Ticketmaster) ---------- */
async function findEvents() {
  const out = $('#evList');
  const key = S.settings.tmKey;
  if (!key) {
    out.replaceChildren(el('div', { class: 'empty' }, el('h3', {}, 'Add a free events key'),
      el('p', { class: 'hint' }, 'Events come from Ticketmaster. Get a free API key at developer.ticketmaster.com (takes a minute), then paste it in the Trip tab.'),
      el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: 'primary', onclick: () => { switchTab('trip'); $('#fTmKey').focus(); } }, 'Add key'),
        el('a', { href: 'https://developer.ticketmaster.com/', target: '_blank', rel: 'noopener', class: 'filebtn' }, 'Get a key'))));
    return;
  }
  const o = origin() || { ...NYC, label: 'Midtown' };
  const days = +$('#evWhen').value;
  const start = new Date(); const end = new Date(Date.now() + days * 86400e3);
  const iso = d => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const u = new URLSearchParams({ apikey: key, latlong: `${o.lat},${o.lon}`, radius: '3', unit: 'miles', size: '30', sort: 'date,asc', startDateTime: iso(start), endDateTime: iso(end) });
  out.replaceChildren(el('div', { class: 'spin' }, `Finding events near ${o.label}…`));
  try {
    const j = await getJSON(`${API.tm}?${u}`);
    const evs = (j._embedded && j._embedded.events) || [];
    if (!evs.length) { out.replaceChildren(el('p', { class: 'hint' }, 'No ticketed events found nearby for those dates.')); return; }
    out.replaceChildren(...evs.map(ev => {
      const v = ev._embedded?.venues?.[0] || {};
      const loc = v.location ? { lat: +v.location.latitude, lon: +v.location.longitude } : null;
      const img = (ev.images || []).find(i => i.ratio === '1_1') || (ev.images || [])[0];
      const when = ev.dates?.start?.dateTime ? new Date(ev.dates.start.dateTime).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : (ev.dates?.start?.localDate || '');
      const safeUrl = /^https:\/\//.test(ev.url || '') ? ev.url : null;
      return el('div', { class: 'item ev' },
        img && /^https:\/\//.test(img.url) ? el('img', { class: 'evimg', src: img.url, alt: '' }) : el('span', { class: 'badge' }, '♪'),
        el('div', {}, el('div', { class: 't' }, ev.name), el('div', { class: 's' }, [when, v.name, loc ? fmtDist(haversine(o, loc)) : ''].filter(Boolean).join(' · ')),
          el('div', { class: 'row wrap' },
            safeUrl ? el('a', { href: safeUrl, target: '_blank', rel: 'noopener' }, 'Tickets') : null,
            loc ? el('a', { href: '#', onclick: e => { e.preventDefault(); addPlace({ name: ev.name, address: v.name || '', lat: loc.lat, lon: loc.lon, cat: 'event' }, ev.dates?.start?.localDate && tripDays().includes(ev.dates.start.localDate) ? ev.dates.start.localDate : null); } }, 'Add to plan') : null)));
    }));
  } catch (e) {
    out.replaceChildren(el('p', { class: 'err' }, 'Could not load events. Check that your Ticketmaster key is right.'));
  }
}
$('#evBtn').addEventListener('click', findEvents);

/* ---------- share location ---------- */
function readFriendFromHash() {
  const m = location.hash.match(/^#friend=(.+)$/);
  if (!m) return;
  try {
    const f = JSON.parse(decodeURIComponent(m[1]));
    if (typeof f.lat !== 'number' || typeof f.lon !== 'number' || Math.abs(f.lat) > 90 || Math.abs(f.lon) > 180) throw 0;
    const friend = { name: String(f.n || 'A friend').slice(0, 40), lat: f.lat, lon: f.lon, t: Number(f.t) || Date.now() };
    S.friends = S.friends.filter(x => x.name !== friend.name).concat(friend).slice(-10);
    save();
    history.replaceState(null, '', location.pathname + location.search);
    map.setView([friend.lat, friend.lon], 16);
    const b = $('#friendBanner');
    b.replaceChildren(
      el('div', { class: 'bt' }, el('b', { text: `${friend.name} shared their location` }), `${ago(friend.t)}. Their pin is on your map.`),
      el('a', { class: 'filebtn', href: gmapsLink(friend, 'walking'), target: '_blank', rel: 'noopener' }, 'Directions'),
      el('button', { type: 'button', onclick: () => (b.hidden = true) }, 'OK'));
    b.hidden = false;
  } catch (e) { toast('That location link looks broken'); }
}
function shareLocation() {
  const status = $('#shareStatus');
  const name = $('#fMyName').value.trim();
  S.settings.myName = name; save();
  const go = pos => {
    const payload = { n: name || 'A friend', lat: +pos.lat.toFixed(5), lon: +pos.lon.toFixed(5), t: Date.now() };
    const url = `${location.origin}${location.pathname}#friend=${encodeURIComponent(JSON.stringify(payload))}`;
    const text = `${payload.n} is here. Open to see the spot on the map:`;
    status.replaceChildren(el('span', {}, 'Link ready: '), el('input', { type: 'text', value: url, readonly: true, 'aria-label': 'Share link', onclick: e => e.target.select() }));
    if (navigator.share) {
      navigator.share({ title: 'My location', text, url }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => toast('Link copied. Paste it to your friends.'), () => {});
    }
  };
  if (me) return go(me);
  status.textContent = 'Getting your location…';
  if (!navigator.geolocation) { status.textContent = 'This browser cannot share location.'; return; }
  navigator.geolocation.getCurrentPosition(p => go({ lat: p.coords.latitude, lon: p.coords.longitude }),
    () => { status.textContent = 'Location is blocked. Allow it in your browser settings, then try again.'; },
    { enableHighAccuracy: true, timeout: 15000 });
}
function renderFriends() {
  const box = $('#friendsList');
  if (!S.friends.length) { box.replaceChildren(); return; }
  box.replaceChildren(el('p', { class: 'hint' }, 'Friends who shared with you:'),
    ...S.friends.slice().reverse().map(f => el('div', { class: 'item', role: 'button', tabindex: '0', onclick: () => map.setView([f.lat, f.lon], 16) },
      el('span', { class: 'badge', style: 'background:#fde3f1;color:#e0218a' }, (f.name || '?')[0].toUpperCase()),
      el('div', {}, el('div', { class: 't' }, f.name), el('div', { class: 's' }, `Shared ${ago(f.t)}`)),
      el('button', { type: 'button', onclick: e => { e.stopPropagation(); S.friends = S.friends.filter(x => x !== f); save(); renderAll(); } }, 'Remove'))));
}
$('#shareBtn').addEventListener('click', shareLocation);

/* ---------- trip form ---------- */
function fillForm() {
  $('#fTripName').value = S.trip.name || '';
  $('#fStart').value = S.trip.start || '';
  $('#fEnd').value = S.trip.end || '';
  $('#fHotelName').value = S.hotel?.name || '';
  $('#fHotelAddr').value = S.hotel?.address || '';
  $('#fAlerts').checked = !!S.settings.alerts;
  $('#fRadius').value = String(S.settings.radius);
  $('#fTmKey').value = S.settings.tmKey || '';
  $('#fMyName').value = S.settings.myName || '';
  $('#hotelStatus').textContent = S.hotel ? 'Hotel is on the map.' : '';
}
$('#tripForm').addEventListener('submit', async e => {
  e.preventDefault();
  S.trip.name = $('#fTripName').value.trim() || 'My New York trip';
  S.trip.start = $('#fStart').value;
  S.trip.end = $('#fEnd').value && $('#fEnd').value >= S.trip.start ? $('#fEnd').value : S.trip.start;
  const hn = $('#fHotelName').value.trim(), ha = $('#fHotelAddr').value.trim();
  const st = $('#hotelStatus');
  if (hn || ha) {
    const changed = !S.hotel || S.hotel.address !== ha || S.hotel.name !== hn;
    if (changed) {
      st.textContent = 'Finding your hotel on the map…';
      try {
        let r = ha ? await searchPlaces(ha) : [];
        if (!r.length && hn) r = await searchPlaces(hn + ' New York');
        if (!r.length) { st.textContent = 'Could not find that address. Try the full street address.'; }
        else { S.hotel = { name: hn || r[0].name, address: ha || r[0].address, lat: r[0].lat, lon: r[0].lon }; st.textContent = `Found it: ${r[0].address || r[0].name}`; map.setView([S.hotel.lat, S.hotel.lon], 15); }
      } catch (err) { st.textContent = 'Address search is not reachable right now. Try again in a moment.'; }
    }
  } else S.hotel = null;
  save(); renderAll(); toast('Trip saved');
});
$('#fAlerts').addEventListener('change', e => { S.settings.alerts = e.target.checked; save(); });
$('#fRadius').addEventListener('change', e => { S.settings.radius = +e.target.value; save(); });
$('#saveKeyBtn').addEventListener('click', () => { S.settings.tmKey = $('#fTmKey').value.trim(); save(); toast(S.settings.tmKey ? 'Events key saved' : 'Events key removed'); });
$('#notifBtn').addEventListener('click', async () => {
  if (!('Notification' in window)) { toast('This browser does not support notifications. In-app alerts still work.'); return; }
  const r = await Notification.requestPermission();
  toast(r === 'granted' ? 'Notifications are on' : 'Notifications are off. In-app alerts still work.');
});
$('#locBtn').addEventListener('click', () => (watchId == null ? startLocation() : stopLocation()));

/* ---------- backup ---------- */
$('#exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: 'new-york-trip.json' });
  document.body.append(a); a.click(); a.remove();
});
$('#importFile').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (!Array.isArray(j.places)) throw 0;
    S = Object.assign(blank(), j); save(); fillForm(); renderAll(); fitAll(); toast('Backup loaded');
  } catch (err) { toast('That file is not a trip backup'); }
  e.target.value = '';
});
$('#resetBtn').addEventListener('click', e => {
  const b = e.currentTarget;
  if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again to clear'; setTimeout(() => { delete b.dataset.armed; b.textContent = 'Clear everything'; }, 3000); return; }
  S = blank(); save(); fillForm(); renderAll(); toast('Cleared');
});

/* ---------- sample trip ---------- */
function loadSample() {
  const t = new Date(); t.setDate(t.getDate() + 10);
  const d = n => { const x = new Date(t); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  S.trip = { name: 'New York, sample trip', start: d(0), end: d(3) };
  S.hotel = { name: 'Sample hotel, Midtown', address: 'W 44th St, Midtown, New York', lat: 40.7577, lon: -73.9857 };
  const P = (name, address, lat, lon, day, cat, notes = '') => ({ id: uid(), name, address, lat, lon, cat, notes, day, done: false, added: Date.now() });
  S.places = [
    P('Empire State Building', '20 W 34th St, Midtown', 40.7484, -73.9857, d(0), 'attraction', 'Go at sunset'),
    P('Bryant Park', '6th Ave & W 42nd St', 40.7536, -73.9832, d(0), 'park', 'Winter Village ice rink'),
    P('Grand Central Terminal', '89 E 42nd St', 40.7527, -73.9772, d(0), 'attraction'),
    P('The Metropolitan Museum of Art', '1000 5th Ave, Upper East Side', 40.7794, -73.9632, d(1), 'museum', 'Book tickets online'),
    P('Bethesda Terrace', 'Central Park', 40.7740, -73.9708, d(1), 'attraction'),
    P('High Line', 'Gansevoort St to W 34th St', 40.7480, -74.0048, d(2), 'park'),
    P('Chelsea Market', '75 9th Ave, Chelsea', 40.7424, -74.0061, d(2), 'food'),
    P('Brooklyn Bridge', 'Walk from Manhattan side', 40.7061, -73.9969, d(3), 'attraction'),
    P('Top of the Rock', '30 Rockefeller Plaza', 40.7593, -73.9794, null, 'viewpoint'),
    P('MoMA', '11 W 53rd St, Midtown', 40.7614, -73.9776, null, 'museum'),
    P("Joe's Pizza", '7 Carmine St, Greenwich Village', 40.7306, -74.0021, null, 'food', 'Classic slice'),
    P('DUMBO', 'Washington St & Water St, Brooklyn', 40.7033, -73.9881, null, 'viewpoint', 'Photo spot with the Manhattan Bridge'),
    P('Washington Square Park', 'Greenwich Village', 40.7308, -73.9973, null, 'park')
  ];
  S.alerted = {};
  save(); fillForm(); renderAll(); fitAll(); toast('Sample trip loaded. Replace it with your own in the Trip tab.');
}
$('#sampleBtn').addEventListener('click', loadSample);

/* ---------- boot ---------- */
wireSearch('#searchForm', '#searchInput', '#searchResults', undefined);
wireSearch('#searchForm2', '#searchInput2', '#searchResults2', null);
fillForm();
renderAll();
fitAll();
readFriendFromHash();
window.addEventListener('hashchange', readFriendFromHash);
setInterval(() => { renderFriends(); }, 60000);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
