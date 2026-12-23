// Ayudas cortas. Todo el texto entra con textContent: nunca se arma HTML con datos.
import { dibujar } from "./iconos.js";
import { bajar, traer } from "./aparato.js";
const SVG = "http://www.w3.org/2000/svg";

export function h(etiqueta, atributos = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k in el && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...hijos.flat(3).filter((x) => x != null && x !== false));
  return el;
}

export function s(etiqueta, atributos = {}, ...hijos) {
  const el = document.createElementNS(SVG, etiqueta);
  for (const [k, v] of Object.entries(atributos)) if (v != null && v !== false) el.setAttribute(k, v);
  el.append(...hijos.flat().filter((x) => x != null && x !== false));
  return el;
}

// Los dibujos a color están en iconos.js.
export const icono = dibujar;

// ---------- números y textos ----------

const dosDecimales = new Intl.NumberFormat("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const enteros = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });
export const pesos = (centavos) => "$" + dosDecimales.format(centavos / 100);
export const pesosCortos = (centavos) => (centavos % 100 ? pesos(centavos) : "$" + enteros.format(centavos / 100));
export const numero = (n) => enteros.format(n);
export const litros = (n) => `${numero(n)} litros`;
export const porLitro = (n) => "$" + n.toFixed(4).replace(/0{1,2}$/, "");
export const km = (n) => `${n.toFixed(1)} km`;
export const hora = (min) => `${Math.floor(min / 60)}:${String(Math.round(min) % 60).padStart(2, "0")}`;
export const lista = (xs) => new Intl.ListFormat("es-MX").format(xs.map(String));
export const plural = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;
export const fecha = (d) => d.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
export const reloj = (ms, segundos = false) =>
  new Date(ms).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit", second: segundos ? "2-digit" : undefined });

export const ESTADOS = {
  en_espera: ["En espera", "reloj"],
  asignado: ["Asignado", "pipa"],
  en_puerta: ["En la puerta", "casa"],
  cobrando: ["Cobrando", "qr"],
  qr_vencido: ["QR vencido", "reloj"],
  en_revision: ["En revisión", "alerta"],
  pagado: ["Pagado", "listo"],
  descargado: ["Descargado", "gota"],
  cancelado: ["Cancelado", "equis"],
};
export const etiqueta = (estado) => h("span", { class: `estado ${estado}` }, icono(ESTADOS[estado][1]), ESTADOS[estado][0]);

// ---------- guardar en este aparato ----------
// El almacenamiento puede fallar (modo privado, permisos): la app sigue igual sin él.

export const guardado = {
  leer(clave, defecto = null) {
    try { return JSON.parse(localStorage.getItem("pipajunta-" + clave)) ?? defecto; } catch { return defecto; }
  },
  poner(clave, valor) {
    try { localStorage.setItem("pipajunta-" + clave, JSON.stringify(valor)); } catch { /* sin espacio o sin permiso */ }
  },
  quitar(clave) {
    try { localStorage.removeItem("pipajunta-" + clave); } catch { /* igual que arriba */ }
  },
};

export const quieto = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("sin-movimiento");
// Pinta de azul la parte recorrida de un control deslizable.
export const nivelar = (i) => i.style.setProperty("--v", `${((i.value - i.min) / (i.max - i.min)) * 100}%`);
let hay3D;
export const puede3D = () => { try { return (hay3D ??= !!document.createElement("canvas").getContext("webgl2")); } catch { return (hay3D = false); } };
export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- avisos en pantalla ----------

let relojAviso;
export function avisar(texto, tipo = "") {
  const el = document.getElementById("aviso");
  el.textContent = texto;
  el.className = `aviso ${tipo}`;
  el.hidden = false;
  dispatchEvent(new CustomEvent("aviso", { detail: tipo }));
  clearTimeout(relojAviso);
  relojAviso = setTimeout(() => (el.hidden = true), 8000);
}
export const callarAviso = () => (document.getElementById("aviso").hidden = true);
export const decir = (texto) => (document.getElementById("voz").textContent = texto);

// Ventana sobre la página. Se cierra con Escape, con el botón o tocando afuera.
export function dialogo(titulo, ...contenido) {
  const cerrar = h("button", { type: "button", class: "cerrar", "aria-label": "Cerrar", onclick: () => d.close() }, icono("equis"));
  const d = h("dialog", { class: "ventana", "aria-labelledby": "titulo-ventana" },
    h("div", { class: "ventana-cabeza" }, h("h2", { id: "titulo-ventana" }, titulo), cerrar),
    h("div", { class: "ventana-cuerpo" }, ...contenido));
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
export const cerrarVentanas = () => document.querySelectorAll("dialog[open]").forEach((d) => d.close());

// ---------- red ----------

export async function pedir(metodo, ruta, cuerpo) {
  let r;
  try {
    r = await traer(ruta, {
      method: metodo,
      headers: cuerpo ? { "Content-Type": "application/json" } : {},
      body: cuerpo && JSON.stringify(cuerpo),
    });
  } catch {
    throw Object.assign(new Error("No hay conexión. Revisa tu internet e intenta otra vez."), { codigo: 0 });
  }
  const datos = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(datos?.error || "Algo falló en el servidor. Intenta otra vez."), { codigo: r.status });
  return datos;
}

// ---------- copiar, compartir y descargar ----------

export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); avisar("Copiado.", "bien"); }
  catch { dialogo("Copia este texto", h("textarea", { class: "copiable", readonly: true, rows: "5" }, texto)); }
}
export async function compartir({ titulo, texto, url }) {
  if (navigator.share) {
    try { await navigator.share({ title: titulo, text: texto, url }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  await copiar(`${texto}\n${url}`);
}
// Manda una imagen con la ventana de compartir del aparato. Si no tiene, la descarga.
export async function compartirImagen(nombre, blob, texto = "") {
  const archivo = new File([blob], nombre, { type: blob.type });
  if (navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo], text: texto }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  if ((await descargar(nombre, blob)) !== false) avisar("Se guardó la imagen.", "bien");
}
export const porWhatsApp = (texto) => `https://wa.me/?text=${encodeURIComponent(texto)}`;
// Abre WhatsApp desde un botón, con el texto que haya en ese momento.
export const mandarWhatsApp = (texto) => h("a", { href: porWhatsApp(texto), target: "_blank", rel: "noopener" }).click();
export const descargar = bajar;
// Un recordatorio para el calendario del aparato.
export function recordatorio({ titulo, texto, cuando, minutos = 30 }) {
  const utc = (d) => d.toISOString().replace(/[-:]|\.\d+/g, ""), limpio = (t) => t.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
  const lineas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PipaJunta//Recordatorio//ES", "BEGIN:VEVENT", `UID:${Date.now()}-${Math.random().toString(36).slice(2)}@pipajunta`,
    `DTSTAMP:${utc(new Date())}`, `DTSTART:${utc(cuando)}`, `DTEND:${utc(new Date(+cuando + minutos * 60_000))}`, `SUMMARY:${limpio(titulo)}`, `DESCRIPTION:${limpio(texto)}`,
    "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", `DESCRIPTION:${limpio(titulo)}`, "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""];
  return new Blob([lineas.map((l) => l.replace(/(.{60})(?=.)/gu, "$1\r\n ")).join("\r\n")], { type: "text/calendar" });
}
