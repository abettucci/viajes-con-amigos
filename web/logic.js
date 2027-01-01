// Cálculos y validación del viaje. Sin DOM, para poder probarlo con `node --test`.

export const STATUSES = ['confirmado', 'posible', 'no va'];
export const UNITS = { persona: 'por persona', par: 'cada 2 personas', auto: 'por auto (hasta 4)', grupo: 'por grupo' };
export const TASKS = { vuelo: 'Sacó vuelo', alojamiento: 'Pagó alojamiento', documentos: 'Documentos listos' };
export const TAGS = ['playa', 'surf', 'lagos', 'montaña', 'trekking', 'aventura', 'relax', 'noche', 'cultura'];

// Gastos que todo viaje necesita; si el destino no los trae, el grupo los carga a mano.
const BASIC = [['vuelos', 'Vuelos o pasajes', 'persona', 'vuelo'], ['auto', 'Traslados', 'grupo', 'transporte'], ['alojamiento', 'Alojamiento', 'grupo', 'alojamiento'], ['excursiones', 'Actividades', 'persona', 'actividades'], ['comida', 'Comida', 'persona', 'comida']];
export function withBasics(dest) {
  const missing = BASIC.filter(([, , , cat]) => !dest.costs.some(c => c.cat === cat)).map(([id, name, unit, cat]) => ({ id, name, unit, cat, min: 0, max: 0, manual: true }));
  return { ...dest, costs: [...dest.costs, ...missing] };
}
/** Destino escrito a mano: sin precios ni itinerario propios. */
export function customDest(place) {
  return withBasics({ id: 'custom', name: place.name, search: place.name, fly: place.name, country: place.country, lat: place.lat, lon: place.lon, why: 'Destino elegido por el grupo', tags: [], months: [], costs: [], days: [], links: [], activities: [], partial: true, source: 'Sin precios relevados', updated: '' });
}

const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
export const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
export const MAX_DAYS = 30;

const REF_DAYS = 7; // los precios de destinos.json son para 7 días y 6 noches

export function units(unit, people) {
  if (unit === 'persona') return people;
  if (unit === 'par') return Math.ceil(people / 2);
  if (unit === 'auto') return Math.ceil(people / 4);
  return people ? 1 : 0;
}

export function headcount(trip) {
  const confirmed = trip.people.filter(p => p.status === 'confirmado').length;
  return { confirmed, all: confirmed + trip.people.filter(p => p.status === 'posible').length };
}

const toArs = (value, currency, rates) => value * (currency === 'BRL' ? rates.brl : currency === 'USD' ? rates.usd : 1);
const dayFactor = (per, days) => per === 'noche' ? (days - 1) / (REF_DAYS - 1) : per === 'dia' ? days / REF_DAYS : 1;

/** Filas del presupuesto para `people` personas. Un precio real (por unidad, viaje completo) reemplaza la estimación. */
export function budget(trip, dest, rates, people) {
  const rows = dest.costs.map(c => {
    const factor = dayFactor(c.per, trip.days);
    const real = trip.real[c.id];
    const [min, max] = real != null ? [real, real] : [c.min, c.max].map(v => toArs(v, c.cur, rates) * factor);
    const estimate = min + (max - min) * trip.level / 100;
    const count = units(c.unit, people);
    return { id: c.id, name: c.name, unit: c.unit, cat: c.cat, missing: !!c.manual && real == null, real: real ?? null, off: trip.off.includes(c.id), unitPrice: estimate, total: estimate * count, min: min * count, max: max * count };
  });
  trip.extra.forEach((e, i) => {
    const total = e.amount * units(e.unit, people);
    rows.push({ id: 'extra-' + i, extra: i, name: e.name, unit: e.unit, cat: 'otros', missing: false, real: e.amount, off: false, unitPrice: e.amount, total, min: total, max: total });
  });
  const on = rows.filter(r => !r.off);
  const sum = key => on.reduce((t, r) => t + r[key], 0);
  const total = sum('total');
  return { rows, total, min: sum('min'), max: sum('max'), perPerson: people ? total / people : 0, missing: on.filter(r => r.missing).length };
}

/** Ordena destinos según gustos, mes y tope por persona, con los motivos. */
export function suggest(destinations, trip, rates) {
  const people = headcount(trip).confirmed || 1;
  return destinations.map(dest => {
    const match = dest.tags.filter(t => trip.tags.includes(t));
    const inSeason = dest.months.includes(trip.month);
    const perPerson = budget({ ...trip, real: {}, off: [], extra: [] }, dest, rates, people).perPerson;
    const over = trip.max > 0 && perPerson > trip.max;
    const reasons = [];
    if (match.length) reasons.push('Coincide en ' + match.join(', '));
    reasons.push(inSeason ? 'Buena época' : 'No es la mejor época');
    if (over) reasons.push('Supera el tope por persona');
    return { dest, perPerson, over, inSeason, reasons, score: match.length * 2 + (inSeason ? 3 : -3) - (over ? 4 : 0) };
  }).sort((a, b) => b.score - a.score || a.perPerson - b.perPerson);
}

const text = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const number = (v, min, max, fallback) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const array = v => Array.isArray(v) ? v : [];

export function isMapsUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && ['maps.google.com', 'www.google.com'].includes(u.hostname);
  } catch { return false; }
}

/** Un viaje puede venir de un link ajeno: se conserva solo lo conocido y con el tipo correcto. */
export function cleanTrip(raw, destinations) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const real = {};
  for (const [k, v] of Object.entries(r.real && typeof r.real === 'object' ? r.real : {})) {
    if (/^[a-z-]{1,30}$/.test(k) && k !== '__proto__' && Number.isFinite(v) && v >= 0) real[k] = Math.min(v, 1e10);
  }
  const p = r.place;
  const place = text(p?.name, 80) && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lon) && Math.abs(p.lon) <= 180
    ? { name: text(p.name, 80), country: /^[A-Z]{2}$/.test(p.country) ? p.country : '', lat: p.lat, lon: p.lon } : null;
  const dated = isDate(r.from) && isDate(r.to) && r.to > r.from && daysBetween(r.from, r.to) <= MAX_DAYS;
  const plan = {};
  for (const [k, v] of Object.entries(r.plan && typeof r.plan === 'object' ? r.plan : {})) {
    if (/^\d{1,2}$/.test(k) && +k < MAX_DAYS && typeof v === 'string') plan[k] = v.slice(0, 600);
  }
  return {
    id: /^[a-z0-9]{6,20}$/.test(r.id) ? r.id : Math.random().toString(36).slice(2, 12).padEnd(8, '0'),
    name: text(r.name, 60) || 'Viaje con amigos',
    dest: r.dest === 'custom' && place ? 'custom' : destinations.some(d => d.id === r.dest) ? r.dest : destinations[0].id,
    place,
    origin: text(r.origin, 60) || 'Buenos Aires',
    from: dated ? r.from : '',
    to: dated ? r.to : '',
    days: dated ? daysBetween(r.from, r.to) : Math.round(number(r.days, 2, MAX_DAYS, 7)),
    month: dated ? +r.from.slice(5, 7) : Math.round(number(r.month, 1, 12, 2)),
    level: number(r.level, 0, 100, 50),
    max: number(r.max, 0, 1e10, 0),
    tags: TAGS.filter(t => array(r.tags).includes(t)),
    people: array(r.people).slice(0, 40).map(p => ({ name: text(p?.name, 40), status: STATUSES.includes(p?.status) ? p.status : 'posible', done: Object.keys(TASKS).filter(t => array(p?.done).includes(t)) })).filter(p => p.name),
    real,
    off: array(r.off).filter(x => typeof x === 'string').slice(0, 40),
    extra: array(r.extra).slice(0, 30).map(e => ({ name: text(e?.name, 60), amount: number(e?.amount, 0, 1e10, 0), unit: UNITS[e?.unit] ? e.unit : 'grupo' })).filter(e => e.name),
    stays: array(r.stays).slice(0, 40).map(s => ({ name: text(s?.name, 120), url: s?.url, pick: s?.pick === true })).filter(s => s.name && isMapsUrl(s.url)),
    activities: array(r.activities).slice(0, 40).map(a => ({ name: text(a?.name, 120), done: a?.done === true })).filter(a => a.name),
    plan,
    packExtra: array(r.packExtra).slice(0, 40).map(x => text(x, 60)).filter(Boolean),
    packed: array(r.packed).filter(x => typeof x === 'string').slice(0, 80),
    notes: typeof r.notes === 'string' ? r.notes.slice(0, 3000) : ''
  };
}

export function encodeTrip(trip) {
  const bytes = new TextEncoder().encode(JSON.stringify(trip));
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeTrip(code, destinations) {
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  return cleanTrip(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))), destinations);
}
