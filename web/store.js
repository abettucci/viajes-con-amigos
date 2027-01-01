// Viajes guardados en este navegador. Lo comparten el planificador y la página de alojamientos.
const KEY = 'viajes';
export function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (data && Array.isArray(data.trips)) return data;
  } catch {}
  return { current: null, trips: [] };
}
export function save(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; }
}
