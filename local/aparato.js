// Versión de un solo enlace: la página trae adentro su propio servidor y no necesita instalar nada.
// Aquí no hay service worker, micrófono, avisos ni impresión; las descargas pasan por la ventana que la muestra.
import { atender, preparar } from "./servidor.js";

export const LOCAL = true, APP = "__APP__";
const LLAVE = "pipajunta-servidor";
let enMemoria = null;
preparar({
  leer() { try { return localStorage.getItem(LLAVE) ?? enMemoria; } catch { return enMemoria; } },
  poner(x) { enMemoria = x; try { if (x) localStorage.setItem(LLAVE, x); else localStorage.removeItem(LLAVE); } catch { /* sin permiso: la demo vive mientras esté abierta */ } },
});

// ---------- direcciones ----------
// La ruta completa vive en la página; al historial solo se le pone el nombre de la pantalla.
let actual = deAncla() ?? "/";
function deAncla() { const n = location.hash.slice(1); return /^[a-z][a-z-]*$/.test(n) && n !== "contenido" ? (n === "inicio" ? "/" : `/${n}`) : null; }
const nombre = (r) => "#" + (r.split(/[?#]/)[0].slice(1) || "inicio");
const anotar = (como, r) => { actual = r; try { history[como]({ r }, "", nombre(r)); } catch { /* sin historial la app sigue igual */ } };
try { history.replaceState({ r: actual }, "", nombre(actual)); } catch { /* igual */ }
addEventListener("popstate", (e) => { actual = e.state?.r ?? deAncla() ?? actual; });
export const lugar = {
  get ruta() { return actual.split(/[?#]/)[0]; },
  get busca() { const q = actual.split("#")[0].split("?")[1]; return q ? `?${q}` : ""; },
  get ancla() { const i = actual.indexOf("#"); return i < 0 ? "" : actual.slice(i); },
  ir: (r) => anotar("pushState", r), cambiar: (r) => anotar("replaceState", r),
};
export const liga = () => APP;

// ---------- red ----------
export async function traer(ruta, o = {}) {
  await null;
  const r = atender(o.method ?? "GET", ruta, o.body ? JSON.parse(o.body) : undefined);
  return new Response(r.codigo === 204 ? null : r.texto ?? JSON.stringify(r.datos), { status: r.codigo, headers: { "Content-Type": r.tipo ?? "application/json" } });
}
// Los modelos 3D viajan como JSON (la escena y sus datos en base64) y aquí se vuelven a armar.
export async function modeloDe(url) {
  const { escena, datos } = await (await fetch(url.replace(/\.glb$/, ".json"))).json(), t = new TextEncoder().encode(JSON.stringify(escena)), b = Uint8Array.from(atob(datos), (c) => c.charCodeAt(0));
  const lt = Math.ceil(t.length / 4) * 4, lb = Math.ceil(b.length / 4) * 4, g = new Uint8Array(28 + lt + lb), v = new DataView(g.buffer);
  [0x46546c67, 2, g.length, lt, 0x4e4f534a].forEach((n, i) => v.setUint32(i * 4, n, true)); g.fill(32, 20, 20 + lt); g.set(t, 20); v.setUint32(20 + lt, lb, true); v.setUint32(24 + lt, 0x004e4942, true); g.set(b, 28 + lt);
  return URL.createObjectURL(new Blob([g], { type: "model/gltf-binary" }));
}
// Si la misma demo está abierta en otra pestaña, los cambios se ven en las dos.
const abiertos = new Set();
addEventListener("storage", (e) => { if (e.key === LLAVE) { enMemoria = e.newValue; abiertos.forEach((v) => v.onmessage?.()); } });
export function enVivo() { const v = { readyState: 1, close() { v.readyState = 2; abiertos.delete(v); } }; abiertos.add(v); return v; }

// ---------- descargas ----------
const descargas = globalThis.claude?.use?.("downloads").catch(() => null) ?? Promise.resolve(null);
export async function bajar(archivo, blob) {
  const { avisar, dialogo, h } = await import("./util.js"), d = await Promise.race([descargas, new Promise((r) => setTimeout(r, 4000, null))]);
  try { if (d) { await d.save({ filename: archivo, data: blob }); return true; } } catch (e) { if (/declin|cancel|abort|reject|denied/i.test(`${e?.code} ${e?.name} ${e?.message}`)) return false; console.warn(e); }
  if (blob.type.startsWith("image/")) { const url = URL.createObjectURL(blob); dialogo("Guarda la imagen", h("p", {}, "Déjala presionada y elige guardar."), h("img", { src: url, alt: archivo, class: "imagen-guardar" })).addEventListener("close", () => URL.revokeObjectURL(url)); }
  else if (blob.type.startsWith("text/html")) avisar("Aquí no se pudo guardar el archivo. Abre PipaJunta desde un navegador.");
  else dialogo("Copia el contenido", h("p", {}, `Aquí no se pudo guardar ${archivo}.`), h("textarea", { class: "copiable", readonly: true, rows: "8" }, await blob.text()));
  return false;
}
document.addEventListener("click", async (e) => {
  const a = e.target.closest?.("a[href^='/api/']"); if (!a) return; e.preventDefault();
  const r = atender("GET", a.getAttribute("href")); if (r.texto === undefined) { (await import("./util.js")).avisar(r.datos.error, "mal"); return; }
  await bajar(r.archivo, new Blob([r.texto], { type: r.tipo }));
});

// ---------- imprimir ----------
// La ventana no deja imprimir: se guarda la hoja como página, que se abre y se imprime desde cualquier navegador.
export const IMPRIMIR = "Guardar para imprimir";
export async function imprimir(titulo = "PipaJunta") {
  const de = document.getElementById("contenido"), c = de.cloneNode(true), lienzos = de.querySelectorAll("canvas"), datos = (b) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
  c.querySelectorAll("canvas").forEach((x, i) => { const m = document.createElement("img"); try { m.src = lienzos[i].toDataURL(); } catch { /* vacío */ } x.replaceWith(m); });
  const campos = de.querySelectorAll("input, textarea, select"); c.querySelectorAll("input, textarea, select").forEach((x, i) => { if (x.type === "range") x.remove(); else x.replaceWith(Object.assign(document.createElement("b"), { textContent: campos[i].value, style: "white-space:pre-line" })); });
  for (const m of c.querySelectorAll("img[src]")) if (!m.src.startsWith("data:")) try { m.src = await datos(await (await fetch(m.src)).blob()); } catch { m.remove(); }
  c.querySelectorAll("button, .botones, .no-imprimir, .volver, nav, .icono, a.boton, script").forEach((x) => x.remove());
  const reglas = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch { return []; } }).map((r) => r.cssText).filter((t) => !t.startsWith("@font-face") && !/url\((?!"?data:)/.test(t)).join("\n");
  const t = document.createElement("title"); t.textContent = titulo;
  return bajar(`${titulo.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "")}.html`, new Blob([`<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${t.outerHTML}<style>${reglas.replaceAll("</", "<\\/")}\nbody{padding:16px;background:#fff}</style></head><body>${c.innerHTML}</body></html>`], { type: "text/html" }));
}
export const hayMicrofono = false, hayAvisos = false;
