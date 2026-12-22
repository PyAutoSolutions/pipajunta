// Los íconos son objetos modelados en 3D y fotografiados en una sola hoja. Cada uno enseña su pedazo de esa hoja.
const HOJA = new URL("./fotos/iconos.webp", import.meta.url).href, LADO = 160, COLUMNAS = 8, XML = "http://www.w3.org/2000/svg";
export const ICONOS = "ajustes alerta ampliar antifaz bajar bandera calendario camara cambiar candado cartel casa celular compartir cuaderno cubo cuentas dado deshacer dinero documento empezar enlace equis escudo estrella firma flecha gota grafica imprimir listo lupa manguera mas mensaje menu microfono pantalla pausa pecera pin pipa podio qr recibo reloj robot ruta semaforo tinaco trofeo volante volver".split(" ");
const crear = (t, a, ...h) => { const e = document.createElementNS(XML, t); for (const k in a) e.setAttribute(k, a[k]); e.append(...h); return e; };
export function dibujar(nombre, clase = "") {
  const i = ICONOS.indexOf(nombre), filas = Math.ceil(ICONOS.length / COLUMNAS);
  return crear("svg", { viewBox: `${(i % COLUMNAS) * LADO} ${Math.floor(i / COLUMNAS) * LADO} ${LADO} ${LADO}`, class: `icono ${clase}`, "aria-hidden": "true" }, ...(i < 0 ? [] : [crear("image", { href: HOJA, width: COLUMNAS * LADO, height: filas * LADO })]));
}
