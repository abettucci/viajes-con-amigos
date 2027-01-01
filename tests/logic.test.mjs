import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { budget, cleanTrip, decodeTrip, encodeTrip, headcount, suggest, units } from '../web/logic.js';

const read = f => JSON.parse(readFileSync(new URL('../web/data/' + f, import.meta.url)));
const destinos = read('destinos.json');
const rates = { usd: 1650, brl: 290 };
const people = (c, p = 0) => [...Array(c).fill('confirmado'), ...Array(p).fill('posible'), 'no va'].map((status, i) => ({ name: 'P' + i, status }));
const trip = x => cleanTrip({ people: people(2), ...x }, destinos);
const dest = id => destinos.find(d => d.id === id);

test('para 2 personas y 7 días repite los totales de la guía', () => {
  const b = budget(trip(), dest('bariloche-lagos'), rates, 2);
  assert.equal(Math.round(b.min), 3015000);
  assert.equal(Math.round(b.max), 4465000);
  const m = budget(trip(), dest('bariloche-montana'), rates, 2);
  assert.equal(Math.round(m.min), 2789000);
  assert.equal(Math.round(m.max), 4139000);
});

test('autos y habitaciones se redondean hacia arriba', () => {
  assert.equal(units('auto', 5), 2);
  assert.equal(units('par', 5), 3);
  assert.equal(units('persona', 5), 5);
  assert.equal(units('grupo', 0), 0);
});

test('los que no van no cuentan y los posibles van aparte', () => {
  assert.deepEqual(headcount(trip({ people: people(3, 2) })), { confirmed: 3, all: 5 });
});

test('un precio real reemplaza la estimación y lo destildado no suma', () => {
  const d = dest('bariloche-lagos');
  const t = trip({ real: { vuelos: 100000 }, off: d.costs.map(c => c.id).filter(id => id !== 'vuelos'), extra: [{ name: 'Asado', amount: 50000, unit: 'grupo' }] });
  assert.equal(budget(t, d, rates, 4).total, 450000);
});

test('sin personas no divide por cero', () => {
  assert.equal(budget(trip({ people: [] }), dest('itamambuca'), rates, 0).perPerson, 0);
});

test('surf en abril sugiere Itamambuca primero', () => {
  assert.equal(suggest(destinos, trip({ tags: ['surf', 'playa'], month: 4 }), rates)[0].dest.id, 'itamambuca');
});

test('el link conserva el viaje, con acentos', () => {
  const t = trip({ name: 'Ñandúes al sur', notes: 'a\nb', stays: [{ name: 'Casa', url: 'https://maps.google.com/?cid=1' }] });
  assert.deepEqual(decodeTrip(encodeTrip(t), destinos), t);
});

test('un link ajeno no puede meter datos raros', () => {
  const t = cleanTrip({ id: '<x>', dest: 'nada', days: 1e9, people: [{ name: 5 }, null], stays: [{ name: 'x', url: 'javascript:alert(1)' }, { name: 'y', url: 'https://malo.com' }], real: { vuelos: '1' }, tags: 'playa' }, destinos);
  assert.equal(t.days, 15);
  assert.equal(t.dest, destinos[0].id);
  assert.deepEqual([t.people, t.stays, t.real, t.tags], [[], [], {}, []]);
  assert.match(t.id, /^[a-z0-9]+$/);
});

test('los datos están completos', () => {
  const cities = read('cities.json').map(c => c.id);
  for (const d of destinos) {
    assert.ok(d.source && d.updated, d.id);
    if (d.city) assert.ok(cities.includes(d.city), d.id);
    assert.equal(new Set(d.costs.map(c => c.id)).size, d.costs.length);
  }
});
