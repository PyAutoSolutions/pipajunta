// El centro de la app: los datos de la demo, los cambios en vivo y la navegación.
import { avisar, callarAviso, cerrarVentanas, decir, guardado, h, litros, pedir } from "./util.js";
import { enVivo, lugar } from "./aparato.js";
import { festejar } from "./ajustes.js";
import { animar } from "./movimiento.js";
import { animarTarjetas, llover, transicion } from "./vivo.js";
import { PAGINAS } from "./narrador.js";
import { desplazar, soltar } from "./desplazar.js";
import { callarNarrador, narrar } from "./voces.js";
import { cierreDe } from "./escenas.js";

export const app = { info: null, estado: null, desfase: 0, vista: null, sinRed: false };

export const ahoraServidor = () => Date.now() + app.desfase;
export const casas = (e = app.estado) => (e ? e.viajes.flatMap((v) => v.paradas) : []);
export const todas = (e = app.estado) => (e ? [...casas(e), ...e.espera] : []);
export const viajeDe = (e, p) => e.viajes.find((v) => v.paradas.some((x) => x.id === p.id));
export const parametro = (n) => new URLSearchParams(lugar.busca).get(n);

// ---------- datos ----------

// La pipa ya terminó en otra casa y ahora le toca a esta.
function sigue(e, p) {
  const paradas = viajeDe(e, p)?.paradas ?? [];
  return paradas.some((x) => x.estado === "descargado") && paradas.find((x) => x.estado !== "descargado")?.id === p.id;
}

export function recibir(nuevo) {
  const antes = app.estado;
  app.estado = nuevo;
  app.desfase = nuevo.ahora_ms - Date.now();
  conRed(true);
  const { enlace: _e, ...copia } = nuevo;   // la copia local nunca lleva la llave de la sesión
  guardado.poner("ultima", { cuando: Date.now(), copia });
  if (antes) {
    const previos = new Map(todas(antes).map((p) => [p.id, p.estado]));
    for (const p of casas(nuevo)) {
      const era = previos.get(p.id);
      if (p.estado === "pagado" && era && era !== "pagado") {
        vistos.set(p.id, ahoraServidor());
        decir(`Casa ${p.casa}: pagado, descargar ${litros(p.litros)}`);
        llover();
        festejar("pago", `Casa ${p.casa}. Pagado. Descargar ${p.litros} litros.`, p.casa);
      } else if (p.estado === "en_puerta" && era === "asignado") {
        festejar("llegada", `La pipa llegó a la casa ${p.casa}.`, p.casa);
      } else if (p.propio && p.estado === "asignado" && era === "asignado" && sigue(nuevo, p) && !sigue(antes, p)) {
        avisar(`La pipa ya va para la casa ${p.casa}. Eres la siguiente parada.`, "bien");
        festejar("va", `La pipa ya va para la casa ${p.casa}.`, p.casa);
      }
    }
  }
  app.vista?.pintar?.(nuevo);
}
// Cuándo cambió la pantalla al llegar cada pago, para enseñarlo en el recibo.
export const vistos = new Map();

function conRed(hay) {
  if (app.sinRed === !hay) return;
  app.sinRed = !hay;
  document.getElementById("sin-red").hidden = hay;
}

let enCurso = null, otraVez = false;
export async function refrescar() {
  if (enCurso) { otraVez = true; return enCurso; }
  enCurso = (async () => {
    do {
      otraVez = false;
      try { recibir(await pedir("GET", "/api/viajes")); }
      catch (e) {
        if (e.codigo === 404) {
          olvidar();
          if (app.vista?.conSesion) { avisar(e.message); ir("/"); }
        } else if (e.codigo === 0) sinConexion();
        break;
      }
    } while (otraVez);
  })();
  await enCurso;
  enCurso = null;
}

// Sin señal se enseña lo último que se vio en este aparato.
function sinConexion() {
  conRed(false);
  if (app.estado) return;
  const u = guardado.leer("ultima");
  if (u && u.copia.vence * 1000 > Date.now()) {
    app.estado = { ...u.copia, enlace: null };
    app.vista?.pintar?.(app.estado);
  }
}

export function olvidar() {
  app.estado = null;
  cerrarVivo();
  guardado.quitar("ultima");
}

// Cambios en vivo; si se cortan, se pregunta cada 5 segundos.
let vivo = null, sondeo = null;
export function abrirVivo() {
  if (vivo && vivo.readyState !== 2) return;
  vivo = enVivo();
  vivo.onopen = () => { clearInterval(sondeo); sondeo = null; };
  vivo.onmessage = refrescar;
  vivo.onerror = () => { sondeo ??= setInterval(() => { refrescar(); if (app.estado) abrirVivo(); }, 5000); };
}
export function cerrarVivo() {
  vivo?.close();
  vivo = null;
  clearInterval(sondeo);
  sondeo = null;
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && app.estado) { refrescar(); abrirVivo(); } });
addEventListener("online", () => { if (app.estado) { refrescar(); abrirVivo(); } else conRed(true); });
addEventListener("offline", () => conRed(false));

export async function nuevaDemo() {
  cerrarVivo();
  const nueva = await pedir("POST", "/api/demo");
  app.estado = null;
  vistos.clear();
  recibir(nueva);
  abrirVivo();
}
export async function conDemo() {
  if (!app.estado) await refrescar();
  if (!app.estado) await nuevaDemo();
  abrirVivo();
}

// Hace un cambio en el servidor y trae los datos nuevos.
export async function hacer(metodo, ruta, cuerpo) {
  const r = await pedir(metodo, ruta, cuerpo);
  await refrescar();
  return r;
}

// ---------- piezas que usan todas las páginas ----------

// Un botón que trabaja: no se puede tocar dos veces y enseña la falla si la hay.
export function boton(texto, accion, clase = "", ...extra) {
  const b = h("button", { type: "button", class: `boton ${clase}`, "data-clave": texto }, ...extra, texto);
  b.addEventListener("click", async () => {
    if (b.getAttribute("aria-busy")) return;
    b.setAttribute("aria-busy", "true");
    callarAviso();
    try { await accion(b); } catch (e) { avisar(e.message, "mal"); if (app.estado && e.codigo) refrescar(); } finally { b.removeAttribute("aria-busy"); }
  });
  return b;
}
export const enlace = (texto, href, clase = "", ...extra) =>
  h("a", { class: `boton ${clase}`, href, "data-clave": texto + href }, ...extra, texto);

// Cambia el contenido sin perder el foco del teclado.
export function cambiar(el, ...hijos) {
  const clave = el.contains(document.activeElement) && document.activeElement.dataset.clave;
  el.replaceChildren(...hijos.flat(3).filter((x) => x != null && x !== false));
  if (clave) [...el.querySelectorAll("[data-clave]")].find((x) => x.dataset.clave === clave)?.focus({ preventScroll: true });
}
export const datos = (filas, clase = "cuentas") =>
  h("dl", { class: clase }, filas.filter(Boolean).map(([a, b]) => h("div", {}, h("dt", {}, a), h("dd", {}, b))));

// ---------- navegación ----------

const rutas = new Map();
export const registrar = (ruta, titulo, crear, conSesion = false) => rutas.set(ruta, { titulo, crear, conSesion });

// Precios, horarios y textos del servidor. Sin señal se usan los últimos que se guardaron.
async function traerInfo() {
  try {
    const info = await pedir("GET", "/api/info");
    guardado.poner("info", info);
    conRed(true);
    return info;
  } catch (e) {
    const info = e.codigo === 0 && guardado.leer("info");
    if (!info) throw e;
    conRed(false);
    return info;
  }
}

let turno = 0;
export async function mostrar(enfocar = true) {
  const este = ++turno, main = document.getElementById("contenido");
  const ruta = rutas.get(lugar.ruta) ?? rutas.get("*");
  let vista;
  cerrarVentanas();
  try {
    app.info ??= await traerInfo();
    if (ruta.conSesion) await conDemo();
    if (este !== turno) return;
    vista = await ruta.crear();
  } catch (e) {
    if (este !== turno) return;
    if (!("codigo" in e)) console.error(e);   // no es una falla de red ni del servidor: es un error de la página
    app.vista?.quitar?.();
    app.vista = null;
    main.replaceChildren(h("div", { class: "ancho" }, h("h1", {}, "No se pudo abrir la demo"), h("p", {}, e.message),
      h("div", { class: "botones" }, boton("Intentar otra vez", () => mostrar(), "principal"))));
    return;
  }
  if (este !== turno) return;
  soltar();
  app.vista?.quitar?.();
  app.vista = vista;
  app.vista.conSesion = ruta.conSesion;
  document.title = ruta.titulo ? `${ruta.titulo} | PipaJunta` : "PipaJunta: una pipa, varias casas, cada quien paga sus litros";
  if (enfocar) await transicion(() => main.replaceChildren(app.vista.el)); else main.replaceChildren(app.vista.el);
  if (este !== turno) return;
  const cierre = cierreDe(lugar.ruta); if (cierre) main.append(cierre);
  app.vista.montar?.();
  escuchar(main);
  if (app.estado) app.vista.pintar?.(app.estado);
  animar(main);
  animarTarjetas(main);
  if (enfocar) scrollTo(0, 0);
  desplazar(main);
  for (const a of document.querySelectorAll("[data-nav] a")) {
    if (a.pathname === lugar.ruta) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  if (enfocar) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
  // En las páginas sin datos también se recupera la demo que ya estaba abierta, por si quiere volver.
  if (!app.estado && guardado.leer("ultima")?.copia.vence * 1000 > Date.now()) refrescar();
}
// Junto al título, un botón para oír de qué se trata la página.
function escuchar(main) {
  callarNarrador(); const t = PAGINAS[lugar.ruta], h1 = main.querySelector("h1"); if (!t || !h1 || h1.nextElementSibling?.classList.contains("escuchar")) return;
  let v = null; const b = h("button", { type: "button", class: "escuchar", "aria-label": "Escuchar de qué se trata esta página" }, h("i", { "aria-hidden": "true" }), h("span", {}, "Escuchar"));
  const listo = () => { v = null; b.classList.remove("oyendo"); b.lastChild.textContent = "Escuchar"; };
  b.addEventListener("click", async () => { if (v) { v.parar(); listo(); return; } b.classList.add("oyendo"); b.lastChild.textContent = "Cargando…"; v = await narrar(t, { espera: 6 }); if (!v) { listo(); avisar("No se pudo oír. Revisa que el sonido esté activado en Ajustes y el volumen del aparato."); return; } b.lastChild.textContent = "Parar"; v.acaba.then(listo); });
  h1.after(b);
}
export function ir(ruta) {
  lugar.ir(ruta);
  return mostrar();
}
// Cambia la dirección sin volver a crear la página (por ejemplo, al elegir otra casa).
export function reemplazar(ruta) {
  lugar.cambiar(ruta);
  app.vista?.pintar?.(app.estado);
}
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href^='/']");
  if (!a || a.target || a.hasAttribute("download") || e.metaKey || e.ctrlKey || e.shiftKey || !rutas.has(a.pathname)) return;
  e.preventDefault();
  if (a.pathname + a.search !== lugar.ruta + lugar.busca) ir(a.pathname + a.search); else cerrarVentanas();
});
addEventListener("popstate", () => mostrar());
