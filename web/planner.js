import { STATUSES, TAGS, TASKS, UNITS, MAX_DAYS, addDays, budget, cleanTrip, customDest, daysBetween, decodeTrip, encodeTrip, headcount, suggest, units, withBasics } from './logic.js';
import { load, save } from './store.js';
import { icon } from './icons.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Math.round(n).toLocaleString('es-AR');
const q = encodeURIComponent;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fmt = (iso, opt = { day: 'numeric', month: 'short' }) => new Date(iso + 'T12:00').toLocaleDateString('es-AR', opt);
const today = () => new Date().toLocaleDateString('en-CA');
const PARTS = { grupo: 'Grupo', vuelo: 'Vuelo', alojamiento: 'Alojamiento', transporte: 'Transporte', actividades: 'Actividades', presupuesto: 'Presupuesto', itinerario: 'Itinerario', clima: 'Clima', mochila: 'Mochila', promos: 'Cuotas y promos' };
const PACK = {
  base: ['DNI físico', 'Efectivo', 'Botiquín', 'Cargadores', 'Protector solar', 'Campera impermeable'],
  trekking: ['Botas ya usadas', 'Medias técnicas', 'Mochila de 35 a 45 L', 'Linterna frontal', 'Bastones (despachados)', 'Botella de agua'],
  montaña: ['Remera térmica y polar', 'Gorro y guantes', 'Bolsa de dormir (o alquilarla)'],
  playa: ['Malla y ojotas', 'Repelente', 'Lona o toalla'],
  surf: ['Lycra para surf'], noche: ['Ropa para salir'], cultura: ['Calzado cómodo para caminar']
};

const rates = { usd: 1650, brl: 290, live: false };
let destinations = [], promos, data, trip, part = 'grupo';
const dest = () => trip.dest === 'custom' ? customDest(trip.place) : destinations.find(d => d.id === trip.dest);

/* ---------- utilidades de pantalla ---------- */
let toastTimer;
function toast(text) {
  $('toast').textContent = text; $('toast').classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 5000);
}
const drawn = new Map();
function put(id, html) { // no toca el DOM si no cambió: evita parpadeos
  if (drawn.get(id) === html) return;
  drawn.set(id, html); $(id).innerHTML = html;
}
function ask(title, text, yes) {
  const d = $('dialog');
  d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="links"><button class="dark" value="yes">${esc(yes)}</button><button value="">Cancelar</button></div></form>`;
  d.returnValue = ''; d.showModal();
  return new Promise(r => d.addEventListener('close', () => r(d.returnValue === 'yes'), { once: true }));
}
function commit() {
  trip = cleanTrip(trip, destinations);
  const i = data.trips.findIndex(t => t.id === trip.id);
  i < 0 ? data.trips.push(trip) : data.trips[i] = trip;
  data.current = trip.id;
  if (!save(data)) toast('Este navegador no deja guardar. Compartí el link para no perder el viaje.');
  setTimeout(() => { // el foco ya pasó al control siguiente: se dibuja y se devuelve
    const id = document.activeElement?.id;
    render();
    if (id && document.activeElement?.id !== id) $(id)?.focus({ preventScroll: true });
  });
}

/* ---------- barra de búsqueda ---------- */
function closePops(except) {
  for (const p of ['dest', 'dates', 'people']) if (p !== except) $('pop-' + p).hidden = true;
  document.querySelectorAll('[data-pop]').forEach(b => b.setAttribute('aria-expanded', b.dataset.pop === except));
  $('destInput').setAttribute('aria-expanded', except === 'dest');
  if (except !== 'dest' && trip) $('destInput').value = dest().name;
}

let options = [], picked = -1, lookup, lookupId = 0;
function drawOptions(places = [], note = '') {
  const text = $('destInput').value.trim().toLowerCase();
  const own = destinations.filter(d => !text || text === dest().name.toLowerCase() || (d.name + ' ' + d.search).toLowerCase().includes(text));
  options = [...own.map(d => ({ id: d.id })), ...places.map(place => ({ place }))];
  picked = options.length ? 0 : -1;
  const li = (i, pic, name, sub) => `<li role="option" id="opt${i}" data-opt="${i}" aria-selected="${i === picked}">${pic}<span><b>${esc(name)}</b><small>${esc(sub)}</small></span></li>`;
  $('destList').innerHTML = (own.length ? '<li class="head" role="presentation">Con precios o datos cargados</li>' : '') + own.map((d, i) => li(i, `<img src="${esc(d.photo.small)}" alt="" loading="lazy">`, d.name, d.why)).join('')
    + (places.length ? '<li class="head" role="presentation">Otros lugares del mundo</li>' : '') + places.map((p, i) => li(own.length + i, `<span class="pin">${icon('lugar')}</span>`, p.name, p.detail)).join('')
    + (note ? `<li class="head" role="presentation">${esc(note)}</li>` : '');
}
function typeDest() {
  clearTimeout(lookup);
  const text = $('destInput').value.trim(), id = ++lookupId;
  if (text.length < 3) return drawOptions();
  drawOptions([], 'Buscando otros lugares…');
  lookup = setTimeout(async () => {
    let places = [], note = '';
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${q(text)}&count=6&language=es`).then(r => { if (!r.ok) throw r.status; return r.json(); });
      places = (r.results || []).map(p => ({ name: p.name, detail: [p.admin1, p.country].filter(Boolean).join(', '), country: p.country_code || '', lat: p.latitude, lon: p.longitude }));
      if (!places.length) note = 'No encontramos otros lugares con ese nombre.';
    } catch { note = 'No pudimos buscar otros lugares. Probá de nuevo.'; }
    if (id === lookupId) drawOptions(places, note);
  }, 350);
}
function pickOption(i) {
  const o = options[i];
  if (!o) return;
  $('destInput').blur();
  closePops();
  setDest(o.place ? 'custom' : o.id, o.place);
}
async function setDest(id, place) {
  if (id === trip.dest && (id !== 'custom' || (place.name === trip.place.name && place.lat === trip.place.lat))) return true;
  const loaded = Object.keys(trip.real).length + Object.keys(trip.plan).length + trip.stays.length + trip.activities.length;
  if (loaded && !await ask('¿Cambiar de destino?', 'Se borran los precios, alojamientos, actividades e itinerario que cargaron para el destino actual. El grupo y las fechas quedan.', 'Cambiar')) { closePops(); return false; }
  Object.assign(trip, { dest: id, place: place ? { name: place.name, country: place.country, lat: place.lat, lon: place.lon } : null, real: {}, off: [], plan: {}, stays: [], activities: [] });
  commit();
  return true;
}

let view = null, draft = null, flexible = null;
function drawCalendar() {
  view ??= (trip.from || today()).slice(0, 7);
  flexible ??= !trip.from;
  const a = draft || trip.from, b = draft ? '' : trip.to, now = today();
  const month = ym => {
    const [y, m] = ym.split('-').map(Number), n = new Date(y, m, 0).getDate(), blank = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    let cells = '<span></span>'.repeat(blank);
    for (let d = 1; d <= n; d++) {
      const iso = `${ym}-${String(d).padStart(2, '0')}`;
      const cls = iso === a || iso === b ? 'edge' : a && b && iso > a && iso < b ? 'in' : '';
      cells += `<button type="button" id="d${iso}" data-day="${iso}" class="${cls}" aria-label="${fmt(iso, { weekday: 'long', day: 'numeric', month: 'long' })}" ${iso < now ? 'disabled' : ''}>${d}</button>`;
    }
    return `<div class="days">${['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'].map(x => `<span>${x}</span>`).join('')}${cells}</div>`;
  };
  const shift = (ym, n) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
  const title = ym => `${MONTHS[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;
  const next = shift(view, 1);
  $('pop-dates').innerHTML = `<div class="cal-top"><button type="button" data-flex="0" aria-pressed="${!flexible}">Fechas exactas</button><button type="button" data-flex="1" aria-pressed="${flexible}">Todavía no sabemos</button></div>` + (flexible
    ? `<div class="flex-dates"><label>Mes<select id="month">${MONTHS.map((m, i) => `<option value="${i + 1}" ${trip.month === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></label><label>Días<input type="number" id="days" min="2" max="${MAX_DAYS}" value="${trip.days}"></label></div>`
    : `<div class="months"><div><div class="month-h"><button type="button" class="icon" data-shift="-1" aria-label="Mes anterior" ${view <= now.slice(0, 7) ? 'disabled' : ''}>${icon('izq')}</button>${title(view)}<button type="button" class="icon" data-shift="1" aria-label="Mes siguiente">${icon('der')}</button></div>${month(view)}</div><div><div class="month-h" style="justify-content:center">${title(next)}</div>${month(next)}</div></div>`)
    + `<div class="cal-foot"><span class="soft">${flexible ? 'Con el mes alcanza para estimar.' : draft ? 'Ahora elegí la vuelta.' : trip.from ? `${fmt(trip.from)} al ${fmt(trip.to)}, ${trip.days} días` : 'Elegí el día de salida.'}</span><button type="button" class="dark" data-close>Listo</button></div>`;
  drawCalendar.shift = n => { view = shift(view, n); drawCalendar(); };
}
function pickDay(iso) {
  if (!draft || iso <= draft) { draft = iso; drawCalendar(); }
  else if (daysBetween(draft, iso) > MAX_DAYS) return toast(`El máximo es ${MAX_DAYS} días.`);
  else { trip.from = draft; trip.to = iso; draft = null; drawCalendar.done = true; commit(); setTimeout(() => closePops(), 260); return; }
  $('d' + iso)?.focus();
}

/* ---------- piezas ---------- */
const COLORS = ['#0b6e86', '#a83a78', '#3b6f2c', '#b25a08', '#7a4fc0', '#1769c2', '#c2473a', '#756014'];
const avatar = (p, i) => `<span class="av ${p.status === 'posible' ? 'maybe' : ''}" style="--av:${COLORS[i % COLORS.length]}" title="${esc(p.name)}">${esc([...p.name][0].toUpperCase())}</span>`;
const statusSelect = (p, i, where) => `<select class="status" id="${where}s${i}" data-person="${i}" aria-label="Estado de ${esc(p.name)}">${STATUSES.map(s => `<option ${s === p.status ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
const addPerson = where => `<form class="add" data-form="person"><input id="${where}name" name="text" maxlength="40" placeholder="Sumar a alguien" aria-label="Nombre" required autocomplete="off"><button class="dark">${icon('mas')}Agregar</button></form>`;
const out = (url, text, main) => `<a class="btn ${main ? 'go' : ''}" href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}${icon('afuera')}</a>`;
const meter = (n, total) => `<div class="meter"><i style="width:${total ? Math.min(100, n / total * 100) : 0}%"></i></div>`;

function costs(b, cats, where) {
  const rows = b.rows.filter(r => !cats || cats.includes(r.cat));
  const top = Math.max(1, ...rows.filter(r => !r.off).map(r => r.total));
  return rows.map(r => `<div class="cost ${r.off ? 'off' : ''}">
    ${r.extra == null ? `<input type="checkbox" id="${where}o${r.id}" data-off="${r.id}" aria-label="Incluir ${esc(r.name)}" ${r.off ? '' : 'checked'}>` : `<button type="button" class="icon" data-unextra="${r.extra}" aria-label="Quitar ${esc(r.name)}">${icon('cerrar')}</button>`}
    <span><b>${esc(r.name)}</b><small>${UNITS[r.unit]}</small>${cats || r.off ? '' : meter(r.total, top)}</span>
    <span class="est">${r.missing ? '<small>Falta averiguar</small>' : `${money(r.unitPrice)}<small>${r.real == null ? 'estimado' : 'precio real'}</small>`}</span>
    <span class="real">${r.extra == null ? `<input type="number" min="0" id="${where}r${r.id}" data-real="${r.id}" value="${r.real ?? ''}" placeholder="Precio real $" aria-label="Precio real de ${esc(r.name)}, ${UNITS[r.unit]}">` : ''}</span>
    <span class="sum">${r.off ? 'No suma' : r.missing ? '–' : money(r.total)}</span></div>`).join('');
}
const checklist = (items, done) => items.map((a, i) => `<div class="row ${a.done ? 'done' : ''}"><input type="checkbox" id="ac${i}" data-${done}="${i}" ${a.done ? 'checked' : ''} aria-label="${esc(a.name)}: reservado"><span class="grow"><b>${esc(a.name)}</b></span><button type="button" class="icon" data-unact="${i}" aria-label="Quitar ${esc(a.name)}">${icon('cerrar')}</button></div>`).join('');

function packItems() {
  const d = dest(), tags = new Set([...d.tags, ...(d.tags.length ? [] : trip.tags)]);
  return [...PACK.base, ...(d.country && d.country !== 'AR' ? ['Seguro de viaje'] : []), ...TAGS.filter(t => tags.has(t)).flatMap(t => PACK[t] || []), ...trip.packExtra];
}
const livePromos = () => promos.promos.filter(p => (!p.until || p.until >= today()) && (!p.country || p.country === dest().country));
function baseDays() {
  const d = dest();
  const days = trip.days < 7 ? d.days.filter((_, i) => !d.short?.includes(i + 1)) : d.days;
  return Array.from({ length: trip.days }, (_, i) => days[i] || '');
}

/* ---------- clima ---------- */
const forecasts = new Map();
function weather() {
  const d = dest(), limit = addDays(today(), 15);
  const near = trip.from && trip.from >= today() && trip.to <= limit;
  const past = trip.from && !near;
  const daily = 'temperature_2m_max,temperature_2m_min,' + (past ? 'precipitation_sum' : 'precipitation_probability_max');
  const range = past ? [addDays(trip.from, -364), addDays(trip.to, -364)] : near ? [trip.from, trip.to] : null;
  const url = `https://${past ? 'archive-api' : 'api'}.open-meteo.com/v1/${past ? 'archive' : 'forecast'}?latitude=${d.lat}&longitude=${d.lon}&daily=${daily}&timezone=auto${range ? `&start_date=${range[0]}&end_date=${range[1]}` : ''}`;
  const hit = forecasts.get(url);
  if (!hit) {
    forecasts.set(url, { state: 'loading' });
    fetch(url).then(r => { if (!r.ok) throw r.status; return r.json(); }).then(j => forecasts.set(url, { state: 'ok', d: j.daily })).catch(() => forecasts.set(url, { state: 'error' })).finally(() => { if (trip) render(); });
  }
  return { past, near, ...(hit || { state: 'loading' }) };
}

/* ---------- paneles ---------- */
const PANELS = {
  grupo() {
    const going = trip.people.filter(p => p.status !== 'no va');
    return ['Quiénes vienen y en qué anda cada uno', `
      <div class="bars">${Object.entries(TASKS).map(([k, t]) => { const n = going.filter(p => p.done.includes(k)).length; return `<div><b>${t}</b> <span class="soft">${n} de ${going.length}</span>${meter(n, going.length)}</div>`; }).join('')}</div>
      ${trip.people.map((p, i) => `<div class="row">${avatar(p, i)}<span class="grow"><b>${esc(p.name)}</b></span>${statusSelect(p, i, 'g')}
        <span class="tasks">${p.status === 'no va' ? '' : Object.entries(TASKS).map(([k, t]) => `<button type="button" class="task" id="t${i}${k}" data-task="${k}" data-i="${i}" aria-pressed="${p.done.includes(k)}">${p.done.includes(k) ? icon('check') : ''}${t}</button>`).join('')}</span>
        <button type="button" class="icon" data-drop="${i}" aria-label="Quitar a ${esc(p.name)}">${icon('cerrar')}</button></div>`).join('') || '<p>Todavía no hay nadie. Sumá al primero.</p>'}
      ${addPerson('g')}`];
  },
  vuelo(b) {
    const d = dest(), going = trip.people.map((p, i) => [p, i]).filter(([p]) => p.status !== 'no va');
    const when = trip.from ? ` on ${trip.from} through ${trip.to}` : '';
    return [trip.from ? `${trip.origin} a ${d.fly}, ${fmt(trip.from)} al ${fmt(trip.to)}` : 'Pongan fechas para buscar con día exacto', `
      <div class="two"><div><label>Salen desde<input id="origin" value="${esc(trip.origin)}" maxlength="60"></label>
        <div class="links">${out(`https://www.google.com/travel/flights?q=${q(`Flights to ${d.fly} from ${trip.origin}${when}`)}`, 'Buscar en Google Flights', true)}${out('https://www.turismocity.com.ar/vuelos', 'Turismocity')}${out('https://www.aerolineas.com.ar', 'Aerolíneas')}${out('https://jetsmart.com/ar/es', 'JetSMART')}</div></div>
      <div><b>Quién ya sacó</b>${going.map(([p, i]) => `<div class="row">${avatar(p, i)}<span class="grow">${esc(p.name)}</span><button type="button" class="task" id="v${i}" data-task="vuelo" data-i="${i}" aria-pressed="${p.done.includes('vuelo')}">${p.done.includes('vuelo') ? icon('check') + 'Ya lo sacó' : 'Le falta'}</button></div>`).join('') || '<p class="soft">Sumen gente al grupo.</p>'}</div></div>
      <div class="noprint"><h3>Cuánto sale</h3>${costs(b, ['vuelo'], 'v')}</div>`];
  },
  alojamiento(b) {
    const d = dest(), n = Math.max(1, headcount(trip).all), dates = trip.from ? { checkin: trip.from, checkout: trip.to } : {};
    const booking = new URLSearchParams({ ss: d.search, group_adults: n, ...dates }), air = new URLSearchParams({ adults: n, ...dates });
    return [`Para ${plural(n, 'persona', 'personas')}${trip.from ? `, ${plural(trip.days - 1, 'noche', 'noches')}` : ''}`, `
      <div class="links">${d.city ? `<a class="btn go" href="alojamientos.html?city=${d.city}&people=${n}">${icon('lugar')}Buscar en nuestro mapa</a>` : ''}${out('https://www.booking.com/searchresults.html?' + booking, 'Booking', !d.city)}${out(`https://www.airbnb.com.ar/s/${q(d.search)}/homes?${air}`, 'Airbnb')}${out(`https://www.google.com/maps/search/${q('alojamiento en ' + d.search)}`, 'Google Maps')}</div>
      <h3>Guardados por el grupo</h3>
      ${trip.stays.map((s, i) => `<div class="row"><span class="grow"><a href="${esc(s.url)}" target="_blank" rel="noopener"><b>${esc(s.name)}</b></a></span><button type="button" class="task" id="st${i}" data-pick="${i}" aria-pressed="${s.pick}">${s.pick ? icon('check') + 'Es este' : 'Elegir'}</button><button type="button" class="icon" data-unstay="${i}" aria-label="Quitar ${esc(s.name)}">${icon('cerrar')}</button></div>`).join('') || `<p>${d.city ? 'Todavía no guardaron ninguno. Desde el mapa se agregan con un toque.' : 'Todavía no guardaron ninguno. Peguen el link de Google Maps del que les guste.'}</p>`}
      <form class="add" data-form="stay"><input id="stayName" name="text" maxlength="120" placeholder="Nombre" aria-label="Nombre del alojamiento" required><input id="stayUrl" name="url" type="url" placeholder="Link de Google Maps" aria-label="Link de Google Maps" required><button>${icon('mas')}Agregar</button></form>
      <div class="noprint"><h3>Cuánto sale</h3>${costs(b, ['alojamiento'], 'a')}</div>`];
  },
  transporte(b) {
    const d = dest(), n = headcount(trip), cars = units('auto', n.confirmed);
    return [n.confirmed ? `Para ${plural(n.confirmed, 'persona', 'personas')} ${cars === 1 ? 'alcanza con 1 auto' : `harían falta ${cars} autos`}` : 'Cómo se mueven allá', `
      <div class="links">${out(`https://www.google.com/search?q=${q('alquiler de autos en ' + d.search)}`, 'Alquilar auto', true)}${out(`https://www.google.com/maps/dir/?api=1&origin=${q(trip.origin)}&destination=${q(d.search)}`, 'Ver la ruta')}${out(`https://www.google.com/search?q=${q(`micro de ${trip.origin} a ${d.search}`)}`, 'Ir en micro')}</div>
      <div class="noprint"><h3>Cuánto sale</h3>${costs(b, ['transporte'], 't')}</div>`];
  },
  actividades(b) {
    const d = dest(), have = new Set(trip.activities.map(a => a.name));
    return ['Lo que quieren hacer allá', `
      <div class="two"><div class="noprint"><h3 style="margin-top:0">Ideas</h3>${d.activities.filter(a => !have.has(a.name)).map(a => `<div class="row"><span class="grow"><b>${esc(a.name)}</b><br><small>${esc([a.tag, a.price && a.price + ' por persona'].filter(Boolean).join(' · '))}${a.url ? ` · <a href="${esc(a.url)}" target="_blank" rel="noopener">ver más</a>` : ''}</small></span><button type="button" data-act="${esc(a.name)}">${icon('mas')}Sumar</button></div>`).join('') || (d.activities.length ? '<p>Ya sumaron todas.</p>' : '<p>Este destino todavía no tiene ideas cargadas.</p>')}
        <div class="links">${out(`https://www.google.com/search?q=${q('qué hacer en ' + d.search)}`, 'Buscar más ideas')}</div></div>
      <div><h3 style="margin-top:0">Nuestro plan</h3>${checklist(trip.activities, 'actdone') || '<p>Sumen ideas o escriban una propia.</p>'}
        <form class="add" data-form="activity"><input id="actName" name="text" maxlength="120" placeholder="Otra actividad" aria-label="Otra actividad" required><button>${icon('mas')}Sumar</button></form>
        <p class="soft">Tilden lo que ya reservaron.</p></div></div>
      <div class="noprint"><h3>Cuánto sale</h3>${costs(b, ['actividades'], 'c')}</div>`];
  },
  presupuesto(b, all) {
    const d = dest(), n = headcount(trip);
    const box = (title, x, people) => `<div class="total"><span>${title}, ${plural(people, 'persona', 'personas')}</span><strong>${money(x.perPerson)}</strong><span>por persona, US$${Math.round(x.perPerson / rates.usd).toLocaleString('es-AR')}</span><br><small>Total ${money(x.total)}, entre ${money(x.min)} y ${money(x.max)}</small></div>`;
    return ['Cuánto sale el viaje completo', `
      <div class="totals">${box('Confirmados', b, n.confirmed)}${n.all > n.confirmed ? box('Con los posibles', all, n.all) : ''}</div>
      ${b.missing ? `<p class="warn">Faltan ${plural(b.missing, 'precio', 'precios')}: el total todavía no está completo.</p>` : ''}
      <label class="level noprint">Nivel de gasto<input type="range" id="level" min="0" max="100" value="${trip.level}"><span><i>Ahorro</i><i>Cómodo</i></span></label>
      ${costs(b, null, 'p')}
      <form class="add" data-form="cost"><input id="costName" name="text" placeholder="Otro gasto" maxlength="60" required aria-label="Otro gasto"><input id="costAmount" name="amount" type="number" min="0" placeholder="Monto $" required aria-label="Monto"><select id="costUnit" name="unit" aria-label="Cómo se divide">${Object.entries(UNITS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button>${icon('mas')}Agregar</button></form>
      <p class="soft">${esc(d.source)}${d.updated ? `, al ${esc(d.updated)}` : ''}.${d.sourceUrl ? ` <a href="${esc(d.sourceUrl)}" target="_blank" rel="noopener">Fuente</a>.` : ''}</p>`];
  },
  itinerario() {
    const d = dest(), base = baseDays();
    return ['Toquen un día para cambiarlo', `
      ${base.map((t, i) => `<div class="day"><div class="when">Día ${i + 1}${trip.from ? `<small>${fmt(addDays(trip.from, i), { weekday: 'short', day: 'numeric', month: 'short' })}</small>` : ''}</div><textarea id="day${i}" data-plan="${i}" rows="1" maxlength="600" placeholder="¿Qué hacemos?" aria-label="Plan del día ${i + 1}">${esc(trip.plan[i] ?? t)}</textarea>${trip.plan[i] != null && t ? `<button type="button" class="icon" data-unplan="${i}">Volver al sugerido</button>` : ''}</div>`).join('')}
      ${d.todo?.length ? `<h3>Antes de salir</h3><ul>${d.todo.map(t => `<li class="row"><span class="grow">${esc(t)}</span></li>`).join('')}</ul>` : ''}
      ${d.links.length ? `<div class="links">${d.links.map(([t, u]) => out(u, t)).join('')}</div>` : ''}
      <h3><label for="notes">Notas del grupo</label></h3><textarea id="notes" rows="3" maxlength="3000">${esc(trip.notes)}</textarea>`];
  },
  clima() {
    const w = weather();
    const title = w.past ? 'Así estuvo el año pasado en esas fechas' : w.near ? 'Pronóstico para el viaje' : 'Pronóstico de esta semana; con fechas mostramos las del viaje';
    if (w.state !== 'ok') return [title, `<p>${w.state === 'error' ? 'No se pudo cargar el clima. Recarguen la página para probar de nuevo.' : 'Cargando…'}</p>`];
    const x = w.d, rain = w.past ? x.precipitation_sum : x.precipitation_probability_max, ok = x.temperature_2m_max.filter(Number.isFinite);
    const avg = a => Math.round(a.filter(Number.isFinite).reduce((s, v) => s + v, 0) / (ok.length || 1));
    return [title, `<p>Máxima promedio <b>${avg(x.temperature_2m_max)}°</b>, mínima <b>${avg(x.temperature_2m_min)}°</b>${w.past ? `, con lluvia en ${plural(rain.filter(v => v >= 1).length, 'día', 'días')} de ${x.time.length}` : ''}.</p>
      <div class="wx">${x.time.map((t, i) => `<div><small>${fmt(w.past ? addDays(t, 364) : t, { weekday: 'short', day: 'numeric', month: 'short' })}</small><b>${Math.round(x.temperature_2m_max[i])}°</b><small>mín. ${Math.round(x.temperature_2m_min[i])}°<br>${w.past ? (rain[i] >= 1 ? `llovió ${Math.round(rain[i])} mm` : 'sin lluvia') : `lluvia ${rain[i] ?? '–'}%`}</small></div>`).join('')}</div>`];
  },
  mochila() {
    const items = packItems(), n = items.filter(x => trip.packed.includes(x)).length;
    return [`${n} de ${items.length} listos`, `${meter(n, items.length)}<div class="pack">${items.map((x, i) => `<label><input type="checkbox" id="pk${i}" data-pack="${esc(x)}" ${trip.packed.includes(x) ? 'checked' : ''}>${esc(x)}</label>`).join('')}</div>
      <form class="add" data-form="pack"><input id="packName" name="text" maxlength="60" placeholder="Agregar otra cosa" aria-label="Agregar a la mochila" required><button>${icon('mas')}Agregar</button></form>`];
  },
  promos() {
    return ['Solo las vigentes; confirmen antes de pagar', `<div class="promos">${livePromos().map(p => `<a class="promo" href="${esc(p.url)}" target="_blank" rel="noopener">${p.until ? `<span class="badge">Hasta el ${fmt(p.until, { day: 'numeric', month: 'long' })}</span>` : ''}<b>${esc(p.who)}</b><span>${esc(p.what)}</span></a>`).join('')}</div><p class="soft">Relevadas el ${esc(promos.updated)}.${dest().country === 'AR' ? '' : ' No encontramos promos bancarias para este destino.'}</p>`];
  }
};
function statuses(b) {
  const n = headcount(trip), going = trip.people.filter(p => p.status !== 'no va'), pick = trip.stays.find(s => s.pick), items = packItems();
  const w = weather();
  return {
    grupo: `${n.confirmed} ${n.confirmed === 1 ? 'va' : 'van'}${n.all > n.confirmed ? `, ${plural(n.all - n.confirmed, 'posible', 'posibles')}` : ''}`,
    vuelo: `${going.filter(p => p.done.includes('vuelo')).length} de ${going.length} ya sacaron`,
    alojamiento: pick ? pick.name : trip.stays.length ? `${plural(trip.stays.length, 'guardado', 'guardados')}, falta elegir` : 'Falta elegir',
    transporte: n.confirmed ? plural(units('auto', n.confirmed), 'auto', 'autos') : 'Por definir',
    actividades: trip.activities.length ? `${trip.activities.length} en el plan` : 'Elijan qué hacer',
    presupuesto: b.total ? `${money(b.perPerson)} cada uno` : 'Carguen precios',
    itinerario: `${trip.days} días`,
    clima: w.state === 'ok' ? `Unos ${Math.round(Math.max(...w.d.temperature_2m_max.filter(Number.isFinite)))}° de máxima` : 'Qué esperar',
    mochila: `${items.filter(x => trip.packed.includes(x)).length} de ${items.length} listos`,
    promos: plural(livePromos().length, 'vigente', 'vigentes')
  };
}

/* ---------- portada con foto ---------- */
const photos = new Map();
async function heroPhoto() {
  const d = dest();
  let p = d.photo;
  if (!p) {
    if (!photos.has(d.name)) {
      photos.set(d.name, null);
      try { // foto principal del artículo, solo si está en Commons (licencia libre)
        const j = await fetch(`https://es.wikipedia.org/api/rest_v1/page/summary/${q(d.name)}`).then(r => r.json());
        const u = new URL(j.originalimage?.source), near = !j.coordinates || Math.abs(j.coordinates.lat - d.lat) + Math.abs(j.coordinates.lon - d.lon) < 2;
        if (near && /\/wikipedia\/commons\//.test(u.pathname) && /\.jpe?g/i.test(u.pathname) && u.hostname.endsWith('.wikimedia.org')) {
          const file = u.pathname.replace(/\/thumb(\/.+)\/[^/]+$/, '$1').split('/').pop();
          photos.set(d.name, { big: u.origin + u.pathname, credit: 'autor y licencia en Wikimedia Commons', page: 'https://commons.wikimedia.org/wiki/File:' + file });
        }
      } catch {}
    }
    p = photos.get(d.name);
  }
  if (d.id !== dest().id || d.name !== dest().name) return;
  $('heroPhoto').style.backgroundImage = p ? `url("${p.big.replace(/["\\]/g, '')}")` : 'none';
  $('heroCredit').textContent = p ? `Foto: ${p.credit}` : '';
  $('heroCredit').href = p ? p.page : '#inicio';
  $('heroCredit').hidden = !p;
}

/* ---------- dibujo general ---------- */
function render() {
  const d = dest(), n = headcount(trip), b = budget(trip, d, rates, n.confirmed), all = budget(trip, d, rates, n.all);
  document.title = `${trip.name} · Viajes con amigos`;
  put('trips', data.trips.map(t => `<option value="${t.id}" ${t.id === trip.id ? 'selected' : ''}>${esc(t.name)}</option>`).join(''));
  $('trips').value = trip.id;
  if (document.activeElement !== $('destInput')) $('destInput').value = d.name;
  $('datesText').textContent = trip.from ? `${fmt(trip.from)} al ${fmt(trip.to)}` : `${MONTHS[trip.month - 1]}, ${trip.days} días`;
  $('peopleText').textContent = statuses(b).grupo;
  put('pop-people', `${trip.people.map((p, i) => `<div class="row">${avatar(p, i)}<span class="grow"><b>${esc(p.name)}</b></span>${statusSelect(p, i, 's')}<button type="button" class="icon" data-drop="${i}" aria-label="Quitar a ${esc(p.name)}">${icon('cerrar')}</button></div>`).join('')}${addPerson('s')}`);
  if (!$('pop-dates').hidden) drawCalendar();
  if ($('name') !== document.activeElement) $('name').value = trip.name;
  const left = trip.from ? daysBetween(today(), trip.from) - 1 : 0;
  $('summary').textContent = [d.name, trip.from ? `${fmt(trip.from)} al ${fmt(trip.to)}` : `${MONTHS[trip.month - 1]}, ${trip.days} días`, left > 0 ? `faltan ${plural(left, 'día', 'días')}` : ''].filter(Boolean).join(' · ');
  put('avatars', trip.people.map((p, i) => p.status === 'no va' ? '' : avatar(p, i)).join(''));
  put('tripPrice', b.total ? `<strong>${money(b.perPerson)}</strong><span class="soft">por persona${b.missing ? `, faltan ${plural(b.missing, 'precio', 'precios')}` : ''}</span>` : '<span class="soft">Carguen precios para ver cuánto sale</span>');
  const st = statuses(b);
  put('tiles', Object.entries(PARTS).map(([k, t]) => `<button type="button" role="tab" class="tile" id="tab-${k}" data-part="${k}" aria-selected="${k === part}" aria-controls="p-${k}" style="--c:var(--c-${k})"><span class="ic">${icon(k)}</span><b>${t}</b><small>${esc(st[k])}</small></button>`).join(''));
  if (!$('p-grupo')) $('panels').innerHTML = Object.keys(PARTS).map(k => `<section class="panel" role="tabpanel" aria-labelledby="tab-${k}" id="p-${k}" style="--c:var(--c-${k})" hidden></section>`).join('');
  for (const [k, t] of Object.entries(PARTS)) {
    const [sub, body] = PANELS[k](b, all);
    put('p-' + k, `<div class="panel-h"><span class="ic">${icon(k)}</span><div><h2>${t}</h2><p>${esc(sub)}</p></div></div>${body}`);
    $('p-' + k).hidden = k !== part;
  }
  put('tags', TAGS.map(t => `<button type="button" id="tag-${t}" data-tag="${t}" aria-pressed="${trip.tags.includes(t)}">${t}</button>`).join(''));
  $('max').value = trip.max || '';
  const list = suggest(destinations, trip, rates);
  put('dests', list.map(({ dest: x, perPerson, reasons, over, inSeason }, i) => `<button type="button" class="dest" id="dest-${x.id}" data-dest="${x.id}" aria-pressed="${x.id === trip.dest}"><span class="ph"><img src="${esc(x.photo.small)}" alt="" loading="lazy"></span>${x.id === trip.dest ? '<span class="tag">Elegido</span>' : i === 0 && !over && inSeason && trip.tags.length ? '<span class="tag">El que mejor encaja</span>' : ''}
    <span class="tx"><b>${esc(x.name)}</b><span>${esc(x.why)}</span><small>${esc(reasons.join(' · '))}</small><span class="pr">${!perPerson ? 'Sin precios todavía' : x.partial ? `Solo el vuelo: ${money(perPerson)}` : `Unos ${money(perPerson)} por persona`}</span></span></button>`).join(''));
  $('rates').textContent = `Dólar oficial ${money(rates.usd)}, real ${money(rates.brl)}${rates.live ? '' : ' (al 20/12/2026)'}`;
  heroPhoto();
}
function openPart(name, scroll) {
  part = name; render();
  const p = $('p-' + name);
  p.classList.remove('enter'); void p.offsetWidth; p.classList.add('enter');
  history.replaceState(null, '', '#' + name);
  if (scroll && p.getBoundingClientRect().top > innerHeight * .6) p.scrollIntoView({ block: 'start' });
}

/* ---------- viajes y compartir ---------- */
const newTrip = () => cleanTrip({ tags: ['lagos', 'trekking'], month: 2, people: [{ name: 'Persona 1', status: 'confirmado' }, { name: 'Persona 2', status: 'confirmado' }] }, destinations);
function openShared() {
  const code = location.hash.match(/^#v=([\w-]+)$/)?.[1];
  if (!code) return false;
  history.replaceState(null, '', location.pathname);
  try {
    const shared = decodeTrip(code, destinations), mine = data.trips.find(t => t.id === shared.id);
    if (mine && JSON.stringify(mine) !== JSON.stringify(shared)) { // no pisa cambios propios
      shared.id = cleanTrip({}, destinations).id;
      shared.name = (shared.name.slice(0, 48) + ' (recibido)');
    }
    trip = shared;
    toast('Abriste un viaje compartido. Tus cambios quedan en este dispositivo; para pasarlos, compartí un link nuevo.');
    return true;
  } catch { toast('Ese link está incompleto. Pedí que te lo manden de nuevo.'); return false; }
}
function share() {
  const url = location.origin + location.pathname + '#v=' + encodeTrip(trip), d = $('dialog');
  d.innerHTML = `<form method="dialog"><h2>Compartir el viaje</h2><p>El link lleva una copia con nombres, precios y notas: la ve quien lo reciba.</p><input id="shareUrl" readonly value="${esc(url)}" aria-label="Link del viaje">
    <div class="links"><button type="button" class="dark" data-copy>Copiar link</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${q(`${trip.name}: ${url}`)}">Mandar por WhatsApp</a><button value="">Cerrar</button></div></form>`;
  d.showModal();
}

/* ---------- eventos ---------- */
document.addEventListener('click', async e => {
  const opt = e.target.closest('[data-opt]');
  if (opt) return pickOption(+opt.dataset.opt);
  const b = e.target.closest('button');
  if (!e.target.closest('.field') && !e.target.closest('dialog') && document.contains(e.target)) closePops();
  if (!b) return;
  const d = b.dataset;
  if (d.pop) { const open = $('pop-' + d.pop).hidden; closePops(open ? d.pop : ''); if (d.pop === 'dates' && open) { view = draft = flexible = null; drawCalendar(); } $('pop-' + d.pop).hidden = !open; }
  else if ('close' in d) closePops();
  else if (d.flex) { flexible = d.flex === '1'; if (flexible && trip.from) { trip.from = trip.to = ''; commit(); } drawCalendar(); }
  else if (d.shift) drawCalendar.shift(+d.shift);
  else if (d.day) pickDay(d.day);
  else if (d.part) openPart(d.part, true);
  else if (d.task) { const p = trip.people[+d.i]; p.done = p.done.includes(d.task) ? p.done.filter(x => x !== d.task) : [...p.done, d.task]; commit(); }
  else if (d.drop) { const [p] = trip.people.splice(+d.drop, 1); commit(); toast(`${p.name} ya no está en el grupo.`); }
  else if (d.tag) { trip.tags = TAGS.filter(t => trip.tags.includes(t) !== (t === d.tag)); commit(); }
  else if (d.dest) { if (await setDest(d.dest)) $('viaje').scrollIntoView(); }
  else if (d.unextra) { trip.extra.splice(+d.unextra, 1); commit(); }
  else if (d.unstay) { trip.stays.splice(+d.unstay, 1); commit(); }
  else if (d.pick) { trip.stays.forEach((s, i) => { s.pick = i === +d.pick && !s.pick; }); commit(); }
  else if (d.act) { trip.activities.push({ name: d.act, done: false }); commit(); }
  else if (d.unact) { trip.activities.splice(+d.unact, 1); commit(); }
  else if (d.unplan) { delete trip.plan[d.unplan]; commit(); }
  else if ('copy' in d) { try { await navigator.clipboard.writeText($('shareUrl').value); b.textContent = 'Copiado'; } catch { $('shareUrl').select(); toast('Copialo con Ctrl+C.'); } }
  else if (b.id === 'go') { closePops(); $('viaje').scrollIntoView(); }
  else if (b.id === 'share') share();
  else if (b.id === 'pdf') print();
  else if (b.id === 'new') { trip = newTrip(); trip.name = `Viaje ${data.trips.length + 1}`; part = 'grupo'; commit(); $('inicio').scrollIntoView(); }
  else if (b.id === 'remove' && await ask('¿Borrar este viaje?', `"${trip.name}" se borra de este dispositivo y no se puede recuperar.`, 'Borrar')) {
    data.trips = data.trips.filter(t => t.id !== trip.id);
    trip = data.trips[0] || newTrip(); commit();
  }
});

document.addEventListener('submit', e => {
  const f = e.target, kind = f.dataset.form;
  if (!kind) return;
  e.preventDefault();
  const text = f.elements.text.value.trim();
  if (!text) return;
  if (kind === 'person') { if (trip.people.length >= 40) return toast('El máximo es 40 personas.'); trip.people.push({ name: text, status: 'confirmado', done: [] }); }
  else if (kind === 'activity') trip.activities.push({ name: text, done: false });
  else if (kind === 'pack') trip.packExtra.push(text);
  else if (kind === 'cost') trip.extra.push({ name: text, amount: +f.elements.amount.value, unit: f.elements.unit.value });
  else if (kind === 'stay') {
    const before = trip.stays.length;
    trip.stays.push({ name: text, url: f.elements.url.value.trim(), pick: false });
    if (cleanTrip(trip, destinations).stays.length === before) { trip.stays.pop(); return toast('Ese link no es de Google Maps.'); }
  }
  f.reset(); commit();
});

document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (t.id === 'trips') { trip = data.trips.find(x => x.id === t.value); }
  else if (t.id === 'name') trip.name = t.value;
  else if (t.id === 'month') trip.month = +t.value;
  else if (t.id === 'days') trip.days = Math.round(+t.value) || 7;
  else if (t.id === 'max') trip.max = Math.max(0, +t.value || 0);
  else if (t.id === 'level') trip.level = +t.value;
  else if (t.id === 'origin') trip.origin = t.value;
  else if (t.id === 'notes') trip.notes = t.value;
  else if (d.plan) { if (t.value.trim() === baseDays()[+d.plan]) delete trip.plan[d.plan]; else trip.plan[d.plan] = t.value; }
  else if (d.person) trip.people[+d.person].status = t.value;
  else if (d.actdone) trip.activities[+d.actdone].done = t.checked;
  else if (d.off) trip.off = t.checked ? trip.off.filter(x => x !== d.off) : [...trip.off, d.off];
  else if (d.real) { if (t.value === '') delete trip.real[d.real]; else trip.real[d.real] = Math.max(0, +t.value); }
  else if (d.pack) trip.packed = t.checked ? [...trip.packed, d.pack] : trip.packed.filter(x => x !== d.pack);
  else return;
  commit();
});

$('destInput').addEventListener('focus', () => { closePops('dest'); $('pop-dest').hidden = false; $('destInput').select(); drawOptions(); });
$('destInput').addEventListener('input', () => { $('pop-dest').hidden = false; typeDest(); });
$('destInput').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!options.length) return;
    picked = (picked + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    document.querySelectorAll('[data-opt]').forEach(li => li.setAttribute('aria-selected', +li.dataset.opt === picked));
    $('opt' + picked).scrollIntoView({ block: 'nearest' });
    $('destInput').setAttribute('aria-activedescendant', 'opt' + picked);
  } else if (e.key === 'Enter') { e.preventDefault(); pickOption(picked); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closePops();
  const day = e.target.dataset?.day, step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
  if (day && step) { e.preventDefault(); const to = addDays(day, step); if (to >= today()) { if (!$('d' + to)) drawCalendar.shift(Math.sign(step)); $('d' + to)?.focus(); } }
});
document.addEventListener('focusin', e => { if (!e.target.closest('.field') && !e.target.closest('dialog')) closePops(); });

/* ---------- arranque ---------- */
async function loadRates() {
  try {
    const [u, b] = await Promise.all(['dolares/oficial', 'cotizaciones/brl'].map(p => fetch('https://dolarapi.com/v1/' + p).then(r => { if (!r.ok) throw r.status; return r.json(); })));
    if (u.venta > 0 && b.venta > 0) { Object.assign(rates, { usd: u.venta, brl: b.venta, live: true }); if (trip) render(); }
  } catch {}
}
document.querySelectorAll('[data-icon]').forEach(x => { x.innerHTML = icon(x.dataset.icon); });
$('share').innerHTML = icon('compartir') + '<span>Compartir</span>';
$('pdf').innerHTML = icon('pdf') + 'Guardar como PDF';
$('new').innerHTML = icon('mas') + 'Nuevo viaje';
try {
  const get = f => fetch(f).then(r => { if (!r.ok) throw r.status; return r.json(); });
  loadRates();
  [destinations, promos] = await Promise.all([get('data/destinos.json').then(l => l.map(withBasics)), get('data/promos.json')]);
  data = load();
  data.trips = data.trips.map(t => cleanTrip(t, destinations));
  if (!openShared()) trip = data.trips.find(t => t.id === data.current) || data.trips[0] || newTrip();
  if (PARTS[location.hash.slice(1)]) part = location.hash.slice(1);
  commit();
  addEventListener('hashchange', () => { if (openShared()) commit(); });
} catch (err) { console.error(err); toast('No se pudo cargar la página. Recargala.'); }
