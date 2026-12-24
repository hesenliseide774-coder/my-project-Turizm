// =====================================================================
// XƏRİTƏ (OpenStreetMap + Leaflet), GPS, zona xəbərdarlığı və OFFLINE paket
// =====================================================================
let lmap = null, lLayer = null, lUser = null, mapCat = 'all', mapSel = null, zonesCache = [], geoWatch = null, zoneAlerted = {};
const hasLeaflet = () => typeof L_ !== 'undefined';
const L_ = window.L; // Leaflet (L adı tərcümə funksiyası ilə qarışmasın deyə)

function newMap(el, center, zoom) {
  const m = L_.map(el, { zoomControl: true, attributionControl: true }).setView([center.lat, center.lng], zoom || 14);
  L_.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(m);
  return m;
}
function placeCoords(it) { return (it && it.lat && it.lng) ? { lat: Number(it.lat), lng: Number(it.lng) } : null; }
function allPlaceRows(filterCat, q) {
  const rows = [];
  CAT_TYPES.forEach(c => { if (filterCat !== 'all' && filterCat !== c.k) return; ['susa', 'xankendi'].forEach(city => (categoryData[c.k + '_' + city] || []).forEach(it => {
    if (!q || (it.name.AZ + ' ' + L(it.name)).toLocaleLowerCase('az').includes(q)) rows.push([c.k + '_' + city, it]); })); });
  return rows;
}

async function renderMap(q) {
  const d = T();
  try { zonesCache = await API.publicZones(); } catch (e) { zonesCache = []; }
  if (q && q.get('place')) { const [c, id] = q.get('place').split('|'); mapSel = { catKey: c, id }; }
  document.getElementById('mapTools').innerHTML = `<button class="btn btn-ghost btn-sm" onclick="locateMe()"><i class="fa-solid fa-location-crosshairs"></i> ${esc(d.map_me)}</button>
    <button class="btn btn-primary btn-sm" onclick="openOffline()"><i class="fa-solid fa-download"></i> ${esc(d.off_btn)}</button>`;
  if (!hasLeaflet()) { document.getElementById('lmap').innerHTML = `<p class="muted" style="padding:20px">${esc(d.map_noload)}</p>`; renderMapList(); return; }
  if (!lmap) { lmap = newMap('lmap', CITY_CENTERS.susa, 14); lLayer = L_.layerGroup().addTo(lmap); }
  setTimeout(() => lmap.invalidateSize(), 60);
  drawMapLayer();
  renderMapList();
  if (mapSel) mapShow(mapSel.catKey, mapSel.id, true);
}
function drawMapLayer() {
  if (!lmap) return;
  lLayer.clearLayers();
  const d = T();
  zonesCache.forEach(z => { if (!z.lat || !z.lng) return;
    L_.circle([z.lat, z.lng], { radius: Number(z.radius) || 300, color: '#d64545', fillColor: '#d64545', fillOpacity: .18, weight: 2 })
      .bindPopup(`<b style="color:#d64545">${esc(L(z.title))}</b><br>${esc(d['lvl_' + z.level] || '')}<br>${esc(L(z.desc))}`).addTo(lLayer); });
  Object.entries(CITY_CENTERS).forEach(([c, p]) => L_.circleMarker([p.lat, p.lng], { radius: 7, color: '#1f3a17', fillColor: '#fff', fillOpacity: 1, weight: 3 }).bindTooltip(cityName(c)).addTo(lLayer));
  allPlaceRows('all', '').forEach(([c, it]) => { const p = placeCoords(it); if (!p) return;
    L_.circleMarker([p.lat, p.lng], { radius: 8, color: '#fff', weight: 2, fillColor: '#6a9c3f', fillOpacity: 1 })
      .bindPopup(`<b>${esc(L(it.name))}</b><br><small>${esc(routeTypeLabel(c))}</small><br><a href="#/place/${c}/${it.id}">${esc(d.a_open)}</a>`).addTo(lLayer); });
}
function renderMapList() {
  const d = T();
  const chips = [['all', d.all_places, 'fa-layer-group']].concat(CAT_TYPES.map(c => [c.k, d[c.t], c.icon]), zonesCache.length ? [['zones', d.map_zone, 'fa-triangle-exclamation']] : []);
  document.getElementById('mapChips').innerHTML = chips.map(([k, t, i]) => `<button class="chip ${mapCat === k ? 'on' : ''}" onclick="mapCat='${k}'; renderMapList()"><i class="fa-solid ${i}"></i> ${esc(t)}</button>`).join('');
  const q = document.getElementById('mapSearch').value.trim().toLocaleLowerCase('az');
  let html = '';
  if (mapCat === 'all' || mapCat === 'zones') html += zonesCache.filter(z => !q || L(z.title).toLocaleLowerCase('az').includes(q)).map(z => `<div class="map-item zone" onclick="mapZone('${z.id}')"><i class="fa-solid fa-triangle-exclamation" style="color:var(--coral);font-size:22px;width:58px;text-align:center"></i><div><b>${esc(L(z.title))}</b><small>${esc(d['lvl_' + z.level] || '')} · ${esc(z.area || '')}</small></div></div>`).join('');
  if (mapCat !== 'zones') html += allPlaceRows(mapCat, q).slice(0, 300).map(([c, it]) => `<div class="map-item ${mapSel && mapSel.catKey === c && mapSel.id === it.id ? 'on' : ''}" onclick="mapShow('${c}','${it.id}')"><img src="${esc(itemImg(it))}" alt="" loading="lazy" onerror="imgFallback(this,'${c}','${it.id}')"><div><b>${esc(L(it.name))}</b><small>${esc(routeTypeLabel(c))}${placeCoords(it) ? ' · <i class="fa-solid fa-location-dot" style="color:var(--brand)"></i>' : ''}</small></div></div>`).join('');
  document.getElementById('mapItems').innerHTML = html || `<p class="muted" style="padding:18px">${esc(d.search_empty)}</p>`;
}
function mapShow(catKey, id, noList) {
  const d = T(), it = getEntity(catKey, id); if (!it) return;
  mapSel = { catKey, id };
  const p = placeCoords(it), city = catKey.split('_')[1];
  if (lmap) { if (p) { lmap.flyTo([p.lat, p.lng], 17); } else lmap.flyTo([CITY_CENTERS[city].lat, CITY_CENTERS[city].lng], 14); }
  const card = document.getElementById('mapCard');
  card.innerHTML = `<img src="${esc(itemImg(it))}" alt="" onerror="imgFallback(this,'${catKey}','${id}')"><div style="flex:1;min-width:0"><b>${esc(L(it.name))}</b><br><small class="muted">${esc(routeTypeLabel(catKey))}</small>
    ${p ? '' : `<br><small style="color:var(--coral)">${esc(d.map_nocoord)}</small>`}
    <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"><a class="btn btn-primary btn-sm" href="#/place/${catKey}/${id}">${esc(d.a_open)}</a><a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="${mapLink(placeQuery(catKey, it), it.lat, it.lng)}">${esc(d.map_open)}</a></div></div>
    <button class="back-btn" style="align-self:flex-start" onclick="this.parentNode.classList.remove('show')">✕</button>`;
  card.classList.add('show');
  if (!noList) renderMapList();
}
function mapZone(id) {
  const d = T(), z = zonesCache.find(x => x.id === id); if (!z) return;
  if (lmap && z.lat && z.lng) lmap.flyTo([z.lat, z.lng], 15);
  const card = document.getElementById('mapCard');
  card.innerHTML = `<i class="fa-solid fa-triangle-exclamation" style="color:var(--coral);font-size:30px"></i><div style="flex:1"><b style="color:var(--coral)">${esc(L(z.title))}</b> <span class="lvl ${esc(z.level)}">${esc(d['lvl_' + z.level])}</span><br><small>${esc(L(z.desc))}</small><br><small class="muted">${esc(d.zone_note)}</small></div>
    <button class="back-btn" style="align-self:flex-start" onclick="this.parentNode.classList.remove('show')">✕</button>`;
  card.classList.add('show');
}
function mapLink(query, lat, lng) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((lat && lng) ? lat + ',' + lng : query); }
function placeQuery(catKey, it) { return (it.address ? it.address + ', ' : '') + (it.name.AZ || '') + ', ' + (catKey.endsWith('_susa') ? 'Şuşa' : 'Xankəndi') + ', Azərbaycan'; }

// Detal səhifəsində kiçik xəritə
function detailMapHTML(catKey, it) {
  const d = T(), p = placeCoords(it);
  if (p && hasLeaflet()) return `<div id="dmap" class="map-frame"></div>`;
  return `<div class="map-empty"><i class="fa-solid fa-map-location-dot"></i><div><b>${esc(d.map_nocoord)}</b><br><a target="_blank" rel="noopener" href="${mapLink(placeQuery(catKey, it))}">${esc(d.map_open)} →</a></div></div>`;
}
function initDetailMap(it) {
  const p = placeCoords(it), el = document.getElementById('dmap');
  if (!p || !el || !hasLeaflet()) return;
  const m = newMap(el, p, 16);
  L_.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 2, fillColor: '#6a9c3f', fillOpacity: 1 }).addTo(m);
}

// ---- GPS və təhlükəli zona xəbərdarlığı (yalnız sayt açıq olanda işləyir) ----
function distM(a, b) { const R = 6371000, r = x => x * Math.PI / 180; const dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
function locateMe() {
  const d = T();
  if (!navigator.geolocation) { alert(d.map_nogps); return; }
  if (geoWatch !== null) navigator.geolocation.clearWatch(geoWatch);
  geoWatch = navigator.geolocation.watchPosition(pos => {
    const me = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    if (lmap) {
      if (!lUser) { lUser = L_.circleMarker([me.lat, me.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#2b7bd6', fillOpacity: 1 }).addTo(lmap); lmap.flyTo([me.lat, me.lng], 15); }
      else lUser.setLatLng([me.lat, me.lng]);
    }
    zonesCache.forEach(z => {
      if (!z.lat || !z.lng || zoneAlerted[z.id]) return;
      const dist = distM(me, { lat: z.lat, lng: z.lng }), r = Number(z.radius) || 300;
      if (dist < r + 300) { zoneAlerted[z.id] = true; showZoneAlert(z, Math.max(0, Math.round(dist - r))); }
    });
  }, () => alert(d.map_nogps), { enableHighAccuracy: true, maximumAge: 15000 });
}
function showZoneAlert(z, meters) {
  const d = T();
  const el = document.createElement('div');
  el.className = 'zone-toast';
  el.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i><div><b>${esc(fmt(d.zone_near, { m: meters }))}</b><br>${esc(L(z.title))}<br><small>${esc(d.zone_note)}</small></div><button onclick="this.parentNode.remove()">✕</button>`;
  document.body.appendChild(el);
  if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
}

// ---- OFFLINE PAKET (service worker + Cache API) ----
// Sayt faylları, məkan şəkilləri, marşrut, zonalar və təcili nömrələr yüklənir.
// Xəritə plitələri: yalnız OFFLINE_TILES_ALLOWED=true olduqda əvvəlcədən yüklənir; əks halda baxdığınız ərazilər yadda qalır.
const CORE_FILES = ['index.html', 'css/style.css', 'data.js', 'data-susa.js', 'js/store.js', 'js/demo-data.js', 'js/api.js', 'js/config.js', 'js/i18n.js', 'js/app.js',
  'js/booking.js', 'js/features.js', 'js/map.js', 'js/today.js', 'js/audio.js', 'js/stories.js', 'js/community.js', 'assets/logo.png'];
let swReg = null;
async function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return null;
  try { swReg = await navigator.serviceWorker.register('sw.js'); } catch (e) { swReg = null; }
  return swReg;
}
function offlineInfo() { try { return JSON.parse(localStorage.getItem('azt_offline')) || null; } catch (e) { return null; } }
function offlineUrls(city, withRoute) {
  const urls = new Set(CORE_FILES);
  CAT_TYPES.forEach(c => (categoryData[c.k + '_' + city] || []).forEach(it => { const g = (it.gallery && it.gallery[0]) || it.img; if (g && !String(g).startsWith('data:')) urls.add(g); }));
  if (withRoute) routeItems.forEach(k => { const r = findRouteItem(k); if (r && r.it.img && !String(r.it.img).startsWith('data:')) urls.add(r.it.img); });
  ['assets/hero.jpg', 'assets/susa-qalasi.jpg', 'assets/zefer-parki.jpg'].forEach(u => urls.add(u));
  return [...urls];
}
function tileUrlsFor(city) {
  const c = CITY_CENTERS[city], out = [];
  const t = (lat, lng, z) => { const n = 2 ** z, x = Math.floor((lng + 180) / 360 * n), r = lat * Math.PI / 180, y = Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); return [x, y]; };
  for (let z = 13; z <= 16; z++) {
    const [x1, y1] = t(c.lat + 0.03, c.lng - 0.04, z), [x2, y2] = t(c.lat - 0.03, c.lng + 0.04, z);
    for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) out.push(TILE_URL.replace('{z}', z).replace('{x}', x).replace('{y}', y).replace('{s}', 'a'));
  }
  return out;
}
function openOffline() {
  const d = T(), info = offlineInfo();
  const box = document.getElementById('offlineBody');
  const supported = 'serviceWorker' in navigator && 'caches' in window && location.protocol !== 'file:';
  box.innerHTML = `<h3><i class="fa-solid fa-download" style="color:var(--brand)"></i> ${esc(d.off_title)}</h3><p class="muted" style="margin:6px 0 16px">${esc(d.off_desc)}</p>
    ${supported ? '' : `<div class="demo-note">${esc(d.off_nofile)}</div>`}
    <div class="form-group"><label>${esc(d.sc_city)}</label><div class="seg" id="offCity"><button class="on" data-c="susa" onclick="offPick(this)">${esc(d.city_susa)}</button><button data-c="xankendi" onclick="offPick(this)">${esc(d.city_xankendi)}</button></div></div>
    <label class="bk-agree"><input type="checkbox" id="offRoute" checked onchange="offEstimate()"> <span>${esc(d.off_route)} (${routeItems.length})</span></label>
    <ul class="check-list" style="margin:6px 0 14px;font-size:14px">${[d.off_i1, d.off_i2, d.off_i3, d.off_i4, d.off_i5].map(s => `<li>${esc(s)}</li>`).join('')}</ul>
    <div class="demo-note" style="margin-bottom:12px">${esc(OFFLINE_TILES_ALLOWED ? d.off_tiles_yes : d.off_tiles_no)}</div>
    <p id="offSize" style="font-weight:600"></p><div class="off-bar"><div id="offProg"></div></div>
    ${info ? `<p class="muted" style="font-size:13px;margin-top:8px"><i class="fa-solid fa-circle-check" style="color:var(--brand)"></i> ${esc(fmt(d.off_have, { c: cityName(info.city), t: new Date(info.at).toLocaleString(), s: (info.bytes / 1048576).toFixed(1) }))}</p>` : ''}
    <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap"><button class="btn btn-primary" id="offGo" ${supported ? '' : 'disabled'} onclick="downloadTrip()"><i class="fa-solid fa-download"></i> ${esc(d.off_btn)}</button>
    ${info ? `<button class="btn btn-ghost" onclick="clearOffline()">${esc(d.off_clear)}</button>` : ''}<button class="btn btn-ghost" onclick="closeModal('offlineModal')">${esc(d.btn_back)}</button></div>`;
  document.getElementById('offlineModal').classList.add('active');
  offEstimate();
}
function offPick(b) { document.querySelectorAll('#offCity button').forEach(x => x.classList.toggle('on', x === b)); offEstimate(); }
function offCity() { const b = document.querySelector('#offCity button.on'); return b ? b.dataset.c : 'susa'; }
function offEstimate() {
  const d = T(), urls = offlineUrls(offCity(), document.getElementById('offRoute').checked);
  const imgs = urls.filter(u => /\.(jpe?g|png|webp)$/i.test(u)).length, tiles = OFFLINE_TILES_ALLOWED ? tileUrlsFor(offCity()).length : 0;
  const mb = (0.9 + imgs * 0.18 + tiles * 0.02).toFixed(1);
  document.getElementById('offSize').innerText = fmt(d.off_size, { n: urls.length + tiles, mb });
}
async function downloadTrip() {
  const d = T(), city = offCity(), btn = document.getElementById('offGo');
  btn.disabled = true;
  await registerSW();
  const urls = offlineUrls(city, document.getElementById('offRoute').checked).concat(OFFLINE_TILES_ALLOWED ? tileUrlsFor(city) : []);
  ['https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/js/all.min.js'].forEach(u => urls.push(u));
  const cache = await caches.open('azt-offline-v1');
  let done = 0, bytes = 0, failed = 0;
  for (const u of urls) {
    try { const r = await fetch(u, { mode: u.startsWith('http') ? 'cors' : 'same-origin' }); if (r.ok) { const b = await r.clone().blob(); bytes += b.size; await cache.put(u, r); } else failed++; } catch (e) { failed++; }
    done++; document.getElementById('offProg').style.width = (done / urls.length * 100) + '%';
  }
  // Zonalar, turlar və təcili nömrələr localStorage-da saxlanılır ki, offline da görünsün
  try { localStorage.setItem('azt_offline', JSON.stringify({ city, at: Date.now(), bytes, files: done - failed, zones: zonesCache, tours: allTours.map(t => t.id) })); } catch (e) {}
  document.getElementById('offSize').innerText = fmt(d.off_done, { n: done - failed, mb: (bytes / 1048576).toFixed(1) });
  btn.disabled = false;
}
async function clearOffline() { try { await caches.delete('azt-offline-v1'); await caches.delete('azt-tiles-v1'); } catch (e) {} localStorage.removeItem('azt_offline'); openOffline(); }
window.addEventListener('online', () => document.body.classList.remove('is-offline'));
window.addEventListener('offline', () => document.body.classList.add('is-offline'));
