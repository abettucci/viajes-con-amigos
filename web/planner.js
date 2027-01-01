import { STATUSES, UNITS, TAGS, budget, cleanTrip, decodeTrip, encodeTrip, headcount, suggest } from './logic.js';
import { load, save } from './store.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Math.round(n).toLocaleString('es-AR');
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const PACK = {
  base: ['DNI físico', 'Efectivo', 'Botiquín', 'Cargadores', 'Protector solar', 'Campera impermeable'],
  trekking: ['Botas ya usadas', 'Medias técnicas', 'Mochila de 35 a 45 L', 'Linterna frontal', 'Bastones (despachados)', 'Botella de agua'],
  montaña: ['Remera térmica y polar', 'Gorro y guantes', 'Bolsa de dormir (o alquilarla)'],
  playa: ['Malla y ojotas', 'Repelente', 'Lona o toalla'],
  surf: ['Lycra para surf'],
  noche: ['Ropa para salir'],
  cultura: ['Calzado cómodo para caminar']
};

const rates = { usd: 1650, brl: 290, live: false };
let destinations = [], promos, data, trip;
const dest = () => destinations.find(d => d.id === trip.dest);
const say = t => { $('msg').textContent = t; };

function commit() {
  const i = data.trips.findIndex(t => t.id === trip.id);
  i < 0 ? data.trips.push(trip) : data.trips[i] = trip;
  data.current = trip.id;
  if (!save(data)) say('Este navegador no deja guardar. Copiá el link para no perder el viaje.');
}
const change = (...draws) => { commit(); draws.forEach(d => d()); };

function drawForm() {
  $('trips').innerHTML = data.trips.map(t => `<option value="${t.id}" ${t.id === trip.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  $('name').value = trip.name;
  document.title = `${trip.name} · Viajes con amigos`;
  $('month').innerHTML = MONTHS.map((m, i) => `<option value="${i + 1}" ${trip.month === i + 1 ? 'selected' : ''}>${m}</option>`).join('');
  $('days').value = trip.days;
  $('max').value = trip.max || '';
  $('tags').innerHTML = TAGS.map(t => `<button type="button" data-tag="${t}" aria-pressed="${trip.tags.includes(t)}">${t}</button>`).join('');
  $('people').innerHTML = trip.people.map((p, i) => `<li><span>${esc(p.name)}</span><select data-person="${i}" aria-label="Estado de ${esc(p.name)}">${STATUSES.map(s => `<option ${s === p.status ? 'selected' : ''}>${s}</option>`).join('')}</select><button type="button" data-drop="${i}" aria-label="Quitar a ${esc(p.name)}">×</button></li>`).join('') || '<li class="soft">Agregá a tus amigos para calcular el viaje.</li>';
}

function drawDests() {
  $('dests').innerHTML = suggest(destinations, trip, rates).map(({ dest: d, perPerson, reasons }) => `<article class="card ${d.id === trip.dest ? 'on' : ''}"><b>${esc(d.name)}</b><span>${esc(d.why)}</span>
    <span class="soft">${esc(reasons.join(' · '))}</span>
    <span>${!d.costs.length ? 'Sin precios todavía' : d.partial ? `Vuelo: ${money(perPerson)} por persona` : `Unos ${money(perPerson)} por persona`}</span>
    <button type="button" data-dest="${d.id}" aria-pressed="${d.id === trip.dest}">${d.id === trip.dest ? 'Elegido' : 'Elegir'}</button></article>`).join('');
}

function drawBudget() {
  const d = dest(), n = headcount(trip);
  const now = budget(trip, d, rates, n.confirmed), all = budget(trip, d, rates, n.all);
  const box = (title, b, people) => `<div class="card"><span>${title}: ${people} ${people === 1 ? 'persona' : 'personas'}</span><strong>${money(b.perPerson)}</strong><span>por persona (US$${Math.round(b.perPerson / rates.usd).toLocaleString('es-AR')})</span><span class="soft">Total ${money(b.total)} · entre ${money(b.min)} y ${money(b.max)}</span></div>`;
  $('budget').innerHTML = `<h2>Presupuesto: ${esc(d.name)}</h2>
    ${d.partial ? '<p>Falta relevar este destino. Cargá los precios que consigan y el total se arma solo.</p>' : ''}
    <div class="totals">${box('Confirmados', now, n.confirmed)}${n.all > n.confirmed ? box('Si van también los posibles', all, n.all) : ''}</div>
    <label class="noprint">Nivel de gasto: de ahorro a cómodo<input type="range" id="level" min="0" max="100" value="${trip.level}"></label>
    <div class="scroll"><table><tr><th></th><th>Gasto</th><th>Precio</th><th>Ya lo averiguamos ($)</th><th>Total grupo</th></tr>
    ${now.rows.map(r => `<tr class="${r.off ? 'off' : ''}"><td>${r.extra == null ? `<input type="checkbox" data-off="${r.id}" aria-label="Incluir ${esc(r.name)}" ${r.off ? '' : 'checked'}>` : `<button type="button" data-unextra="${r.extra}" aria-label="Quitar ${esc(r.name)}">×</button>`}</td>
      <td>${esc(r.name)}</td><td>${money(r.unitPrice)} <span class="soft">${UNITS[r.unit]}</span></td>
      <td>${r.extra == null ? `<input type="number" min="0" data-real="${r.id}" value="${r.real ?? ''}" placeholder="${UNITS[r.unit]}" aria-label="Precio real de ${esc(r.name)}, ${UNITS[r.unit]}">` : ''}</td><td>${r.off ? '–' : money(r.total)}</td></tr>`).join('')}</table></div>
    <form id="addCost"><input id="costName" placeholder="Otro gasto" maxlength="60" required aria-label="Otro gasto"><input id="costAmount" type="number" min="0" placeholder="Monto en $" required aria-label="Monto"><select id="costUnit" aria-label="Cómo se divide">${Object.entries(UNITS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button>Agregar</button></form>
    <p class="soft">${esc(d.source)}. Al ${esc(d.updated)}.${d.sourceUrl ? ` <a href="${esc(d.sourceUrl)}" target="_blank" rel="noopener">Fuente</a>.` : ''} Alojamiento calculado cada 2 personas; una casa para todo el grupo puede salir menos.</p>`;
}

function drawPlan() {
  const d = dest();
  let days = d.days.map((t, i) => [i + 1, t]);
  if (trip.days < 7) days = days.filter(([i]) => !d.short?.includes(i));
  days = days.slice(0, trip.days);
  $('plan').innerHTML = `<h2>Itinerario</h2>${days.length ? `<ol>${days.map(([, t]) => `<li>${esc(t)}</li>`).join('')}</ol>` : '<p>Este destino todavía no tiene itinerario. Armalo en las notas.</p>'}
    ${days.length && trip.days > days.length ? `<p class="soft">El itinerario cubre ${days.length} días; sumá los otros en las notas.</p>` : ''}
    ${d.todo?.length ? `<h3>Antes de salir</h3><ul>${d.todo.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${d.links.length ? `<p>${d.links.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join(' · ')}</p>` : ''}
    <label for="notes">Notas del grupo</label><textarea id="notes" rows="4" maxlength="3000">${esc(trip.notes)}</textarea>`;
}

function drawStays() {
  const d = dest(), n = headcount(trip).all;
  $('stays').innerHTML = `<h2>Dónde dormimos</h2>
    ${trip.stays.length ? `<ul>${trip.stays.map((s, i) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a> <button type="button" data-unstay="${i}" aria-label="Quitar ${esc(s.name)}">×</button></li>`).join('')}</ul>` : '<p>Todavía no guardaron ninguno.</p>'}
    <p>${d.city ? `<a class="btn" href="alojamientos.html?city=${d.city}&people=${n}">Buscar en el mapa y agregar</a>` : `<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/${encodeURIComponent('alojamiento ' + d.name)}">Buscar en Google Maps</a> <span class="soft">Este destino todavía no está en nuestro mapa.</span>`}</p>`;
}

const forecasts = {};
async function drawWeather() {
  const d = dest();
  let body;
  try {
    forecasts[d.id] ??= await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${d.lat}&longitude=${d.lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto`).then(r => { if (!r.ok) throw r.status; return r.json(); });
    const w = forecasts[d.id].daily;
    body = `<div class="wx">${w.time.map((t, i) => `<div><b>${t.slice(8)}/${t.slice(5, 7)}</b><br>${Math.round(w.temperature_2m_max[i])}° / ${Math.round(w.temperature_2m_min[i])}°<br>lluvia ${w.precipitation_probability_max[i] ?? '–'}%</div>`).join('')}</div>`;
  } catch { body = '<p>No se pudo cargar el pronóstico.</p>'; }
  if (d === dest()) $('weather').innerHTML = `<h2>Clima esta semana</h2><p class="soft">Es el pronóstico de ahora, no el de las fechas del viaje.</p>${body}`;
}

function drawPack() {
  const tags = new Set([...dest().tags, ...trip.tags]);
  const items = [...PACK.base, ...(dest().country === 'BR' ? ['Seguro de viaje'] : []), ...TAGS.filter(t => tags.has(t)).flatMap(t => PACK[t] || [])];
  $('pack').innerHTML = `<h2>Mochila</h2><div class="cards">${items.map(x => `<label class="check"><input type="checkbox" data-pack="${esc(x)}" ${trip.packed.includes(x) ? 'checked' : ''}>${esc(x)}</label>`).join('')}</div>`;
}

function drawPromos() {
  const today = new Date().toLocaleDateString('en-CA');
  const list = promos.promos.filter(p => (!p.until || p.until >= today) && (!p.country || p.country === dest().country));
  $('promos').innerHTML = `<h2>Cuotas y promos</h2><ul>${list.map(p => `<li><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.who)}</a>: ${esc(p.what)}${p.until ? `, hasta el ${p.until.split('-').reverse().join('/')}` : ''}</li>`).join('')}</ul>
    <p class="soft">Relevadas el ${esc(promos.updated)}. Las vencidas se ocultan solas; confirmen antes de pagar.</p>`;
}

const drawAll = () => [drawForm, drawDests, drawBudget, drawPlan, drawStays, drawWeather, drawPack, drawPromos].forEach(d => d());

const newTrip = () => cleanTrip({ tags: ['lagos', 'trekking'], month: 2, people: [{ name: 'Persona 1', status: 'confirmado' }, { name: 'Persona 2', status: 'confirmado' }] }, destinations);

function openShared() {
  const code = location.hash.match(/^#v=([\w-]+)$/)?.[1];
  if (!code) return false;
  history.replaceState(null, '', location.pathname);
  try {
    const shared = decodeTrip(code, destinations);
    const mine = data.trips.find(t => t.id === shared.id);
    if (mine && JSON.stringify(mine) !== JSON.stringify(shared)) { // no pisa cambios propios
      shared.id = cleanTrip({}, destinations).id;
      shared.name = (shared.name + ' (recibido)').slice(0, 60);
    }
    trip = shared;
    commit();
    say('Abriste un viaje compartido. Tus cambios quedan en este dispositivo; para pasarlos, copiá un link nuevo.');
    return true;
  } catch { say('Ese link está incompleto. Pedí que te lo manden de nuevo.'); return false; }
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.tag) { trip.tags = TAGS.filter(t => trip.tags.includes(t) !== (t === d.tag)); change(drawForm, drawDests, drawPack); }
  else if (d.drop) { trip.people.splice(+d.drop, 1); change(drawForm, drawDests, drawBudget, drawStays); }
  else if (d.dest) { if (d.dest === trip.dest) return; trip.dest = d.dest; trip.real = {}; trip.off = []; change(drawAll); $('budget').scrollIntoView({ behavior: 'smooth' }); }
  else if (d.unextra) { trip.extra.splice(+d.unextra, 1); change(drawBudget); }
  else if (d.unstay) { trip.stays.splice(+d.unstay, 1); change(drawStays); }
  else if (b.id === 'new') { trip = newTrip(); trip.name = `Viaje ${data.trips.length + 1}`; change(drawAll); $('name').select(); }
  else if (b.id === 'remove') {
    if (b.dataset.sure !== trip.id) { b.dataset.sure = trip.id; b.textContent = '¿Borrar este viaje?'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Borrar'; }, 4000); return; }
    b.dataset.sure = ''; b.textContent = 'Borrar';
    data.trips = data.trips.filter(t => t.id !== trip.id);
    trip = data.trips[0] || newTrip(); change(drawAll);
  }
  else if (b.id === 'pdf') print();
  else if (b.id === 'share') {
    const url = location.origin + location.pathname + '#v=' + encodeTrip(trip);
    try { await navigator.clipboard.writeText(url); say('Link copiado. Incluye los nombres, precios y notas de este viaje: lo ve quien lo reciba.'); }
    catch { prompt('Copiá este link', url); }
  }
});

document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'addPerson') {
    const name = $('personName').value.trim();
    if (!name || trip.people.length >= 40) return;
    trip.people.push({ name, status: 'confirmado' }); $('personName').value = '';
    change(drawForm, drawDests, drawBudget, drawStays); $('personName').focus();
  } else if (e.target.id === 'addCost') {
    const name = $('costName').value.trim();
    if (!name) return;
    trip.extra.push({ name, amount: +$('costAmount').value, unit: $('costUnit').value });
    change(drawBudget);
  }
});

document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (t.id === 'trips') { trip = data.trips.find(x => x.id === t.value); change(drawAll); }
  else if (t.id === 'name') { trip.name = t.value.trim() || 'Viaje con amigos'; change(drawForm); }
  else if (t.id === 'month') { trip.month = +t.value; change(drawDests); }
  else if (t.id === 'days') { trip.days = Math.min(15, Math.max(2, Math.round(+t.value) || 7)); change(drawForm, drawDests, drawBudget, drawPlan); }
  else if (t.id === 'max') { trip.max = Math.max(0, +t.value || 0); change(drawDests); }
  else if (t.id === 'level') { trip.level = +t.value; change(drawDests, drawBudget); }
  else if (t.id === 'notes') { trip.notes = t.value; commit(); }
  else if (d.person) { trip.people[+d.person].status = t.value; change(drawDests, drawBudget, drawStays); }
  else if (d.off) { trip.off = t.checked ? trip.off.filter(x => x !== d.off) : [...trip.off, d.off]; change(drawBudget); }
  else if (d.real) { if (t.value === '') delete trip.real[d.real]; else trip.real[d.real] = Math.max(0, +t.value); change(drawBudget); }
  else if (d.pack) { trip.packed = t.checked ? [...trip.packed, d.pack] : trip.packed.filter(x => x !== d.pack); commit(); }
});

async function loadRates() {
  try {
    const [u, b] = await Promise.all(['dolares/oficial', 'cotizaciones/brl'].map(p => fetch('https://dolarapi.com/v1/' + p).then(r => { if (!r.ok) throw r.status; return r.json(); })));
    if (u.venta > 0 && b.venta > 0) Object.assign(rates, { usd: u.venta, brl: b.venta, live: true });
  } catch {}
  $('rates').textContent = `${rates.live ? 'Cotización de hoy' : 'Sin cotización en vivo; uso la del 20/12/2026'}: dólar oficial ${money(rates.usd)}, real ${money(rates.brl)}`;
}

try {
  const get = f => fetch(f).then(r => { if (!r.ok) throw r.status; return r.json(); });
  [destinations, promos] = await Promise.all([get('data/destinos.json'), get('data/promos.json'), loadRates()]);
  data = load();
  data.trips = data.trips.map(t => cleanTrip(t, destinations));
  if (!openShared()) { trip = data.trips.find(t => t.id === data.current) || data.trips[0] || newTrip(); }
  commit();
  drawAll();
  addEventListener('hashchange', () => { if (openShared()) drawAll(); });
} catch (err) { console.error(err); say('No se pudo cargar la página. Recargala.'); }
