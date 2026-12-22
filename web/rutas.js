// Distancias iguales a las del servidor y la ruta más corta de verdad, para el reto.
const FACTOR_CALLES = 1.35, RADIO = 6_371_000, rad = (g) => (g * Math.PI) / 180;

export function metros([lat1, lng1], [lat2, lng2]) {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * RADIO * Math.asin(Math.sqrt(a)) * FACTOR_CALLES);
}
// Sale, visita los puntos en ese orden y regresa.
export const largo = (salida, puntos) => [...puntos, salida].reduce(([t, aqui], p) => [t + metros(aqui, p), p], [0, salida])[0];

// Compara todos los órdenes posibles (Held-Karp). Con 9 casas son 362,880 y tarda milésimas.
export function masCorta(salida, puntos) {
  const n = puntos.length, lleno = (1 << n) - 1, d = puntos.map((a) => puntos.map((b) => metros(a, b))), desde = puntos.map((p) => metros(salida, p));
  const mejor = Array.from({ length: 1 << n }, () => new Array(n).fill(Infinity)), previo = Array.from({ length: 1 << n }, () => new Array(n).fill(-1));
  for (let i = 0; i < n; i++) mejor[1 << i][i] = desde[i];
  for (let s = 1; s <= lleno; s++) for (let i = 0; i < n; i++) {
    if (mejor[s][i] === Infinity) continue;
    for (let j = 0; j < n; j++) {
      const s2 = s | (1 << j), m = mejor[s][i] + d[i][j];
      if (s2 !== s && m < mejor[s2][j]) { mejor[s2][j] = m; previo[s2][j] = i; }
    }
  }
  let fin = 0;
  for (let i = 1; i < n; i++) if (mejor[lleno][i] + desde[i] < mejor[lleno][fin] + desde[fin]) fin = i;
  const orden = [], total = mejor[lleno][fin] + desde[fin];
  for (let s = lleno, i = fin; i !== -1;) { orden.unshift(i); const antes = previo[s][i]; s ^= 1 << i; i = antes; }
  return { orden, metros: total };
}
