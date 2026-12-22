// Buscador de todo: páginas, calculadoras, documentos y casas. Se abre con Ctrl K o con la lupa.
import { dialogo, h, icono } from "./util.js";
import { app, ir, todas } from "./nucleo.js";
import { GRUPOS } from "./paginas/herramientas.js";

const limpio = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const FIJAS = [["/", "casa", "Inicio", "Portada"], ["/viaje", "pipa", "Viajes de hoy", "Pipas, ruta y lista de espera"], ["/pedir", "gota", "Pedir agua", "Litros, horario y precio máximo"], ["/pipero", "ruta", "Panel del pipero", "Siguiente parada y cobro"], ["/resumen", "grafica", "Resumen del día", "Ahorro, agenda y bitácora"]];
export async function buscar() {
  if (document.querySelector("dialog[open]")) return;
  const [{ CALCULOS }, { DOCUMENTOS }] = await Promise.all([import("./estudio/calculos.js"), import("./estudio/documentos.js")]);
  const todo = [...FIJAS, ...GRUPOS.flatMap((g) => g[1]), ...CALCULOS.map((c) => [`/estudio?h=${c.id}`, "cuentas", c.t, c.d]), ...DOCUMENTOS.map((d) => [`/documentos?d=${d.id}`, "cartel", d.t, d.d]), ...todas().map((p) => [`/casa?p=${p.id}`, "casa", `Casa ${p.casa}`, "Seguir su pedido"])];
  const i = h("input", { type: "search", id: "q-todo", autocomplete: "off", placeholder: "Escribe lo que necesitas", role: "combobox", "aria-expanded": "true", "aria-controls": "r-todo" }), l = h("ul", { class: "resultados", id: "r-todo", role: "listbox", "aria-label": "Resultados" });
  let sel = 0, hay = [];
  const d = dialogo("Buscar en PipaJunta", h("div", { class: "busca" }, h("label", { for: "q-todo", class: "oculto" }, "Buscar"), icono("lupa"), i), l);
  const abrir = (x) => { d.close(); ir(x[0]); };
  const pintar = () => { const q = limpio(i.value.trim()).split(/\s+/); hay = todo.filter((x) => q.every((w) => limpio(`${x[2]} ${x[3]}`).includes(w))).slice(0, 9); sel = Math.min(sel, Math.max(hay.length - 1, 0)); l.replaceChildren(...(hay.length ? hay.map((x, n) => h("li", { role: "option", id: `op-${n}`, "aria-selected": String(n === sel), onclick: () => abrir(x) }, icono(x[1]), h("span", {}, h("strong", {}, x[2]), h("small", {}, x[3])))) : [h("li", { class: "nada", role: "option", "aria-selected": "false" }, "No encontré nada con eso.")])); if (hay.length) i.setAttribute("aria-activedescendant", `op-${sel}`); else i.removeAttribute("aria-activedescendant"); };
  i.addEventListener("input", () => { sel = 0; pintar(); });
  i.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + hay.length) % Math.max(hay.length, 1); pintar(); } else if (e.key === "Enter" && hay[sel]) { e.preventDefault(); abrir(hay[sel]); } });
  pintar(); i.focus();
}
addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); buscar(); } });
