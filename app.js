/* Trailhead (formerly Big Apple Trip; storage keys keep the old name so saved trips survive): a no-build trip planner for New York that works without any key.
   Map: Leaflet + OpenStreetMap tiles. Search: Nominatim. Routes: OSRM (routing.openstreetmap.de).
   With a Google Maps key, the map, search autofill and travel times come from Google instead (see below).
   Nearby: Overpass API. Photos: Wikipedia. Events: Ticketmaster Discovery API (free key, optional).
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
  wiki: 'https://en.wikipedia.org/w/api.php',
  tm: 'https://app.ticketmaster.com/discovery/v2/events.json'
};
const KEY = 'bigapple.v1';
const ALERT_COOLDOWN = 3 * 3600e3;
const WALK = 1.3, GRID = 1.3; // walking speed in m/s, Manhattan grid factor over straight line
const DESKTOP = () => matchMedia('(min-width:900px)').matches;

/* ---------- icons (24px stroke) ---------- */
const P = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  calendar: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4',
  heart: 'M12 20s-7.5-4.4-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.6 12 20 12 20z',
  map: 'M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  locate: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 2v3M12 19v3M2 12h3M19 12h3M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  walk: 'M13.5 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM9 21l2.5-6.5L14 17v4M7 12.5l2.5-4.5 4 1 2 3.5 2.5 1M11.5 14.5l1-5',
  car: 'M5 17v2M19 17v2M3 17v-4l2-6h14l2 6v4zM3 13h18M7 15h.01M17 15h.01',
  taxi: 'M5 17v2M19 17v2M3 17v-4l2-6h14l2 6v4zM3 13h18M7 15h.01M17 15h.01M10 4h4v3h-4z',
  train: 'M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM4 11h16M8 15h.01M16 15h.01M8 18l-2 3M16 18l2 3',
  share: 'M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  back: 'M15 18l-6-6 6-6',
  x: 'M6 6l12 12M18 6 6 18',
  bell: 'M6 9a6 6 0 1 1 12 0c0 6.5 3 8 3 8H3s3-1.5 3-8M10 21h4',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  pin: 'M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12zM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
  nav: 'M3 11l18-8-8 18-2-8z',
  copy: 'M9 9h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  ticket: 'M3 9V7a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v2a3 3 0 0 0 0 6v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2a3 3 0 0 0 0-6zM14 6v12',
  coffee: 'M4 9h13v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1a3 3 0 0 1 0 6h-1M8 3v3M12 3v3',
  food: 'M7 2v20M4 2v6a3 3 0 0 0 6 0V2M18 22V2c-2.5 1.5-4 4.5-4 8h4',
  bar: 'M5 4h14l-7 8zM12 12v8M8 20h8',
  tree: 'M12 22v-5M12 2l6 9h-3l4 6H5l4-6H6z',
  bag: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2',
  landmark: 'M3 21h18M5 21V10M19 21V10M9.5 21V10M14.5 21V10M2 10l10-7 10 7z',
  star: 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6L12 16.7l-5.4 2.9 1.1-6-4.5-4.2 6.1-.8z',
  bed: 'M3 19V6M3 14h18v5M21 19v-5a3 3 0 0 0-3-3h-7v3M7 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4.5-6.5',
  download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  upload: 'M12 15V3M7 8l5-5 5 5M4 21h16',
  sparkle: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4'
};
const svgIcon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n] || P.pin}"/></svg>`;
function ic(n) { const s = document.createElement('span'); s.className = 'ic'; s.innerHTML = svgIcon(n); return s; }
document.querySelectorAll('[data-icon]').forEach(e => { e.classList.add('ic'); e.innerHTML = svgIcon(e.dataset.icon); });

/* category look: icon + gradient */
function look(cat = '') {
  const c = cat.toLowerCase();
  if (/museum|gallery|art|theatre|theater/.test(c)) return ['landmark', 'linear-gradient(135deg,#5b6cff,#8e44ec)'];
  if (/park|garden|nature/.test(c)) return ['tree', 'linear-gradient(135deg,#2fb86f,#0f8a6a)'];
  if (/cafe|coffee/.test(c)) return ['coffee', 'linear-gradient(135deg,#b7835a,#7a4e2d)'];
  if (/bar|pub|nightclub/.test(c)) return ['bar', 'linear-gradient(135deg,#ff5f8f,#9b2c6f)'];
  if (/food|restaurant|pizza|fast|bakery/.test(c)) return ['food', 'linear-gradient(135deg,#ffb23e,#ff6a2b)'];
  if (/shop|mall|store|clothes|books|gift|market/.test(c)) return ['bag', 'linear-gradient(135deg,#ff7ab0,#e0457b)'];
  if (/event|concert|show|music|sport/.test(c)) return ['ticket', 'linear-gradient(135deg,#ff4d6d,#7b2cbf)'];
  if (/hotel/.test(c)) return ['bed', 'linear-gradient(135deg,#3a4256,#121725)'];
  if (/view|attraction|monument|memorial|historic|building/.test(c)) return ['star', 'linear-gradient(135deg,#3ab0ff,#1e5bd8)'];
  return ['pin', 'linear-gradient(135deg,#4ccb8c,#1f9d6b)'];
}
function photoEl(p, cls = '') {
  const [i, g] = look(p.cat);
  const d = el('div', { class: 'photo ' + cls, style: `--g:${g}` }, ic(i));
  const gi = p.gimg && /^https:\/\/[a-z0-9.-]+\.(googleusercontent|ggpht)\.com\//.test(p.gimg);
  if (gi || (p.img && /^https:\/\/upload\.wikimedia\.org\//.test(p.img))) {
    const im = el('img', { src: gi ? p.gimg : p.img, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
    im.addEventListener('error', () => { im.remove(); if (gi) { delete p.gimg; p.gAt = 0; } }); // an expired Google link is looked up again next time
    d.append(im);
  }
  return d;
}

/* ---------- state ---------- */
const blank = () => ({
  trip: { name: '', start: '', end: '' },
  hotel: null,
  places: [],
  friends: [],
  settings: { alerts: true, radius: 300, tmKey: '', myName: '' },
  alerted: {},
  dayStart: {}, // 'YYYY-MM-DD' -> 'HH:MM' the person heads out (on the first day: reaches the hotel)
  dayEnd: {},   // 'HH:MM' they must leave by (last day)
  dayDone: {},  // 'HH:MM' the planner expects the day to finish
  expenses: [], // { id, day, what, amount, cur, by, among: [names] }
  past: [] // finished trips, newest first
});
let S = load();
let me = null, watchId = null;
let tab = 'today', prevTab = 'today', selectedId = null, selectedMode = 'walk', selDay = null;
let exploreCat = 'sights', exploreRan = false;
const routeCache = new Map();

function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return Object.assign(blank(), JSON.parse(raw)); } catch (e) { /* private mode */ }
  return blank();
}
function save(fromCloud) {
  if (fromCloud) autoBaseline(); else { S.updated = Date.now(); queueSync(); autoCheck(); queueShared(); }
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
const USES_MI = /-(US|GB|LR|MM)$/i.test(navigator.language || '');
// Units and home time zone come from the profile ("Where are you from?"); until answered, guess from the browser.
const distUnit = () => S.settings.dist || (USES_MI ? 'mi' : 'km');
const tempUnit = () => S.settings.temp || (/-(US|BS|KY|LR|PW|FM|MH)$/i.test(navigator.language || '') ? 'F' : 'C');
const DEVICE_TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } })();
function fmtDist(m) { if (distUnit() === 'km') return m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${m < 10000 ? (m / 1000).toFixed(1) : Math.round(m / 1000)} km`; const mi = m / 1609.34; if (mi < 0.1) return `${Math.round(m * 3.281)} ft`; return `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`; }
function fmtDur(s) { const m = Math.max(1, Math.round(s / 60)); if (m < 60) return `${m} min`; return `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim(); }
const walkSecs = m => m * GRID / WALK;
function ago(t) { const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`; const h = Math.round(m / 60); return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} days ago`; }
const isoToday = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const dt = iso => new Date(iso + 'T12:00:00');
const dayLabel = iso => dt(iso).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
const shortDate = iso => dt(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
function fmtTime(t) { if (!t) return ''; const [h, m] = t.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
function tripDays() {
  const { start, end } = S.trip; if (!start) return [];
  const out = [], d = dt(start), e = dt(end || start);
  for (let i = 0; d <= e && i < 60; i++) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 1); }
  return out;
}
const dayItems = day => S.places.filter(p => p.day === day);            // stops and hotel breaks, in order
const dayStops = day => dayItems(day).filter(p => p.type !== 'break'); // real places only
const realPlaces = () => S.places.filter(p => p.type !== 'break');
const hotelPt = () => S.hotel ? { lat: S.hotel.lat, lon: S.hotel.lon, label: 'your hotel' } : null;
const mePt = () => me ? { lat: me.lat, lon: me.lon, label: 'you' } : null;
// Trips are planned from the hotel: travel times and day routes start there.
// "Near you" lists and alerts use your live location when it is on.
let fromMe = false;
const origin = () => (fromMe && me) ? mePt() : (hotelPt() || mePt());
const nearOrigin = () => mePt() || hotelPt();
// The app started as a New York planner. New York extras (skyline, popular list, search area) only show for trips there.
const anchorPt = () => hotelPt() || mePt() || (S.places[0] ? { lat: S.places[0].lat, lon: S.places[0].lon } : null);
const inNYC = () => { const a = anchorPt(); return !!a && haversine(a, NYC) < 60000; };
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2600); }
async function getJSON(url, opts) { const r = await fetch(url, opts); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

/* ---------- Google Maps Platform (optional) ----------
   With a key (GOOGLE_MAPS_API_KEY on the host, served by /api/env, or googleKey in config.js) the app uses Google for
   the map (Map Tiles API), search autofill (Places API (New)) and travel times (Routes API: walking, driving with live
   traffic, transit). Each part falls back to the free service on its own if Google refuses or cannot be reached. */
const G = { key: '', tiles: true, places: true, routes: true, sessions: {}, token: null };
const gOn = f => !!G.key && G[f];
// Count Google requests so the admin panel can show them against the free monthly allowances.
const gUsed = {};
const gCount = (api, n = 1) => { gUsed[api] = (gUsed[api] || 0) + n; };
async function gFlush() {
  if (typeof sb === 'undefined' || !sb || !user) return;
  const batch = {}; let any = false;
  for (const k in gUsed) if (gUsed[k] > 0) { batch[k] = gUsed[k]; gUsed[k] = 0; any = true; }
  if (!any) return;
  const { error } = await sb.rpc('trip_api_log', { counts: batch });
  if (error && !/does not exist|PGRST202/i.test(error.message + error.code)) for (const k in batch) gCount(k, batch[k]); // try again next time
}
setInterval(gFlush, 30000);
addEventListener('visibilitychange', () => { if (document.hidden) gFlush(); });
async function gFetch(url, { body, mask, signal } = {}) {
  const r = await fetch(url, { method: body ? 'POST' : 'GET', signal, body: body ? JSON.stringify(body) : undefined,
    headers: { 'X-Goog-Api-Key': G.key, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(mask ? { 'X-Goog-FieldMask': mask } : {}) } });
  if (!r.ok) { const e = new Error(`HTTP ${r.status}`); e.status = r.status; throw e; }
  return r.json();
}
// a refused key or a disabled API will not start working mid-visit: switch that part to the free service
const gFail = (f, e) => { if (e && [400, 401, 403].includes(e.status)) { G[f] = false; console.warn(`Google ${f} unavailable (${e.message}), using the free service`); } };
const gLL = p => ({ latitude: p.lat, longitude: p.lon });
function decodePoly(str) {
  const out = []; let i = 0, lat = 0, lon = 0;
  const next = () => { let r = 0, s = 0, b; do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << s; s += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < str.length) { lat += next(); lon += next(); out.push([lon / 1e5, lat / 1e5]); }
  return out;
}
const G_NIGHT = [
  { elementType: 'geometry', stylers: [{ color: '#1d2230' }] }, { elementType: 'labels.text.stroke', stylers: [{ color: '#1d2230' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8f97aa' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#232a3a' }] }, { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#1b3330' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#333b4f' }] }, { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#1d2230' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#4a5470' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#2a3145' }] }, { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0f1724' }] }
];
async function gTileSession(dark) {
  const k = dark ? 'dark' : 'light';
  if (!G.sessions[k]) {
    const j = await gFetch(`https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(G.key)}`,
      { body: { mapType: 'roadmap', language: 'en-US', region: 'US', scale: 'scaleFactor2x', highDpi: true, ...(dark ? { styles: G_NIGHT } : {}) } });
    if (!j.session) throw new Error('no session');
    G.sessions[k] = j.session;
  }
  return G.sessions[k];
}
function gCat(types = []) {
  const t = types.join(' ');
  if (/lodging|hotel/.test(t)) return 'hotel';
  if (/museum|art_gallery|theater/.test(t)) return 'museum';
  if (/park|garden/.test(t)) return 'park';
  if (/cafe|coffee/.test(t)) return 'cafe';
  if (/\bbar\b|pub|night_club/.test(t)) return 'bar';
  if (/restaurant|food|bakery|meal/.test(t)) return 'restaurant';
  if (/store|shopping|market/.test(t)) return 'shop';
  if (/stadium|event|concert/.test(t)) return 'event';
  if (/tourist_attraction|landmark|monument|historical/.test(t)) return 'attraction';
  return '';
}
async function gSuggest(q, c, lodging, signal) {
  G.token = G.token || (crypto.randomUUID ? crypto.randomUUID() : uid() + uid());
  gCount('autocomplete');
  const j = await gFetch('https://places.googleapis.com/v1/places:autocomplete', { signal, body: {
    input: q, sessionToken: G.token, languageCode: 'en',
    locationBias: { circle: { center: gLL(c), radius: 30000 } }, ...(lodging ? { includedPrimaryTypes: ['lodging'] } : {}) } });
  return (j.suggestions || []).map(s => s.placePrediction).filter(Boolean).map(p => ({
    gid: p.placeId, name: p.structuredFormat?.mainText?.text || p.text?.text || q,
    address: (p.structuredFormat?.secondaryText?.text || '').replace(/,? ?(USA|United States)$/, ''), cat: gCat(p.types) })).filter(r => r.gid);
}
// Google suggestions come without a position; fetch it when the person picks one (this also closes the billing session)
async function ready(r) {
  if (r.lat != null) return r;
  try {
    gCount('details');
    const j = await gFetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(r.gid)}${G.token ? `?sessionToken=${G.token}` : ''}`, { mask: 'location,formattedAddress' });
    G.token = null;
    if (!j.location) throw new Error('no location');
    r.lat = j.location.latitude; r.lon = j.location.longitude;
    return r;
  } catch (e) { gFail('places', e); toast('Could not load that place. Try again.'); return null; }
}
async function gRoute(profile, from, to) {
  const mode = { foot: 'WALK', car: 'DRIVE', transit: 'TRANSIT' }[profile];
  gCount(mode === 'DRIVE' ? 'routes_pro' : 'routes');
  const j = await gFetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    body: { origin: { location: { latLng: gLL(from) } }, destination: { location: { latLng: gLL(to) } }, travelMode: mode, languageCode: 'en-US',
      ...(mode === 'DRIVE' ? { routingPreference: 'TRAFFIC_AWARE' } : {}) },
    mask: 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline' + (mode === 'TRANSIT' ? ',routes.legs.steps.transitDetails.transitLine.nameShort,routes.legs.steps.transitDetails.transitLine.name' : '') });
  const r = j.routes && j.routes[0];
  if (!r || !r.duration) return null;
  const lines = [];
  (r.legs || []).forEach(l => (l.steps || []).forEach(s => { const t = s.transitDetails?.transitLine; const n = t && (t.nameShort || t.name); if (n && !lines.includes(n)) lines.push(n); }));
  return { dur: parseFloat(r.duration), dist: r.distanceMeters || 0, geo: r.polyline?.encodedPolyline ? { type: 'LineString', coordinates: decodePoly(r.polyline.encodedPolyline) } : null, est: false, live: true, lines };
}

/* ---------- map ---------- */
const map = L.map('map', { zoomControl: false, attributionControl: true }).setView([NYC.lat, NYC.lon], 13);
// Basemap: CARTO's clean OpenStreetMap styles (free, no key), light or dark to match the phone.
// If those tiles cannot load, fall back to the standard OpenStreetMap tiles.
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
let baseLayer = null, osmFallback = false, baseSeq = 0;
async function setBase() {
  const seq = ++baseSeq, dark = darkMQ.matches;
  let gs = null;
  // without signal, use the free map: its tiles are the ones saved for offline use
  if (gOn('tiles') && navigator.onLine) { try { gs = await gTileSession(dark); } catch (e) { G.tiles = false; console.warn(`Google map unavailable (${e.message}), using the free map`); } }
  if (seq !== baseSeq) return; // a newer call is already drawing
  if (baseLayer) baseLayer.remove();
  $('#map').classList.toggle('osm-fallback', osmFallback && !gs);
  if (gs) {
    let ok = 0, bad = 0;
    baseLayer = L.tileLayer(`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${gs}&key=${encodeURIComponent(G.key)}`, { maxZoom: 21, attribution: '<b>Google</b> · Map data &copy; Google' });
    baseLayer.on('tileload', () => { ok++; gCount('tiles'); }).on('tileerror', () => { if (++bad >= 4 && !ok && navigator.onLine) { G.tiles = false; setBase(); } });
  }
  else if (osmFallback) baseLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, subdomains: 'abc', attribution: OSM_ATTR });
  else {
    let ok = 0, bad = 0;
    baseLayer = L.tileLayer(`https://{s}.basemaps.cartocdn.com/${darkMQ.matches ? 'dark_all' : 'rastertiles/voyager'}/{z}/{x}/{y}{r}.png`, { maxZoom: 20, subdomains: 'abcd', attribution: `${OSM_ATTR} &copy; <a href="https://carto.com/attributions">CARTO</a>` });
    baseLayer.on('tileload', () => ok++).on('tileerror', () => { if (++bad >= 4 && !ok && navigator.onLine) { osmFallback = true; setBase(); } });
  }
  baseLayer.addTo(map);
}
setBase();
darkMQ.addEventListener('change', setBase);
addEventListener('offline', () => { setBase(); toast('You are offline. Showing your saved plan and map.'); });
addEventListener('online', () => { setBase(); });
const layers = { places: L.layerGroup().addTo(map), near: L.layerGroup().addTo(map), route: L.layerGroup().addTo(map), friends: L.layerGroup().addTo(map), live: L.layerGroup().addTo(map) };
let meMarker = null, meCircle = null;
const escTxt = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pinIcon = (cls, txt) => L.divIcon({ className: '', html: `<div class="pin ${cls}"><b>${txt}</b></div>`, iconSize: [34, 34], iconAnchor: /hotel|friend/.test(cls) ? [17, 17] : [17, 34] });

/* the visible part of the map (not covered by the sheet / topbar) */
function viewPad() {
  if (DESKTOP()) return { tl: [460, 90], br: [40, 40] };
  return { tl: [30, 80], br: [30, Math.max(40, innerHeight - sheetY + 20)] };
}
function fit(points, maxZoom = 15) {
  if (!points.length) return;
  const v = viewPad();
  if (points.length === 1) return focus(points[0], Math.max(map.getZoom(), maxZoom));
  map.fitBounds(points, { paddingTopLeft: v.tl, paddingBottomRight: v.br, maxZoom });
}
function focus(ll, z = map.getZoom()) {
  const v = viewPad(), W = map.getSize().x, H = map.getSize().y;
  const cx = (v.tl[0] + (W - v.br[0])) / 2, cy = (v.tl[1] + (H - v.br[1])) / 2;
  const pt = map.project(ll, z).subtract([cx - W / 2, cy - H / 2]);
  map.setView(map.unproject(pt, z), z);
}
/* Categories for saved places: an emoji and a name. Worked out from the kind of place, refined by the AI helper
   (which knows, say, which spots are Christmas ones), and the person can always pick their own. */
const GROUPS = { xmas: ['🎄', 'Christmas'], food: ['🍽️', 'Food'], coffee: ['☕', 'Coffee and sweets'], drinks: ['🍸', 'Drinks'], sights: ['🏛️', 'Sights'], views: ['🌆', 'Views'],
  shop: ['🛍️', 'Shopping'], nature: ['🌳', 'Parks and outdoors'], shows: ['🎭', 'Shows and fun'], other: ['📍', 'Other'] };
function groupOf(p) {
  if (p.tag && GROUPS[p.tag]) return p.tag;
  const n = `${p.name} ${p.notes || ''}`.toLowerCase(), c = `${p.cat || ''} ${(p.g && p.g.type) || ''}`.toLowerCase();
  if (/christmas|xmas|holiday (market|lights|train|show)|santa|winter village|ice rink|ice skating|nutcracker|tree lighting/.test(n)) return 'xmas';
  if (/cafe|coffee|bakery|dessert|ice cream|donut|pastry|tea house|chocolate/.test(c)) return 'coffee';
  if (/\bbar\b|pub|night ?club|cocktail|brewery|wine|lounge/.test(c)) return 'drinks';
  if (/restaurant|food|pizza|meal|deli|diner|steak|sushi|burger|ramen|bistro|eatery/.test(c)) return 'food';
  if (/observation|viewpoint|scenic|lookout/.test(c + ' ' + n)) return 'views';
  if (/shop|store|mall|boutique|clothing|market|outlet|book/.test(c)) return 'shop';
  if (/park|garden|nature|zoo|beach|trail|hiking/.test(c)) return 'nature';
  if (/theat|cinema|stadium|arena|amusement|event|bowling|comedy|concert|casino|aquarium/.test(c)) return 'shows';
  if (/museum|gallery|attraction|landmark|monument|memorial|historic|church|cathedral|bridge|artwork|tourist|sculpture|plaza|square/.test(c)) return 'sights';
  return 'other';
}
// a more exact emoji when the name or type gives it away (pizza, sushi, coffee...); the AI helper can also set p.emo
const EMO = [[/pizza|pizzeria/, '🍕'], [/sushi|omakase|izakaya|japanese/, '🍣'], [/ramen|noodle|pho\b|udon/, '🍜'], [/burger|shake shack|five guys/, '🍔'], [/taco|taqueria|mexican|burrito/, '🌮'],
  [/bagel/, '🥯'], [/steak|chophouse|bbq|barbecue|smokehouse/, '🥩'], [/pasta|italian|trattoria|osteria/, '🍝'], [/chicken|wings/, '🍗'], [/hot ?dog|frank/, '🌭'], [/sandwich|deli\b|pastrami|sub shop/, '🥪'],
  [/dumpling|dim sum|chinese|bao\b/, '🥟'], [/curry|indian/, '🍛'], [/seafood|oyster|lobster|fish/, '🦞'], [/salad|vegan|vegetarian/, '🥗'], [/breakfast|brunch|pancake|waffle|diner/, '🥞'],
  [/ice cream|gelato|frozen yogurt/, '🍦'], [/donut|doughnut/, '🍩'], [/cookie|levain/, '🍪'], [/cupcake|cake|bakery|patisserie|pastry/, '🧁'], [/chocolate|candy|sweets/, '🍫'], [/bubble tea|boba|tea house|tea room/, '🧋'], [/cafe|café|coffee|espresso|roaster/, '☕'],
  [/brewery|beer|pub\b|taproom|ale house/, '🍺'], [/wine/, '🍷'], [/rooftop bar|cocktail|speakeasy|lounge|\bbar\b/, '🍸'], [/night ?club|dance club/, '🪩'],
  [/christmas tree|tree lighting/, '🎄'], [/santa/, '🎅'], [/ice rink|ice skating|skating/, '⛸️'], [/christmas|xmas|holiday market|winter village/, '🎄'],
  [/statue of liberty/, '🗽'], [/bridge/, '🌉'], [/ferry|cruise|boat|pier\b/, '⛴️'], [/observation|observatory|top of the|summit|skydeck|viewpoint|lookout/, '🌆'], [/zoo/, '🦁'], [/aquarium/, '🐠'], [/beach/, '🏖️'],
  [/botanic|garden/, '🌷'], [/park\b|trail|hiking/, '🌳'], [/museum/, '🏛️'], [/gallery|art\b/, '🎨'], [/church|cathedral|chapel|basilica/, '⛪'], [/library|book/, '📚'], [/memorial|monument/, '🕯️'],
  [/broadway|theat|musical/, '🎭'], [/cinema|movie/, '🎬'], [/stadium|arena|ballpark/, '🏟️'], [/concert|music hall|jazz/, '🎵'], [/comedy/, '😂'], [/arcade|amusement|theme park/, '🎢'], [/casino/, '🎰'],
  [/toy|lego|fao/, '🧸'], [/sneaker|shoe/, '👟'], [/mall|department store|outlet|boutique|clothing|shop|store/, '🛍️'], [/market/, '🧺'], [/spa\b|wellness/, '💆'], [/station|terminal/, '🚉'], [/hotel/, '🏨']];
function emojiOf(p) {
  if (p.emo) return p.emo;
  const t = `${p.name} ${p.cat || ''} ${(p.g && p.g.type) || ''}`.toLowerCase();
  const hit = EMO.find(x => x[0].test(t));
  const g = groupOf(p);
  if (hit && !(p.tag === 'xmas')) return hit[1];
  return GROUPS[g][0];
}
let sortBusy = false;
// ask the AI helper once for every wishlist place it has not looked at yet
async function aiSort(quiet) {
  const todo = S.places.filter(p => p.type !== 'break' && !p.emo && !p.emoTried).slice(0, 80);
  if (sortBusy || !aiOn() || !todo.length) return;
  sortBusy = true;
  try {
    const { data } = await sb.auth.getSession(); const tok = data.session?.access_token;
    const r = await fetch('api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok || ''}` },
      body: JSON.stringify({ sort: { trip: [S.trip.name, S.hotel ? S.hotel.address : ''].filter(Boolean).join(', '), when: S.trip.start ? dt(S.trip.start).toLocaleDateString('en', { month: 'long' }) : '',
        groups: Object.entries(GROUPS).map(([key, v]) => ({ key, label: v[1] })), places: todo.map(p => ({ id: p.id, name: p.name, kind: [p.cat, p.g && p.g.type].filter(Boolean).join(', ') })) } }) });
    if (r.ok) {
      const j = await r.json();
      (j.items || []).forEach(x => { const p = S.places.find(y => y.id === x.id); if (!p) return; if (!p.tag && GROUPS[x.group]) { p.tag = x.group; p.tagBy = 'ai'; } if (x.emoji && !p.emo) p.emo = x.emoji; });
      todo.forEach(p => { p.tagTried = 1; p.emoTried = 1; });
      save(); if (!typing()) rerender(); drawPlaces();
      if (!quiet) toast('Wishlist sorted');
    } else if (!quiet) toast(r.status === 429 ? 'The AI helper is at its free limit. Try again in a bit.' : 'The AI helper is not available right now');
  } catch (e) { /* offline: the built-in guess stays */ }
  sortBusy = false;
}
function drawPlaces() {
  layers.places.clearLayers();
  if (S.hotel) L.marker([S.hotel.lat, S.hotel.lon], { icon: pinIcon('hotel', '⌂'), zIndexOffset: 500 }).bindTooltip(escTxt(S.hotel.name || 'Hotel')).addTo(layers.places);
  realPlaces().forEach(p => {
    const n = p.day ? dayStops(p.day).indexOf(p) + 1 : emojiOf(p); // wishlist pins show their category
    const cls = (p.done ? 'done' : p.day ? '' : 'wish') + (p.id === selectedId ? ' sel' : '');
    L.marker([p.lat, p.lon], { icon: pinIcon(cls, p.done ? '✓' : n), zIndexOffset: p.id === selectedId ? 900 : 0 })
      .bindTooltip(escTxt(p.name)).on('click', () => openDetail(p.id)).addTo(layers.places);
  });
}
function drawFriends() {
  layers.friends.clearLayers();
  shownFriends().forEach(f => L.marker([f.lat, f.lon], { icon: pinIcon('friend' + (f.stale ? ' stale' : ''), escTxt((f.name || '?')[0].toUpperCase())), zIndexOffset: 900 })
    .bindTooltip(`${escTxt(f.name || 'Friend')} · ${escTxt(ago(f.t))}`).addTo(layers.friends));
}
function fitAll() {
  const pts = realPlaces().map(p => [p.lat, p.lon]);
  if (S.hotel) pts.push([S.hotel.lat, S.hotel.lon]);
  if (me) pts.push([me.lat, me.lon]);
  fit(pts);
}

/* ---------- bottom sheet ---------- */
const sheet = $('#sheet'), body = $('#sheetBody');
let sheetY = innerHeight * 0.5, snap = 'mid';
function snaps() {
  const top = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0);
  return { full: Math.max(76, 70 + top), mid: Math.round(innerHeight * 0.46), low: innerHeight - 64 - 170 };
}
function setSnap(s, animate = true) {
  if (DESKTOP()) return;
  snap = s; sheetY = snaps()[s];
  sheet.classList.toggle('dragging', !animate);
  sheet.style.setProperty('--y', sheetY + 'px');
  sheet.style.setProperty('--hidden', sheetY + 'px');
  sheet.dataset.snap = s;
  body.style.touchAction = s === 'full' ? 'pan-y' : 'none';
}
(function drag() {
  let startY = 0, startSheet = 0, lastY = 0, lastT = 0, vel = 0, active = false, moved = false, fromBody = false;
  const down = e => {
    if (DESKTOP()) return;
    fromBody = e.currentTarget === body;
    if (fromBody && snap === 'full') return; // full sheet scrolls normally
    active = true; moved = false; startY = lastY = e.clientY; startSheet = sheetY; lastT = performance.now(); vel = 0;
  };
  const move = e => {
    if (!active) return;
    if (planDragging) { active = false; return; } // a stop is being dragged: the sheet stays put
    const dy = e.clientY - startY;
    if (!moved && Math.abs(dy) < 6) return;
    if (!moved) { moved = true; sheet.classList.add('dragging'); try { e.target.setPointerCapture?.(e.pointerId); } catch (_) {} }
    const s = snaps();
    sheetY = Math.min(s.low + 40, Math.max(s.full - 20, startSheet + dy));
    sheet.style.setProperty('--y', sheetY + 'px');
    const now = performance.now(); vel = (e.clientY - lastY) / Math.max(1, now - lastT); lastY = e.clientY; lastT = now;
  };
  const up = () => {
    if (!active) return; active = false;
    sheet.classList.remove('dragging');
    if (!moved) return;
    const s = snaps();
    const projected = sheetY + vel * 180;
    const order = ['full', 'mid', 'low'];
    const best = order.reduce((a, b) => Math.abs(s[b] - projected) < Math.abs(s[a] - projected) ? b : a);
    setSnap(best);
    suppressClick = true; setTimeout(() => (suppressClick = false), 50);
  };
  let suppressClick = false;
  [$('#grab'), body].forEach(t => t.addEventListener('pointerdown', down));
  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  body.addEventListener('click', e => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); } }, true);
  $('#grab').addEventListener('click', () => setSnap(snap === 'full' ? 'mid' : snap === 'mid' ? 'full' : 'mid'));
})();
addEventListener('resize', () => setSnap(snap, false));

/* ---------- navigation ---------- */
function show(screen) {
  document.querySelectorAll('.screen').forEach(s => (s.hidden = s.dataset.screen !== screen));
  body.scrollTop = 0;
}
// Wishlist lives inside Plan and Explore inside Home, so the bar stays at four buttons
function markTab() { const cur = { wish: 'plan', explore: 'today' }[tab] || tab; document.querySelectorAll('.tabbar button').forEach(b => b.dataset.tab === cur ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); }
function planSeg(on) { return el('div', { class: 'seg two-seg' }, [['plan', 'Day by day'], ['wish', 'Wishlist']].map(([k, l]) => el('button', { type: 'button', 'aria-pressed': String(k === on), onclick: () => { if (k !== on) go(k); } }, l))); }
function go(t, opts = {}) {
  if (t === 'map') { // the Map tab: full map that follows you, like a maps app
    tab = 'map'; selectedId = null; layers.route.clearLayers(); layers.near.clearLayers();
    markTab();
    if (!live) setLive(true);
    drawPlaces();
    return;
  }
  if (live) setLive(false);
  if (t !== 'detail' && t !== 'search' && t !== 'admin' && t !== 'budget') { tab = t; selectedId = null; layers.route.clearLayers(); }
  markTab();
  if (t !== 'explore') layers.near.clearLayers();
  render(t);
  show(t);
  if (t === 'plan') drawDayRoute();
  if (opts.snap) setSnap(opts.snap); else if (snap === 'low') setSnap('mid');
  drawPlaces();
}
document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.tab === 'map' && live) { following = true; if (me) map.setView([me.lat, me.lon], Math.max(map.getZoom(), 17)); else fitAll(); drawLive(); return; }
  if (b.dataset.tab === tab && !selectedId) { setSnap(snap === 'full' ? 'mid' : 'full'); return; }
  go(b.dataset.tab);
}));
$('#searchOpen').addEventListener('click', () => { prevTab = tab; go('search', { snap: 'full' }); setTimeout(() => $('#q')?.focus(), 350); });
function rerender() { aiFabSync(); const vis = document.querySelector('.screen:not([hidden])')?.dataset.screen || tab; if (vis === 'detail') openDetail(selectedId, true); else if (vis !== 'search' && vis !== 'explore' && vis !== 'admin' && vis !== 'budget') render(vis); drawPlaces(); drawFriends(); }
function render(t) {
  const fn = { today: renderToday, plan: renderPlan, wish: renderWish, explore: renderExplore, me: renderMe, search: renderSearch, admin: renderAdmin, budget: renderBudget }[t];
  if (fn) fn();
}

/* ---------- action sheet ---------- */
function actionSheet(title, opts) {
  const a = $('#actionSheet'), sc = $('#scrim');
  const close = () => { a.hidden = true; sc.hidden = true; };
  a.classList.remove('setup'); setupOpen = false;
  a.replaceChildren(el('h3', {}, title), ...opts.map(o => el('button', { type: 'button', class: 'opt ' + (o.cls || ''), onclick: () => { close(); o.fn(); } }, ic(o.icon), o.label)),
    el('button', { type: 'button', class: 'btn block', onclick: close }, 'Cancel'));
  a.hidden = false; sc.hidden = false; sc.onclick = close;
}
function chooseDay(r, after) {
  const days = tripDays();
  actionSheet(`Add ${r.name}`, [
    { icon: 'heart', label: 'Wishlist, any day', cls: 'wish', fn: () => { addPlace(r, null); after && after(); } },
    ...days.map(d => ({ icon: 'calendar', label: `${dayLabel(d)}${dayStops(d).length ? ` · ${dayStops(d).length} planned` : ''}`, fn: () => { addPlace(r, d); after && after(); } }))
  ]);
}

/* ---------- photos from Wikipedia (free, no key) ---------- */
const photoQueue = []; let photoBusy = false;
function wantPhoto(p) { wantInfo(p); if (p.img === undefined && !photoQueue.includes(p)) { photoQueue.push(p); pumpPhotos(); } }
async function pumpPhotos() {
  if (photoBusy || !photoQueue.length) return;
  photoBusy = true;
  const p = photoQueue.shift();
  try {
    const u = new URLSearchParams({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: haversine(p, NYC) < 60000 ? `${p.name} New York` : p.name, gsrlimit: '1', prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: '640' });
    const j = await getJSON(`${API.wiki}?${u}`);
    const pg = j.query && Object.values(j.query.pages)[0];
    p.img = pg?.thumbnail?.source || '';
    if (!p.blurb && pg?.description) p.blurb = pg.description;
    save(); rerender();
  } catch (e) { /* offline: try again next session */ }
  photoBusy = false;
  setTimeout(pumpPhotos, 250);
}

/* ---------- hero skyline (generated) ---------- */
const skyline = (() => {
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const layer = (base, h, op, w0) => { let x = -10, out = ''; while (x < 420) { const w = w0 + rnd() * w0, hh = h * (.45 + rnd() * .75); out += `<rect x="${x.toFixed(1)}" y="${(base - hh).toFixed(1)}" width="${w.toFixed(1)}" height="${(hh + 40).toFixed(1)}" fill="#fff" opacity="${op}"/>`; if (rnd() > .7) out += `<rect x="${(x + w / 2 - 1).toFixed(1)}" y="${(base - hh - 14).toFixed(1)}" width="2" height="14" fill="#fff" opacity="${op}"/>`; x += w + 2; } return out; };
  return `<svg class="sky" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle cx="318" cy="58" r="30" fill="#fff" opacity=".22"/>${layer(200, 90, .1, 14)}${layer(200, 60, .14, 18)}<path d="M120 200V92h10V70h4V48h3V30h2v18h3v22h4v22h10v108z" fill="#fff" opacity=".2"/>${layer(205, 34, .2, 22)}</svg>`;
})();

/* ---------- TODAY ---------- */
function tripStatus() {
  const days = tripDays(), t = isoToday();
  if (!days.length) return { label: 'Plan your trip', day: null };
  if (t < days[0]) { const n = Math.round((dt(days[0]) - dt(t)) / 864e5); return { label: n === 1 ? 'Tomorrow' : `In ${n} days`, day: days[0] }; }
  if (t > days[days.length - 1]) return { label: 'Trip complete', day: days[days.length - 1] };
  return { label: `Day ${days.indexOf(t) + 1} of ${days.length}`, day: t };
}
/* ---------- finished trips ---------- */
const tripEnded = () => !!S.trip.end && isoToday() > S.trip.end;
const curTrip = () => !!(S.trip.start || S.hotel || S.places.length);
function archiveCurrent() {
  if (!curTrip()) return;
  if (!Array.isArray(S.past)) S.past = [];
  S.past.unshift({ id: Date.now().toString(36), trip: { name: S.trip.name, start: S.trip.start, end: S.trip.end }, hotel: S.hotel, places: S.places, expenses: S.expenses || [], doneAt: isoToday() });
  S.trip = { name: '', start: '', end: '' }; S.hotel = null; S.places = []; S.expenses = []; S.alerted = {}; S.dayStart = {}; S.dayEnd = {}; S.dayDone = {}; selDay = null;
}
function finishTrip() {
  const name = S.trip.name || 'Your trip';
  S.shared = false; // finishing is personal: the group keeps its copy
  archiveCurrent(); save(); go('today'); drawPlaces(); toast(`${name} is complete`);
}
// asked on Home once the end date has passed; "Not yet" waits until tomorrow
function completeCard() {
  if (!tripEnded() || S.trip.askedOn === isoToday()) return null;
  return el('div', { class: 'card form' }, el('h3', { class: 'sec' }, 'Is your trip complete?'),
    el('p', { class: 'sub' }, `${S.trip.name || 'Your trip'} ended on ${shortDate(S.trip.end)}. Marking it complete moves it to Past trips and gives you a fresh start for the next one.`),
    el('div', { class: 'two' }, el('button', { type: 'button', class: 'btn primary', onclick: finishTrip }, ic('check'), 'Yes, it is done'),
      el('button', { type: 'button', class: 'btn', onclick: () => { S.trip.askedOn = isoToday(); save(); rerender(); toast('Okay. Change the end date in Trip if you are staying longer.'); } }, 'Not yet')));
}
function pastList() {
  const past = Array.isArray(S.past) ? S.past : [];
  if (!past.length) return null;
  const open = t => actionSheet(t.trip.name || 'Past trip', [
    { icon: 'calendar', label: curTrip() ? 'Open again (current trip moves to Past trips)' : 'Open again', fn: () => {
      S.shared = false; S.past = S.past.filter(x => x !== t); archiveCurrent();
      S.trip = { ...t.trip, askedOn: isoToday() }; S.hotel = t.hotel; S.places = t.places || []; S.expenses = t.expenses || []; autoBaseline(); save(); go('today'); drawPlaces(); fitAll(); toast('Trip opened again'); } },
    { icon: 'trash', label: 'Delete this trip', fn: () => { (t.places || []).forEach(p => { if (p.file) dropFile(p.file); }); S.past = S.past.filter(x => x !== t); save(); rerender(); toast('Trip deleted'); } }
  ]);
  return el('div', {}, el('h3', { class: 'sec' }, 'Past trips'), el('div', { class: 'list' }, past.map(t => {
    const real = (t.places || []).filter(p => p.type !== 'break'), seen = real.filter(p => p.done).length;
    return el('button', { type: 'button', class: 'row', onclick: () => open(t) }, el('span', { class: 'tile' }, ic('check')),
      el('span', { class: 'txt' }, el('b', {}, t.trip.name || 'Trip'), el('span', {}, [t.trip.start && t.trip.end ? `${shortDate(t.trip.start)} – ${shortDate(t.trip.end)}` : 'No dates', `${real.length} ${real.length === 1 ? 'place' : 'places'}`, seen ? `${seen} visited` : ''].filter(Boolean).join(' · '))));
  })));
}
/* ---------- weather (Open-Meteo: free, no key) ---------- */
const WX = { 0: ['Clear', '☀️'], 1: ['Mostly clear', '🌤️'], 2: ['Partly cloudy', '⛅'], 3: ['Cloudy', '☁️'], 45: ['Fog', '🌫️'], 48: ['Fog', '🌫️'],
  51: ['Light drizzle', '🌦️'], 53: ['Drizzle', '🌦️'], 55: ['Drizzle', '🌦️'], 56: ['Freezing drizzle', '🌧️'], 57: ['Freezing drizzle', '🌧️'],
  61: ['Light rain', '🌧️'], 63: ['Rain', '🌧️'], 65: ['Heavy rain', '🌧️'], 66: ['Freezing rain', '🌧️'], 67: ['Freezing rain', '🌧️'],
  71: ['Light snow', '🌨️'], 73: ['Snow', '🌨️'], 75: ['Heavy snow', '❄️'], 77: ['Snow', '🌨️'], 80: ['Showers', '🌦️'], 81: ['Showers', '🌦️'], 82: ['Heavy showers', '⛈️'],
  85: ['Snow showers', '🌨️'], 86: ['Snow showers', '🌨️'], 95: ['Thunderstorm', '⛈️'], 96: ['Thunderstorm', '⛈️'], 99: ['Thunderstorm', '⛈️'] };
const wxCache = new Map();
const COUNTRIES = 'CA US GB AU NZ IE FR DE ES IT PT NL BE CH AT SE NO DK FI PL CZ GR TR IL AE SA EG ZA NG KE MA IN PK BD LK CN JP KR TH VN MY SG ID PH HK TW MX BR AR CL CO PE JM TT DO'.split(' ');
const countryName = c => { try { return new Intl.DisplayNames(undefined, { type: 'region' }).of(c); } catch (e) { return c; } };
const unitsFor = c => ({ dist: c === 'US' || c === 'GB' ? 'mi' : 'km', temp: c === 'US' ? 'F' : 'C' });
function countrySelect(value) {
  const guess = ((navigator.language || '').split('-')[1] || '').toUpperCase();
  const cur = value || (COUNTRIES.includes(guess) ? guess : '');
  const opts = COUNTRIES.map(c => [c, countryName(c)]).sort((x, y) => x[1].localeCompare(y[1]));
  return el('select', { 'aria-label': 'Country' }, el('option', { value: '', disabled: true, selected: !cur }, 'Choose your country'),
    opts.map(([c, n]) => el('option', { value: c, selected: c === cur }, n)), el('option', { value: 'XX', selected: cur === 'XX' }, 'Somewhere else'));
}
function tzSelect(value) {
  let zones = []; try { zones = Intl.supportedValuesOf('timeZone'); } catch (e) { /* older browsers */ }
  const cur = value || DEVICE_TZ;
  if (cur && !zones.includes(cur)) zones = [cur, ...zones];
  return el('select', { 'aria-label': 'Time zone' }, zones.map(z => el('option', { value: z, selected: z === cur }, z.replace(/_/g, ' '))));
}
function saveHome(country, tz, units) {
  Object.assign(S.settings, { country, tz: tz || DEVICE_TZ }, units || unitsFor(country));
  save(); wxCache.clear();
}
// shown on Home until answered
function homeCard() {
  const c = countrySelect(''), z = tzSelect('');
  return el('form', { class: 'card form', onsubmit: e => { e.preventDefault(); if (!c.value) { toast('Choose your country'); return; } saveHome(c.value, z.value); toast(`Set to ${distUnit()} and °${tempUnit()}`); rerender(); } },
    el('h3', { class: 'sec' }, 'Where are you from?'),
    el('p', { class: 'sub' }, 'So distances, temperatures and times show the way you are used to. You can change this in Trip.'),
    el('label', { class: 'field' }, 'Country', c), el('label', { class: 'field' }, 'Home time zone', z),
    el('button', { type: 'submit', class: 'btn primary block' }, 'Save'));
}
// Trip tab: the same answers, plus manual unit switches
function regionCard() {
  const c = countrySelect(S.settings.country), z = tzSelect(S.settings.tz);
  c.addEventListener('change', () => { saveHome(c.value, z.value); toast(`Set to ${distUnit()} and °${tempUnit()}`); rerender(); });
  z.addEventListener('change', () => { S.settings.tz = z.value; save(); toast('Time zone saved'); });
  const seg = (k, opts) => el('div', { class: 'seg two-seg' }, opts.map(([v, l]) => el('button', { type: 'button', 'aria-pressed': String((k === 'dist' ? distUnit() : tempUnit()) === v), onclick: () => { S.settings[k] = v; save(); wxCache.clear(); rerender(); } }, l)));
  return el('div', { class: 'card form' }, el('h3', { class: 'sec' }, 'Where you are from'),
    el('label', { class: 'field' }, 'Country', c), el('label', { class: 'field' }, 'Home time zone', z),
    el('div', { class: 'field' }, 'Distances', seg('dist', [['km', 'Kilometres'], ['mi', 'Miles']])),
    el('div', { class: 'field' }, 'Temperature', seg('temp', [['C', '°C'], ['F', '°F']])));
}
// while travelling in another time zone, show what time it is at home
function homeTime() {
  const tz = S.settings.tz; if (!tz || !DEVICE_TZ || tz === DEVICE_TZ) return null;
  try { return `Home time ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone: tz })}`; } catch (e) { return null; }
}
function weatherCard(pt, title) {
  const card = el('div', { class: 'wx' });
  if (!pt) {
    card.append(el('div', { class: 'wx-ic' }, '🌤️'), el('div', { class: 'wx-t' }, el('b', {}, 'Local weather'), el('span', {}, 'Turn on location to see the weather and places near you.')),
      el('button', { type: 'button', class: 'btn primary', onclick: () => { if (watchId == null) startLocation(); } }, ic('locate'), 'Turn on'));
    return card;
  }
  const key = `${pt.lat.toFixed(2)},${pt.lon.toFixed(2)},${tempUnit()}`, hit = wxCache.get(key);
  const fill = j => {
    const c = j.current, d = j.daily, [label, icon] = WX[c.weather_code] || ['Weather', '🌡️'], u = tempUnit() === 'F' ? '°F' : '°C';
    const rain = d.precipitation_probability_max?.[0];
    card.replaceChildren(el('div', { class: 'wx-ic' }, icon),
      el('div', { class: 'wx-t' }, el('b', {}, title), el('span', {}, [label, `feels like ${Math.round(c.apparent_temperature)}${u}`, `high ${Math.round(d.temperature_2m_max[0])}° / low ${Math.round(d.temperature_2m_min[0])}°`, rain != null && rain >= 20 ? `${rain}% chance of rain` : ''].filter(Boolean).join(' · '))),
      el('div', { class: 'wx-temp' }, `${Math.round(c.temperature_2m)}${u}`));
  };
  if (hit && Date.now() - hit.t < 20 * 60000) { fill(hit.j); return card; }
  card.append(el('div', { class: 'wx-ic' }, '🌡️'), el('div', { class: 'wx-t' }, el('b', {}, title), el('span', {}, 'Checking the weather…')));
  getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${pt.lat.toFixed(3)}&longitude=${pt.lon.toFixed(3)}&current=temperature_2m,apparent_temperature,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=auto${tempUnit() === 'F' ? '&temperature_unit=fahrenheit' : ''}`)
    .then(j => { wxCache.set(key, { t: Date.now(), j }); if (card.isConnected) fill(j); }, () => { if (card.isConnected) card.querySelector('.wx-t span').textContent = 'Weather is not available right now.'; });
  return card;
}
/* places around a brand new user, before they have planned anything */
let freshCat = 'sights', freshCache = null;
async function freshNearby(box) {
  const o = mePt();
  const chips = el('div', { class: 'chips' }, ['sights', 'food', 'coffee', 'parks'].map(k => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === freshCat), onclick: () => { freshCat = k; freshNearby(box); } }, ic(CATS[k][1]), CATS[k][0])));
  const head = el('div', { class: 'h-row' }, el('h3', { class: 'sec' }, 'Near you'), o ? el('button', { type: 'button', class: 'link', onclick: () => { exploreCat = freshCat; go('explore'); findNearby(); } }, 'See more') : null);
  if (!o) { box.replaceChildren(head, el('div', { class: 'empty' }, el('p', { class: 'sub' }, 'See sights, food and coffee around you once location is on.'),
    el('button', { type: 'button', class: 'btn', onclick: () => { if (watchId == null) startLocation(); } }, ic('locate'), 'Use my location'))); return; }
  const key = `${freshCat}|${o.lat.toFixed(3)},${o.lon.toFixed(3)}`;
  const draw = res => box.replaceChildren(head, chips, res.length ? resultList(res.slice(0, 6), '') : el('p', { class: 'sub' }, 'Nothing close by in this category. Try another.'));
  if (freshCache?.key === key) return draw(freshCache.res);
  box.replaceChildren(head, chips, el('div', { class: 'spin' }, 'Looking around…'));
  try {
    const seen = new Set();
    const res = (await nearbyPlaces(freshCat, o)).filter(r => r.name && r.lat && !seen.has(r.name) && seen.add(r.name)).map(r => ({ ...r, d: haversine(o, r) })).sort((a, b) => a.d - b.d);
    freshCache = { key, res };
    if (box.isConnected && key.startsWith(freshCat + '|')) draw(res);
  } catch (e) { if (box.isConnected) box.replaceChildren(head, chips, el('p', { class: 'sub' }, 'Could not load nearby places just now.')); }
}
function renderToday() {
  const box = document.querySelector('[data-screen=today]');
  const days = tripDays(), st = tripStatus();
  const hero = el('div', { class: 'hero' });
  if (inNYC()) hero.innerHTML = skyline;
  if (!S.trip.start && !S.hotel && !S.places.length) {
    // a new account: nothing planned yet, so start from where the person is
    const hi = new Date().getHours(), who = user ? uname(user.email) : '';
    hero.classList.add('fresh'); hero.innerHTML = '';
    hero.append(el('div', { class: 'eyebrow' }, hi < 12 ? 'Good morning' : hi < 18 ? 'Good afternoon' : 'Good evening'),
      el('h2', {}, who ? `Where to next, ${who}?` : 'Where to next?'),
      el('div', { class: 'meta' }, el('span', {}, 'Plan each day, save places for later, and find your way around.')),
      el('button', { type: 'button', class: 'btn hero-btn', onclick: () => go('me', { snap: 'full' }) }, ic('plus'), 'Create a trip plan'));
    const near = el('div', {});
    box.replaceChildren(...[hero, S.settings.country ? null : homeCard(), weatherCard(mePt(), 'Weather near you'), near, pastList(),
      el('button', { type: 'button', class: 'link center', onclick: loadSample }, 'Not sure where to start? Load a sample trip')].filter(Boolean));
    freshNearby(near);
    return;
  }
  const meta = el('div', { class: 'meta' });
  if (days.length) meta.append(el('span', {}, `${shortDate(days[0])} – ${shortDate(days[days.length - 1])} · ${days.length} days`));
  if (S.hotel) meta.append(el('span', {}, S.hotel.name));
  if (homeTime()) meta.append(el('span', {}, homeTime()));
  if (BANNER_PICS) loadBanner();
  if (BANNER_PICS && bannerUrl && bannerFor === bannerKey()) { hero.innerHTML = ''; hero.classList.add('has-img'); hero.style.backgroundImage = `linear-gradient(180deg,rgba(8,12,16,.12) 0%,rgba(8,12,16,.72) 100%),url("${bannerUrl}")`; }
  hero.append(el('div', { class: 'eyebrow' }, st.label), el('h2', {}, S.trip.name || 'Your trip'), meta);
  if (bannerUrl && bannerCredit && bannerFor === bannerKey()) hero.append(el('span', { class: 'credit' }, bannerCredit));
  if (BANNER_PICS && aiOn()) hero.append(el('button', { type: 'button', class: 'roundbtn herobtn', 'aria-label': 'Make a new banner picture', title: 'New banner picture', onclick: () => makeBanner(false) }, ic('sparkle')));

  const planned = realPlaces().filter(p => p.day).length, wish = S.places.filter(p => !p.day && !p.done).length, done = S.places.filter(p => p.done).length;
  const stat = (n, l) => el('div', { class: 'stat' }, el('b', {}, n), el('span', {}, l));
  hero.append(el('div', { class: 'stats' }, stat(planned, 'Planned'), stat(wish, 'Wishlist'), stat(done, 'Visited')));

  const kids = [hero];
  if (completeCard()) kids.push(completeCard());
  if (!S.settings.country) kids.push(homeCard());
  if (S.hotel) kids.push(weatherCard(hotelPt(), `Weather at ${S.hotel.name || 'your hotel'}`));
  if (budgetHomeCard()) kids.push(budgetHomeCard());
  // up next
  const o = origin();
  const todayStops = st.day ? dayStops(st.day).filter(p => !p.done) : [];
  const next = todayStops[0];
  if (next) {
    wantPhoto(next);
    const d = o ? haversine(o, next) : null;
    kids.push(el('div', { class: 'h-row' }, el('h3', { class: 'sec' }, st.day === isoToday() ? 'Up next' : `First up, ${dt(st.day).toLocaleDateString(undefined, { weekday: 'long' })}`),
      el('button', { type: 'button', class: 'link', onclick: () => { selDay = st.day; go('plan'); } }, 'See day')),
    el('button', { type: 'button', class: 'next', onclick: () => openDetail(next.id) }, photoEl(next),
      el('div', {}, next.time ? el('div', { class: 'time' }, fmtTime(next.time)) : null,
        el('h4', {}, next.name), el('div', { class: 'sub' }, next.blurb || next.address || ''),
        el('div', { class: 'row2' }, d != null ? el('span', { class: 'tag' }, ic('walk'), `${fmtDur(walkSecs(d))} from ${o.label}`) : null, el('span', { class: 'tag day' }, `${todayStops.length} left`)))));
  } else if (days.length) {
    kids.push(el('div', { class: 'empty' }, el('div', { class: 'big' }, ic('calendar')), el('h3', {}, 'Nothing planned yet'),
      el('p', { class: 'sub' }, 'Pick a day and add a few places. Search above or move things from your wishlist.'),
      el('button', { type: 'button', class: 'btn primary', onclick: () => go('plan') }, 'Open plan')));
  }
  // wishlist near
  const near = S.places.filter(p => !p.day && !p.done);
  const no = nearOrigin();
  if (near.length) {
    if (no) near.sort((a, b) => haversine(no, a) - haversine(no, b));
    kids.push(el('div', { class: 'h-row' }, el('h3', { class: 'sec' }, no ? (me ? 'Wishlist near you' : 'Wishlist near your hotel') : 'Your wishlist'),
      el('button', { type: 'button', class: 'link', onclick: () => go('wish') }, 'See all')),
    el('div', { class: 'carousel' }, near.slice(0, 8).map(p => pcard(p, no))));
  }
  kids.push(el('h3', { class: 'sec' }, 'Explore nearby'),
    el('div', { class: 'chips' }, Object.entries(CATS).map(([k, [label, icon]]) => el('button', { type: 'button', class: 'chip', onclick: () => { exploreCat = k; go('explore'); findNearby(); } }, ic(icon), label))));
  if (pastList()) kids.push(pastList());
  if (shownFriends().length) kids.push(el('h3', { class: 'sec' }, `Friends in ${group?.name || 'your group'}`), friendList());
  box.replaceChildren(...kids);
}
function pcard(p, o) {
  wantPhoto(p);
  const ph = photoEl(p);
  if (o) ph.append(el('span', { class: 'dist' }, `${fmtDist(haversine(o, p))}`));
  if (!p.day) ph.append(el('span', { class: 'heart emo' }, emojiOf(p)));
  return el('button', { type: 'button', class: 'pcard' + (p.done ? ' done' : ''), onclick: () => openDetail(p.id) }, ph,
    el('div', { class: 'pbody' }, el('h4', {}, p.name), el('span', { class: 'sub' }, p.done ? 'Visited' : (gLine(p) || p.blurb || p.address || p.cat || '')), byText(p) ? el('span', { class: 'sub who' }, byText(p)) : null));
}

/* ---------- PLAN ---------- */
function renderPlan() {
  const box = document.querySelector('[data-screen=plan]');
  const days = tripDays();
  const addBtn = () => { prevTab = 'plan'; go('search', { snap: 'full' }); };
  const head = el('div', { class: 'h-row' }, el('div', {}, el('h2', { class: 'title' }, 'Plan'), el('p', { class: 'sub' }, (days.length ? `${days.length} days` + (S.trip.name ? ` · ${S.trip.name}` : '') : 'Add your dates to plan by day') + (S.shared && group ? ` · shared with ${group.name}` : ''))),
    el('button', { type: 'button', class: 'btn primary', style: 'min-height:40px;padding:0 14px', onclick: addBtn }, ic('plus'), 'Add'));
  if (!days.length) {
    box.replaceChildren(head, planSeg('plan'), el('div', { class: 'empty' }, el('div', { class: 'big' }, ic('calendar')), el('h3', {}, 'When are you going?'),
      el('p', { class: 'sub' }, 'Set your arrival and leaving dates to get a day-by-day plan.'),
      el('button', { type: 'button', class: 'btn primary', onclick: () => go('me', { snap: 'full' }) }, 'Add dates')));
    return;
  }
  if (!selDay || !days.includes(selDay)) selDay = days.includes(isoToday()) ? isoToday() : days[0];
  const pills = el('div', { class: 'days' }, days.map(d => el('button', { type: 'button', class: 'daypill' + (dayStops(d).length ? ' has' : ''), 'aria-pressed': String(d === selDay), onclick: () => { selDay = d; renderPlan(); drawDayRoute(); } },
    el('small', {}, dt(d).toLocaleDateString(undefined, { weekday: 'short' })), el('b', {}, dt(d).getDate()), el('i', {}))));
  const items = dayItems(selDay), stops = dayStops(selDay), H = hotelPt();
  const tl = el('div', { class: 'timeline' });
  if (H) tl.append(hotelRow(selDay === days[0] ? 'Arrive and start at your hotel' : 'Start at your hotel'));
  let prev = H, n = 0, total = 0;
  items.forEach(p => {
    if (p.type === 'break') {
      if (prev && prev !== H) { tl.append(leg(prev, H)); total += haversine(prev, H); }
      tl.append(el('button', { type: 'button', class: 'stop brk', 'data-id': p.id, onclick: () => breakMenu(p) },
        el('div', { class: 'rail' }, el('span', { class: 'num' }, ic('bed'))),
        el('div', { class: 'scard' }, el('div', { class: 'photo', style: `--g:${look('hotel')[1]}` }, ic('bed')),
          el('div', {}, p.time ? el('div', { class: 'time' }, fmtTime(p.time)) : null, el('h4', {}, 'Break at the hotel'), el('div', { class: 'sub' }, p.notes || 'Rest, change, recharge')))));
      prev = H; return;
    }
    wantPhoto(p); n++;
    if (prev) { tl.append(leg(prev, p)); total += haversine(prev, p); }
    tl.append(el('button', { type: 'button', class: 'stop' + (p.done ? ' done' : ''), 'data-id': p.id, onclick: () => openDetail(p.id) },
      el('div', { class: 'rail' }, el('span', { class: 'num' }, p.done ? '✓' : n)),
      el('div', { class: 'scard' }, photoEl(p), el('div', {}, p.time ? el('div', { class: 'time' }, fmtTime(p.time), p.booked ? el('span', { class: 'bk' }, p.guests ? `Booked · ${p.guests}` : 'Booked') : null) : p.booked ? el('div', { class: 'time' }, el('span', { class: 'bk' }, 'Booked, no time yet')) : null, el('h4', {}, p.name), el('div', { class: 'sub' }, p.notes || p.aiNote || p.blurb || p.address || ''), p.dwell && aiOn() ? el('div', { class: 'sub stay' }, `About ${fmtDur(p.dwell * 60)} here`) : null, byText(p) ? el('div', { class: 'sub who' }, byText(p)) : null,
        p.time && closedAt(p, selDay, toMin(p.time)) ? el('div', { class: 'sub closed' }, `Looks closed at ${fmtTime(p.time)} (${closedAt(p, selDay, toMin(p.time))})`) : null))));
    prev = p;
  });
  if (H && prev && prev !== H) { tl.append(leg(prev, H)); total += haversine(prev, H); tl.append(hotelRow('Back to your hotel')); }
  if (items.length > 1) { dragPlan(tl, selDay); tl.append(el('p', { class: 'sub draghint' }, 'Hold a stop and drag it to change the order.')); }
  const wishCount = S.places.filter(p => !p.day && !p.done).length;
  const kids = [head, planSeg('plan'), pills, el('div', { class: 'h-row' }, el('h3', { class: 'sec' }, dayLabel(selDay)),
    stops.length ? el('span', { class: 'sub', style: 'white-space:nowrap' }, `${fmtDist(total * GRID)} · ${fmtDur(walkSecs(total))} on foot`) : null)];
  const startIn = el('input', { type: 'time', value: (S.dayStart || {})[selDay] || '', 'aria-label': 'Start time', onchange: e => { if (!S.dayStart) S.dayStart = {}; if (e.target.value) S.dayStart[selDay] = e.target.value; else delete S.dayStart[selDay]; save(); if (!autoOn() && stops.length) toast('Tap Best order to plan from this time'); } });
  const autoIn = el('input', { type: 'checkbox', checked: autoOn(), onchange: e => { S.settings.auto = e.target.checked; save(); if (e.target.checked && stops.length) optimizeDay(selDay, S.settings.autoMode || 'foot', true); toast(e.target.checked ? 'The app will order each day for you' : 'Automatic ordering is off'); } });
  // travel days: on the way in you start when you reach the hotel, on the way out you have a time to leave by
  const firstDay = selDay === days[0], lastDay = selDay === days[days.length - 1] && days.length > 1;
  const endIn = el('input', { type: 'time', value: (S.dayEnd || {})[selDay] || '', 'aria-label': 'Leave by', onchange: e => { if (!S.dayEnd) S.dayEnd = {}; if (e.target.value) S.dayEnd[selDay] = e.target.value; else delete S.dayEnd[selDay]; save(); renderPlan(); } });
  const doneAt = (S.dayDone || {})[selDay], mustGo = (S.dayEnd || {})[selDay];
  kids.push(el('div', { class: 'card dayset' },
    el('label', { class: 'field' }, firstDay ? (H ? 'I get to my hotel at' : 'I arrive at') : 'I head out at', startIn),
    firstDay ? el('p', { class: 'sub' }, 'Travelling in that day? Put the time you expect to arrive after your flight, train or drive. The day is planned from then.') : null,
    lastDay ? el('label', { class: 'field' }, 'I have to leave for home by', endIn) : null,
    lastDay && mustGo && doneAt && stops.length && doneAt > mustGo ? el('p', { class: 'err' }, `This plan finishes around ${fmtTime(doneAt)}, after you need to leave at ${fmtTime(mustGo)}. Drop a stop or start earlier.`) : null,
    el('label', { class: 'switch' }, 'Order my day automatically', autoIn),
    el('div', { class: 'two' }, el('button', { type: 'button', class: 'btn', onclick: planTripMenu }, ic('sparkle'), 'Plan my whole trip'),
      el('button', { type: 'button', class: 'btn', disabled: !tripUndo, onclick: undoPlanTrip }, 'Undo'))));
  if (aiCard(selDay)) kids.push(aiCard(selDay));
  if (stops.length >= 2) kids.push(el('div', { class: 'two' },
    el('button', { type: 'button', class: 'btn primary', onclick: () => optimizeMenu(selDay) }, ic('sparkle'), 'Best order'),
    el('button', { type: 'button', class: 'btn', disabled: !H, onclick: () => addBreak(selDay) }, ic('bed'), 'Hotel break')));
  if (!H && stops.length) kids.push(el('p', { class: 'sub' }, 'Add your hotel in the Trip tab so each day starts and ends there.'));
  kids.push(tl);
  kids.push(stops.length
    ? el('div', { class: 'two' }, el('button', { type: 'button', class: 'btn', onclick: addBtn }, ic('search'), 'Add place'),
      el('button', { type: 'button', class: 'btn', disabled: !wishCount, onclick: pickFromWishlist }, ic('heart'), 'From wishlist'))
    : el('div', { class: 'empty' }, el('div', { class: 'big' }, ic('pin')), el('h3', {}, `Nothing on ${dt(selDay).toLocaleDateString(undefined, { weekday: 'long' })} yet`),
      el('p', { class: 'sub' }, 'Add a few places, then tap Best order and the app sorts them into the shortest loop from your hotel.'),
      el('div', { class: 'two', style: 'width:100%' }, el('button', { type: 'button', class: 'btn primary', onclick: addBtn }, 'Search'),
        el('button', { type: 'button', class: 'btn', disabled: !wishCount, onclick: pickFromWishlist }, 'From wishlist'))));
  box.replaceChildren(...kids);
}
function hotelRow(label) {
  return el('button', { type: 'button', class: 'hotelrow', onclick: () => focus([S.hotel.lat, S.hotel.lon], 16) },
    el('span', { class: 'hic' }, ic('bed')), el('div', {}, el('b', {}, S.hotel.name || 'Hotel'), el('span', { class: 'sub' }, label)));
}
function leg(a, b) {
  const d = haversine(a, b), w = walkSecs(d);
  if (d < 30) return el('div', { class: 'leg' }, el('span', { class: 'line' }), el('span', {}, ''));
  const far = w > 25 * 60;
  return el('div', { class: 'leg' }, el('span', { class: 'line' }),
    el('span', {}, ic(far ? 'train' : 'walk'), far ? `${fmtDist(d * GRID)} · subway or cab, about ${fmtDur(d * GRID / 6 + 300)}` : `${fmtDur(w)} walk · ${fmtDist(d * GRID)}`));
}
/* draw the day's loop on the map: hotel -> stops -> hotel */
function drawDayRoute() {
  layers.route.clearLayers();
  const H = hotelPt(), pts = [];
  if (H) pts.push([H.lat, H.lon]);
  dayItems(selDay).forEach(p => pts.push(p.type === 'break' && H ? [H.lat, H.lon] : [p.lat, p.lon]));
  if (H && pts.length > 1) pts.push([H.lat, H.lon]);
  if (pts.length > 1) L.polyline(pts, { color: '#1f9d6b', weight: 4, opacity: .75, dashArray: '2 9', lineCap: 'round' }).addTo(layers.route);
  fit(pts);
}

/* ---------- best order (route optimisation) ---------- */
// Each run of stops between hotel visits is solved as a loop that starts and ends at the hotel:
// nearest-neighbour to start, then 2-opt to remove crossings (which is what causes back-and-forth).
async function costMatrix(pts, profile) {
  const fallback = () => pts.map(a => pts.map(b => walkSecs(haversine(a, b)) * (profile === 'car' ? WALK / 5.5 : 1)));
  if (pts.length > 25) return { m: fallback(), real: false };
  try {
    const coords = pts.map(p => `${p.lon},${p.lat}`).join(';');
    const j = await getJSON(`https://routing.openstreetmap.de/routed-${profile}/table/v1/driving/${coords}?annotations=duration`);
    if (!j.durations || j.durations.some(r => r.some(v => v == null))) throw 0;
    return { m: j.durations, real: true };
  } catch (e) { return { m: fallback(), real: false }; }
}
function solveLoop(m, n, fixedStart, fixedEnd) {
  // nodes 1..n are stops; 0 is the hotel (start/end) when fixedStart/fixedEnd
  const todo = new Set(Array.from({ length: n }, (_, i) => i + 1));
  const order = [];
  let cur = fixedStart ? 0 : [...todo][0];
  if (!fixedStart) { todo.delete(cur); order.push(cur); }
  while (todo.size) { let best = null; for (const k of todo) if (best == null || m[cur][k] < m[cur][best]) best = k; todo.delete(best); order.push(best); cur = best; }
  const cost = o => { let c = 0, prev = fixedStart ? 0 : null; for (const k of o) { if (prev != null) c += m[prev][k]; prev = k; } if (fixedEnd) c += m[prev][0]; return c; };
  let improved = true, bestCost = cost(order);
  while (improved) {
    improved = false;
    for (let i = 0; i < order.length - 1; i++) for (let j = i + 1; j < order.length; j++) {
      const cand = order.slice(0, i).concat(order.slice(i, j + 1).reverse(), order.slice(j + 1));
      const c = cost(cand);
      if (c < bestCost - 1e-6) { order.splice(0, order.length, ...cand); bestCost = c; improved = true; }
    }
  }
  return order;
}
function optimizeMenu(day) {
  actionSheet('Find the best order', [
    { icon: 'walk', label: 'Best for walking', fn: () => { S.settings.autoMode = 'foot'; optimizeDay(day, 'foot'); } },
    { icon: 'car', label: 'Best for driving or Uber', fn: () => { S.settings.autoMode = 'car'; optimizeDay(day, 'car'); } }
  ]);
}
const isBooked = p => !!(p && p.booked && p.time && p.type !== 'break');
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const toHM = n => { n = Math.max(0, Math.min(23 * 60 + 55, Math.round(n / 5) * 5)); return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
const DWELL = 75, DWELL_BOOKED = 90, BREAK_MIN = 60, DAY_START = 9 * 60; // minutes
// best part of the day for a stop (from the AI helper), as [earliest, latest] arrival in minutes. Missing it costs a little,
// so dinner lands in the evening when the route allows, but it never beats a confirmed booking.
const BEST_WIN = { morning: [0, 12 * 60], midday: [11 * 60, 14 * 60], afternoon: [12 * 60, 17 * 60 + 30], evening: [17 * 60, 24 * 60] };
/* Order one stretch of the day (between hotel visits). Confirmed bookings are fixed points in time order; the other
   stops are slotted in where they add the least travel without making you late for a booking, then each gap is
   untangled with 2-opt. m is the travel matrix in seconds, node 0 is the hotel when there is one. */
function planSegment(seg, m, hasHotel, clock0, keep) {
  const node = p => seg.indexOf(p) + (hasHotel ? 1 : 0);
  const anchors = seg.filter(isBooked).sort((x, y) => x.time.localeCompare(y.time));
  const flex = seg.filter(p => !isBooked(p));
  const travel = (a, b) => (a == null || b == null ? 0 : m[a][b] / 60);
  // walk the sequence against the clock: returns arrival minutes per stop and how late each booking would be
  const sim = seq => {
    let t = clock0, prev = hasHotel ? 0 : null, late = 0, off = 0; const arr = [];
    for (const p of seq) {
      t += travel(prev, node(p)); arr.push(t);
      if (isBooked(p)) { late += Math.max(0, t - toMin(p.time) - 5); t = Math.max(t, toMin(p.time)) + (p.dwell || DWELL_BOOKED); }
      else { const w = BEST_WIN[p.best]; if (w) off += Math.max(0, w[0] - t, t - w[1]); if (planDay && closedAt(p, planDay, t)) off += 240; t += p.dwell || DWELL; }
      prev = node(p);
    }
    return { arr, late, off, end: t + (hasHotel ? travel(prev, 0) : 0) };
  };
  const dist = seq => { let c = 0, prev = hasHotel ? 0 : null; for (const p of seq) { c += travel(prev, node(p)); prev = node(p); } return c + (hasHotel ? travel(prev, 0) : 0); };
  if (keep) return { seq: seg.slice(), ...sim(seg) }; // order set by hand: only work out the times
  let seq = anchors.slice();
  // place far-away stops first so the cheap ones fill in around them
  const base = hasHotel ? 0 : (anchors[0] ? node(anchors[0]) : null);
  flex.slice().sort((x, y) => travel(base, node(y)) - travel(base, node(x))).forEach(f => {
    let best = null;
    for (let i = 0; i <= seq.length; i++) {
      const cand = seq.slice(0, i).concat(f, seq.slice(i)), r = sim(cand);
      const score = r.late * 1000 + dist(cand) + r.off * 0.4; // being late for a booking is far worse than extra travel
      if (!best || score < best.score) best = { score, cand };
    }
    seq = best.cand;
  });
  // 2-opt inside each gap between bookings (bookings never move)
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < seq.length - 1; i++) for (let j = i + 1; j < seq.length; j++) {
      if (seq.slice(i, j + 1).some(isBooked)) continue;
      const cand = seq.slice(0, i).concat(seq.slice(i, j + 1).reverse(), seq.slice(j + 1));
      const sc = sim(cand), ss = sim(seq);
      if (dist(cand) + sc.off * 0.4 < dist(seq) + ss.off * 0.4 - 1e-6 && sc.late <= ss.late) { seq = cand; improved = true; }
    }
  }
  return { seq, ...sim(seq) };
}
async function optimizeDay(day, profile, quiet) {
  const H = hotelPt();
  const items = dayItems(day);
  // split at hotel breaks; each stretch is planned on its own
  const segs = [[]]; const breaks = [];
  items.forEach(p => { if (p.type === 'break') { breaks.push(p); segs.push([]); } else segs[segs.length - 1].push(p); });
  const anyBooked = items.some(isBooked), ds = (S.dayStart || {})[day];
  // with a start time (or in automatic mode) every stop gets an arrival time, not just days with bookings
  const timed = anyBooked || !!ds || !!quiet;
  // a day the person put in order by hand keeps that order when it is re-timed on its own; asking for the best order resets it
  if (!quiet && S.dayHand) delete S.dayHand[day];
  const hand = !!(quiet && S.dayHand && S.dayHand[day]);
  const orderBefore = items.map(p => p.id).join();
  if (!quiet) toast(anyBooked ? 'Planning around your bookings…' : 'Finding the shortest route…');
  await Promise.all(items.slice(0, 12).map(fetchHours)); // so the plan can steer around closed hours
  planDay = day;
  const legSum = async seq => { // total time of hotel -> seq -> hotel
    let t = 0;
    for (const seg of seq) { const pts = (H ? [H] : []).concat(seg); if (pts.length < 2) continue; const { m } = await costMatrix(pts, profile); let prev = 0; for (let i = 1; i < pts.length; i++) { t += m[prev][i]; prev = i; } if (H) t += m[prev][0]; }
    return t;
  };
  const before = await legSum(segs);
  let usedReal = true;
  const newSegs = [], lateFor = [];
  // the day starts at 9, or earlier if the first booking needs it
  const firstBooked = items.filter(isBooked).map(p => toMin(p.time)).sort((a, b) => a - b)[0];
  let clock = ds ? toMin(ds) : firstBooked != null ? Math.min(DAY_START, firstBooked - 45) : DAY_START;
  for (let si = 0; si < segs.length; si++) {
    const seg = segs[si];
    const pts = (H ? [H] : []).concat(seg);
    if (!seg.length) newSegs.push(seg);
    else if (!timed) {
      if (seg.length < 2) newSegs.push(seg);
      else {
        const { m, real } = await costMatrix(pts, profile); usedReal = usedReal && real;
        if (H) newSegs.push(solveLoop(m, seg.length, true, true).map(k => seg[k - 1]));      // node 0 is the hotel
        else newSegs.push([seg[0], ...solveLoop(m, seg.length - 1, true, false).map(k => seg[k])]); // no hotel: keep first stop as start
      }
    } else {
      const { m, real } = await costMatrix(pts, profile); usedReal = usedReal && real;
      const r = planSegment(seg, m, !!H, clock, hand);
      newSegs.push(r.seq);
      r.seq.forEach((p, i) => {
        if (isBooked(p)) { const late = Math.round(r.arr[i] - toMin(p.time)); if (late > 5) lateFor.push({ p, late }); }
        else p.time = toHM(r.arr[i]); // estimated arrival, so the day reads in order
      });
      clock = r.end;
    }
    const br = breaks[si];
    if (br && timed) { if (br.time && toMin(br.time) > clock) clock = toMin(br.time); else br.time = toHM(clock); clock += BREAK_MIN; }
  }
  if (timed) { if (!S.dayDone) S.dayDone = {}; S.dayDone[day] = toHM(clock); }
  const after = await legSum(newSegs);
  const ordered = []; newSegs.forEach((sg, i) => { ordered.push(...sg); if (breaks[i]) ordered.push(breaks[i]); });
  // write back: keep other days in place, put this day's items in the new order where they were
  const slots = S.places.map((p, i) => p.day === day ? i : -1).filter(i => i >= 0);
  slots.forEach((slot, i) => { S.places[slot] = ordered[i]; });
  const saved = before - after;
  const how = profile === 'foot' ? 'walking' : 'driving';
  let timesOk = true;
  if (!timed) {
    // keep the same time slots, moved along with the new order (10:00 stays the first stop, and so on)
    const realOrder = ordered.filter(p => p.type !== 'break');
    const slotsT = realOrder.map(p => p.time).filter(Boolean).sort();
    if (slotsT.length === realOrder.length) realOrder.forEach((p, i) => { p.time = slotsT[i]; });
    else if (slotsT.length) timesOk = realOrder.filter(p => p.time).every((p, i, a) => i === 0 || p.time >= a[i - 1].time);
  }
  autoSig[day] = daySig(day); // this plan is the answer for the day as it stands
  save(); if (!quiet) { renderPlan(); drawDayRoute(); } else if (!selectedId) { rerender(); if (tab === 'plan') drawDayRoute(); }
  else { const open = S.places.find(x => x.id === selectedId); if (open && open.day === day && !typing() && !document.querySelector('[data-screen=detail]').hidden) openDetail(selectedId, true); } // the open place shows its new time
  drawPlaces();
  if (quiet) {
    if (lateFor.length) toast(`Tight day: you would reach ${lateFor[0].p.name} about ${lateFor[0].late} min after your booking.`);
    else if (ordered.map(p => p.id).join() !== orderBefore) toast(`${dayLabel(day)} reordered for the shortest route`);
    return;
  }
  if (lateFor.length) toast(`Tight day: you would reach ${lateFor[0].p.name} about ${lateFor[0].late} min after your booking. Move or drop a stop.`);
  else if (anyBooked) toast(`Planned around ${items.filter(isBooked).length === 1 ? 'your booking' : 'your bookings'}. Times on other stops are estimates.`);
  else toast(saved > 60 ? `New order saves about ${fmtDur(saved)} of ${how}${timesOk ? '' : '. Check your times'}` : `This is already the best order for ${how}`);
  if (!usedReal) console.info('Best order used straight-line distances (routing server unavailable).');
}

/* ---------- offline ----------
   The plan already lives on the device. "Save for offline" also keeps the map around the hotel and the stops (free
   CARTO/OpenStreetMap tiles, a small area only, as their terms ask) and copies of booking files. sw.js serves them
   when there is no signal. */
const OFF_CACHE = 'trailhead-offline', OFF_MAX = 260;
const offInfo = () => { try { return JSON.parse(localStorage.getItem('trailhead.offline')) || null; } catch (e) { return null; } };
const offlineFile = async path => { try { return await (await caches.open(OFF_CACHE)).match(`/offline-file/${path}`); } catch (e) { return null; } };
function offlineTiles() {
  const pts = [S.hotel, ...S.places.filter(p => p.type !== 'break')].filter(p => p && p.lat != null);
  if (!pts.length) return [];
  const pad = 0.006; // roughly 600 m around everything
  const b = { n: Math.max(...pts.map(p => p.lat)) + pad, s: Math.min(...pts.map(p => p.lat)) - pad, e: Math.max(...pts.map(p => p.lon)) + pad, w: Math.min(...pts.map(p => p.lon)) - pad };
  const tx = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z), ty = (lat, z) => Math.floor((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z);
  const at = z => { const out = []; for (let x = tx(b.w, z); x <= tx(b.e, z); x++) for (let y = ty(b.n, z); y <= ty(b.s, z); y++) out.push([z, x, y]); return out; };
  let list = [];
  for (let z = 12; z <= 16; z++) { const more = at(z); if (list.length + more.length > OFF_MAX) break; list = list.concat(more); } // most detail that fits
  return list;
}
async function saveOffline(status) {
  if (!('caches' in window)) { toast('This browser cannot save for offline use'); return; }
  const say = t => { if (status) status.textContent = t; };
  const cache = await caches.open(OFF_CACHE), style = darkMQ.matches ? 'dark_all' : 'rastertiles/voyager';
  const tiles = offlineTiles(); let got = 0, files = 0;
  for (let i = 0; i < tiles.length; i += 6) {
    await Promise.all(tiles.slice(i, i + 6).map(async ([z, x, y]) => {
      const u = `https://a.basemaps.cartocdn.com/${style}/${z}/${x}/${y}.png`;
      try { const r = await fetch(u, { mode: 'cors' }); if (r.ok) { await cache.put(u, r); got++; } } catch (e) { /* skip this tile */ }
    }));
    say(`Saving the map… ${Math.min(i + 6, tiles.length)} of ${tiles.length}`);
  }
  const withFiles = S.places.filter(p => p.file && p.file.path);
  for (const p of withFiles) {
    try {
      say(`Saving booking files… ${files + 1} of ${withFiles.length}`);
      const { data } = await sb.storage.from(BUCKET).createSignedUrl(p.file.path, 300);
      const r = data?.signedUrl ? await fetch(data.signedUrl) : null;
      if (r && r.ok) { await cache.put(`/offline-file/${p.file.path}`, new Response(await r.blob(), { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } })); files++; }
    } catch (e) { /* skip this file */ }
  }
  try { localStorage.setItem('trailhead.offline', JSON.stringify({ t: Date.now(), tiles: got, files, trip: S.trip.name || '' })); } catch (e) { /* full */ }
  toast(got || files ? 'Saved for offline use' : 'Could not save. Check your connection.'); rerender();
}
async function clearOffline() { try { await caches.delete(OFF_CACHE); localStorage.removeItem('trailhead.offline'); } catch (e) { /* nothing saved */ } toast('Offline copy removed'); rerender(); }
function offlineCard() {
  const info = offInfo(), status = el('p', { class: 'sub' }, info
    ? `Saved ${ago(info.t)}: your plan, ${info.tiles} map ${info.tiles === 1 ? 'piece' : 'pieces'}${info.files ? ` and ${info.files} booking ${info.files === 1 ? 'file' : 'files'}` : ''}. Save again after you change the trip.`
    : 'Your plan is always kept on this device. Saving also keeps the map around your hotel and stops, and your booking files, for when there is no signal.');
  const can = !!(S.hotel || S.places.length);
  return el('div', { class: 'card form' }, el('h3', { class: 'sec' }, 'Use without signal'), status,
    el('div', { class: 'two' }, el('button', { type: 'button', class: 'btn primary', disabled: !can || !navigator.onLine, onclick: e => { e.currentTarget.disabled = true; saveOffline(status); } }, ic('download'), info ? 'Save again' : 'Save for offline'),
      el('button', { type: 'button', class: 'btn', disabled: !info, onclick: clearOffline }, 'Remove')),
    can ? null : el('p', { class: 'sub' }, 'Add your hotel or a few places first.'));
}

/* ---------- budget ----------
   Spending is logged in whatever currency was paid and shown in the home currency (rates: frankfurter, free, no key). */
const CURS = ['USD', 'CAD', 'EUR', 'GBP', 'MXN', 'JPY', 'AUD', 'NZD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'TRY', 'AED', 'INR', 'CNY', 'KRW', 'THB', 'SGD', 'HKD', 'BRL', 'ZAR'];
const EURO = 'FR DE ES IT PT NL BE AT FI IE GR'.split(' ');
const CUR_OF = { CA: 'CAD', US: 'USD', GB: 'GBP', AU: 'AUD', NZ: 'NZD', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', CZ: 'CZK', TR: 'TRY', AE: 'AED', IN: 'INR', CN: 'CNY', JP: 'JPY', KR: 'KRW', TH: 'THB', SG: 'SGD', HK: 'HKD', MX: 'MXN', BR: 'BRL', ZA: 'ZAR' };
const homeCur = () => S.settings.cur || (EURO.includes(S.settings.country) ? 'EUR' : CUR_OF[S.settings.country]) || 'USD';
const money = (n, cur) => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2 }).format(n); } catch (e) { return `${n.toFixed(2)} ${cur}`; } };
let fx = (() => { try { return JSON.parse(localStorage.getItem('trailhead.fx')) || null; } catch (e) { return null; } })();
async function loadFx() {
  const base = homeCur();
  if (fx && fx.base === base && Date.now() - fx.t < 12 * 3600e3) return;
  for (const u of [`https://api.frankfurter.dev/v1/latest?base=${base}`, `https://api.frankfurter.app/latest?from=${base}`, `https://open.er-api.com/v6/latest/${base}`]) {
    try { const j = await getJSON(u); if (j && j.rates) { fx = { base, t: Date.now(), rates: { ...j.rates, [base]: 1 } }; try { localStorage.setItem('trailhead.fx', JSON.stringify(fx)); } catch (e) { /* full */ } return; } } catch (e) { /* try the next one */ }
  }
}
// amount in the home currency, or null when no rate is known yet
const toHome = x => (x.cur === homeCur() ? x.amount : fx && fx.base === homeCur() && fx.rates[x.cur] ? x.amount / fx.rates[x.cur] : null);
const myLabel = () => (user ? uname(user.email) : 'Me');
// in a group, every place and expense remembers who put it there
const inGroup = () => !!S.shared || members.length > 1;
const byText = x => (inGroup() && x && x.by0 ? (x.by0 === myLabel() ? 'Added by you' : `Added by ${x.by0}`) : '');
const budgetPeople = () => { const names = members.map(m => m.name).filter(Boolean); return names.length > 1 ? names : [myLabel()]; };
function budgetTotals() {
  const list = S.expenses || []; let total = 0, missing = 0; const perDay = {}, bal = {};
  list.forEach(x => {
    const h = toHome(x); if (h == null) { missing++; return; }
    total += h; perDay[x.day || ''] = (perDay[x.day || ''] || 0) + h;
    const among = x.among && x.among.length ? x.among : [x.by];
    bal[x.by] = (bal[x.by] || 0) + h; among.forEach(n => { bal[n] = (bal[n] || 0) - h / among.length; });
  });
  return { total, perDay, bal, missing };
}
function budgetHomeCard() {
  if (!curTrip() && !(S.expenses || []).length) return null;
  const t = budgetTotals(), n = (S.expenses || []).length;
  return el('button', { type: 'button', class: 'wx budgetcard', onclick: () => { prevTab = tab; go('budget', { snap: 'full' }); } },
    el('div', { class: 'wx-ic' }, '💳'), el('div', { class: 'wx-t' }, el('b', {}, 'Trip spending'), el('span', {}, n ? `${n} ${n === 1 ? 'expense' : 'expenses'} so far` : 'Log what you spend and split it with your group')),
    el('div', { class: 'wx-temp', style: 'font-size:20px' }, n ? money(t.total, homeCur()) : 'Add'));
}
function renderBudget() {
  const box = document.querySelector('[data-screen=budget]'); if (!box) return;
  loadFx().then(() => { if (!box.hidden && !box.dataset.fx) { box.dataset.fx = '1'; renderBudget(); } });
  const people = budgetPeople(), days = tripDays(), home = homeCur(), t = budgetTotals();
  const list = (S.expenses || []).slice().sort((x, y) => (y.day || '').localeCompare(x.day || '') || y.id.localeCompare(x.id));
  const f = (label, input) => el('label', { class: 'field' }, label, input);
  const what = el('input', { type: 'text', maxlength: '60', placeholder: 'Dinner, tickets, taxi…', required: true });
  const amt = el('input', { type: 'number', min: '0', step: '0.01', inputmode: 'decimal', placeholder: '0.00', required: true });
  const lastCur = list[0] ? list[0].cur : home;
  const cur = el('select', {}, CURS.map(c => el('option', { value: c, selected: c === lastCur }, c)));
  const today = isoToday(), defDay = days.includes(today) ? today : (days[0] || '');
  const day = el('select', {}, el('option', { value: '' }, 'No day'), days.map(d => el('option', { value: d, selected: d === defDay }, dayLabel(d))));
  const by = el('select', {}, people.map(n => el('option', { value: n, selected: n === myLabel() }, n)));
  const among = new Set(people);
  const amongBox = el('div', { class: 'chips wrap' }, people.map(n => el('button', { type: 'button', class: 'chip', 'aria-pressed': 'true', onclick: e => { if (among.has(n)) { if (among.size > 1) among.delete(n); } else among.add(n); e.currentTarget.setAttribute('aria-pressed', String(among.has(n))); } }, n)));
  const form = el('form', { class: 'card form', onsubmit: e => {
    e.preventDefault(); const v = parseFloat(amt.value); if (!(v > 0)) { toast('Enter an amount'); return; }
    if (!S.expenses) S.expenses = [];
    S.expenses.push({ id: uid(), day: day.value, what: what.value.trim(), amount: Math.round(v * 100) / 100, cur: cur.value, by: by.value, among: [...among], ...(user ? { by0: myLabel() } : {}) });
    save(); delete box.dataset.fx; renderBudget(); toast('Expense added');
  } }, el('h3', { class: 'sec' }, 'Add an expense'), f('What was it for?', what), el('div', { class: 'two' }, f('Amount', amt), f('Currency', cur)), f('Day', day),
    people.length > 1 ? f('Paid by', by) : null, people.length > 1 ? el('div', { class: 'field' }, 'Split between', amongBox) : null,
    el('button', { type: 'submit', class: 'btn primary block' }, 'Add expense'));
  const homeSel = el('select', { 'aria-label': 'Home currency', onchange: e => { S.settings.cur = e.target.value; save(); fx = null; delete box.dataset.fx; renderBudget(); } }, CURS.map(c => el('option', { value: c, selected: c === home }, c)));
  const kids = [el('div', { class: 'h-row' }, el('h2', { class: 'title' }, 'Spending'), el('button', { type: 'button', class: 'link', onclick: () => go(prevTab === 'budget' ? 'today' : prevTab) }, 'Done')),
    el('div', { class: 'card form' }, el('div', { class: 'h-row' }, el('div', {}, el('p', { class: 'sub' }, 'Total so far'), el('h2', { class: 'title' }, money(t.total, home))), el('label', { class: 'field', style: 'width:110px' }, 'Shown in', homeSel)),
      t.missing ? el('p', { class: 'sub' }, `${t.missing} ${t.missing === 1 ? 'expense is' : 'expenses are'} in another currency and will be added once exchange rates load.`) : null,
      days.filter(d => t.perDay[d]).length ? el('div', { class: 'list' }, days.filter(d => t.perDay[d]).map(d => el('div', { class: 'row' }, el('span', { class: 'txt' }, el('b', {}, dayLabel(d))), el('b', {}, money(t.perDay[d], home))))) : null)];
  if (people.length > 1) {
    const rows = people.map(n => [n, Math.round((t.bal[n] || 0) * 100) / 100]);
    kids.push(el('div', { class: 'card form' }, el('h3', { class: 'sec' }, 'Who owes what'),
      el('div', { class: 'list' }, rows.map(([n, v]) => el('div', { class: 'row' }, el('span', { class: 'tile' }, n[0].toUpperCase()), el('span', { class: 'txt' }, el('b', {}, n), el('span', {}, Math.abs(v) < 0.01 ? 'All square' : v > 0 ? 'Gets back' : 'Owes')), el('b', {}, Math.abs(v) < 0.01 ? '' : money(Math.abs(v), home))))),
      S.shared ? null : el('p', { class: 'sub' }, 'Turn on "Plan together" in your trip group so everyone sees the same expenses.')));
  }
  kids.push(form);
  if (list.length) kids.push(el('h3', { class: 'sec' }, 'Expenses'), el('div', { class: 'list' }, list.map(x => {
    const h = toHome(x), share = x.among && x.among.length > 1 ? `split ${x.among.length} ways` : '';
    return el('button', { type: 'button', class: 'row', onclick: () => actionSheet(x.what, [{ icon: 'trash', label: 'Delete this expense', fn: () => { S.expenses = S.expenses.filter(y => y !== x && y.id !== x.id); save(); renderBudget(); } }]) },
      el('span', { class: 'txt' }, el('b', {}, x.what), el('span', {}, [x.day ? shortDate(x.day) : '', people.length > 1 ? `paid by ${x.by}` : '', share, x.by0 && x.by0 !== x.by ? byText(x).toLowerCase() : ''].filter(Boolean).join(' · '))),
      el('span', { style: 'text-align:right;flex:none' }, el('b', {}, money(x.amount, x.cur)), x.cur !== home && h != null ? el('span', { class: 'sub', style: 'display:block' }, money(h, home)) : null));
  })));
  box.replaceChildren(...kids);
}

/* ---------- opening hours (Google Places; skipped quietly without a key) ----------
   p.hours is a list of [openDay, openMinute, closeDay, closeMinute] (Sunday = 0), 'always', or absent when unknown. */
const G_INFO = ['id', 'displayName', 'location', 'formattedAddress', 'primaryTypeDisplayName', 'types', 'rating', 'userRatingCount', 'priceLevel', 'regularOpeningHours', 'nationalPhoneNumber', 'websiteUri', 'googleMapsUri', 'editorialSummary', 'photos'];
const G_PRICE = { PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4 };
// copy what Google knows about a place onto ours: hours, rating, price, phone, website, a short description, a photo
function gApply(p, j) {
  if (j.id) p.gid = j.id;
  p.gAt = p.hoursAt = Date.now();
  const per = (j.regularOpeningHours && j.regularOpeningHours.periods) || [];
  if (!per.length) delete p.hours;
  else if (per.length === 1 && !per[0].close) p.hours = 'always';
  else p.hours = per.filter(x => x.open && x.close).map(x => [x.open.day, x.open.hour * 60 + (x.open.minute || 0), x.close.day, x.close.hour * 60 + (x.close.minute || 0)]);
  const ph = (j.photos || [])[0];
  p.g = { rating: j.rating || 0, n: j.userRatingCount || 0, price: G_PRICE[j.priceLevel] || 0, phone: j.nationalPhoneNumber || '', web: j.websiteUri || '', url: j.googleMapsUri || '',
    sum: j.editorialSummary?.text || '', type: j.primaryTypeDisplayName?.text || '', ph: ph ? ph.name : '', by: ph?.authorAttributions?.[0]?.displayName || '' };
  if (!p.address && j.formattedAddress) p.address = j.formattedAddress.replace(/,? ?(USA|United States)$/, '');
  if (!p.cat && j.types) p.cat = gCat(j.types);
  delete p.gimg;
}
async function gPhoto(p) {
  if (!p.g || !p.g.ph || p.gimg) return;
  try { gCount('photos'); p.gimg = (await gFetch(`https://places.googleapis.com/v1/${p.g.ph}/media?maxWidthPx=800&skipHttpRedirect=true`)).photoUri || ''; } catch (e) { /* no photo this time */ }
}
// looked up once per place and refreshed monthly (photo links do not last forever)
async function fetchHours(p) {
  if (!G.key || !G.places || p.type === 'break' || (p.gAt && Date.now() - p.gAt < 30 * 864e5)) return;
  try {
    gCount('hours');
    let j = null;
    if (p.gid) j = await gFetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(p.gid)}`, { mask: G_INFO.join() });
    else j = ((await gFetch('https://places.googleapis.com/v1/places:searchText', { mask: G_INFO.map(f => 'places.' + f).join(),
      body: { textQuery: p.name, maxResultCount: 1, locationBias: { circle: { center: gLL(p), radius: 300 } } } })).places || [])[0];
    if (j && (!j.location || haversine(p, { lat: j.location.latitude, lon: j.location.longitude }) < 600)) { gApply(p, j); await gPhoto(p); }
    else p.gAt = p.hoursAt = Date.now(); // nothing matched: do not keep asking
  } catch (e) { gFail('places', e); }
}
const infoQueue = []; let infoBusy = false, infoDone = 0;
function wantInfo(p) { if (G.key && G.places && p.type !== 'break' && !p.own && !(p.gAt && Date.now() - p.gAt < 30 * 864e5) && !infoQueue.includes(p)) { infoQueue.push(p); pumpInfo(); } }
async function pumpInfo() {
  if (infoBusy || !infoQueue.length) return;
  infoBusy = true;
  const p = infoQueue.shift();
  await fetchHours(p); infoDone++;
  infoBusy = false;
  if (!infoQueue.length || infoDone % 4 === 0) { save(); if (!typing()) rerender(); }
  setTimeout(pumpInfo, 200);
}
const stars = g => (g && g.rating ? `★ ${g.rating.toFixed(1)}${g.n ? ` (${g.n >= 1000 ? Math.round(g.n / 100) / 10 + 'k' : g.n})` : ''}` : '');
const gLine = p => (p.g ? [stars(p.g), p.g.price ? '$'.repeat(p.g.price) : '', p.g.type].filter(Boolean).join(' · ') : '');
// today's opening hours as text, e.g. "Open today 10:00 AM – 6:00 PM"
function hoursLine(p, day) {
  if (p.hours === 'always') return 'Open 24 hours';
  if (!Array.isArray(p.hours)) return '';
  const d = day ? dt(day) : new Date(), dow = d.getDay(), label = day ? d.toLocaleDateString(undefined, { weekday: 'long' }) : 'today';
  const spans = p.hours.filter(h => h[0] === dow).sort((x, y) => x[1] - y[1]).map(h => `${fmtTime(toHM(h[1]))} – ${fmtTime(toHM(h[3]))}`);
  return spans.length ? `Open ${label} ${spans.join(', ')}` : `Closed ${label}`;
}
function gInfoBox(p) {
  const g = p.g; if (!g) return null;
  const line = gLine(p), hrs = hoursLine(p, p.day);
  if (!line && !hrs && !g.sum && !g.phone && !g.web) return null;
  const link = (href, icon, label) => el('a', { class: 'btn', href, target: '_blank', rel: 'noopener' }, ic(icon), label);
  return el('div', { class: 'card form ginfo' }, line ? el('b', {}, line) : null, g.sum ? el('p', { class: 'sub' }, g.sum) : null, hrs ? el('p', { class: 'sub' }, hrs) : null,
    el('div', { class: 'chips wrap' }, g.phone ? link(`tel:${g.phone.replace(/[^+\d]/g, '')}`, 'phone', g.phone) : null, g.web ? link(g.web, 'globe', 'Website') : null, g.url ? link(g.url, 'pin', 'Google Maps') : null),
    el('p', { class: 'sub', style: 'font-size:11.5px' }, 'Details from Google'));
}
// null when unknown or open; otherwise a short reason it is closed at that minute of that day
function closedAt(p, day, min) {
  if (!p || !Array.isArray(p.hours) || !day || min == null) return null;
  const dow = dt(day).getDay(), w = dow * 1440 + min;
  const open = p.hours.some(([od, om, cd, cm]) => { const s = od * 1440 + om; let e = cd * 1440 + cm; if (e <= s) e += 10080; return (s <= w && w < e) || (s <= w + 10080 && w + 10080 < e); });
  if (open) return null;
  const later = p.hours.filter(([od, om]) => od === dow && om > min).map(x => x[1]).sort((x, y) => x - y)[0];
  if (later != null) return `opens ${fmtTime(toHM(later))}`;
  return p.hours.some(([od]) => od === dow) ? 'already closed by then' : 'closed that day';
}
let planDay = null; // the day being planned, so the planner can avoid closed hours

/* ---------- drag to reorder the day ----------
   Touch: press and hold a stop, then drag. Mouse: just drag. The order chosen by hand is kept and the times are
   worked out again around it (same as Move earlier / Move later). */
var dragAt = 0, planDragging = false;
function dragPlan(tl, day) {
  let st = null;
  const body = tl.closest('.sheet-body') || document.scrollingElement;
  const begin = () => {
    st.on = true; planDragging = true; st.els = [...tl.querySelectorAll('.stop[data-id]')]; st.from = st.to = st.els.indexOf(st.el);
    st.mids = st.els.map(e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
    st.h = st.el.offsetHeight + 40; st.s0 = body.scrollTop;
    tl.classList.add('dragging'); st.el.classList.add('drag');
    try { st.el.setPointerCapture(st.pid); } catch (e) {}
    if ('vibrate' in navigator) navigator.vibrate(15);
    st.auto = setInterval(() => { // scroll the list when the finger is near its top or bottom edge
      const r = body.getBoundingClientRect ? body.getBoundingClientRect() : { top: 0, bottom: innerHeight };
      const top = Math.max(r.top, 0) + 70, bot = Math.min(r.bottom, innerHeight) - 110;
      const v = st.cy < top ? -10 : st.cy > bot ? 10 : 0;
      if (v) { body.scrollTop += v; place(); }
    }, 16);
  };
  const place = () => {
    const dy = st.cy - st.y + (body.scrollTop - st.s0);
    st.el.style.transform = `translateY(${dy}px) scale(1.02)`;
    const c = st.mids[st.from] + dy;
    st.to = st.mids.filter((m, i) => i !== st.from && m < c).length;
    st.els.forEach((e, i) => { if (i === st.from) return; e.style.transform = st.from < st.to && i > st.from && i <= st.to ? `translateY(${-st.h}px)` : st.to < st.from && i >= st.to && i < st.from ? `translateY(${st.h}px)` : ''; });
  };
  const move = e => {
    if (!st || e.pointerId !== st.pid) return;
    st.cy = e.clientY;
    if (!st.on) {
      const d = Math.hypot(e.clientX - st.x, e.clientY - st.y);
      if (st.touch) { if (d > 10) stop(false); return; } // moved before the hold finished: that is a scroll
      if (d < 6) return;
      begin();
    }
    e.preventDefault(); place();
  };
  const stop = commit => {
    if (!st) return;
    clearTimeout(st.hold); clearInterval(st.auto);
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel);
    const s = st; st = null;
    if (!s.on) return;
    planDragging = false;
    dragAt = Date.now();
    tl.classList.remove('dragging'); s.el.classList.remove('drag'); s.els.forEach(e => { e.style.transform = ''; });
    if (!commit || s.to === s.from) return;
    const ids = s.els.map(e => e.dataset.id); ids.splice(s.to, 0, ids.splice(s.from, 1)[0]);
    const byId = new Map(S.places.map(p => [p.id, p]));
    const slots = S.places.map((p, i) => (p.day === day ? i : -1)).filter(i => i >= 0);
    if (slots.length !== ids.length || ids.some(id => !byId.has(id))) return; // the plan changed underneath (a friend edited): leave it
    slots.forEach((slot, i) => { S.places[slot] = byId.get(ids[i]); });
    if (!S.dayHand) S.dayHand = {}; S.dayHand[day] = 1;
    save(); renderPlan(); drawDayRoute();
    if (autoOn() || dayStops(day).some(x => x.time)) optimizeDay(day, S.settings.autoMode || 'foot', true).catch(() => {});
  };
  const up = e => { if (st && e.pointerId === st.pid) stop(true); };
  const cancel = e => { if (st && e.pointerId === st.pid) stop(false); };
  tl.addEventListener('pointerdown', e => {
    const el2 = e.target.closest('.stop[data-id]');
    if (!el2 || st || (e.pointerType === 'mouse' && e.button !== 0)) return;
    st = { el: el2, pid: e.pointerId, x: e.clientX, y: e.clientY, cy: e.clientY, touch: e.pointerType !== 'mouse', on: false };
    if (st.touch) st.hold = setTimeout(() => { if (st && !st.on) { begin(); place(); } }, 320);
    addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
  });
  // once a drag has started the page must not scroll under the finger
  tl.addEventListener('touchmove', e => { if (st && st.on) e.preventDefault(); }, { passive: false });
  tl.addEventListener('contextmenu', e => { if (st || Date.now() - dragAt < 600) e.preventDefault(); });
  tl.addEventListener('click', e => { if (Date.now() - dragAt < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
}

/* ---------- automatic planning ----------
   Whenever what is on a day changes (a stop added, moved in, removed, a booking or the start time edited), the day is
   re-planned on its own. The signature ignores order and estimated times, so the plan itself never triggers a re-plan,
   and moving stops by hand is left alone. */
var autoReady = false; // set once the app has started, so loading saved data never triggers a re-plan
const autoSig = {}, autoT = {};
const autoOn = () => S.settings.auto !== false;
function daySig(day) {
  const h = S.hotel ? `${S.hotel.lat},${S.hotel.lon}` : '';
  return [h, (S.dayStart || {})[day] || '', ...dayItems(day).map(p => p.id + (isBooked(p) ? '@' + p.time : '') + (p.type === 'break' ? '#' : '')).sort()].join('|');
}
function autoBaseline() { if (!autoReady) return; Object.keys(autoSig).forEach(k => delete autoSig[k]); tripDays().forEach(d => { autoSig[d] = daySig(d); }); }
function autoCheck() {
  if (!autoReady) return;
  tripDays().forEach(d => {
    const sig = daySig(d);
    if (autoSig[d] === sig) return;
    autoSig[d] = sig;
    if (!autoOn() || !dayStops(d).length) return;
    clearTimeout(autoT[d]);
    autoT[d] = setTimeout(async () => {
      if (!autoOn() || !dayStops(d).length) return;
      if (aiOn() && dayStops(d).some(p => !p.dwell)) await aiDay(d, true); // new stops: ask how long they take first
      optimizeDay(d, S.settings.autoMode || 'foot', true).catch(() => {});
    }, 700);
  });
}
/* ---------- plan the whole trip ----------
   Spreads places over the days so each day stays in one part of town: days are seeded from what is already fixed on
   them (or from places far apart), every place goes to the nearest day that still has time for it, and what does not
   fit stays on the wishlist. Confirmed bookings never change day. Each day is then put in order as usual. */
let tripUndo = null;
function planTripMenu() {
  const wish = S.places.filter(p => !p.day && !p.done && p.type !== 'break').length;
  actionSheet('Plan my whole trip', [
    { icon: 'heart', label: `Fit my wishlist into the days (${wish} ${wish === 1 ? 'place' : 'places'})`, fn: () => planTrip(false) },
    { icon: 'sparkle', label: 'Start over: spread everything across the days', fn: () => planTrip(true) },
    { icon: 'compass', label: 'Suggest popular and viral places first', fn: () => { exploreCat = 'ideas'; go('explore'); findNearby(); } }
  ]);
}
async function planTrip(all) {
  const days = tripDays(); if (!days.length) return toast('Add your trip dates first');
  const real = S.places.filter(p => p.type !== 'break' && !p.done && p.lat != null);
  const fixed = p => !!p.day && days.includes(p.day) && (!all || isBooked(p));
  const flex = real.filter(p => !fixed(p));
  if (!flex.length) return toast('Nothing to plan. Add places to your wishlist first.');
  tripUndo = JSON.stringify(S.places);
  if (all) S.dayHand = {}; // starting over also drops orders set by hand
  toast('Planning your whole trip…');
  // minutes available per day: from the start time to 9 PM (or the time you must leave), minus what is fixed there
  const cost = p => (p.dwell || (isBooked(p) ? DWELL_BOOKED : DWELL)) + 20;
  const room = {}, cen = {};
  days.forEach(d => {
    const from = toMin((S.dayStart || {})[d] || '09:00'), to = toMin((S.dayEnd || {})[d] || '21:00');
    const here = real.filter(p => fixed(p) && p.day === d);
    room[d] = Math.max(0, to - from) - here.reduce((s, p) => s + cost(p), 0);
    if (here.length) cen[d] = { lat: here.reduce((s, p) => s + p.lat, 0) / here.length, lon: here.reduce((s, p) => s + p.lon, 0) / here.length };
  });
  // empty days start from places that are far from every other day's centre
  days.filter(d => !cen[d]).forEach(d => {
    const taken = Object.values(cen), H = hotelPt();
    const pick = flex.slice().sort((x, y) => (taken.length ? Math.min(...taken.map(c => haversine(c, y))) - Math.min(...taken.map(c => haversine(c, x))) : (H ? haversine(H, y) - haversine(H, x) : 0)))[0];
    cen[d] = { lat: pick.lat, lon: pick.lon };
  });
  let assign = new Map();
  for (let round = 0; round < 8; round++) {
    const left = { ...room }; assign = new Map();
    // places with one clearly nearest day choose first
    const order = flex.map(p => { const ds = days.map(d => haversine(cen[d], p)).sort((x, y) => x - y); return { p, gap: (ds[1] ?? ds[0] * 2) - ds[0] }; }).sort((x, y) => y.gap - x.gap);
    for (const { p } of order) {
      const d = days.filter(x => left[x] >= cost(p)).sort((x, y) => haversine(cen[x], p) - haversine(cen[y], p))[0];
      if (d) { assign.set(p, d); left[d] -= cost(p); }
    }
    days.forEach(d => { // move each day's centre to the middle of its places
      const here = real.filter(p => (fixed(p) && p.day === d) || assign.get(p) === d);
      if (here.length) cen[d] = { lat: here.reduce((s, p) => s + p.lat, 0) / here.length, lon: here.reduce((s, p) => s + p.lon, 0) / here.length };
    });
  }
  let placed = 0, leftOver = 0;
  flex.forEach(p => { const d = assign.get(p); if (d) { if (p.day !== d) p.time = ''; p.day = d; placed++; } else { p.day = null; p.time = ''; leftOver++; } });
  if (all) S.places = S.places.filter(p => p.type !== 'break'); // hotel breaks belonged to the old plan
  days.forEach(d => { autoSig[d] = daySig(d); }); // each day is planned once, just below
  save(); rerender();
  for (const d of days) {
    if (!dayStops(d).length) continue;
    if (aiOn() && dayStops(d).some(p => !p.dwell)) await aiDay(d, true);
    try { await optimizeDay(d, S.settings.autoMode || 'foot', true); } catch (e) { /* keep the order it has */ }
  }
  if (tab === 'plan') { renderPlan(); drawDayRoute(); }
  toast(`Planned ${placed} ${placed === 1 ? 'place' : 'places'} across ${days.length} ${days.length === 1 ? 'day' : 'days'}` + (leftOver ? `. ${leftOver} did not fit and ${leftOver === 1 ? 'stays' : 'stay'} on your wishlist.` : ''));
}
function undoPlanTrip() {
  if (!tripUndo) return;
  S.places = JSON.parse(tripUndo); tripUndo = null;
  autoBaseline(); save(); rerender(); if (tab === 'plan') drawDayRoute(); drawPlaces(); toast('Back to how it was');
}

/* ---------- AI helper (Gemini through /api/ai; the key never reaches the browser) ----------
   It does not choose the order. It tells the planner how long each stop takes and what part of the day suits it,
   and the route planner above does the rest. */
let aiReady = false, aiImage = false; // aiImage: the key also has a model that can draw the trip banner
const aiOn = () => aiReady && !!user && S.settings.ai !== false;
fetch('api/ai').then(r => r.json()).then(j => { aiReady = !!(j && j.ok); aiImage = !!(j && j.ok && j.image); aiFabSync(); if (aiImage && tab === 'today') rerender(); if (aiReady && tab === 'plan') rerender(); }).catch(() => {});
/* Trip banner drawn by the AI from the destination. Kept on this device only (it is a picture, too big for the saved trip). */
const MEDIA = 'trailhead-media';
const bannerKey = () => { const s = `${S.trip.name}|${S.hotel ? S.hotel.address || S.hotel.name : ''}`; let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h.toString(36); };
let bannerUrl = null, bannerFor = '', bannerBusy = false, bannerCredit = '';
const BANNER_PICS = false; // the owner asked for the plain green banner back (2026-11-29); set to true to bring pictures back
const bannerPhotos = () => { try { return JSON.parse(localStorage.getItem('trailhead.bannerPhoto')) || {}; } catch (e) { return {}; } };
async function loadBanner() {
  const k = bannerKey(); if (bannerFor === k) return;
  bannerFor = k; bannerUrl = null; bannerCredit = '';
  try { const r = await (await caches.open(MEDIA)).match(`/banner/${k}`); if (r) { bannerUrl = URL.createObjectURL(await r.blob()); if (tab === 'today' && !selectedId) rerender(); return; } } catch (e) { /* no cache here */ }
  const ph = bannerPhotos()[k]; // a real photo found earlier for this trip
  if (ph && /^https:\/\/upload\.wikimedia\.org\//.test(ph.url)) { bannerUrl = ph.url; bannerCredit = `${ph.city} · photo: Wikipedia`; if (tab === 'today' && !selectedId) rerender(); return; }
  let failed = ''; try { failed = localStorage.getItem('trailhead.bannerFail2') || ''; } catch (e) { /* private mode */ }
  if (aiOn() && (S.trip.name || S.hotel) && failed !== k) makeBanner(true); // once per trip, on its own
}
async function makeBanner(quiet) {
  if (bannerBusy || !sb) return;
  const k = bannerKey(); bannerBusy = true;
  if (!quiet) toast('Painting a banner for your trip…');
  let err = 'failed';
  try {
    const { data } = await sb.auth.getSession(); const tok = data.session?.access_token;
    const when = S.trip.start ? dt(S.trip.start).toLocaleDateString('en', { month: 'long' }) : '';
    const place = [S.trip.name, S.hotel ? `hotel: ${S.hotel.name}, ${S.hotel.address || ''}` : ''].filter(Boolean).join('. ');
    const r = await fetch('api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok || ''}` }, body: JSON.stringify({ banner: { place, when } }) });
    const j = r.ok ? await r.json() : { error: r.status === 429 ? 'slow-down' : 'failed' };
    if (j.image && /^data:image\//.test(j.image)) {
      // shrink to banner size before keeping it
      const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = j.image; });
      const w = Math.min(1280, im.naturalWidth), h = Math.round(im.naturalHeight * w / im.naturalWidth), cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
      cv.getContext('2d').drawImage(im, 0, 0, w, h);
      const blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.84));
      try { await (await caches.open(MEDIA)).put(`/banner/${k}`, new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })); } catch (e) { /* shown for this visit only */ }
      bannerUrl = URL.createObjectURL(blob); bannerFor = k; err = '';
      if (tab === 'today' && !selectedId) rerender();
      if (!quiet) toast('New banner ready');
    } else {
      err = j.error || 'failed';
      if (j.city) {
        // no AI picture available: use the destination's main photo from Wikipedia (free)
        const u = new URLSearchParams({ action: 'query', format: 'json', origin: '*', redirects: '1', titles: j.city, prop: 'pageimages', piprop: 'thumbnail', pithumbsize: '1280' });
        const w = await getJSON(`${API.wiki}?${u}`), pg = w.query && Object.values(w.query.pages)[0], url = pg && pg.thumbnail && pg.thumbnail.source;
        if (url) {
          const all = bannerPhotos(); all[k] = { url, city: j.city }; try { localStorage.setItem('trailhead.bannerPhoto', JSON.stringify(all)); } catch (e) { /* full */ }
          bannerUrl = url; bannerFor = k; bannerCredit = `${j.city} · photo: Wikipedia`;
          if (tab === 'today' && !selectedId) rerender();
          if (!quiet) toast(err === 'free-tier-limit' ? `Your free Gemini plan does not include pictures, so here is a photo of ${j.city}` : `Here is a photo of ${j.city}`);
          err = 'photo';
        }
      }
    }
  } catch (e) { /* offline or blocked */ }
  bannerBusy = false;
  if (err && err !== 'photo') {
    try { localStorage.setItem('trailhead.bannerFail2', k); } catch (e) { /* private mode */ }
    if (!quiet) toast(err === 'free-tier-limit' || err === 'slow-down' ? 'The picture maker is at its limit for now. Try again later.' : err === 'no-image-model' ? 'Your Gemini key cannot make pictures.' : 'Could not make a banner right now');
  }
}
/* the floating AI button: a small chat about the trip. The conversation is kept only while the app is open. */
const aiChat = [];
let aiBusy = false;
function aiFabSync() { const f = $('#aiFab'); if (!f) return; f.hidden = !aiOn(); if (!aiOn()) $('#aiPanel').hidden = true; }
function tripSummary() {
  const slim = p => [p.name, p.cat, p.address, p.booked && p.time ? `booked ${p.time}` : p.time].filter(Boolean).join(', ');
  const days = tripDays().slice(0, 14).map(d => ({ date: d, start: (S.dayStart || {})[d] || '', stops: dayStops(d).slice(0, 12).map(slim) }));
  return { today: isoToday(), name: S.trip.name, start: S.trip.start, end: S.trip.end, hotel: S.hotel ? `${S.hotel.name}, ${S.hotel.address || ''}` : '',
    homeCountry: S.settings.country || '', units: `${distUnit()}, °${tempUnit()}`, days, wishlist: S.places.filter(p => !p.day && !p.done).slice(0, 25).map(slim),
    near: me ? `${me.lat.toFixed(3)},${me.lon.toFixed(3)}` : '' };
}
function aiDraw() {
  const box = $('#aiMsgs'); if (!box) return;
  const hints = ['What should I not miss?', 'Where should I eat near my hotel?', 'What should I pack?'];
  box.replaceChildren(...(aiChat.length ? aiChat.map(m => el('div', { class: 'aimsg ' + m.role }, m.text))
    : [el('p', { class: 'sub' }, 'Ask anything about your trip: what to see, where to eat, how to get around.'),
      el('div', { class: 'chips wrap' }, hints.map(h => el('button', { type: 'button', class: 'chip', onclick: () => aiAsk(h) }, h)))]),
    ...(aiBusy ? [el('div', { class: 'aimsg ai wait' }, 'Thinking…')] : []));
  box.scrollTop = box.scrollHeight;
}
async function aiAsk(q) {
  q = (q || '').trim(); if (!q || aiBusy || !sb) return;
  aiChat.push({ role: 'user', text: q.slice(0, 1500) }); aiBusy = true; aiDraw();
  let reply = 'The AI helper is not available right now. Try again in a moment.';
  try {
    const { data } = await sb.auth.getSession(); const tok = data.session?.access_token;
    const r = await fetch('api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok || ''}` }, body: JSON.stringify({ chat: aiChat.slice(-12), trip: tripSummary() }) });
    if (r.ok) reply = (await r.json()).reply || reply;
    else if (r.status === 429) reply = 'The AI helper has reached its free limit for now. Try again in a little while.';
    else if (r.status === 401) reply = 'Please sign in again to use the AI helper.';
  } catch (e) { /* offline */ }
  aiChat.push({ role: 'ai', text: reply }); aiBusy = false; aiDraw();
}
$('#aiFab')?.addEventListener('click', () => { const p = $('#aiPanel'); p.hidden = !p.hidden; if (!p.hidden) { aiDraw(); setTimeout(() => $('#aiIn')?.focus(), 100); } });
$('#aiClose')?.addEventListener('click', () => { $('#aiPanel').hidden = true; });
$('#aiForm')?.addEventListener('submit', e => { e.preventDefault(); const i = $('#aiIn'), q = i.value; i.value = ''; aiAsk(q); });
async function aiDay(day, quiet) {
  const stops = dayStops(day); if (!stops.length || !sb) return false;
  const slim = p => ({ id: p.id, name: p.name, kind: p.cat || '', address: p.address || '', booked: !!p.booked, time: p.time && p.booked ? p.time : '' });
  try {
    const { data } = await sb.auth.getSession(); const tok = data.session?.access_token; if (!tok) return false;
    if (!quiet) toast('Asking the AI helper…');
    const r = await fetch('api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
      body: JSON.stringify({ date: day, start: (S.dayStart || {})[day] || '', hotel: S.hotel ? `${S.hotel.name}, ${S.hotel.address || ''}` : '', stops: stops.map(slim), wishlist: S.places.filter(p => !p.day && !p.done).slice(0, 20).map(slim) }) });
    if (!r.ok) { if (!quiet) toast(r.status === 429 ? 'The AI helper is at its free limit. Try again in a bit.' : 'The AI helper is not available right now'); return false; }
    const j = await r.json();
    (j.stops || []).forEach(s => { const p = S.places.find(x => x.id === s.id); if (p) { p.dwell = s.minutes; p.best = s.best; p.aiNote = s.note || ''; } });
    stops.forEach(p => { if (!p.dwell) p.dwell = isBooked(p) ? DWELL_BOOKED : DWELL; }); // never ask twice for the same stop
    if (!S.dayTips) S.dayTips = {};
    S.dayTips[day] = { tip: j.tip || '', add: (j.add || []).filter(id => S.places.some(p => p.id === id && !p.day)) };
    autoSig[day] = daySig(day); save();
    return true;
  } catch (e) { if (!quiet) toast('The AI helper is not available right now'); return false; }
}
function aiCard(day) {
  if (!aiOn()) return null;
  const t = (S.dayTips || {})[day], stops = dayStops(day);
  const sugg = t ? t.add.map(id => S.places.find(p => p.id === id && !p.day)).filter(Boolean) : [];
  const kids = [el('div', { class: 'h-row' }, el('b', {}, ic('sparkle'), ' AI helper'),
    stops.length ? el('button', { type: 'button', class: 'link', onclick: async () => { stops.forEach(p => { delete p.dwell; }); if (await aiDay(day)) optimizeDay(day, S.settings.autoMode || 'foot', true); } }, t ? 'Ask again' : 'Plan this day') : null)];
  if (t && t.tip) kids.push(el('p', { class: 'sub' }, t.tip));
  else if (!t) kids.push(el('p', { class: 'sub' }, stops.length ? 'Estimates how long each stop takes and the best time of day for it, then your route is planned around that.' : 'Add a few places and the helper works out how long each one takes.'));
  if (sugg.length) kids.push(el('div', { class: 'chips' }, sugg.map(p => el('button', { type: 'button', class: 'chip', onclick: () => { p.day = day; S.places.push(S.places.splice(S.places.indexOf(p), 1)[0]); save(); rerender(); toast(`Added ${p.name}`); } }, ic('plus'), p.name))));
  return el('div', { class: 'card aicard' }, kids);
}
/* ---------- hotel breaks ---------- */
function addBreak(day) {
  if (!S.hotel) return toast('Add your hotel first');
  const stops = dayStops(day);
  const mk = () => ({ id: uid(), type: 'break', name: 'Break at the hotel', lat: S.hotel.lat, lon: S.hotel.lon, day, time: '', notes: '', done: false, added: Date.now() });
  const insertAfter = p => { const b = mk(); S.places.splice(S.places.indexOf(p) + 1, 0, b); save(); renderPlan(); drawDayRoute(); toast('Hotel break added'); };
  actionSheet('Go back to the hotel after…', stops.slice(0, -1).map((p, i) => ({ icon: 'bed', label: `${i + 1}. ${p.name}`, fn: () => insertAfter(p) })));
}
function breakMenu(p) {
  const same = dayItems(p.day);
  const move = dir => { const all = S.places, i = all.indexOf(p), sib = same[same.indexOf(p) + dir]; if (!sib) return; const j = all.indexOf(sib); [all[i], all[j]] = [all[j], all[i]]; save(); renderPlan(); drawDayRoute(); };
  actionSheet('Break at the hotel', [
    { icon: 'back', label: 'Move earlier', fn: () => move(-1) },
    { icon: 'back', label: 'Move later', fn: () => move(1) },
    { icon: 'trash', label: 'Remove break', fn: () => { S.places = S.places.filter(x => x !== p); save(); renderPlan(); drawDayRoute(); } }
  ]);
}
function pickFromWishlist() {
  const o = origin();
  const items = S.places.filter(p => !p.day && !p.done);
  if (o) items.sort((a, b) => haversine(o, a) - haversine(o, b));
  actionSheet(`Move to ${dayLabel(selDay)}`, items.map(p => ({ icon: 'heart', cls: 'wish', label: p.name, fn: () => { p.day = selDay; S.places.push(S.places.splice(S.places.indexOf(p), 1)[0]); save(); rerender(); toast(`Added to ${dt(selDay).toLocaleDateString(undefined, { weekday: 'long' })}`); } })));
}

/* ---------- WISHLIST ---------- */
function renderWish() {
  const box = document.querySelector('[data-screen=wish]');
  const items = S.places.filter(p => !p.day);
  const o = nearOrigin();
  if (o) items.sort((a, b) => (a.done - b.done) || haversine(o, a) - haversine(o, b));
  const head = el('div', { class: 'h-row' }, el('div', {}, el('h2', { class: 'title' }, 'Wishlist'),
    el('p', { class: 'sub' }, items.length ? (o ? `Closest to ${o.label} first` : 'Turn on location to sort by distance') : 'Places for any day')),
    el('button', { type: 'button', class: 'btn primary', style: 'min-height:40px;padding:0 14px', onclick: () => { prevTab = 'wish'; go('search', { snap: 'full' }); } }, ic('plus'), 'Add'));
  if (!items.length) {
    box.replaceChildren(head, planSeg('wish'), el('div', { class: 'empty' }, el('div', { class: 'big', style: 'background:var(--wish-soft);color:var(--wish)' }, ic('heart')), el('h3', {}, 'Save places for any day'),
      el('p', { class: 'sub' }, 'Add spots you would love to see if you are nearby. With location on, the app tells you when you walk close to one.'),
      el('div', { class: 'two', style: 'width:100%' }, el('button', { type: 'button', class: 'btn primary', onclick: () => { prevTab = 'wish'; go('search', { snap: 'full' }); } }, 'Search'),
        el('button', { type: 'button', class: 'btn', onclick: () => { go('explore'); findNearby(); } }, 'Explore'))));
    return;
  }
  aiSort(true);
  const counts = {}; items.forEach(p => { const g = groupOf(p); counts[g] = (counts[g] || 0) + 1; });
  const keys = Object.keys(GROUPS).filter(k => counts[k]);
  if (wishFilter !== 'all' && !counts[wishFilter]) wishFilter = 'all';
  const chip = (k, label) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(wishFilter === k), onclick: () => { wishFilter = k; renderWish(); } }, label);
  const chips = el('div', { class: 'chips' }, chip('all', `All ${items.length}`), keys.map(k => chip(k, `${GROUPS[k][0]} ${GROUPS[k][1]} ${counts[k]}`)));
  const shown = wishFilter === 'all' ? keys : [wishFilter];
  box.replaceChildren(head, planSeg('wish'), chips, ...shown.flatMap(k => [
    el('h3', { class: 'sec' }, `${GROUPS[k][0]} ${GROUPS[k][1]}`), el('div', { class: 'grid2' }, items.filter(p => groupOf(p) === k).map(p => pcard(p, o)))]));
}
let wishFilter = 'all';

/* ---------- SEARCH ---------- */
const POPULAR = [
  ['Statue of Liberty', 'Liberty Island', 40.6892, -74.0445, 'monument'],
  ['Central Park', 'Manhattan', 40.7829, -73.9654, 'park'],
  ['Times Square', 'Midtown', 40.758, -73.9855, 'attraction'],
  ['Empire State Building', '20 W 34th St', 40.7484, -73.9857, 'attraction'],
  ['The Metropolitan Museum of Art', '1000 5th Ave', 40.7794, -73.9632, 'museum'],
  ['Brooklyn Bridge', 'Lower Manhattan', 40.7061, -73.9969, 'attraction'],
  ['High Line', 'Chelsea', 40.748, -74.0048, 'park'],
  ['National September 11 Memorial', 'Lower Manhattan', 40.7115, -74.0134, 'memorial'],
  ['Top of the Rock', '30 Rockefeller Plaza', 40.7593, -73.9794, 'viewpoint'],
  ['Grand Central Terminal', '89 E 42nd St', 40.7527, -73.9772, 'attraction'],
  ['Museum of Modern Art', '11 W 53rd St', 40.7614, -73.9776, 'museum'],
  ['Chelsea Market', '75 9th Ave', 40.7424, -74.0061, 'food'],
  ['DUMBO', 'Brooklyn', 40.7033, -73.9881, 'viewpoint'],
  ['Katz\'s Delicatessen', '205 E Houston St', 40.7223, -73.9874, 'food']
].map(([name, address, lat, lon, cat]) => ({ name, address, lat, lon, cat }));
function renderSearch() {
  const box = document.querySelector('[data-screen=search]');
  const input = el('input', { id: 'q', type: 'search', placeholder: 'Museums, food, an address…', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Search' });
  const results = el('div', {});
  const POP = inNYC() ? POPULAR : [];
  const popular = el('div', {}, POP.length ? resultList(POP, 'Popular in New York') : el('p', { class: 'sub' }, 'Type a place, a restaurant or an address.'));
  const run = async (q, viaEnter) => {
    const local = POP.filter(r => r.name.toLowerCase().includes(q.toLowerCase()));
    results.replaceChildren(local.length ? resultList(local, 'Top picks') : el('div', { class: 'spin' }, 'Searching…'));
    try {
      const res = await suggest(q);
      if (input.value.trim() !== q) return; // a newer search is on its way
      const seen = new Set(local.map(r => r.name.toLowerCase()));
      const rest = res.filter(r => !seen.has(r.name.toLowerCase()));
      results.replaceChildren(...[local.length ? resultList(local, 'Top picks') : null, rest.length ? resultList(rest, 'Places') : null].filter(Boolean));
      if (!local.length && !rest.length) results.replaceChildren(el('p', { class: 'sub' }, 'No matches yet. Keep typing, or add a street or neighborhood.'));
    } catch (err) {
      if (err.name === 'AbortError') return;
      if (viaEnter) { try { const r2 = await searchPlaces(q); results.replaceChildren(resultList(r2, 'Results')); return; } catch (e) {} }
      if (!local.length) results.replaceChildren(el('p', { class: 'err' }, 'Search is not reachable right now. Check your connection.'));
    }
  };
  let t;
  input.addEventListener('input', () => {
    clearTimeout(t);
    const q = input.value.trim();
    popular.hidden = q.length > 0;
    if (q.length < 2) { results.replaceChildren(); return; }
    t = setTimeout(() => run(q), 280);
  });
  const form = el('form', { class: 'searchbox', onsubmit: e => { e.preventDefault(); const q = input.value.trim(); if (q) { input.blur(); clearTimeout(t); run(q, true); } } },
    ic('search'), input);
  box.replaceChildren(el('div', { class: 'h-row' }, el('h2', { class: 'title' }, 'Search'), el('button', { type: 'button', class: 'link', onclick: () => go(prevTab) }, 'Done')),
    form, el('button', { type: 'button', class: 'btn block own-btn', onclick: () => ownPlace({ title: '', q: '' }) }, ic('plus'), 'Add your own place'), results, popular);
}
/* Autocomplete: Photon (komoot, OpenStreetMap data, free, made for search-as-you-type), biased to the hotel or NYC. */
let suggestCtl = null;
async function suggest(q, extra = {}) {
  suggestCtl?.abort(); suggestCtl = new AbortController();
  const c = anchorPt() || NYC;
  if (gOn('places')) {
    try { return await gSuggest(q, c, extra.osm_tag === 'tourism', suggestCtl.signal); }
    catch (e) { if (e.name === 'AbortError') throw e; gFail('places', e); }
  }
  const u = new URLSearchParams({ q, limit: '8', lang: 'en', ...(anchorPt() ? { lat: c.lat, lon: c.lon } : {}), ...(inNYC() ? { bbox: '-74.27,40.48,-73.68,40.93' } : {}), ...extra });
  const j = await getJSON(`https://photon.komoot.io/api/?${u}`, { signal: suggestCtl.signal });
  return (j.features || []).map(f => {
    const p = f.properties || {}, [lon, lat] = f.geometry.coordinates;
    const street = [p.housenumber, p.street].filter(Boolean).join(' ');
    const name = p.name || street || q;
    return { name, address: [street !== name ? street : '', p.district || p.locality, p.city || p.county].filter(Boolean).join(', '), lat, lon, cat: (p.osm_value || p.osm_key || '').replace(/_/g, ' ') };
  }).filter(r => r.name);
}
function resultList(items, title) {
  const o = origin();
  return el('div', { class: 'group' }, title ? el('h3', {}, title) : null, el('div', { class: 'list' }, items.map(r => {
    const [i, g] = look(r.cat);
    const on = S.places.some(p => p.type !== 'break' && (r.lat == null ? p.name === r.name : p.name === r.name ? haversine(p, r) < 60 : haversine(p, r) < 8));
    return el('div', { class: 'row' },
      el('span', { class: 'tile', style: `--g:${g}` }, ic(i)),
      el('button', { type: 'button', class: 'txt', style: 'border:0;background:none;text-align:left;padding:0', onclick: async () => { if (await ready(r)) focus([r.lat, r.lon], 16); } },
        el('b', {}, r.name), el('span', {}, [r.address, o && r.lat != null ? fmtDist(haversine(o, r)) : ''].filter(Boolean).join(' · '))),
      el('button', { type: 'button', class: 'add' + (on ? ' on' : ''), 'aria-label': on ? 'On your list' : 'Add', onclick: async e => { if (on) return toast('Already on your list'); const b = e.currentTarget; if (!(await ready(r))) return; chooseDay(r, () => { b.classList.add('on'); b.replaceChildren(ic('check')); }); } }, ic(on ? 'check' : 'plus')));
  })));
}
async function searchPlaces(q) {
  const u = new URLSearchParams({ q, format: 'jsonv2', limit: '8', addressdetails: '1', ...(inNYC() ? { viewbox: NYC_VIEWBOX, bounded: '0', countrycodes: 'us' } : {}) });
  const j = await getJSON(`${API.search}?${u}`, { headers: { 'Accept-Language': 'en' } });
  return j.map(r => ({ name: r.name || r.display_name.split(',')[0], address: shortAddr(r), lat: +r.lat, lon: +r.lon, cat: r.type || r.category || '' }));
}
function shortAddr(r) {
  const a = r.address || {};
  const parts = [[a.house_number, a.road].filter(Boolean).join(' '), a.neighbourhood || a.suburb, a.city || a.borough || a.town].filter(Boolean);
  return parts.length ? parts.join(', ') : r.display_name.split(',').slice(1, 4).join(',').trim();
}
function addPlace(r, day) {
  const clash = S.places.some(p => Math.abs(p.lat - r.lat) < 1e-5 && Math.abs(p.lon - r.lon) < 1e-5);
  if (clash && !r.own) { toast('Already on your list'); return; }
  if (clash) r = { ...r, lat: r.lat + 0.00012, lon: r.lon + 0.00012 }; // sits beside the pin that is already there
  const p = { id: uid(), ...(r.gid ? { gid: r.gid } : {}), name: r.name, address: r.address || '', lat: r.lat, lon: r.lon, cat: r.cat || '', notes: '', time: '', day: day || null, done: false, added: Date.now(), ...(user ? { by0: myLabel() } : {}), ...(r.extra || {}) };
  S.places.push(p); save(); wantPhoto(p); rerender();
  toast(day ? `Added to ${dt(day).toLocaleDateString(undefined, { weekday: 'long' })}` : 'Added to your wishlist');
  return p;
}

/* ---------- your own place: any title at any spot, e.g. a Christmas carousel inside a square ---------- */
function ownPlace(seed = {}) {
  const a = $('#actionSheet'), sc = $('#scrim');
  const close = () => { a.hidden = true; sc.hidden = true; a.classList.remove('setup'); };
  let at = seed.lat != null ? { lat: seed.lat, lon: seed.lon, label: seed.address || seed.near || 'The spot you tapped' } : null;
  const title = el('input', { type: 'text', maxlength: '80', placeholder: 'Double decker Christmas carousel', value: seed.title || '', 'aria-label': 'Title' });
  const where = el('input', { type: 'text', placeholder: 'Greeley Square, or a street address', autocomplete: 'off', enterkeyhint: 'search', value: at ? '' : (seed.q || ''), 'aria-label': 'Where it is' });
  const emo = el('input', { type: 'text', maxlength: '8', placeholder: '🎄', 'aria-label': 'Emoji' });
  const note = el('input', { type: 'text', maxlength: '200', placeholder: 'What is there, when to go…', 'aria-label': 'Note' });
  const spot = el('div', { class: 'own-spot' }), found = el('div', { class: 'own-found' }), msg = el('p', { class: 'err', hidden: true });
  const quick = el('div', { class: 'chips wrap' }, ['🎄', '🎅', '⛸️', '🍽️', '☕', '🍸', '🛍️', '📸', '🎭', '⭐'].map(x => el('button', { type: 'button', class: 'chip', onclick: () => { emo.value = x; [...quick.children].forEach(c => c.setAttribute('aria-pressed', String(c.textContent === x))); } }, x)));
  const showSpot = () => { spot.replaceChildren(...(at ? [ic('pin'), el('span', {}, at.label), el('button', { type: 'button', class: 'link', onclick: () => { at = null; showSpot(); where.focus(); } }, 'Change')] : [])); spot.hidden = !at; whereBox.hidden = !!at; };
  const find = async () => {
    const q = where.value.trim(); if (q.length < 2) return;
    found.replaceChildren(el('div', { class: 'spin' }, 'Searching…'));
    let res = [];
    try { res = await suggest(q); } catch (e) { try { res = await searchPlaces(q); } catch (e2) {} }
    if (!res.length) { found.replaceChildren(el('p', { class: 'sub' }, 'Nothing found. Try a street address, or use the middle of the map.')); return; }
    found.replaceChildren(...res.slice(0, 5).map(r => el('button', { type: 'button', class: 'opt', onclick: async () => { const k = await ready(r); if (!k) return; at = { lat: k.lat, lon: k.lon, label: [k.name, k.address].filter(Boolean).join(', ') }; found.replaceChildren(); msg.hidden = true; showSpot(); } }, ic('pin'), el('span', {}, el('b', {}, r.name), r.address ? el('small', {}, r.address) : null))));
  };
  title.addEventListener('input', () => { msg.hidden = true; });
  where.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
  const whereBox = el('div', { class: 'own-where' }, el('div', { class: 'two' }, where, el('button', { type: 'button', class: 'btn', onclick: find }, 'Find')),
    el('button', { type: 'button', class: 'link', onclick: () => { const c = map.getCenter(); at = { lat: c.lat, lon: c.lng, label: 'The middle of the map' }; found.replaceChildren(); showSpot(); } }, 'Or use the middle of the map'), found);
  const saveIt = () => {
    const name = title.value.trim(), e = emo.value.trim();
    msg.hidden = true;
    if (!name) { msg.textContent = 'Give it a title first.'; msg.hidden = false; title.focus(); return; }
    if (!at) { msg.textContent = 'Find where it is, or use the middle of the map.'; msg.hidden = false; where.focus(); return; }
    const extra = { own: 1, img: null, notes: note.value.trim(), ...(e && /\p{Extended_Pictographic}/u.test(e) ? { emo: e, emoBy: 'me' } : {}) };
    close();
    chooseDay({ name, address: at.label === 'The middle of the map' || at.label === 'The spot you tapped' ? '' : at.label, lat: at.lat, lon: at.lon, cat: '', own: 1, extra }, () => { drawPlaces(); focus([at.lat, at.lon], Math.max(map.getZoom(), 16)); });
  };
  a.classList.add('setup');
  a.replaceChildren(el('h3', {}, 'Add your own place'), el('p', { class: 'sub' }, 'For things a map search does not know, like a pop-up, a market stall or a meeting point.'),
    el('label', { class: 'field' }, 'Title', title), el('div', { class: 'field' }, 'Where it is', spot, whereBox),
    el('div', { class: 'field' }, 'Emoji on the map', quick, emo), el('label', { class: 'field' }, 'Note', note), msg,
    el('button', { type: 'button', class: 'btn primary block', onclick: saveIt }, 'Save place'), el('button', { type: 'button', class: 'btn block', onclick: close }, 'Cancel'));
  showSpot();
  a.hidden = false; sc.hidden = false; sc.onclick = close; setupOpen = false;
  setTimeout(() => title.focus(), 50);
}

/* ---------- DETAIL ---------- */
async function route(profile, from, to) {
  // with Google the answer includes live traffic, so it is only reused for ten minutes
  const k = `${profile}|${from.lat.toFixed(4)},${from.lon.toFixed(4)}|${to.lat.toFixed(5)},${to.lon.toFixed(5)}|${gOn('routes') ? Math.floor(Date.now() / 6e5) : ''}`;
  if (routeCache.has(k)) return routeCache.get(k);
  const pr = (async () => {
    if (gOn('routes')) {
      try { const g = await gRoute(profile, from, to); if (g || profile === 'transit') return g; }
      catch (e) { gFail('routes', e); }
    }
    if (profile === 'transit') return null; // the free services have no transit times
    try {
      const j = await getJSON(`${API.route(profile)}${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`);
      const r = j.routes && j.routes[0]; if (!r) throw new Error('no route');
      return { dur: r.duration, dist: r.distance, geo: r.geometry, est: false };
    } catch (e) {
      const dist = haversine(from, to) * GRID;
      return { dur: dist / (profile === 'foot' ? WALK : 5.5), dist, geo: null, est: true }; // ~12 mph midtown traffic
    }
  })();
  routeCache.set(k, pr);
  return pr;
}
function uberEstimate(drive) {
  // Rough UberX guess for NYC: base + per mile + per minute + fees. Real prices surge.
  const mi = drive.dist / 1609.34, min = drive.dur / 60;
  const fare = Math.max(12, 3 + 1.75 * mi + 0.75 * min + 3.25);
  return { dur: drive.dur + 300, lo: Math.round(fare * 0.85), hi: Math.round(fare * 1.35) };
}
const uberLink = p => `https://m.uber.com/ul/?${new URLSearchParams({ action: 'setPickup', pickup: 'my_location', 'dropoff[latitude]': p.lat, 'dropoff[longitude]': p.lon, 'dropoff[nickname]': p.name })}`;
const mapsLink = (p, mode) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}&travelmode=${mode}`;

/* booking on a place: confirmed or not, party size, confirmation number, and a PDF or photo of the confirmation */
const BUCKET = 'trip-bookings';
function dropFile(f) { if (sb && user && f?.path) sb.storage.from(BUCKET).remove([f.path]).catch(() => {}); }
async function openFile(f) {
  const w = window.open('', '_blank'); // opened now so the browser does not block it after the wait
  let data = null, error = null;
  try { ({ data, error } = navigator.onLine ? await sb.storage.from(BUCKET).createSignedUrl(f.path, 600) : { error: true }); } catch (e) { error = e; }
  if (error || !data?.signedUrl) {
    // no signal: use the copy saved for offline, if there is one
    const hit = await offlineFile(f.path);
    if (hit) { const u = URL.createObjectURL(await hit.blob()); if (w) w.location = u; else location.href = u; return; }
    w?.close(); toast('Could not open the file. Check your connection.'); return;
  }
  if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
}
function bookingBox(p) {
  const redo = () => { save(); rerender(); };
  const sw = el('input', { type: 'checkbox', checked: !!p.booked, onchange: e => { p.booked = e.target.checked; if (p.booked && !p.time) toast('Add the booking time so the day can be planned around it'); redo(); } });
  const kids = [el('label', { class: 'switch' }, 'Booking confirmed', sw)];
  if (!p.booked) return el('div', { class: 'booking' }, ...kids, el('p', { class: 'sub' }, 'Have a reservation or tickets? Switch this on to add the details.'));
  const guests = el('input', { type: 'number', min: '1', max: '99', inputmode: 'numeric', value: p.guests || '', placeholder: '2', onchange: e => { const n = parseInt(e.target.value, 10); p.guests = n > 0 ? Math.min(n, 99) : null; redo(); } });
  const conf = el('input', { type: 'text', maxlength: '60', value: p.conf || '', placeholder: 'Optional', autocomplete: 'off', onchange: e => { p.conf = e.target.value.trim(); save(); } });
  kids.push(el('div', { class: 'two' }, el('label', { class: 'field' }, 'Guests', guests), el('label', { class: 'field' }, 'Confirmation no.', conf)));
  if (!p.time) kids.push(el('p', { class: 'err' }, 'Add the booking time above. Best order keeps booked stops at their time.'));
  else if (p.day) kids.push(el('p', { class: 'sub' }, `Best order keeps this at ${fmtTime(p.time)} and fits your other stops around it.`));
  else kids.push(el('p', { class: 'sub' }, 'Pick the day above so this booking is planned into it.'));
  if (p.file) {
    kids.push(el('div', { class: 'filerow' },
      el('button', { type: 'button', class: 'txt', onclick: () => openFile(p.file) }, ic(/pdf/i.test(p.file.type) ? 'ticket' : 'pin'), el('span', {}, el('b', {}, p.file.name), el('span', { class: 'sub' }, `${/pdf/i.test(p.file.type) ? 'PDF' : 'Photo'} · ${(p.file.size / 1048576).toFixed(1)} MB · tap to open`))),
      el('button', { type: 'button', class: 'add', 'aria-label': 'Remove file', onclick: () => { dropFile(p.file); p.file = null; redo(); toast('File removed'); } }, ic('x'))));
  } else if (sb && user) {
    const status = el('span', {}, 'Add booking PDF or photo');
    const input = el('input', { type: 'file', accept: 'application/pdf,image/*', hidden: true, onchange: async e => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 10 * 1048576) return toast('That file is over 10 MB. Try a smaller one or a screenshot.');
      if (!/^(application\/pdf|image\/)/.test(f.type)) return toast('Use a PDF or a photo.');
      status.textContent = 'Uploading…';
      const ext = (f.name.match(/\.[a-z0-9]{1,5}$/i) || [''])[0].toLowerCase();
      const path = `${user.id}/${p.id}-${Date.now()}${ext}`;
      const { error } = await sb.storage.from(BUCKET).upload(path, f, { contentType: f.type, upsert: false });
      if (error) { status.textContent = 'Add booking PDF or photo'; return toast(/bucket|not found|row-level|policy/i.test(error.message) ? 'Attachments are not switched on yet. The app owner needs to finish one setup step.' : 'Upload failed. ' + error.message); }
      p.file = { path, name: f.name.slice(0, 80), type: f.type, size: f.size }; redo(); toast('Booking file added');
    } });
    kids.push(el('label', { class: 'btn block' }, ic('upload'), status, input));
  }
  return el('div', { class: 'booking' }, ...kids);
}
async function openDetail(id, refresh) {
  const p = S.places.find(x => x.id === id);
  if (!p) { go(tab); return; }
  if (p.type === 'break') return breakMenu(p);
  if (!refresh && document.querySelector('[data-screen=detail]').hidden) prevTab = tab;
  selectedId = id;
  wantPhoto(p);
  const box = document.querySelector('[data-screen=detail]');
  const days = tripDays(), o = origin();
  const hero = el('div', { class: 'dhero' }, photoEl(p),
    el('button', { type: 'button', class: 'roundbtn l', 'aria-label': 'Back', onclick: () => go(prevTab) }, ic('back')),
    el('button', { type: 'button', class: 'roundbtn r', 'aria-label': 'Show on map', onclick: () => { focus([p.lat, p.lon], 16); setSnap('low'); } }, ic('pin')),
    p.gimg ? el('span', { class: 'credit' }, p.g && p.g.by ? `Photo: ${p.g.by} via Google` : 'Photo: Google') : p.img ? el('span', { class: 'credit' }, 'Photo: Wikipedia') : null);
  const tags = el('div', { class: 'tags' },
    p.day ? el('span', { class: 'tag day' }, ic('calendar'), dt(p.day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })) : el('span', { class: 'tag wish' }, ic('heart'), 'Wishlist'),
    p.time ? el('span', { class: 'tag' }, ic('clock'), fmtTime(p.time)) : null,
    p.booked ? el('span', { class: 'tag ok' }, ic('check'), p.guests ? `Booked for ${p.guests}` : 'Booked') : null,
    p.done ? el('span', { class: 'tag ok' }, ic('check'), 'Visited') : null,
    p.cat ? el('span', { class: 'tag' }, p.cat.replace(/_/g, ' ')) : null,
    byText(p) ? el('span', { class: 'tag who' }, ic('user'), byText(p)) : null);
  const modes = el('div', { class: 'modes' });
  const daySel = el('select', { onchange: e => { p.day = e.target.value || null; if (!isBooked(p)) p.time = ''; // the old day's time means nothing on the new day
    save(); rerender(); openDetail(p.id, true); } },
    el('option', { value: '' }, 'Wishlist, any day'), days.map(d => el('option', { value: d }, dayLabel(d))));
  daySel.value = p.day || '';
  const time = el('input', { type: 'time', value: p.time || '', onchange: e => { p.time = e.target.value; save(); rerender(); } });
  const notes = el('textarea', { placeholder: 'Tickets, opening hours, who recommended it…' }); notes.value = p.notes || '';
  notes.addEventListener('change', () => { p.notes = notes.value; save(); });
  const same = p.day ? dayStops(p.day) : [];
  const move = dir => { const all = S.places, i = all.indexOf(p), sib = same[same.indexOf(p) + dir]; if (!sib) return; const j = all.indexOf(sib); [all[i], all[j]] = [all[j], all[i]];
    if (!S.dayHand) S.dayHand = {}; S.dayHand[p.day] = 1; save(); rerender();
    // keep the order chosen by hand and work the times out again around it
    if (autoOn() || dayStops(p.day).some(x => x.time)) optimizeDay(p.day, S.settings.autoMode || 'foot', true).then(() => { if (selectedId === p.id) openDetail(p.id, true); }).catch(() => {}); };
  const del = el('button', { type: 'button', class: 'act', onclick: e => {
    const b = e.currentTarget;
    if (b.dataset.armed) { if (p.file) dropFile(p.file); S.places = S.places.filter(x => x !== p); delete S.alerted[p.id]; save(); go(prevTab); toast('Removed'); drawPlaces(); return; }
    b.dataset.armed = '1'; b.lastChild.textContent = 'Tap again'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.lastChild.textContent = 'Remove'; } }, 3000);
  } }, ic('trash'), el('span', {}, 'Remove'));
  box.replaceChildren(hero,
    el('div', { class: 'dtitle' }, el('h2', {}, p.name), tags),
    p.blurb || p.address ? el('p', { class: 'blurb' }, [p.blurb, p.address].filter(Boolean).join(' · ')) : null,
    o ? el('div', { class: 'h-row' }, el('h3', { class: 'sec' }, `Getting there from ${o.label}`),
      me && S.hotel ? el('button', { type: 'button', class: 'link', onclick: () => { fromMe = !fromMe; openDetail(id, true); } }, fromMe ? 'From hotel' : 'From me') : null)
      : el('div', { class: 'empty' }, el('p', { class: 'sub' }, 'Add your hotel in the Trip tab to see travel times.')),
    o ? modes : null,
    el('div', { class: 'actions' },
      el('a', { class: 'act', href: mapsLink(p, 'transit'), target: '_blank', rel: 'noopener' }, ic('train'), 'Subway'),
      el('a', { class: 'act', href: uberLink(p), target: '_blank', rel: 'noopener' }, ic('taxi'), 'Uber'),
      el('button', { type: 'button', class: 'act' + (p.done ? ' on' : ''), onclick: () => { p.done = !p.done; save(); rerender(); toast(p.done ? 'Marked as visited' : 'Marked as not visited'); } }, ic('check'), p.done ? 'Visited' : 'Visited?'),
      del),
    el('div', { class: 'card form' },
      el('div', { class: 'two' }, el('label', { class: 'field' }, 'Plan for', daySel), el('label', { class: 'field' }, p.booked ? 'Booking time' : 'Time', time)),
      bookingBox(p),
      same.length > 1 ? el('div', { class: 'two' },
        el('button', { type: 'button', class: 'btn', disabled: same[0] === p, onclick: () => move(-1) }, 'Move earlier'),
        el('button', { type: 'button', class: 'btn', disabled: same[same.length - 1] === p, onclick: () => move(1) }, 'Move later')) : null,
      el('label', { class: 'field' }, 'Title', el('input', { type: 'text', maxlength: '80', value: p.name, 'aria-label': 'Title', onchange: e => { const v = e.target.value.trim(); if (!v) { e.target.value = p.name; return; } p.name = v; save(); drawPlaces(); openDetail(p.id, true); } })),
      el('label', { class: 'field' }, 'Category', el('select', { onchange: e => { if (e.target.value) { p.tag = e.target.value; p.tagBy = 'me'; } else { delete p.tag; delete p.tagBy; } save(); drawPlaces(); } },
        el('option', { value: '', selected: !p.tag }, `Automatic (${GROUPS[groupOf({ ...p, tag: '' })][1]})`), Object.entries(GROUPS).map(([k, v]) => el('option', { value: k, selected: p.tag === k }, `${v[0]} ${v[1]}`)))),
      el('label', { class: 'field' }, 'Emoji on the map', el('input', { type: 'text', maxlength: '8', placeholder: emojiOf({ ...p, emo: '' }), value: p.emo || '', 'aria-label': 'Emoji on the map',
        onchange: e => { const v = e.target.value.trim(); if (v && /\p{Extended_Pictographic}/u.test(v)) { p.emo = v; p.emoBy = 'me'; } else { delete p.emo; delete p.emoBy; e.target.value = ''; } save(); drawPlaces(); } })),
      el('label', { class: 'field' }, 'Notes', notes)));
  [...box.childNodes].forEach(n => { if (n.nodeType === 3) n.remove(); }); // empty slots
  const gi = gInfoBox(p); if (gi) (box.querySelector('.blurb') || box.querySelector('.dtitle')).after(gi);
  show('detail');
  if (!refresh) { body.scrollTop = 0; if (!DESKTOP() && snap !== 'full') setSnap('mid'); }
  drawPlaces();
  if (!o) { if (!refresh) focus([p.lat, p.lon], 16); return; }
  modes.replaceChildren(el('div', { class: 'spin' }, 'Working out travel times…'));
  const [walk, drive, transit] = await Promise.all([route('foot', o, p), route('car', o, p), gOn('routes') ? route('transit', o, p) : null]);
  if (selectedId !== id) return;
  const uber = uberEstimate(drive);
  const card = (key, icon, k, v, x) => el('button', { type: 'button', class: 'mode' + (selectedMode === key ? ' sel' : ''), onclick: () => { selectedMode = key; openDetail(id, true); } },
    el('span', { class: 'k' }, ic(icon), k), el('span', { class: 'v' }, v), el('span', { class: 'x' }, x));
  modes.replaceChildren(
    card('walk', 'walk', 'Walk', fmtDur(walk.dur), fmtDist(walk.dist) + (walk.est ? ' · estimate' : '')),
    card('drive', 'car', 'Drive', fmtDur(drive.dur), fmtDist(drive.dist) + (drive.live ? ' · traffic now' : drive.est ? ' · estimate' : ' · no traffic')),
    transit ? card('transit', 'train', 'Transit', fmtDur(transit.dur), transit.lines.length ? transit.lines.slice(0, 4).join(' · ') : 'Subway or bus') : null,
    card('uber', 'taxi', 'Uber', fmtDur(uber.dur), `About $${uber.lo}–${uber.hi}`),
    transit ? null : card('line', 'nav', 'Straight line', fmtDist(haversine(o, p)), 'As the crow flies'));
  layers.route.clearLayers();
  const geo = selectedMode === 'walk' ? walk.geo : selectedMode === 'line' ? null : selectedMode === 'transit' && transit ? transit.geo : drive.geo;
  if (geo) L.geoJSON(geo, { style: { color: selectedMode === 'walk' ? '#1e7bff' : selectedMode === 'transit' && transit ? '#7a3cff' : '#1f9d6b', weight: 6, opacity: .9, dashArray: selectedMode === 'walk' ? '1 10' : null, lineCap: 'round' } }).addTo(layers.route);
  else L.polyline([[o.lat, o.lon], [p.lat, p.lon]], { color: '#6b7080', weight: 3, dashArray: '4 8' }).addTo(layers.route);
  if (!refresh) fit([[o.lat, o.lon], [p.lat, p.lon]], 16);
}

/* ---------- EXPLORE (Overpass + events) ---------- */
const CATS = {
  ideas: ['For you', 'sparkle', null],
  sights: ['Sights', 'landmark', ['nwr["tourism"~"attraction|museum|gallery|viewpoint|artwork"]', 'nwr["historic"~"monument|memorial"]']],
  food: ['Food', 'food', ['nwr["amenity"~"restaurant|fast_food"]']],
  coffee: ['Coffee', 'coffee', ['nwr["amenity"="cafe"]']],
  bars: ['Bars', 'bar', ['nwr["amenity"~"bar|pub"]']],
  parks: ['Parks', 'tree', ['nwr["leisure"~"park|garden"]']],
  shops: ['Shops', 'bag', ['nwr["shop"~"mall|department_store|books|gift|clothes|music"]']],
  events: ['Events', 'ticket', null]
};
function renderExplore() {
  const box = document.querySelector('[data-screen=explore]');
  const o = nearOrigin();
  box.replaceChildren(
    el('div', { class: 'h-row' }, el('div', {}, el('h2', { class: 'title' }, 'Explore'), el('p', { class: 'sub' }, o ? `Around ${o.label === 'you' ? 'you' : o.label}` : 'Turn on location to explore where you are.')),
      el('button', { type: 'button', class: 'link', onclick: () => go('today') }, 'Done')),
    el('div', { class: 'chips' }, Object.entries(CATS).map(([k, [label, icon]]) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === exploreCat), onclick: () => { exploreCat = k; renderExplore(); findNearby(); } }, ic(icon), label))),
    el('div', { id: 'exploreOut' }, el('p', { class: 'sub' }, 'Pick a category to see what is close by.')));
}
async function findNearby() {
  exploreRan = true;
  if (exploreCat === 'events') return findEvents();
  if (exploreCat === 'ideas') return findIdeas();
  const out = $('#exploreOut'); if (!out) return;
  const o = nearOrigin();
  if (!o) { out.replaceChildren(el('div', { class: 'empty' }, el('div', { class: 'big' }, ic('compass')), el('h3', {}, 'Where are you?'), el('p', { class: 'sub' }, 'Turn on location with the arrow button at the top, or add your hotel in Trip, to see what is close by.'))); return; }
  out.replaceChildren(el('div', { class: 'spin' }, 'Looking around…'));
  const cat = exploreCat;
  try {
    const seen = new Set();
    const res = (await nearbyPlaces(cat, o)).filter(r => r.name && r.lat && !seen.has(r.name) && seen.add(r.name))
      .map(r => ({ ...r, d: haversine(o, r) })).sort((a, b) => a.d - b.d).slice(0, 40);
    if (cat !== exploreCat) return; // another category was tapped meanwhile
    layers.near.clearLayers();
    if (!res.length) { out.replaceChildren(el('p', { class: 'sub' }, 'Nothing found close by. Try another category.')); return; }
    res.forEach(r => L.marker([r.lat, r.lon], { icon: L.divIcon({ className: '', html: '<div class="pin near"><b>•</b></div>', iconSize: [26, 26], iconAnchor: [13, 26] }) }).bindTooltip(escTxt(r.name)).addTo(layers.near));
    out.replaceChildren(el('div', { class: 'list' }, res.map(r => {
      const [i, g] = look(r.cat || exploreCat);
      const on = S.places.some(p => p.name === r.name && haversine(p, r) < 40);
      return el('div', { class: 'row' }, el('span', { class: 'tile', style: `--g:${g}` }, ic(i)),
        el('button', { type: 'button', class: 'txt', style: 'border:0;background:none;text-align:left;padding:0', onclick: () => focus([r.lat, r.lon], 17) },
          el('b', {}, r.name), el('span', {}, [r.cat, `${fmtDist(r.d)} · ${fmtDur(walkSecs(r.d))} walk`].filter(Boolean).join(' · '))),
        el('button', { type: 'button', class: 'add' + (on ? ' on' : ''), 'aria-label': 'Add', onclick: e => { if (on) return; const b = e.currentTarget; chooseDay(r, () => { b.classList.add('on'); b.replaceChildren(ic('check')); }); } }, ic(on ? 'check' : 'plus')));
    })));
    fit(res.map(r => [r.lat, r.lon]).concat([[o.lat, o.lon]]), 16);
  } catch (e) {
    if (cat !== exploreCat) return;
    out.replaceChildren(el('div', { class: 'empty' }, el('p', { class: 'err' }, 'Could not load nearby places just now.'),
      el('button', { type: 'button', class: 'btn primary', onclick: findNearby }, 'Try again')));
  }
}
/* Nearby places: Google Places when a key is set, otherwise OpenStreetMap (Overpass). The free Overpass servers are
   often busy, so three public mirrors are tried in turn before giving up. */
const G_TYPES = { sights: ['tourist_attraction', 'museum', 'art_gallery'], food: ['restaurant'], coffee: ['cafe', 'coffee_shop'], bars: ['bar'], parks: ['park'],
  shops: ['shopping_mall', 'department_store', 'book_store', 'clothing_store', 'gift_shop'] };
const OVERPASS = [API.overpass, 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
async function nearbyPlaces(cat, o) {
  const R = 900;
  if (gOn('places')) {
    try {
      gCount('nearby');
      const j = await gFetch('https://places.googleapis.com/v1/places:searchNearby', {
        body: { includedTypes: G_TYPES[cat], maxResultCount: 20, rankPreference: 'DISTANCE', languageCode: 'en', locationRestriction: { circle: { center: gLL(o), radius: R } } },
        mask: 'places.displayName,places.location,places.primaryTypeDisplayName,places.shortFormattedAddress' });
      return (j.places || []).map(p => ({ name: p.displayName?.text, lat: p.location?.latitude, lon: p.location?.longitude, cat: (p.primaryTypeDisplayName?.text || '').toLowerCase(), address: p.shortFormattedAddress || '' }));
    } catch (e) { if ([401, 403].includes(e.status)) gFail('places', e); else console.warn('Google nearby failed, using the free service', e); }
  }
  const q = `[out:json][timeout:20];(${CATS[cat][2].map(s => `${s}["name"](around:${R},${o.lat},${o.lon});`).join('')});out center 80;`;
  let last;
  for (const url of OVERPASS) {
    try {
      const j = await getJSON(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined });
      return j.elements.map(e => {
        const t = e.tags || {};
        return { name: t.name, lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, cat: (t.tourism || t.amenity || t.leisure || t.shop || t.historic || '').replace(/_/g, ' '), address: [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ') };
      });
    } catch (e) { last = e; }
  }
  throw last;
}
/* "For you": popular and viral places for the destination, suggested by the AI helper. Every suggestion is looked up
   on the map before it is shown, so a made-up or closed place does not get through. */
const ideasCache = {};
async function findIdeas(again) {
  const out = $('#exploreOut'); if (!out) return;
  layers.near.clearLayers();
  const note = (icon, h, t) => out.replaceChildren(el('div', { class: 'empty' }, el('div', { class: 'big' }, ic(icon)), el('h3', {}, h), el('p', { class: 'sub' }, t)));
  if (!aiOn()) return note('sparkle', 'Ideas for your trip', 'Sign in to get popular and viral places picked for where you are going.');
  if (!S.trip.name && !S.hotel) return note('sparkle', 'Where are you going?', 'Add your trip name or hotel in Trip, and the helper suggests places for that city.');
  const k = bannerKey();
  const show = list => {
    const TAG = { viral: 'Viral', food: 'Food favourite', local: 'Local pick', classic: 'Classic' };
    out.replaceChildren(resultList(list.map(r => ({ ...r, address: [TAG[r.tag], r.why].filter(Boolean).join(' · ') })), ''),
      el('button', { type: 'button', class: 'btn block', onclick: () => findIdeas(true) }, ic('sparkle'), 'More ideas'),
      el('p', { class: 'sub', style: 'font-size:12px' }, 'Suggested by AI and checked against the map. Popularity changes, so check details before you go.'));
    list.forEach(r => L.circleMarker([r.lat, r.lon], { radius: 7, color: '#fff', weight: 2, fillColor: '#1f9d6b', fillOpacity: 1 }).bindTooltip(escTxt(r.name)).addTo(layers.near));
  };
  if (ideasCache[k] && !again) return show(ideasCache[k]);
  out.replaceChildren(el('div', { class: 'spin' }, 'Finding popular and viral places…'));
  try {
    const { data } = await sb.auth.getSession(); const tok = data.session?.access_token;
    const have = S.places.filter(p => p.type !== 'break').map(p => p.name).concat((ideasCache[k] || []).map(r => r.name));
    const when = S.trip.start ? dt(S.trip.start).toLocaleDateString('en', { month: 'long' }) : '';
    const place = [S.trip.name, S.hotel ? `hotel: ${S.hotel.name}, ${S.hotel.address || ''}` : ''].filter(Boolean).join('. ');
    const r = await fetch('api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok || ''}` }, body: JSON.stringify({ suggest: { place, when, have } }) });
    if (!r.ok) return note('sparkle', 'Not right now', r.status === 429 ? 'The AI helper has reached its free limit for now. Try again in a little while.' : 'The AI helper is not available right now.');
    const j = await r.json(), near = anchorPt(), found = [];
    for (const sug of (j.places || [])) {
      if (exploreCat !== 'ideas' || !out.isConnected) return;
      try {
        let hit = null;
        if (gOn('places')) {
          gCount('details');
          const g = ((await gFetch('https://places.googleapis.com/v1/places:searchText', { mask: 'places.id,places.displayName,places.location,places.shortFormattedAddress,places.types',
            body: { textQuery: `${sug.name} ${j.city || ''}`.trim(), maxResultCount: 1, ...(near ? { locationBias: { circle: { center: gLL(near), radius: 30000 } } } : {}) } })).places || [])[0];
          if (g && g.location) hit = { gid: g.id, name: g.displayName?.text || sug.name, lat: g.location.latitude, lon: g.location.longitude, cat: gCat(g.types) };
        } else {
          const f = (await searchPlaces(`${sug.name} ${j.city || ''}`.trim()))[0];
          if (f) hit = { name: sug.name, lat: f.lat, lon: f.lon, cat: sug.kind };
        }
        if (hit && (!near || haversine(near, hit) < 60000)) { found.push({ ...hit, cat: hit.cat || sug.kind, tag: sug.tag, why: sug.why }); out.replaceChildren(el('div', { class: 'spin' }, `Checking places on the map… ${found.length}`)); }
      } catch (e) { /* skip this one */ }
    }
    if (!found.length) return note('sparkle', 'No ideas this time', 'Nothing could be confirmed on the map. Try again in a moment.');
    ideasCache[k] = again ? (ideasCache[k] || []).concat(found) : found;
    show(ideasCache[k]);
  } catch (e) { note('sparkle', 'Not right now', 'The AI helper is not available right now.'); }
}
async function findEvents() {
  const out = $('#exploreOut'); if (!out) return;
  layers.near.clearLayers();
  const key = S.settings.tmKey;
  if (!key) {
    out.replaceChildren(el('div', { class: 'empty' }, el('div', { class: 'big' }, ic('ticket')), el('h3', {}, 'Concerts, shows and games'),
      el('p', { class: 'sub' }, 'Events come from Ticketmaster. Get a free key at developer.ticketmaster.com (takes a minute), then paste it in the Trip tab.'),
      el('div', { class: 'two', style: 'width:100%' }, el('button', { type: 'button', class: 'btn primary', onclick: () => go('me', { snap: 'full' }) }, 'Add key'),
        el('a', { class: 'btn', href: 'https://developer.ticketmaster.com/', target: '_blank', rel: 'noopener' }, 'Get a key'))));
    return;
  }
  const o = nearOrigin();
  if (!o) { out.replaceChildren(el('div', { class: 'empty' }, el('div', { class: 'big' }, ic('compass')), el('h3', {}, 'Where are you?'), el('p', { class: 'sub' }, 'Turn on location with the arrow button at the top, or add your hotel in Trip, to see what is close by.'))); return; }
  const iso = d => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const u = new URLSearchParams({ apikey: key, latlong: `${o.lat},${o.lon}`, radius: '3', unit: 'miles', size: '30', sort: 'date,asc', startDateTime: iso(new Date()), endDateTime: iso(new Date(Date.now() + 7 * 864e5)) });
  out.replaceChildren(el('div', { class: 'spin' }, 'Finding events this week…'));
  try {
    const j = await getJSON(`${API.tm}?${u}`);
    const evs = (j._embedded && j._embedded.events) || [];
    if (!evs.length) { out.replaceChildren(el('p', { class: 'sub' }, 'No ticketed events nearby this week.')); return; }
    out.replaceChildren(el('div', { class: 'list' }, evs.map(ev => {
      const v = ev._embedded?.venues?.[0] || {};
      const loc = v.location ? { lat: +v.location.latitude, lon: +v.location.longitude } : null;
      const img = (ev.images || []).find(i => i.ratio === '1_1') || (ev.images || [])[0];
      const when = ev.dates?.start?.dateTime ? new Date(ev.dates.start.dateTime).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : (ev.dates?.start?.localDate || '');
      const url = /^https:\/\//.test(ev.url || '') ? ev.url : null;
      const tile = el('span', { class: 'tile', style: `--g:${look('event')[1]}` }, ic('ticket'));
      if (img && /^https:\/\//.test(img.url)) tile.replaceChildren(el('img', { src: img.url, alt: '', loading: 'lazy' }));
      return el('div', { class: 'row' }, tile,
        el(url ? 'a' : 'div', { class: 'txt', href: url, target: url ? '_blank' : null, rel: url ? 'noopener' : null, style: 'color:inherit;text-decoration:none' }, el('b', {}, ev.name), el('span', {}, [when, v.name].filter(Boolean).join(' · '))),
        loc ? el('button', { type: 'button', class: 'add', 'aria-label': 'Add to plan', onclick: e => {
          const day = ev.dates?.start?.localDate; const b = e.currentTarget;
          addPlace({ name: ev.name, address: v.name || '', lat: loc.lat, lon: loc.lon, cat: 'event' }, tripDays().includes(day) ? day : null);
          b.classList.add('on'); b.replaceChildren(ic('check'));
        } }, ic('plus')) : null);
    })));
  } catch (e) { out.replaceChildren(el('p', { class: 'err' }, 'Could not load events. Check that your Ticketmaster key is right.')); }
}

/* ---------- accounts and sync (Supabase) ---------- */
// Signed in: the whole trip is saved to the person's own row and follows them across devices.
// Signed out, or with no backend configured: everything stays on this device, as before.
const CFG = window.BIGAPPLE_CONFIG || {};
// Accounts are username + password. The sign-in service needs an email-shaped id, so the username is stored as
// username@<usernameDomain>. No email is ever sent to it, and nobody has to own a real address.
const UDOM = CFG.usernameDomain || 'travelapp-puce-nu.vercel.app';
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s); // names always show with a capital first letter; sign-in stays lower case
const uname = e => { e = e || ''; return cap(e.endsWith('@' + UDOM) ? e.slice(0, -UDOM.length - 1) : e); };
const sb = (CFG.supabaseUrl && CFG.supabaseKey && window.supabase) ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey) : null;
let user = null, profile = null, syncT = null, syncMsg = '', lastSynced = 0, recovering = false;
const hasTrip = s => !!(s && (s.hotel || (s.places && s.places.length) || (s.trip && s.trip.start) || (s.past && s.past.length) || (s.settings && s.settings.country)));
function queueSync() {
  if (!sb || !user || profile?.blocked) return;
  if (syncT) return; // already scheduled; it sends the latest state when it fires
  syncT = setTimeout(pushCloud, 1200);
}
async function pushCloud() {
  clearTimeout(syncT); syncT = null;
  if (!sb || !user) return;
  S.owner = user.id;
  const { error } = await sb.from('trip_states').upsert({ user_id: user.id, data: S, updated_at: new Date().toISOString() });
  if (error) { syncMsg = 'Could not save to your account. Will retry.'; setTimeout(queueSync, 15000); }
  else { syncMsg = ''; lastSynced = Date.now(); }
  setSyncLine();
}
function setSyncLine() {
  const n = $('#syncLine'); if (!n) return;
  n.textContent = syncMsg || (lastSynced ? `Saved to your account ${ago(lastSynced)}` : 'Your trip is saved to your account');
}
async function onSignedIn(u) {
  if (user && user.id === u.id) return;
  user = u;
  const pr = await sb.rpc('trip_ensure_profile');
  profile = pr.data || null;
  loadGroup(true).then(groupPolling);
  if (profile?.blocked) { toast('This account has been blocked'); await sb.auth.signOut(); return; }
  const { data: row, error } = await sb.from('trip_states').select('data,updated_at').eq('user_id', u.id).maybeSingle();
  if (error) { syncMsg = 'Could not reach your account. Changes stay on this phone for now.'; rerender(); return; }
  const cloud = row && row.data, mine = S.owner === u.id, anon = !S.owner;
  const useCloud = () => { S = Object.assign(blank(), cloud); S.owner = u.id; save(true); lastSynced = Date.now(); go(tab); fitAll(); };
  const useLocal = () => { S.owner = u.id; save(); go(tab); };
  if (hasTrip(cloud)) {
    if (mine) { if ((cloud.updated || 0) > (S.updated || 0)) useCloud(); else useLocal(); }
    else if (anon && hasTrip(S)) {
      actionSheet('You already have a trip in your account', [
        { icon: 'download', label: 'Use the trip from my account', fn: useCloud },
        { icon: 'upload', label: 'Replace it with the trip on this phone', fn: useLocal }
      ]);
      $('#scrim').onclick = null; // must choose
      const cancel = $('#actionSheet').lastChild; cancel.textContent = 'Decide later (stay signed out)'; cancel.onclick = () => sb.auth.signOut();
    } else useCloud();
  } else if (mine || anon) useLocal();
  else { S = blank(); S.owner = u.id; save(); go(tab); } // another account's data was on this device
  rerender();
}
function onSignedOut() {
  if (!user) return;
  user = null; profile = null; clearTimeout(syncT); syncT = null;
  clearInterval(groupT); groupT = null; applyGroup(null); lastSent = null; if (live) setLive(false);
  S = blank(); save(true); // the trip stays safe in the account; clear this device
  go('today'); drawPlaces(); drawFriends();
}
if (sb) {
  sb.auth.onAuthStateChange((ev, session) => {
    // defer: Supabase forbids calling its API from inside this callback
    setTimeout(() => {
      if (ev === 'PASSWORD_RECOVERY') { recovering = true; go('me', { snap: 'full' }); }
      if (session?.user) { showGate(false); onSignedIn(session.user); }
      else { if (ev === 'SIGNED_OUT') onSignedOut(); showGate(true); }
    }, 0);
  });
  addEventListener('visibilitychange', () => { if (document.hidden && syncT) pushCloud(); });
}
function accountCard() {
  if (!sb) return null;
  const f = (label, input) => el('label', { class: 'field' }, label, input);
  const msg = el('p', { class: 'sub', role: 'status' });
  const say = (t, bad) => { msg.textContent = t; msg.className = bad ? 'err' : 'sub'; };
  if (recovering) {
    const np = el('input', { type: 'password', autocomplete: 'new-password', minlength: '8', required: true, placeholder: 'At least 8 characters' });
    return el('form', { class: 'card form', onsubmit: async e => {
      e.preventDefault();
      const { error } = await sb.auth.updateUser({ password: np.value });
      if (error) return say(error.message, true);
      recovering = false; toast('Password changed'); renderMe();
    } }, el('h3', { class: 'sec' }, 'Choose a new password'), f('New password', np), msg, el('button', { type: 'submit', class: 'btn primary block' }, 'Save password'));
  }
  if (user) {
    return el('div', { class: 'card form' },
      el('div', { class: 'acct' }, el('span', { class: 'avatar' }, (uname(user.email) || '?')[0].toUpperCase()),
        el('div', { class: 'txt' }, el('b', {}, uname(user.email)), el('span', { id: 'syncLine', class: 'sub' }, syncMsg || (lastSynced ? `Saved to your account ${ago(lastSynced)}` : 'Your trip is saved to your account'))),
        profile?.is_admin ? el('span', { class: 'tag day' }, 'Admin') : null),
      el('div', { class: profile?.is_admin ? 'two' : '' },
        profile?.is_admin ? el('button', { type: 'button', class: 'btn primary', onclick: () => { prevTab = 'me'; go('admin', { snap: 'full' }); } }, ic('users'), 'Admin panel') : null,
        el('button', { type: 'button', class: 'btn block', onclick: async e => { e.currentTarget.disabled = true; await pushCloud(); await sb.auth.signOut(); toast('Signed out'); } }, ic('logout'), 'Sign out')));
  }
  return null; // signed out: the login page covers the app
}
/* ---------- login page ---------- */
function authForm() {
  const f = (label, input) => el('label', { class: 'field' }, label, input);
  const msg = el('p', { class: 'sub', role: 'status' });
  const say = (t, bad) => { msg.textContent = t; msg.className = bad ? 'err' : 'sub'; };
  let mode = 'in';
  const email = el('input', { type: 'text', autocomplete: 'username', required: true, placeholder: 'For example alex_ny', minlength: '3', maxlength: '20', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' });
  const pass = el('input', { type: 'password', autocomplete: 'current-password', required: true, minlength: '8', placeholder: 'At least 8 characters' });
  const submit = el('button', { type: 'submit', class: 'btn primary block' }, 'Sign in');
  const seg = el('div', { class: 'seg', style: 'grid-template-columns:1fr 1fr' },
    ...[['in', 'Sign in'], ['up', 'Create account']].map(([m, l]) => el('button', { type: 'button', 'aria-pressed': String(m === 'in'), onclick: e => {
      mode = m; seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      submit.textContent = l; pass.autocomplete = m === 'in' ? 'current-password' : 'new-password'; forgot.hidden = m !== 'up'; say('');
    } }, l)));
  const forgot = el('p', { class: 'sub', hidden: true }, 'No email needed. Keep your password somewhere safe: without an email it cannot be reset.');
  return el('form', { class: 'card form', onsubmit: async e => {
    e.preventDefault();
    const u = email.value.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(u)) return say('Usernames are 3 to 20 characters: letters, numbers, dot, dash or underscore.', true);
    submit.disabled = true; say(mode === 'in' ? 'Signing in…' : 'Creating your account…');
    const creds = { email: `${u}@${UDOM}`, password: pass.value };
    const { data, error } = mode === 'in' ? await sb.auth.signInWithPassword(creds) : await sb.auth.signUp({ ...creds, options: { data: { username: u } } });
    submit.disabled = false;
    if (error) return say(/invalid login/i.test(error.message) ? 'That username and password do not match.' : /already registered|already exists/i.test(error.message) ? 'That username is taken. Try another one.' : /confirm/i.test(error.message) ? 'Accounts are not fully switched on yet. Ask the app owner to turn off email confirmation.' : error.message.replace(/email( address)?/gi, 'username'), true);
    if (mode === 'up' && !data.session) return say(data.user && !(data.user.identities || []).length ? 'That username is taken. Try another one.' : 'Accounts are not fully switched on yet. Ask the app owner to turn off email confirmation.', true);
    toast(mode === 'in' ? 'Signed in' : 'Account created');
  } },
    seg, f('Username', email), f('Password', pass), msg, submit, forgot);
}
function showGate(on) {
  if (on) aiChat.length = 0; // a new person starts with an empty conversation
  setTimeout(aiFabSync, 0);
  const g = $('#gate');
  if (!g || g.hidden === !on) return;
  g.hidden = !on;
  if (!on) setupSoon(4000);
  g.replaceChildren(...(on ? [el('div', { class: 'gate-in' },
    el('div', { class: 'gate-brand' }, el('img', { class: 'gate-logo', src: 'icon.svg', alt: '', width: '76', height: '76' }), el('h1', {}, 'Trailhead'),
      el('p', {}, 'Plan your days, see what is near you, and get there the easy way.')),
    authForm())] : []));
}

/* ---------- admin panel ---------- */
// Google's free monthly allowance per billing category (Maps Platform pricing, 2025 onwards)
const G_FREE = [
  ['tiles', 'Map tiles', 100000],
  ['autocomplete', 'Search autofill', 10000],
  ['details', 'Place lookups', 10000],
  ['nearby', 'Nearby places', 5000],
  ['routes', 'Walk and transit times', 10000],
  ['routes_pro', 'Drive times with traffic', 5000],
  ['hours', 'Place details (hours, ratings)', 1000],
  ['photos', 'Place photos', 1000]
];
async function renderAdmin() {
  const box = document.querySelector('[data-screen=admin]');
  const head = el('div', { class: 'h-row' }, el('div', {}, el('h2', { class: 'title' }, 'Admin'), el('p', { class: 'sub' }, 'People using the app')),
    el('button', { type: 'button', class: 'link', onclick: () => go('me') }, 'Done'));
  if (!sb || !profile?.is_admin) { box.replaceChildren(head, el('div', { class: 'empty' }, el('p', { class: 'sub' }, 'Only admins can open this page.'))); return; }
  box.replaceChildren(head, el('div', { class: 'spin' }, 'Loading people…'));
  const { data, error } = await sb.rpc('trip_admin_users');
  if (error) { box.replaceChildren(head, el('p', { class: 'err' }, 'Could not load the list. ' + error.message)); return; }
  const rows = data || [], week = Date.now() - 7 * 864e5;
  const stat = (n, l) => el('div', { class: 'astat' }, el('b', {}, n), el('span', {}, l));
  const stats = el('div', { class: 'astats' },
    stat(rows.length, 'Accounts'),
    stat(rows.filter(r => new Date(r.last_seen) > week).length, 'Active this week'),
    stat(rows.filter(r => r.places > 0 || r.trip_start).length, 'With a trip'),
    stat(rows.reduce((a, r) => a + (r.places || 0), 0), 'Places saved'));
  const fmtD = d => d ? new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
  await gFlush();
  const usage = await sb.rpc('trip_admin_usage');
  const usageBox = el('div', { class: 'card form' }, el('h3', { class: 'sec' }, `Google usage, ${new Date().toLocaleDateString(undefined, { month: 'long' })}`));
  if (usage.error) usageBox.append(el('p', { class: 'sub' }, /does not exist|PGRST202/i.test(usage.error.message + usage.error.code) ? 'Usage tracking is not switched on yet. It needs one more setup step in the database.' : 'Could not load usage. ' + usage.error.message));
  else {
    const got = Object.fromEntries((usage.data || []).map(r => [r.api, Number(r.calls)]));
    const dayN = new Date().getDate(), daysIn = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
    G_FREE.forEach(([k, label, cap]) => {
      const n = got[k] || 0, pct = n / cap, proj = Math.round(n / dayN * daysIn);
      usageBox.append(el('div', { class: 'usage' + (pct >= 1 ? ' over' : pct >= .8 || proj > cap ? ' warn' : '') },
        el('div', { class: 'h-row' }, el('b', {}, label), el('span', {}, `${n.toLocaleString()} of ${cap.toLocaleString()} free`)),
        el('div', { class: 'meter' }, el('i', { style: `width:${Math.min(100, Math.max(n ? 1.5 : 0, pct * 100))}%` })),
        el('span', { class: 'sub' }, pct >= 1 ? 'Over the free allowance. Further requests are billed by Google.' : proj > cap ? `On pace for about ${proj.toLocaleString()} this month, which is over the free allowance.` : `${Math.round(pct * 100)}% used. On pace for about ${proj.toLocaleString()} this month.`)));
    });
    usageBox.append(el('p', { class: 'sub' }, G.key ? 'Counted by the app from everyone signed in. Google\'s own billing page is the official number.' : 'No Google key is set, so the app is using the free services and nothing is billed.'),
      el('a', { class: 'btn block', href: 'https://console.cloud.google.com/google/maps-apis/metrics', target: '_blank', rel: 'noopener' }, 'Open Google\'s usage page'));
  }
  let q = '';
  const list = el('div', { class: 'list' });
  const draw = () => {
    const shown = rows.filter(r => uname(r.email).toLowerCase().includes(q));
    list.replaceChildren(...(shown.length ? shown.map(r => el('button', { type: 'button', class: 'row', onclick: () => adminMenu(r) },
      el('span', { class: 'tile', style: r.blocked ? '--g:var(--card2)' : r.is_admin ? '--g:var(--ink)' : '' }, (uname(r.email) || '?')[0].toUpperCase()),
      el('span', { class: 'txt' }, el('b', {}, uname(r.email) || 'No name'),
        el('span', {}, [r.blocked ? 'Blocked' : r.is_admin ? 'Admin' : '', `Joined ${fmtD(r.created_at)}`, `${r.places} ${r.places === 1 ? 'place' : 'places'}`, `seen ${ago(new Date(r.last_seen).getTime())}`].filter(Boolean).join(' · '))),
      r.id === user.id ? el('span', { class: 'tag' }, 'You') : null)) : [el('div', { class: 'row' }, el('span', { class: 'sub' }, 'No one matches that search.'))]));
  };
  const search = el('input', { type: 'search', placeholder: 'Search by username', 'aria-label': 'Search people', oninput: e => { q = e.target.value.trim().toLowerCase(); draw(); } });
  draw();
  box.replaceChildren(head, stats, usageBox, el('h3', { class: 'sec' }, 'People'), el('div', { class: 'searchbox' }, ic('search'), search), list,
    el('p', { class: 'sub' }, 'You can see who has an account and how much they have planned, but not the places in their trips.'));
}
function adminMenu(r) {
  if (r.id === user.id) return toast('This is you. Ask another admin to change your access.');
  const act = async (fn, okMsg) => { const { error } = await fn(); toast(error ? error.message : okMsg); if (!error) renderAdmin(); };
  const confirmFirst = (label, fn) => () => actionSheet(`${label}?`, [{ icon: 'check', label: `Yes, ${label.toLowerCase()}`, fn }]);
  actionSheet(uname(r.email) || 'Account', [
    r.blocked ? null : { icon: 'star', label: r.is_admin ? 'Remove admin access' : 'Make admin', fn: () => act(() => sb.rpc('trip_admin_set', { target: r.id, make_admin: !r.is_admin, make_blocked: false }), r.is_admin ? 'Admin access removed' : 'Now an admin') },
    { icon: 'x', label: r.blocked ? 'Unblock' : 'Block this account', fn: r.blocked
      ? () => act(() => sb.rpc('trip_admin_set', { target: r.id, make_admin: false, make_blocked: false }), 'Unblocked')
      : confirmFirst('Block this account', () => act(() => sb.rpc('trip_admin_set', { target: r.id, make_admin: false, make_blocked: true }), 'Blocked')) },
    { icon: 'trash', label: 'Delete their saved trip', fn: confirmFirst('Delete their saved trip', () => act(() => sb.rpc('trip_admin_clear', { target: r.id }), 'Trip deleted')) }
  ].filter(Boolean));
}

/* ---------- TRIP / settings ---------- */
function renderMe() {
  const box = document.querySelector('[data-screen=me]');
  const f = (label, input) => el('label', { class: 'field' }, label, input);
  const name = el('input', { type: 'text', value: S.trip.name || '', placeholder: 'For example Lisbon in May' });
  const start = el('input', { type: 'date', value: S.trip.start || '' });
  const end = el('input', { type: 'date', value: S.trip.end || '' });
  const hn = el('input', { type: 'text', value: S.hotel?.name || '', placeholder: 'Start typing your hotel' });
  const ha = el('input', { type: 'text', value: S.hotel?.address || '', placeholder: 'Street address and city' });
  const hs = el('p', { class: 'sub' }, S.hotel ? 'Your hotel is on the map. Every day starts and ends here.' : 'Every day starts and ends at your hotel.');
  // hotel name autocompletes from hotels in New York
  let picked = null, ht;
  const sug = el('div', { class: 'list sugg', hidden: true });
  hn.addEventListener('input', () => {
    picked = null; clearTimeout(ht);
    const q = hn.value.trim();
    if (q.length < 2) { sug.hidden = true; return; }
    ht = setTimeout(async () => {
      try {
        const res = (await suggest(q, { osm_tag: 'tourism' })).slice(0, 5);
        sug.replaceChildren(...res.map(r => el('button', { type: 'button', class: 'row', onclick: async () => { hn.value = r.name; ha.value = r.address; sug.hidden = true; if (await ready(r)) picked = r; } },
          el('span', { class: 'tile', style: `--g:${look('hotel')[1]}` }, ic('bed')), el('span', { class: 'txt' }, el('b', {}, r.name), el('span', {}, r.address)))));
        sug.hidden = !res.length;
      } catch (e) { sug.hidden = true; }
    }, 280);
  });
  const tripForm = el('form', { class: 'card form', onsubmit: async e => {
    e.preventDefault();
    S.trip.name = name.value.trim();
    S.trip.start = start.value;
    S.trip.end = end.value && end.value >= start.value ? end.value : start.value;
    const n = hn.value.trim(), a = ha.value.trim();
    if (picked && picked.name === n) { S.hotel = { name: n, address: a || picked.address, lat: picked.lat, lon: picked.lon }; hs.textContent = 'Hotel saved. Every day starts and ends here.'; }
    else if (n || a) {
      if (!S.hotel || S.hotel.address !== a || S.hotel.name !== n) {
        hs.textContent = 'Finding your hotel on the map…';
        try {
          let r = a ? await searchPlaces(a) : [];
          if (!r.length && n) r = await searchPlaces(a ? `${n} ${a}` : n);
          if (!r.length) hs.textContent = 'Could not find that address. Try the full street address.';
          else { S.hotel = { name: n || r[0].name, address: a || r[0].address, lat: r[0].lat, lon: r[0].lon }; hs.textContent = `Found: ${r[0].address || r[0].name}`; }
        } catch (err) { hs.textContent = 'Address search is not reachable right now. Try again in a moment.'; }
      }
    } else S.hotel = null;
    save(); drawPlaces(); toast('Trip saved'); fitAll();
  } },
    el('h3', { class: 'sec' }, 'Trip'), f('Trip name', name), el('div', { class: 'two' }, f('Arrive', start), f('Leave', end)),
    el('h3', { class: 'sec' }, 'Hotel'), f('Hotel name', hn), sug, f('Address', ha), hs,
    el('button', { type: 'submit', class: 'btn primary block' }, 'Save trip'));

  const share = groupCard();

  const alertsOn = el('input', { type: 'checkbox', checked: S.settings.alerts, onchange: e => { S.settings.alerts = e.target.checked; save(); } });
  const seg = el('div', { class: 'seg' }, [150, 300, 500, 800].map(m => [m, fmtDist(m)]).map(([m, l]) =>
    el('button', { type: 'button', 'aria-pressed': String(S.settings.radius === m), onclick: () => { S.settings.radius = m; save(); renderMe(); } }, l)));
  const alerts = el('div', { class: 'card form' }, el('h3', { class: 'sec' }, 'Nearby alerts'),
    el('label', { class: 'switch' }, 'Tell me when I am near a saved place', alertsOn),
    el('div', { class: 'field' }, 'Alert distance', seg),
    el('p', { class: 'sub' }, 'Alerts work while the app is open. Add it to your home screen and keep it open while you walk.'));
  const notif = notifyCard();

  const key = el('input', { type: 'text', value: S.settings.tmKey || '', placeholder: 'Paste your free key', autocomplete: 'off' });
  const events = el('div', { class: 'card form' }, el('h3', { class: 'sec' }, 'Events'),
    f('Ticketmaster API key', key), el('p', { class: 'sub' }, 'Free at developer.ticketmaster.com. It stays on this phone.'),
    el('button', { type: 'button', class: 'btn', onclick: () => { S.settings.tmKey = key.value.trim(); save(); toast(S.settings.tmKey ? 'Events key saved' : 'Events key removed'); } }, 'Save key'));

  const importIn = el('input', { type: 'file', accept: 'application/json', onchange: importBackup });
  const reset = el('button', { type: 'button', class: 'btn danger', onclick: e => {
    const b = e.currentTarget;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again to clear'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Clear all'; } }, 3000); return; }
    const keep = (({ country, tz, dist, temp }) => ({ country, tz, dist, temp }))(S.settings);
    const past = S.past || [];
    S = blank(); S.past = past; Object.assign(S.settings, JSON.parse(JSON.stringify(keep))); if (user) S.owner = user.id; save(); go('today'); drawPlaces(); toast('Cleared');
  } }, 'Clear all');
  const data = el('div', { class: 'card form' }, el('h3', { class: 'sec' }, 'Your data'),
    el('p', { class: 'sub' }, 'Everything is saved on this device only.'),
    el('div', { class: 'two' }, el('button', { type: 'button', class: 'btn', onclick: exportBackup }, ic('download'), 'Export'),
      el('label', { class: 'btn filebtn' }, ic('upload'), 'Import', importIn)),
    el('div', { class: 'two' }, el('button', { type: 'button', class: 'btn', onclick: loadSample }, ic('sparkle'), 'Sample trip'), reset));

  box.replaceChildren(...[el('h2', { class: 'title' }, 'Your trip'), accountCard(), tripForm, share, regionCard(), offlineCard(), alerts, notif, events, data].filter(Boolean));
}
function friendList() {
  return el('div', { class: 'list' }, shownFriends().map(fr => el('div', { class: 'row' },
    el('span', { class: 'tile', style: '--g:linear-gradient(135deg,#ff5fa2,#e0218a)' }, (fr.name || '?')[0].toUpperCase()),
    el('button', { type: 'button', class: 'txt', style: 'border:0;background:none;text-align:left;padding:0', onclick: () => { focus([fr.lat, fr.lon], 17); setSnap('low'); } },
      el('b', {}, fr.name), el('span', {}, [`Seen ${ago(fr.t)}`, me ? `${fmtDist(haversine(me, fr))} from you` : ''].filter(Boolean).join(' · '))),
    el('a', { class: 'add', 'aria-label': `Directions to ${fr.name}`, href: mapsLink(fr, 'walking'), target: '_blank', rel: 'noopener' }, ic('nav')))));
}

/* ---------- trip group: live location, visible only to people in the same group ---------- */
let group = null, members = [], groupErr = '', groupT = null, sharing = false, lastSent = null, shareSeen = null;
const shownFriends = () => members.filter(m => !m.me && m.sharing && m.lat != null).map(m => { const t = Date.parse(m.at) || Date.now(); return { name: m.name, lat: m.lat, lon: m.lon, t, stale: Date.now() - t > 5 * 60000 }; });
/* ---------- shared plan ("Plan together") ----------
   With the switch on, the trip, hotel, places, day times and expenses live in one copy for the whole group
   (supabase/shared-trip.sql). Every change is sent with the version it started from; if a friend saved in between,
   the two are merged (their plan, plus whatever was added here) and sent again. Settings and past trips stay personal. */
var sharedReady = false; // set at start-up, like autoReady
let sharedT = null, sharedLast = '', sharedBusy = false;
const sharedDoc = () => ({ trip: { name: S.trip.name, start: S.trip.start, end: S.trip.end }, hotel: S.hotel, places: S.places, expenses: S.expenses || [], dayStart: S.dayStart || {}, dayEnd: S.dayEnd || {}, dayHand: S.dayHand || {} });
const sharedIds = d => [...(d.places || []), ...(d.expenses || [])].map(x => x.id);
const typing = () => !!document.activeElement?.matches?.('input,textarea,select');
function applyShared(d, rev) {
  S.trip = { name: '', start: '', end: '', ...(d.trip || {}), askedOn: S.trip.askedOn };
  S.hotel = d.hotel || null; S.places = d.places || []; S.expenses = d.expenses || []; S.dayStart = d.dayStart || {}; S.dayEnd = d.dayEnd || {}; S.dayHand = d.dayHand || {};
  S.sharedRev = rev; S.sharedIds = sharedIds(d); sharedLast = JSON.stringify(sharedDoc());
  save(true); queueSync();
  if (!typing()) { rerender(); if (tab === 'plan' && !selectedId) drawDayRoute(); if (!document.querySelector('[data-screen=budget]').hidden) renderBudget(); }
}
// their plan, plus anything added here since the last version both sides had
function mergeShared(remote, local) {
  const base = new Set(S.sharedIds || []);
  const mix = (r, l) => { const have = new Set((r || []).map(x => x.id)); return (r || []).concat((l || []).filter(x => !have.has(x.id) && !base.has(x.id))); };
  return { ...remote, places: mix(remote.places, local.places), expenses: mix(remote.expenses, local.expenses) };
}
function queueShared() {
  if (!sharedReady || !S.shared || !sb || !user || !group) return;
  if (JSON.stringify(sharedDoc()) === sharedLast) return; // nothing in the shared part changed
  clearTimeout(sharedT); sharedT = setTimeout(pushShared, 1500);
}
async function pushShared(again) {
  clearTimeout(sharedT); sharedT = null;
  if (!S.shared || !sb || !user || !group || sharedBusy) return;
  sharedBusy = true;
  try {
    const doc = sharedDoc(), sent = JSON.stringify(doc);
    const { data, error } = await sb.rpc('trip_shared_set', { new_data: doc, base_rev: S.sharedRev || 0 });
    if (error) { if (/does not exist|not find|PGRST202/i.test(error.message + error.code)) { S.shared = false; save(); toast('Shared plans are not switched on yet'); rerender(); } else sharedT = setTimeout(pushShared, 15000); return; }
    if (data.conflict) {
      sharedBusy = false;
      applyShared(mergeShared(data.data || {}, doc), data.rev); sharedLast = JSON.stringify(data.data || {});
      if (!again) { toast('Your group changed the plan too. Both sets of changes are kept.'); return pushShared(true); }
      return;
    }
    S.sharedRev = data.rev; S.sharedIds = sharedIds(doc); sharedLast = sent; save(true); queueSync();
    if (JSON.stringify(sharedDoc()) !== sent) queueShared(); // edited again while saving
  } finally { sharedBusy = false; }
}
async function pullShared() {
  if (!S.shared || !sb || !user || !group || sharedBusy || sharedT) return;
  const { data, error } = await sb.rpc('trip_shared_get');
  if (error || !data || sharedT || sharedBusy) return;
  if (data.rev !== S.sharedRev) { applyShared(data.data || {}, data.rev); if (data.by && !typing()) toast(`${cap(data.by)} updated the plan`); }
}
async function setShared(on) {
  if (!on) { S.shared = false; save(); rerender(); toast('This plan is yours alone again. The group keeps its copy.'); return; }
  const { data, error } = await sb.rpc('trip_shared_get');
  if (error) { toast(/does not exist|not find|PGRST202/i.test(error.message + error.code) ? 'Shared plans are not switched on yet. The app owner needs to finish the setup.' : 'Could not reach your group. Try again.'); rerender(); return; }
  const start = (rev, mine) => { S.shared = true; S.sharedRev = rev; S.sharedIds = mine ? [] : S.sharedIds; sharedLast = ''; save(); rerender(); };
  const theirs = data && data.data && ((data.data.places || []).length || (data.data.trip || {}).start || data.data.hotel);
  if (!theirs) { start(data ? data.rev : 0, true); toast(`Your plan is now shared with ${group.name}`); return; }
  const useTheirs = () => { archiveCurrent(); S.shared = true; applyShared(data.data, data.rev); toast(`You are now planning with ${group.name}`); };
  if (!curTrip()) return useTheirs();
  actionSheet(`${group.name} already has a shared plan`, [
    { icon: 'users', label: "Use the group's plan (mine moves to Past trips)", fn: useTheirs },
    { icon: 'upload', label: 'Replace it with my plan', fn: () => { start(data.rev, true); toast(`Your plan is now shared with ${group.name}`); } }
  ]);
  rerender();
}
function applyGroup(d) {
  group = d && d.group; members = ((d && d.members) || []).map(m => ({ ...m, name: cap(m.name) }));
  const mine = members.find(m => m.me); sharing = !!(mine && mine.sharing);
  drawFriends();
}
async function loadGroup(quiet) {
  if (!sb || !user) { applyGroup(null); return; }
  const { data, error } = await sb.rpc('trip_group_get');
  if (error) { groupErr = /does not exist|not find|PGRST202/i.test(error.message + error.code) ? 'setup' : 'offline'; if (!quiet) rerender(); return; }
  const before = JSON.stringify([group, members]);
  groupErr = ''; applyGroup(data);
  // tell this person when someone in their group starts sharing their location (never on the first look after opening)
  const now = {}; members.forEach(m => { if (!m.me) now[m.id] = !!(m.sharing && m.lat != null); });
  if (shareSeen && group && S.settings.alerts) {
    const started = members.filter(m => !m.me && now[m.id] && shareSeen[m.id] === false);
    if (started.length) {
      const names = started.map(m => cap(m.name)), title = names.length === 1 ? `${names[0]} is sharing their location` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} are sharing their location`;
      toast(title); if ('vibrate' in navigator) navigator.vibrate(80);
      notify(title, { body: `Open Trailhead to see where ${names.length === 1 ? 'they are' : 'everyone is'} on the map.`, tag: 'share-' + started[0].id });
    }
  }
  shareSeen = group ? now : null;
  if (S.shared && !group) { S.shared = false; save(); } // left or removed from the group: keep a private copy
  if (S.shared) pullShared();
  if (sharing && watchId == null) startLocation(); // keep sharing after a reload
  if (before !== JSON.stringify([group, members]) && (tab === 'me' || tab === 'today') && !document.activeElement?.matches?.('input,textarea,select')) rerender();
}
function groupPolling() {
  clearInterval(groupT); groupT = null;
  if (sb && user) groupT = setInterval(() => { const bg = document.hidden; // in the background keep looking only if a notification could be shown
    if ((!bg && (group || live)) || (bg && group && S.settings.alerts && 'Notification' in window && Notification.permission === 'granted')) loadGroup(true); }, 12000);
}
async function groupCall(fn, args, okMsg) {
  const { data, error } = await sb.rpc(fn, args);
  if (error) { toast(error.message[0].toUpperCase() + error.message.slice(1)); return false; }
  if (data && data.members) applyGroup(data); else await loadGroup(true);
  if (okMsg) toast(okMsg);
  rerender(); return true;
}
async function setSharing(on) {
  if (on && !group) return;
  if (on && watchId == null) startLocation();
  if (!on) { lastSent = null; await groupCall('trip_loc_set', { lat: null, lon: null, acc: null, share: false }, 'Location sharing is off'); return; }
  sharing = true; lastSent = null;
  if (me) sendLoc(); else toast('Sharing starts as soon as your phone finds your location');
  rerender();
}
async function sendLoc() {
  if (!sharing || !me || !sb || !user || !group) return;
  // not on every GPS tick: after 25 m of movement, or once a minute while standing still
  if (lastSent && Date.now() - lastSent.t < 8000) return;
  if (lastSent && haversine(lastSent, me) < 25 && Date.now() - lastSent.t < 60000) return;
  lastSent = { lat: me.lat, lon: me.lon, t: Date.now() };
  const { error } = await sb.rpc('trip_loc_set', { lat: me.lat, lon: me.lon, acc: Math.round(me.acc || 0), share: true });
  if (error) lastSent = null;
}
function groupCard() {
  if (!sb || !user) return null;
  const f = (label, input) => el('label', { class: 'field' }, label, input);
  if (groupErr === 'setup') return el('div', { class: 'card form' }, el('h3', { class: 'sec' }, 'Trip group'), el('p', { class: 'sub' }, 'Groups are not switched on yet. The app owner needs to finish one setup step.'));
  if (!group) {
    const name = el('input', { type: 'text', maxlength: '40', placeholder: 'For example Summer trip crew' });
    const code = el('input', { type: 'text', maxlength: '12', placeholder: 'Code from a friend', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false' });
    return el('div', { class: 'card form' }, el('h3', { class: 'sec' }, 'Trip group'),
      el('p', { class: 'sub' }, 'Travel together. People in the same group can see each other live on the map. Nobody outside the group can.'),
      el('form', { class: 'form', onsubmit: e => { e.preventDefault(); if (name.value.trim()) groupCall('trip_group_create', { gname: name.value.trim() }, 'Group created. Share the code with your friends.'); } },
        f('Start a group', name), el('button', { type: 'submit', class: 'btn primary block' }, ic('users'), 'Create group')),
      el('form', { class: 'form', onsubmit: e => { e.preventDefault(); if (code.value.trim()) groupCall('trip_group_join', { gcode: code.value.trim() }, 'You joined the group'); } },
        f('Or join one', code), el('button', { type: 'submit', class: 'btn block' }, 'Join with code')));
  }
  const pretty = group.code.replace(/^(.{4})(.+)$/, '$1-$2');
  const invite = `Join my trip group "${group.name}" on Trailhead. Open ${location.origin}${location.pathname}, go to Trip, and enter the code ${pretty}`;
  const sw = el('input', { type: 'checkbox', checked: sharing, onchange: e => setSharing(e.target.checked) });
  return el('div', { class: 'card form' },
    el('div', { class: 'h-row' }, el('h3', { class: 'sec' }, group.name), el('span', { class: 'tag' }, ic('users'), `${members.length}`)),
    el('div', { class: 'codebox' }, el('div', {}, el('span', { class: 'sub' }, 'Group code'), el('b', {}, pretty)),
      el('button', { type: 'button', class: 'btn', onclick: () => { if (navigator.share) navigator.share({ title: 'Trailhead group', text: invite }).catch(() => {}); else navigator.clipboard?.writeText(invite).then(() => toast('Invite copied'), () => toast(pretty)); } }, ic('share'), 'Invite')),
    el('label', { class: 'switch' }, 'Plan together', el('input', { type: 'checkbox', checked: !!S.shared, onchange: e => setShared(e.target.checked) })),
    el('p', { class: 'sub' }, S.shared ? 'On. Everyone in the group who switches this on sees and edits the same plan and expenses.' : 'Off. Your plan is only yours. Switch on to plan one trip with the whole group.'),
    el('label', { class: 'switch' }, 'Share my live location with this group', sw),
    el('p', { class: 'sub' }, sharing ? 'On. Your group sees you while the app is open. Switch it off and your position is erased.' : 'Off. Nobody can see where you are.'),
    el('div', { class: 'list' }, members.map(m => {
      const fr = m.sharing && m.lat != null, t = fr ? Date.parse(m.at) : 0;
      return el('div', { class: 'row' }, el('span', { class: 'tile', style: m.me ? '--g:var(--you)' : '--g:linear-gradient(135deg,#ff5fa2,#e0218a)' }, (m.name || '?')[0].toUpperCase()),
        el('button', { type: 'button', class: 'txt', style: 'border:0;background:none;text-align:left;padding:0', disabled: !fr, onclick: () => { focus([m.lat, m.lon], 17); setSnap('low'); } },
          el('b', {}, m.me ? `${m.name} (you)` : m.name),
          el('span', {}, m.me ? (sharing ? (me ? 'Sharing live now' : 'Sharing, waiting for GPS') : 'Not sharing') : fr ? [`Live · ${ago(t)}`, me ? `${fmtDist(haversine(me, m))} away` : ''].filter(Boolean).join(' · ') : m.sharing ? 'Waiting for location' : 'Not sharing')));
    })),
    el('button', { type: 'button', class: 'btn block', onclick: e => { const b = e.currentTarget; if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again to leave'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Leave group'; } }, 3000); return; } lastSent = null; groupCall('trip_group_leave', {}, 'You left the group'); } }, 'Leave group'));
}

/* ---------- live view: the map follows you while you walk ---------- */
let live = false, following = true, wakeLock = null;
function liveTarget() {
  if (!me) return null;
  const today = dayStops(isoToday()).find(p => !p.done);
  if (today) return { p: today, why: 'Next stop' };
  const near = S.places.filter(p => p.type !== 'break' && !p.done).map(p => ({ p, d: haversine(me, p) })).sort((a, b) => a.d - b.d)[0];
  return near ? { p: near.p, why: near.p.day ? 'Closest stop' : 'Closest on your list' } : null;
}
function drawLive() {
  const bar = $('#liveBar'); layers.live.clearLayers();
  if (!live) { bar.hidden = true; return; }
  const t = liveTarget(), fr = shownFriends();
  if (t && me) L.polyline([[me.lat, me.lon], [t.p.lat, t.p.lon]], { color: '#2f7dff', weight: 5, opacity: .8, dashArray: '1 10', lineCap: 'round' }).addTo(layers.live);
  const d = t && me ? haversine(me, t.p) : 0;
  bar.replaceChildren(...[
    el('div', { class: 'bt' },
      el('b', { text: !me ? (watchId == null ? 'Your location is off' : 'Finding your location…') : t ? t.p.name : 'You are here' }),
      el('span', {}, !me ? (watchId == null ? 'Tap the target button to turn it on' : 'Keep the app open') : [t ? `${t.why} · ${fmtDist(d * GRID)} · ${fmtDur(walkSecs(d))} walk` : 'Nothing left on your list nearby', fr.length ? `${fr.length} friend${fr.length > 1 ? 's' : ''} live` : ''].filter(Boolean).join(' · '))),
    !following && me ? el('button', { type: 'button', class: 'btn', onclick: () => { following = true; map.setView([me.lat, me.lon], Math.max(map.getZoom(), 17)); drawLive(); } }, ic('locate'), 'Recenter') : null,
    t && me ? el('button', { type: 'button', class: 'btn primary', 'aria-label': 'Open place', onclick: () => { setLive(false); openDetail(t.p.id); } }, ic('nav'), 'Go') : null].filter(Boolean));
  bar.hidden = false;
}
function setLive(on) {
  live = on; following = true;
  document.body.classList.toggle('live', on);
  if (on) {
    setSnap('low');
    if (me) map.setView([me.lat, me.lon], Math.max(map.getZoom(), 17)); else fitAll();
    if (watchId == null) startLocation();
    navigator.wakeLock?.request('screen').then(w => { if (live) wakeLock = w; else w.release(); }, () => {}); // keep the screen on while walking
    loadGroup(true);
  } else { wakeLock?.release().catch(() => {}); wakeLock = null; setSnap('mid'); }
  drawLive();
}
/* Tap a shop, restaurant or sight on the map to see what Google knows about it (the map is a picture, so the app asks
   Google what is at that spot). Only when zoomed in, and a double tap to zoom does not count. */
let tapT = null;
map.on('click', e => { clearTimeout(tapT); if (!gOn('places') || map.getZoom() < 15) return; tapT = setTimeout(() => mapInfo(e.latlng), 280); });
map.on('dblclick', () => clearTimeout(tapT));
async function mapInfo(ll) {
  const mpp = 156543.03392 * Math.cos(ll.lat * Math.PI / 180) / 2 ** map.getZoom(), radius = Math.max(15, Math.min(120, mpp * 30));
  let j;
  try {
    gCount('nearby');
    j = ((await gFetch('https://places.googleapis.com/v1/places:searchNearby', { mask: G_INFO.map(f => 'places.' + f).join(),
      body: { maxResultCount: 1, rankPreference: 'DISTANCE', languageCode: 'en', locationRestriction: { circle: { center: { latitude: ll.lat, longitude: ll.lng }, radius } } } })).places || [])[0];
  } catch (e) { gFail('places', e); return; }
  if (!j || !j.location) return;
  const at = { lat: j.location.latitude, lon: j.location.longitude };
  const saved = S.places.find(p => (j.id && p.gid === j.id) || (Math.abs(p.lat - at.lat) < 1e-5 && Math.abs(p.lon - at.lon) < 1e-5));
  if (saved) { gApply(saved, j); await gPhoto(saved); save(); return openDetail(saved.id); }
  const tmp = { ...at, name: j.displayName?.text || 'Place', cat: gCat(j.types), address: '' }; gApply(tmp, j); await gPhoto(tmp);
  const extra = { g: tmp.g, gAt: tmp.gAt, hoursAt: tmp.hoursAt, ...(tmp.hours ? { hours: tmp.hours } : {}), ...(tmp.gimg ? { gimg: tmp.gimg } : {}) }; // already looked up: no second request
  const keep = day => { addPlace({ gid: j.id, name: tmp.name, address: tmp.address, lat: at.lat, lon: at.lon, cat: tmp.cat, extra }, day); drawPlaces(); map.closePopup(); };
  const days = tripDays(), line = gLine(tmp), hrs = hoursLine(tmp);
  const box = el('div', { class: 'mapinfo' }, tmp.gimg ? el('img', { src: tmp.gimg, alt: '', referrerpolicy: 'no-referrer' }) : null,
    el('b', {}, tmp.name), line ? el('span', { class: 'sub' }, line) : null, tmp.address ? el('span', { class: 'sub' }, tmp.address) : null,
    hrs ? el('span', { class: 'sub' }, hrs) : null, tmp.g.sum ? el('span', { class: 'sub' }, tmp.g.sum) : null,
    el('div', { class: 'two' }, el('button', { type: 'button', class: 'btn primary', onclick: () => keep(null) }, ic('heart'), 'Wishlist'),
      el('button', { type: 'button', class: 'btn', disabled: !days.length, onclick: () => actionSheet(`Add ${tmp.name} to…`, days.map(d => ({ icon: 'calendar', label: dayLabel(d), fn: () => keep(d) }))) }, ic('calendar'), 'Add to day')),
    tmp.g.url ? el('a', { class: 'link', href: tmp.g.url, target: '_blank', rel: 'noopener' }, 'Open in Google Maps') : null,
    el('button', { type: 'button', class: 'link', onclick: () => { map.closePopup(); ownPlace({ lat: ll.lat, lon: ll.lng, near: `Near ${tmp.name}` }); } }, 'Add my own place here'));
  [...box.childNodes].forEach(n => { if (n.nodeType === 3) n.remove(); });
  L.popup({ maxWidth: 280, minWidth: 240, className: 'mapinfo-pop', autoPanPaddingTopLeft: [20, 90] }).setLatLng([at.lat, at.lon]).setContent(box).openOn(map);
}
map.on('dragstart', () => { if (live && following) { following = false; drawLive(); } });
addEventListener('visibilitychange', async () => { if (live && !document.hidden && (!wakeLock || wakeLock.released)) { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) {} } });

/* ---------- location + alerts ---------- */
function startLocation() {
  if (!('geolocation' in navigator)) { toast('This browser cannot share location'); return; }
  $('#locBtn').classList.add('busy');
  watchId = navigator.geolocation.watchPosition(onPos, err => {
    // Only a refusal ends tracking; timeouts and weak GPS between tall buildings just wait for the next fix.
    if (err.code === 1) { toast('Location is blocked. Allow it in your browser settings.'); stopLocation(); }
    else if (!me) toast('Still looking for GPS…');
  }, { enableHighAccuracy: true, maximumAge: 15000 });
}
function stopLocation() {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = null; me = null; firstFix = true;
  if (meMarker) { meMarker.remove(); meCircle.remove(); meMarker = meCircle = null; }
  $('#locBtn').classList.remove('busy'); $('#locBtn').setAttribute('aria-pressed', 'false');
  rerender();
  if (live) drawLive();
}
let firstFix = true;
function onPos(pos) {
  const prev = me;
  me = { lat: pos.coords.latitude, lon: pos.coords.longitude, acc: pos.coords.accuracy, t: Date.now() };
  $('#locBtn').classList.remove('busy'); $('#locBtn').setAttribute('aria-pressed', 'true');
  const ll = [me.lat, me.lon];
  if (!meMarker) {
    meMarker = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }), zIndexOffset: 1000 }).bindTooltip('You').addTo(map);
    meCircle = L.circle(ll, { radius: me.acc, color: '#1e7bff', weight: 1, fillOpacity: .08 }).addTo(map);
  } else { meMarker.setLatLng(ll); meCircle.setLatLng(ll).setRadius(me.acc); }
  if (firstFix) { if (!live) focus(ll, 15); firstFix = false; }
  if (live) { if (following) map.setView(ll, Math.max(map.getZoom(), 17), { animate: true }); drawLive(); }
  sendLoc();
  checkProximity();
  if (!prev || haversine(prev, me) > 40) { routeCache.clear(); rerender(); } // refresh distances only after a real move
}
$('#locBtn').addEventListener('click', () => {
  if (watchId == null) return startLocation();
  if (me) { focus([me.lat, me.lon], Math.max(map.getZoom(), 15)); if (map.getCenter && Date.now() - (me.tap || 0) < 1500) stopLocation(); me.tap = Date.now(); }
});
function checkProximity() {
  if (!me || !S.settings.alerts) return;
  const now = Date.now();
  const hits = realPlaces().filter(p => !p.done).map(p => ({ p, d: haversine(me, p) }))
    .filter(x => x.d <= S.settings.radius && (!S.alerted[x.p.id] || now - S.alerted[x.p.id] > ALERT_COOLDOWN)).sort((a, b) => a.d - b.d);
  if (!hits.length) return;
  const { p, d } = hits[0];
  S.alerted[p.id] = now; save();
  const kind = p.day ? `On your plan for ${dt(p.day).toLocaleDateString(undefined, { weekday: 'long' })}` : 'On your wishlist';
  const b = $('#alertBanner');
  b.replaceChildren(photoEl(p), el('div', { class: 'bt' }, el('b', { text: `${p.name} is ${fmtDist(d)} away` }), el('span', {}, `${kind} · ${fmtDur(walkSecs(d))} walk`)),
    el('button', { type: 'button', class: 'btn primary', onclick: () => { b.hidden = true; openDetail(p.id); } }, 'Go'),
    el('button', { type: 'button', class: 'btn', 'aria-label': 'Dismiss', onclick: () => (b.hidden = true) }, ic('x')));
  b.hidden = false;
  if ('vibrate' in navigator) navigator.vibrate([120, 60, 120]);
  if ('Notification' in window && Notification.permission === 'granted') {
    notify(`${p.name} is nearby`, { body: `${fmtDist(d)} away. ${kind}.`, tag: p.id });
  }
}
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const INSTALLED = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function notify(title, opts) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  const o = { icon: 'icon-192.png', badge: 'icon-192.png', ...opts };
  // phones only allow notifications through the service worker; desktop browsers accept either
  const direct = () => { try { new Notification(title, o); } catch (e) {} };
  if (navigator.serviceWorker?.controller || (location.protocol === 'https:' && 'serviceWorker' in navigator)) navigator.serviceWorker.ready.then(r => r.showNotification(title, o)).catch(direct);
  else direct();
  return true;
}
async function askNotify() {
  if (!('Notification' in window)) { toast('Notifications are not supported here. In-app alerts still work.'); return; }
  const r = await Notification.requestPermission();
  toast(r === 'granted' ? 'Notifications are on' : 'Notifications are off. In-app alerts still work.');
  if (r === 'granted') notify('Notifications are on', { body: 'You will hear from Trailhead when you are near a saved place.', tag: 'hello' });
  if (tab === 'me') renderMe();
}
function notifyCard() {
  const has = 'Notification' in window, perm = has ? Notification.permission : 'none';
  const dot = (cls, t) => el('span', { class: 'tag ' + cls }, ic(cls === 'ok' ? 'check' : 'bell'), t);
  let state, body;
  if (!has) {
    state = dot('', 'Not available');
    body = IOS && !INSTALLED
      ? [el('p', { class: 'sub' }, 'On iPhone and iPad, notifications work once the app is on your home screen:'),
         el('ol', { class: 'steps' }, el('li', {}, 'Tap the Share button in Safari.'), el('li', {}, 'Choose Add to Home Screen.'), el('li', {}, 'Open Trailhead from the home screen and come back here.'))]
      : [el('p', { class: 'sub' }, 'This browser does not support notifications. The alert banner inside the app still works.')];
  } else if (perm === 'granted') {
    state = dot('ok', 'On for this device');
    body = [el('p', { class: 'sub' }, 'You get a notification when you are near a saved place, even when the app is in the background.'),
      el('button', { type: 'button', class: 'btn block', onclick: () => { notify('Test from Trailhead', { body: 'Notifications are working on this device.', tag: 'test' }); toast('Test sent'); } }, ic('bell'), 'Send a test')];
  } else if (perm === 'denied') {
    state = dot('', 'Blocked');
    body = [el('p', { class: 'sub' }, IOS ? 'Notifications are blocked. Open Settings, Notifications, Trailhead, and allow them.' : 'Notifications are blocked for this site. Tap the lock icon next to the address, allow notifications, then reload.')];
  } else {
    state = dot('', 'Off');
    body = [el('p', { class: 'sub' }, 'Get a notification on this phone or computer when you are near a saved place.'),
      el('button', { type: 'button', class: 'btn primary block', onclick: askNotify }, ic('bell'), 'Turn on notifications')];
  }
  return el('div', { class: 'card form' }, el('div', { class: 'h-row' }, el('h3', { class: 'sec' }, 'Notifications'), state), ...body);
}

/* ---------- one-time prompt: put the app on the phone and turn on notifications ---------- */
let installEvt = null, setupT = 0;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; setupSoon(1500); });
window.addEventListener('appinstalled', () => { installEvt = null; try { localStorage.setItem('trailhead.installed', '1'); } catch (e) {} if (setupOpen) setupPrompt(true); });
const ANDROID = /Android/.test(navigator.userAgent);
let setupOpen = false;
function setupNeeds() {
  let done = false; try { done = !!localStorage.getItem('trailhead.installed'); } catch (e) {}
  const install = !INSTALLED && !done && (installEvt || IOS || ANDROID);
  const has = 'Notification' in window;
  return { install: !!install, notif: has && Notification.permission === 'default', notifLater: !has && IOS && !INSTALLED };
}
function setupMemo() { try { return JSON.parse(localStorage.getItem('trailhead.setupAsk')) || { n: 0, t: 0 }; } catch (e) { return { n: 0, t: 0 }; } }
function setupSoon(ms) { clearTimeout(setupT); setupT = setTimeout(() => setupPrompt(false), ms); }
// asks at most three times, a few days apart, and never while something else is open
function setupPrompt(force) {
  const a = $('#actionSheet'), sc = $('#scrim'), g = $('#gate');
  const need = setupNeeds();
  const close = later => { setupOpen = false; a.hidden = true; sc.hidden = true; a.classList.remove('setup');
    if (later) { const m = setupMemo(); try { localStorage.setItem('trailhead.setupAsk', JSON.stringify({ n: m.n + 1, t: Date.now() })); } catch (e) {} } };
  if (!need.install && !need.notif) { if (setupOpen) { close(false); toast('You are all set'); } return; }
  if (!force) {
    const m = setupMemo();
    if (m.n >= 3 || Date.now() - m.t < 3 * 864e5) return;
    if ((g && !g.hidden) || !a.hidden || !$('#aiPanel').hidden || typing()) return;
  }
  const step = (icon, title, text, extra) => el('div', { class: 'setup-step' }, el('div', { class: 'setup-ic' }, ic(icon)), el('div', {}, el('b', {}, title), el('p', {}, text), extra));
  const kids = [el('h3', {}, 'Take Trailhead with you'), el('p', { class: 'sub' }, 'Two quick steps so your trip is one tap away and you hear when a saved place is close.')];
  if (need.install) {
    kids.push(step('download', 'Add it to your home screen', 'Opens full screen like a normal app, and your saved maps work offline.',
      installEvt ? el('button', { type: 'button', class: 'btn primary block', onclick: async () => { const e = installEvt; installEvt = null; try { e.prompt(); const c = await e.userChoice; if (c && c.outcome === 'accepted') { try { localStorage.setItem('trailhead.installed', '1'); } catch (x) {} } } catch (x) {} setupPrompt(true); } }, 'Install the app')
        : el('ol', { class: 'steps' }, IOS ? [el('li', {}, 'Tap the Share button in Safari.'), el('li', {}, 'Choose Add to Home Screen.'), el('li', {}, 'Open Trailhead from your home screen.')]
          : [el('li', {}, 'Open the browser menu (three dots).'), el('li', {}, 'Choose Install app or Add to Home screen.')])));
  }
  if (need.notif) kids.push(step('bell', 'Turn on notifications', 'Get a heads up when you are near a place on your plan or wishlist.',
    el('button', { type: 'button', class: 'btn primary block', onclick: async () => { await askNotify(); setupPrompt(true); } }, 'Turn on notifications')));
  else if (need.notifLater) kids.push(step('bell', 'Notifications', 'On iPhone these can be turned on once Trailhead is on your home screen. We will ask then.'));
  kids.push(el('button', { type: 'button', class: 'btn block', onclick: () => close(true) }, 'Not now'));
  a.classList.add('setup'); a.replaceChildren(...kids);
  a.hidden = false; sc.hidden = false; sc.onclick = () => close(true); setupOpen = true;
}

/* ---------- backup + sample ---------- */
function exportBackup() {
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' })), download: 'new-york-trip.json' });
  document.body.append(a); a.click(); a.remove();
}
async function importBackup(e) {
  const f = e.target.files[0]; if (!f) return;
  try { const j = JSON.parse(await f.text()); if (!Array.isArray(j.places)) throw 0; S = Object.assign(blank(), j); S.shared = false; autoBaseline(); save(); go('today'); fitAll(); toast('Backup loaded'); }
  catch (err) { toast('That file is not a trip backup'); }
  e.target.value = '';
}
function loadSample() {
  S.shared = false; // never push the sample over a group's plan
  const t = new Date(); t.setDate(t.getDate() + 10);
  const d = n => { const x = new Date(t); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  S.trip = { name: 'New York, sample trip', start: d(0), end: d(3) };
  S.hotel = { name: 'Sample hotel, Midtown', address: 'W 44th St, Midtown', lat: 40.7577, lon: -73.9857 };
  const mk = (name, address, lat, lon, day, cat, time = '', notes = '') => ({ id: uid(), name, address, lat, lon, cat, notes, time, day, done: false, added: Date.now() });
  S.places = [
    mk('Empire State Building', '20 W 34th St', 40.7484, -73.9857, d(0), 'attraction', '10:00', 'Book the 86th floor online'),
    mk('Bryant Park', '6th Ave & W 42nd St', 40.7536, -73.9832, d(0), 'park', '12:30', 'Winter Village ice rink'),
    mk('Grand Central Terminal', '89 E 42nd St', 40.7527, -73.9772, d(0), 'attraction', '14:00'),
    mk('The Metropolitan Museum of Art', '1000 5th Ave', 40.7794, -73.9632, d(1), 'museum', '10:00', 'Book tickets online'),
    mk('Bethesda Terrace', 'Central Park', 40.774, -73.9708, d(1), 'attraction', '14:00'),
    mk('High Line', 'Gansevoort St to W 34th St', 40.748, -74.0048, d(2), 'park', '11:00'),
    mk('Chelsea Market', '75 9th Ave', 40.7424, -74.0061, d(2), 'food', '13:00'),
    mk('Brooklyn Bridge', 'Walk from the Manhattan side', 40.7061, -73.9969, d(3), 'attraction', '09:30'),
    mk('Top of the Rock', '30 Rockefeller Plaza', 40.7593, -73.9794, null, 'viewpoint'),
    mk('Museum of Modern Art', '11 W 53rd St', 40.7614, -73.9776, null, 'museum'),
    mk("Joe's Pizza", '7 Carmine St', 40.7306, -74.0021, null, 'food', '', 'Classic slice'),
    mk('DUMBO', 'Washington St, Brooklyn', 40.7033, -73.9881, null, 'viewpoint', '', 'Photo spot under the Manhattan Bridge'),
    mk('Washington Square Park', 'Greenwich Village', 40.7308, -73.9973, null, 'park')
  ];
  S.alerted = {}; S.dayStart = {};
  autoBaseline(); save(); go('today'); fitAll(); toast('Sample trip loaded');
}

/* ---------- boot ---------- */
if (sb) {
  // show the login page straight away unless this device already holds a sign-in
  let held = false; try { held = Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)); } catch (e) {}
  if (!held) showGate(true);
  sb.auth.getSession().then(({ data }) => showGate(!data.session)).catch(() => {});
}
(async function loadGoogle() {
  const use = k => { if (k === G.key) return; Object.assign(G, { key: k, tiles: true, places: true, routes: true, sessions: {}, token: null }); routeCache.clear(); setBase(); };
  const fixed = (window.BIGAPPLE_CONFIG || {}).googleKey;
  if (fixed) return use(fixed);
  let cached = ''; try { cached = localStorage.getItem('bigapple.gkey') || ''; } catch (e) {}
  if (cached) use(cached); // start with the key from the last visit, then check it is still current
  try {
    const r = await fetch('api/env', { headers: { Accept: 'application/json' } });
    if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) return;
    const k = (await r.json()).googleKey || '';
    try { k ? localStorage.setItem('bigapple.gkey', k) : localStorage.removeItem('bigapple.gkey'); } catch (e) {}
    use(k);
  } catch (e) {}
})();
setSnap(DESKTOP() ? 'mid' : 'mid', false);
autoReady = true; autoBaseline(); sharedReady = true; sharedLast = S.shared ? JSON.stringify(sharedDoc()) : '';
go('today');
drawFriends();
fitAll();
setupSoon(5000);
setInterval(() => { if (tab === 'today') rerender(); setSyncLine(); }, 60000);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
