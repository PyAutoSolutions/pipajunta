// Laboratorio de rutas: el mismo optimizador con colonias inventadas o con las casas que la persona ponga en el mapa.
import { liga, lugar } from "../aparato.js";
import { avisar, compartir, esperar, guardado, h, hora, icono, km, litros, nivelar, numero, pedir, plural, porLitro } from "../util.js";
import { app, boton, cambiar } from "../nucleo.js";
import { barrasDeKm } from "../graficas.js";
import { colorDe } from "../mapa.js";
import { MapaLab } from "../mapas.js";
import { Pipa } from "../pipa.js";

const MAXIMO = 20, INICIAL = { casas: 12, semilla: 7, grandes: 1, chicas: 1, angostas: true, horarios: true, propias: [] };
const CORTAS = { c: "casas", s: "semilla", g: "grandes", h: "chicas", a: "angostas", t: "horarios" };   // nombres en el enlace

// La colonia puede venir de un enlace o de la última vez. Solo se toma lo que sí cabe en los controles.
function limpiar(x) {
  const entre = (n, a, b, si) => (Number.isInteger(n) && n >= a && n <= b ? n : si), z = app.info.zona, f = { ...INICIAL };
  f.casas = entre(x.casas, 0, MAXIMO, f.casas);
  f.semilla = entre(x.semilla, 0, 999_999, f.semilla);
  f.grandes = entre(x.grandes, 0, 3, f.grandes);
  f.chicas = entre(x.chicas, 0, 3, f.chicas);
  if (f.grandes + f.chicas === 0) f.grandes = 1;
  for (const k of ["angostas", "horarios"]) if (typeof x[k] === "boolean") f[k] = x[k];
  f.propias = (Array.isArray(x.propias) ? x.propias : []).filter((p) => p && p.lat >= z.sur && p.lat <= z.norte && p.lng >= z.oeste && p.lng <= z.este && entre(p.litros, 500, 5000, 0))
    .slice(0, MAXIMO - f.casas).map(({ lat, lng, litros: l }) => ({ lat, lng, litros: l }));
  return f;
}
function delEnlace() {
  const q = new URLSearchParams(lugar.busca);
  if (!q.has("s")) return null;
  const x = Object.fromEntries(Object.entries(CORTAS).map(([k, v]) => [v, v === "angostas" || v === "horarios" ? q.get(k) === "1" : Number(q.get(k) ?? NaN)]));
  x.propias = (q.get("p") ?? "").split("_").filter(Boolean).map((t) => { const [lat, lng, l] = t.split(",").map(Number); return { lat, lng, litros: l }; });
  return x;
}
const aEnlace = (f) => liga(`/laboratorio?${new URLSearchParams([...Object.entries(CORTAS).map(([k, v]) => [k, String(Number(f[v]))]), ...(f.propias.length ? [["p", f.propias.map((p) => `${p.lat},${p.lng},${p.litros}`).join("_")]] : [])])}`);

export function laboratorio() {
  const f = limpiar(delEnlace() ?? guardado.leer("laboratorio", {}));
  const hueco = h("div", { class: "mapa" }), salida = h("div", { class: "resultado", "aria-live": "polite" }), detalle = h("div", { class: "rutas-lab" });
  let mapa, datos, juntas = true, turno = 0, viva = true, poniendo = false, deCuantos = 1500;

  async function calcular() {
    const este = ++turno;
    guardado.poner("laboratorio", f);
    if (lugar.busca) lugar.cambiar(lugar.ruta);
    pintarMias();
    if (f.casas + f.propias.length === 0) {
      datos = null;
      mapa.pintar([]);
      cambiar(salida, h("p", { class: "cifra-grande" }, h("strong", {}, "Sin casas"), h("span", {}, "Toca el mapa para poner la primera.")));
      detalle.replaceChildren();
      return;
    }
    salida.setAttribute("aria-busy", "true");
    await esperar(180);   // mientras se mueve el control no se pide cada valor
    if (este !== turno) return;
    try {
      const r = await pedir("POST", "/api/laboratorio", f);
      if (este !== turno || !viva) return;
      datos = r;
      pintar();
    } catch (e) { if (este === turno) avisar(e.message, "mal"); } finally { if (este === turno) salida.removeAttribute("aria-busy"); }
  }

  function pintar() {
    const por = new Map(datos.casas.map((c) => [c.n, c])), salen = datos.rutas.filter((r) => r.sale);
    const ayuda = (c) => `Casa ${c.n}${c.n > f.casas ? ", la pusiste tú" : ""}, ${litros(c.litros)}${c.angosta ? ", calle angosta" : ""}${c.hasta - c.desde < 600 ? `, de ${hora(c.desde)} a ${hora(c.hasta)}` : ""}`;
    const servidas = new Set(salen.flatMap((r) => r.orden));
    const viajes = juntas
      ? salen.map((r) => ({ clave: r.pipa, letra: r.pipa.at(-1), salida: datos.salida, camion: -1, paradas: r.orden.map((n) => ({ lat: por.get(n).lat, lng: por.get(n).lng, texto: `${r.pipa}. ${ayuda(por.get(n))}` })) }))
      : [...servidas].map((n) => ({ clave: `sola${n}`, letra: "", salida: datos.salida, camion: -1, paradas: [{ lat: por.get(n).lat, lng: por.get(n).lng, texto: ayuda(por.get(n)) }] }));
    mapa.pintar(viajes, datos.fuera.map((n) => ({ lat: por.get(n).lat, lng: por.get(n).lng, texto: n, ayuda: `${ayuda(por.get(n))}. Sin pipa` })), { encuadrar: !poniendo, camiones: false });

    const menos = datos.km_separados ? Math.round((1 - datos.km_juntos / datos.km_separados) * 100) : 0, cuantas = servidas.size;
    cambiar(salida, cuantas ? [
      h("p", { class: "cifra-grande" }, h("strong", {}, `${menos}% menos camino`), h("span", {}, `${plural(cuantas, "casa", "casas")} en ${plural(salen.length, "viaje", "viajes")}. Se entregan ${numero(datos.litros_entregados)} de ${litros(datos.litros_pedidos)} pedidos.`)),
      barrasDeKm([["Una pipa por casa", datos.km_separados, "completa"], ["Compartiendo, en el orden en que pidieron", datos.km_como_piden, "media"], ["Compartiendo, con la ruta calculada", datos.km_juntos, "paga"]]),
      h("div", { class: "opciones", role: "group", "aria-label": "Qué rutas ver en el mapa" }, [[true, "Compartiendo pipa"], [false, "Una pipa por casa"]].map(([v, t]) =>
        h("button", { type: "button", class: "opcion", "aria-pressed": String(juntas === v), "data-clave": t, onclick: () => { juntas = v; pintar(); } }, t))),
    ] : h("p", { class: "cifra-grande" }, h("strong", {}, "Ninguna pipa sale"), h("span", {}, "Ninguna junta el 80% de su carga. Agrega casas o cambia las pipas.")));

    const [uno, dos] = datos.propuestas, empate = Boolean(dos) && uno.litros === dos.litros && uno.km === dos.km;
    let i = -1;
    cambiar(detalle, datos.rutas.map((r) => {
      const dibujo = new Pipa({ chica: true }), muestra = h("i", { class: "muestra", "aria-hidden": "true" });
      dibujo.pintar(r.orden.map((n) => ({ id: n, casa: n, litros: por.get(n).litros, estado: "asignado" })), r.capacidad, false);
      if (r.sale) muestra.style.background = colorDe(++i);
      return h("section", {}, h("h2", {}, r.sale && muestra, r.pipa), dibujo.el,
        h("p", {}, r.sale ? `${numero(r.litros)} de ${litros(r.capacidad)}, ${km(r.km)}, ${porLitro(r.precio_litro)} por litro. Visita las casas ${r.orden.join(", ")}.` : `Lleva ${numero(r.litros)} de ${litros(r.capacidad)}. No sale hasta juntar ${numero(r.capacidad * 0.8)}.`));
    }), datos.fuera.length > 0 && h("p", { class: "nota" }, `Sin pipa por ahora: ${plural(datos.fuera.length, "casa", "casas")}. Con más pipas, o sin calles angostas ni horarios, caben más.`),
    h("section", { class: "como-calculo" }, h("h2", {}, "Cómo se calculó"), h("p", {}, datos.propuestas.length > 1 ? "Dos métodos arman el reparto por separado. Gana el que entrega más litros y, si empatan, el que recorre menos." : "El método propio mete cada casa donde menos alarga la ruta y luego intercambia casas hasta que ya no mejora. En el servidor compite además contra OR-Tools, de Google."),
      h("div", { class: "tabla", role: "region", "aria-label": "Lo que consiguió cada método", tabindex: "0" }, h("table", {}, h("thead", {}, h("tr", {}, ["Método", "Litros", "Recorrido", "Tardó"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", {}, datos.propuestas.map((p) => h("tr", {}, h("th", { scope: "row" }, p.metodo === "OR-Tools" ? "OR-Tools, de Google" : "Método propio", datos.propuestas.length > 1 && (empate || p.metodo === datos.metodo) && h("span", { class: "estado pagado" }, icono("listo"), empate ? "Empate" : "Ganó")), h("td", {}, numero(p.litros)), h("td", {}, km(p.km)), h("td", {}, `${p.ms < 1 ? "menos de 1" : numero(p.ms)} ms`)))))),
      h("p", { class: "nota" }, "El recorrido incluye también las pipas que no juntan la carga mínima y no salen.")));
  }

  // ---------- controles ----------

  const rango = h("input", { id: "lab-casas", type: "range", min: "0", max: String(MAXIMO), step: "1" }), cuantas = h("output", { for: "lab-casas" });
  rango.value = f.casas;
  const ponerCasas = () => { nivelar(rango); cuantas.textContent = plural(f.casas, "casa", "casas"); };
  rango.addEventListener("input", () => {
    f.casas = Number(rango.value);
    f.propias = f.propias.slice(0, MAXIMO - f.casas);   // en total caben 20
    ponerCasas();
    calcular();
  });
  ponerCasas();
  const contador = (clave, texto) => {
    const n = h("output", {}, String(f[clave]));
    const paso = (d) => h("button", { type: "button", class: "paso", "aria-label": `${d > 0 ? "Una más" : "Una menos"}: ${texto}`, onclick: () => {
      const nuevo = Math.min(Math.max(f[clave] + d, 0), 3), otra = clave === "grandes" ? "chicas" : "grandes";
      if (nuevo + f[otra] === 0) { avisar("Deja al menos una pipa."); return; }
      f[clave] = nuevo; n.textContent = String(nuevo); calcular();
    } }, d > 0 ? "+" : "−");
    return h("div", { class: "contador" }, h("span", {}, texto), h("div", {}, paso(-1), n, paso(1)));
  };
  const interruptor = (clave, texto) => h("label", { class: "marca-opcion" }, h("input", { type: "checkbox", checked: f[clave], onchange: (e) => { f[clave] = e.target.checked; calcular(); } }), h("span", {}, texto));

  const mias = h("div", { class: "mias" });
  function pintarMias() {
    hueco.classList.toggle("poniendo", poniendo);
    cambiar(mias, h("button", { type: "button", class: "boton", "data-clave": "poner", "aria-pressed": String(poniendo), onclick: () => { poniendo = !poniendo; pintarMias(); if (poniendo) hueco.scrollIntoView({ block: "center", behavior: "instant" }); } },
        icono(poniendo ? "listo" : "casa"), poniendo ? "Terminar de poner" : "Poner casas en el mapa"),
      poniendo && h("div", { class: "campo" }, h("label", { for: "lab-litros" }, "Cada casa que toques pide"), h("select", { id: "lab-litros", "data-clave": "litros", onchange: (e) => { deCuantos = Number(e.target.value); } }, [500, 1000, 1500, 2000, 3000, 5000].map((n) => h("option", { value: String(n), selected: n === deCuantos }, litros(n))))),
      poniendo && h("p", { class: "nota" }, "Toca el mapa donde quieras una casa. También puedes ponerla en el centro con el botón."),
      poniendo && boton("Poner una en el centro", () => { const c = mapa.centro(); if (c) poner(...c); }, "chico"),
      f.propias.length > 0 && h("div", { class: "botones juntos" }, boton("Quitar la última", () => { f.propias.pop(); return calcular(); }, "chico", icono("deshacer")), boton(`Quitar mis ${plural(f.propias.length, "casa", "casas")}`, () => { f.propias = []; return calcular(); }, "chico")));
  }
  function poner(lat, lng) {
    const z = app.info.zona, entre = (x, a, b) => Number(Math.min(Math.max(x, a), b).toFixed(5));
    if (f.casas + f.propias.length >= MAXIMO) { avisar(`Caben hasta ${MAXIMO} casas. Baja las inventadas para poner más tuyas.`); return; }
    f.propias.push({ lat: entre(lat, z.sur, z.norte), lng: entre(lng, z.oeste, z.este), litros: deCuantos });
    calcular();
  }

  return {
    el: h("div", { class: "ancho pagina-lab" },
      h("div", { class: "cabeza" }, h("h1", {}, "Laboratorio de rutas"), h("p", { class: "entrada" }, "El mismo optimizador de la demo, con colonias inventadas o con las casas que tú pongas. Mueve lo que quieras y mira cómo cambia el reparto.")),
      h("section", { class: "controles", "aria-label": "Qué probar" },
        h("div", { class: "campo" }, h("label", { for: "lab-casas" }, "Casas inventadas"), h("div", { class: "con-rango" }, rango, cuantas)),
        contador("grandes", "Pipas de 10,000 litros"), contador("chicas", "Pipas de 5,000 litros"),
        h("div", { class: "marcas" }, interruptor("angostas", "Con calles angostas"), interruptor("horarios", "Con horarios distintos")),
        boton("Inventar otra colonia", () => {
          f.semilla = Math.floor(Math.random() * 1_000_000);
          if (f.casas < 2) { f.casas = Math.min(12, MAXIMO - f.propias.length); rango.value = f.casas; ponerCasas(); }
          return calcular();
        }, "principal", icono("casa")), mias,
        boton("Compartir esta colonia", () => compartir({ titulo: "Laboratorio de rutas de PipaJunta", texto: "Mira cómo quedó el reparto de esta colonia:", url: aEnlace(f) }), "discreto", icono("compartir"))),
      h("div", { class: "mapa-lab" }, hueco, salida), detalle),
    montar() {
      mapa = new MapaLab(hueco, { zona: app.info.zona, salida: app.info.salida, alTocar: (a, b) => { if (poniendo) poner(a, b); } });
      calcular();
    },
    quitar() { viva = false; mapa?.quitar(); },
  };
}
