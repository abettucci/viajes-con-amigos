// Íconos de línea propios, en una grilla de 24.
const paths = {
  grupo: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.500-6s6 2 6.500 6"/><path d="M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2 .8 3.200 2.700 3.500 5.500"/>',
  vuelo: '<path d="M21 3 3 10.500l6.500 3L12.500 20 21 3Z"/><path d="M9.500 13.500 21 3"/>',
  alojamiento: '<path d="M3 11.500 12 4l9 7.500"/><path d="M5.500 10v10h13V10"/><path d="M10 20v-5.500h4V20"/>',
  transporte: '<path d="M4 16v-3.500l2-5.500h12l2 5.500V16"/><path d="M3.500 12.500h17M4 16h16v2.500H4z"/><circle cx="7.500" cy="18.500" r="1.500"/><circle cx="16.500" cy="18.500" r="1.500"/>',
  actividades: '<path d="M2.500 19.500 9 7l4 7.500 2.500-4 6 9Z"/><circle cx="17.500" cy="5.500" r="2"/>',
  presupuesto: '<rect x="3" y="6" width="18" height="13" rx="2.500"/><path d="M3 10h18M15.500 14.500H18"/>',
  itinerario: '<circle cx="6" cy="5.500" r="2"/><circle cx="18" cy="18.500" r="2"/><path d="M8 5.500h7a3.250 3.250 0 0 1 0 6.500H9a3.250 3.250 0 0 0 0 6.500h7"/>',
  clima: '<circle cx="9" cy="9" r="3.500"/><path d="M9 2.500v1M2.500 9h1M4.400 4.400l.7.7M13.600 4.400l-.7.7"/><path d="M9 20h8.500a3.500 3.500 0 0 0 .3-7 5 5 0 0 0-9.300 1.300A3 3 0 0 0 9 20Z"/>',
  mochila: '<path d="M6 20V11a6 6 0 0 1 12 0v9Z"/><path d="M9.500 5.500V4a2.500 2.500 0 0 1 5 0v1.500M9 20v-5h6v5M9.500 11h5"/>',
  promos: '<path d="M3.500 12.500V4h8.500l8.500 8.500-8.500 8.500Z"/><circle cx="8" cy="8.500" r="1.300"/>',
  lugar: '<path d="M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21Z"/><circle cx="12" cy="9.500" r="2.500"/>',
  fecha: '<rect x="3.500" y="5" width="17" height="15.500" rx="2.500"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
  compartir: '<path d="M12 15V3.500M8 7l4-4 4 4"/><path d="M6 11H4.500v9.500h15V11H18"/>',
  pdf: '<path d="M6 3h8l4.500 4.500V21H6Z"/><path d="M14 3v5h4.500M9 13h6M9 16.500h6"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  izq: '<path d="m14.500 5-7 7 7 7"/>',
  der: '<path d="m9.500 5 7 7-7 7"/>',
  afuera: '<path d="M8 16 17 7M9.500 7H17v7.500"/>'
};
export const icon = name => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
