// El motor del Estudio: convierte cada cálculo en una herramienta con controles, gráfica, escenarios, enlace, Excel e impresión.
import { IMPRIMIR, imprimir, liga, lugar } from "../aparato.js";
import { compartir, descargar, guardado, h, icono, nivelar, numero, porWhatsApp, s } from "../util.js";
import { boton, enlace, parametro } from "../nucleo.js";
import { CALCULOS, GRUPOS_ESTUDIO } from "./calculos.js";

const corto = (n) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : Math.abs(n) >= 1e4 ? `${Math.round(n / 1e3)} k` : Math.abs(n) < 10 && n % 1 ? n.toFixed(1) : numero(n));
const conUnidad = (n, u) => (u === "$" ? `${n < 0 ? "-" : ""}$${corto(Math.abs(n))}` : `${corto(n)}${u ? ` ${u}` : ""}`);

export function barras(serie, unidad, pie, otra) {
  const W = 640, H = 250, b = 34, t = 36, max = Math.max(...serie.map((x) => x[1]), ...(otra ?? []).map((x) => x[1]), 0.0001), min = Math.min(...serie.map((x) => x[1]), ...(otra ?? []).map((x) => x[1]), 0);
  const y = (v) => t + ((max - v) / (max - min)) * (H - b - t), paso = W / serie.length, w = Math.min(paso * 0.62, 74), g = `g${Math.random().toString(36).slice(2, 8)}`;
  const barra = (v, x, ancho, clase) => { const a = y(Math.max(v, 0)), alto = Math.max(Math.abs(y(v) - y(0)), 1.5); const f = Math.min(ancho * 0.28, 15), k = f * 0.62, c = clase === "b" ? (v < 0 ? ["#C2362B", "#8E2018", "#E8776C"] : [`url(#${g})`, "#004A6B", "#8FDCF7"]) : ["#A9BCC4", "#8299A3", "#D5E1E6"], P = (d, fill) => s("path", { d, fill }); return s("g", { class: clase }, P(`M${x} ${a}h${ancho}v${alto}h${-ancho}z`, c[0]), P(`M${x + ancho} ${a}l${f} ${-k}v${alto}l${-f} ${k}z`, c[1]), P(`M${x} ${a}l${f} ${-k}h${ancho}l${-f} ${k}z`, c[2])); };
  return h("figure", { class: "grafica-estudio" }, s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": serie.map(([a, v]) => `${a}: ${conUnidad(v, unidad)}`).join(", ") },
    s("linearGradient", { id: g, x1: 0, x2: 0, y1: 0, y2: 1 }, s("stop", { offset: 0, "stop-color": "#25A5D6" }), s("stop", { offset: 1, "stop-color": "#00608A" })),
    s("path", { d: `M0 ${y(0)}l15 -9.3H${W}l-15 9.3z`, class: "suelo-3d" }), s("path", { d: `M0 ${y(0)}H${W - 15}`, class: "eje" }),
    serie.map(([a, v], i) => { const x = i * paso + paso / 2; return s("g", { class: "col" }, otra?.[i] && barra(otra[i][1], x - w / 2 - 3, w * 0.46, "antes"), barra(v, otra ? x + 2 : x - w / 2, otra ? w * 0.46 : w, "b"),
      s("text", { x, y: (v < 0 ? y(v) + 18 : y(v) - 16), class: "valor" }, conUnidad(v, unidad)), s("text", { x, y: H - 8, class: "nombre" }, a)); })),
    pie && h("figcaption", { class: "nota" }, pie));
}

function herramienta(c) {
  const guardados = guardado.leer(`estudio-${c.id}`, {}), url = new URLSearchParams(lugar.ancla.slice(1)), v = {};
  for (const [k, , ini, min, max] of c.c) { const x = Number(url.get(k) ?? guardados[k] ?? ini); v[k] = Number.isFinite(x) ? Math.min(Math.max(x, min), max) : ini; }
  let fijo = null;
  const salida = h("div", { class: "salida-estudio", "aria-live": "polite" }), controles = h("div", { class: "controles-estudio" }), esc = h("div", { class: "botones" });
  const entradas = c.c.map(([k, texto, , min, max, paso, u]) => {
    const n = h("input", { type: "number", id: `e-${k}`, min: String(min), max: String(max), step: "any", inputmode: "decimal" }), r = h("input", { type: "range", min: String(min), max: String(max), step: String(paso), "aria-label": texto, tabindex: "-1" });
    const poner = () => { n.value = v[k]; r.value = v[k]; nivelar(r); };
    n.addEventListener("input", () => { const x = Number(n.value); if (n.value === "" || !Number.isFinite(x)) return; v[k] = Math.min(Math.max(x, min), max); r.value = v[k]; nivelar(r); pintar(); });
    n.addEventListener("blur", poner);
    r.addEventListener("input", () => { v[k] = Number(r.value); n.value = v[k]; nivelar(r); pintar(); });
    poner();
    controles.append(h("div", { class: "dato" }, h("label", { for: n.id }, texto), h("span", { class: "con-unidad" }, u === "$" && h("i", {}, "$"), n, u && u !== "$" && h("i", {}, u)), r));
    return poner;
  });
  const liga = () => liga(`/estudio?h=${c.id}#${c.c.map(([k]) => `${k}=${v[k]}`).join("&")}`);
  function pintar() {
    guardado.poner(`estudio-${c.id}`, v);
    const x = c.f(v), y = fijo && c.f(fijo);
    salida.replaceChildren(...[h("p", { class: "resultado-estudio" }, x.r), h("p", { class: "entrada" }, x.p), y && h("p", { class: "escenario" }, icono("candado"), h("span", {}, h("strong", {}, "Escenario guardado: "), y.r)),
      barras(x.s, x.u, x.pie, y?.s.length === x.s.length ? y.s : null), x.filas.length > 0 && h("dl", { class: "cuentas" }, x.filas.map(([a, b], i) => h("div", {}, h("dt", {}, a), h("dd", {}, y?.filas[i] && y.filas[i][1] !== b && h("s", {}, y.filas[i][1]), ` ${b}`))))].filter(Boolean));
    esc.firstChild.lastChild.textContent = fijo ? "Quitar comparación" : "Comparar con otro escenario";
  }
  esc.append(boton("Comparar con otro escenario", () => { fijo = fijo ? null : { ...v }; pintar(); }, "chico", icono("cambiar")),
    boton("Valores de ejemplo", () => { for (const [k, , ini] of c.c) v[k] = ini; entradas.forEach((f) => f()); pintar(); }, "chico", icono("deshacer")));
  pintar();
  const texto = () => { const x = c.f(v); return `${c.t}: ${x.r}. ${x.p}`; };
  return h("div", { class: "ancho herramienta-estudio" },
    h("div", {}, h("a", { class: "volver", href: "/estudio" }, icono("volver"), "Estudio"), h("h1", {}, c.t), h("p", { class: "entrada" }, c.d)),
    h("div", { class: "dos-estudio" }, h("section", { class: "tarjeta" }, controles, esc), h("section", { class: "tarjeta" }, salida,
      h("div", { class: "botones acciones-estudio" }, enlaceWa(texto, liga), boton("Copiar enlace", () => compartir({ titulo: c.t, texto: texto(), url: liga() }), "chico", icono("enlace")),
        boton("Excel", () => descargar(`${c.id}.csv`, new Blob(["﻿" + [["Dato", "Valor", "Unidad"], ...c.c.map(([k, t, , , , , u]) => [t, v[k], u]), [], ["Resultado", c.f(v).r, ""], ...c.f(v).filas.map((f) => [...f, ""]), [], ["Gráfica", c.f(v).u, ""], ...c.f(v).s.map((f) => [f[0], Math.round(f[1] * 100) / 100, ""])].map((f) => f.map((x) => `"${String(x).replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`).join(",")).join("\r\n")], { type: "text/csv" })), "chico", icono("bajar")),
        boton(IMPRIMIR, () => imprimir(c.t), "chico", icono("imprimir"))))),
    h("p", { class: "nota" }, "Los valores iniciales son de ejemplo: cámbialos por los tuyos. La cuenta se hace en tu aparato y no se manda a ningún servidor."),
    h("section", {}, h("h2", {}, "Sigue con"), h("ul", { class: "fichas" }, CALCULOS.filter((x) => x.g === c.g && x !== c).slice(0, 3).map(ficha))));
}
const enlaceWa = (texto, liga) => { const a = h("a", { class: "boton chico principal", target: "_blank", rel: "noopener", href: "#" }, icono("mensaje"), "WhatsApp"); a.addEventListener("pointerdown", () => (a.href = porWhatsApp(`${texto()}\n${liga()}`))); a.addEventListener("focus", () => (a.href = porWhatsApp(`${texto()}\n${liga()}`))); return a; };
const ficha = (c) => h("li", {}, h("a", { href: `/estudio?h=${c.id}` }, h("strong", {}, c.t), h("span", {}, c.d)));

export function estudio() {
  const c = CALCULOS.find((x) => x.id === parametro("h"));
  if (c) return { el: herramienta(c) };
  const grupos = h("div", { class: "grupos-estudio" }), busca = h("input", { type: "search", id: "busca-estudio", placeholder: "Fugas, lluvia, diésel…", autocomplete: "off" }), limpio = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const pintar = () => { const q = limpio(busca.value.trim()), hay = CALCULOS.filter((x) => limpio(`${x.t} ${x.d}`).includes(q)); grupos.replaceChildren(...(hay.length ? GRUPOS_ESTUDIO.map((g, i) => [g, hay.filter((x) => x.g === i)]).filter(([, x]) => x.length).map(([g, x]) => h("section", {}, h("h2", {}, g, h("small", {}, ` ${x.length}`)), h("ul", { class: "fichas" }, x.map(ficha)))) : [h("p", { class: "entrada" }, "No hay ninguna con esas palabras.")])); };
  busca.addEventListener("input", pintar); pintar();
  return { el: h("div", { class: "ancho pagina-estudio" }, h("div", { class: "cabeza-estudio" }, h("h1", {}, "Estudio del agua"), h("p", { class: "entrada" }, `${CALCULOS.length} calculadoras para decidir con números: en tu casa, entre vecinos, en el negocio y en la colonia.`),
    h("div", { class: "busca" }, h("label", { for: "busca-estudio", class: "oculto" }, "Buscar una calculadora"), icono("lupa"), busca), h("div", { class: "botones" }, enlace("Documentos listos para imprimir", "/documentos", "chico", icono("cartel")))), grupos) };
}
