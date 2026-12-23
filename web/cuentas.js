// Las cuentas del reparto y su enlace, sin pantalla. La cuenta viaja dentro del enlace: el servidor nunca la ve.
export const TOPE = { capacidad: 40_000, precio: 100_000, casas: 30, nombre: 24 };

// Igual que en el servidor: cada parte se redondea al centavo y lo que sobre se ajusta en la última casa.
export function repartir(precio, litros) {
  const total = litros.reduce((t, l) => t + l, 0);
  if (!total) return litros.map(() => 0);
  const partes = litros.map((l) => Math.floor((2 * precio * l + total) / (2 * total)));
  let falta = precio - partes.reduce((t, p) => t + p, 0);
  for (let i = partes.length - 1; i >= 0 && falta; i--) {
    const ajuste = Math.max(falta, -partes[i]);
    partes[i] += ajuste;
    falta -= ajuste;
  }
  return partes;
}

const entero = (x, maximo) => (/^\d{1,6}$/.test(x) ? Math.min(Number(x), maximo) : 0);
const nombreLimpio = (t) => String(t ?? "").replace(/[\p{C}\s]+/gu, " ").trim().slice(0, TOPE.nombre);
const limpiar = (capacidad, precio, casas) => ({ capacidad: entero(capacidad, TOPE.capacidad), precio: entero(precio, TOPE.precio),
  casas: casas.slice(0, TOPE.casas).map(([litros, nombre]) => ({ litros: entero(litros, TOPE.capacidad), nombre: nombreLimpio(nombre) })) });

/* cuenta: {capacidad, precio (en pesos), casas: [{nombre, litros}]} */
export const aEnlace = (c) => "#" + new URLSearchParams([["l", c.capacidad], ["p", c.precio], ...c.casas.map((x) => ["c", `${x.litros}-${x.nombre}`])]);

// Lo que venga en un enlace puede traer cualquier cosa: solo se toma lo que sí es una cuenta.
export function deEnlace(hash) {
  const q = new URLSearchParams(String(hash).replace(/^#/, ""));
  const c = limpiar(q.get("l"), q.get("p"), q.getAll("c").map((x) => [x.split("-", 1)[0], x.slice(x.indexOf("-") + 1)]));
  return c.capacidad && c.precio ? c : null;
}
// Lo mismo con la que estaba guardada en el aparato.
export const revisarCuenta = (c) => (Array.isArray(c?.casas) ? limpiar(c.capacidad, c.precio, c.casas.map((x) => [x?.litros, x?.nombre])) : null);
