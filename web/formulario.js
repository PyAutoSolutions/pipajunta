// El formulario de un pedido. Lo usan «Pedir agua» y «Cambiar pedido».
import { dialogo, h, litros, nivelar, numero, pesos, plural } from "./util.js";
import { app, boton } from "./nucleo.js";
import { Deposito } from "./deposito.js";
import { MapaCasa } from "./mapas.js";
import { diasQueAlcanza, Gente } from "./piezas.js";

const HORARIOS = [["manana", "De 8 a 12"], ["tarde", "De 12 a 18"], ["todo", "Todo el día"]];
const CON_PIPA_LLENA = 19;   // centavos por litro de la pipa de 5,000 litros de la demo

export const horarioDe = (p) => Object.entries(app.info.horarios).find(([, [a, b]]) => a === p.desde && b === p.hasta)?.[0] ?? "todo";
export const nombreHorario = (p) => HORARIOS.find(([v]) => v === horarioDe(p))[1];

// ---------- cuánto cabe ----------

function calculadora(alUsar) {
  const resultado = h("p", { class: "caben", "aria-live": "polite" }), nota = h("p", { class: "nota", hidden: true }, "El pedido mínimo es de 500 litros.");
  const usar = boton("Usar estos litros", () => { alUsar(deposito.caben); d.close(); }, "principal");
  const deposito = new Deposito((x) => {
    resultado.replaceChildren(h("strong", {}, litros(x.caben)), ` caben todavía, de ${numero(x.capacidad)} en total.`);
    usar.disabled = x.caben < 500;
    nota.hidden = x.caben >= 500;
  }).empezar();
  const d = dialogo("¿Cuánta agua te cabe?", deposito.el, resultado, nota, usar);
}

// ---------- formulario ----------

/* inicial: {litros, espacio, horario, angosta, indicaciones, punto}
   alEnviar(datos) hace el pedido. Si falla, el formulario sigue como estaba. */
export function formularioPedido({ inicial, texto, alEnviar, id = "pedido" }) {
  const f = structuredClone(inicial), $ = (n) => `${id}-${n}`;
  let mapa;
  const precio = h("strong"), detalle = h("small"), falla = h("p", { class: "falla", role: "alert", id: $("falla"), hidden: true });
  const alcanza = h("p", { class: "nota" }), gente = new Gente(() => revisar());

  const numerico = (nombre, maximo, alCambiar) => {
    const i = h("input", { id: $(nombre), type: "number", inputmode: "numeric", min: "500", max: maximo, step: "100", required: true });
    i.addEventListener("input", () => { alCambiar(i.value === "" ? NaN : Number(i.value)); revisar(); });
    return i;
  };
  const rango = h("input", { type: "range", min: "500", max: "5000", step: "100", "aria-label": "Litros que necesitas" });
  const cajaLitros = numerico("litros", "5000", (n) => { f.litros = n; rango.value = n || 500; });
  rango.addEventListener("input", () => { f.litros = Number(rango.value); cajaLitros.value = rango.value; revisar(); });
  const cajaEspacio = numerico("espacio", "50000", (n) => (f.espacio = n));
  cajaEspacio.setAttribute("aria-describedby", falla.id);
  cajaLitros.value = rango.value = f.litros;
  cajaEspacio.value = f.espacio;

  const cajas = new Map(), horas = new Map();
  const marca = (clave, t) => {
    cajas.set(clave, h("input", { type: "checkbox", checked: clave === "angosta" ? f.angosta : f.indicaciones.includes(clave),
      onchange: (e) => {
        if (clave === "angosta") f.angosta = e.target.checked;
        else f.indicaciones = e.target.checked ? [...f.indicaciones, clave] : f.indicaciones.filter((x) => x !== clave);
      } }));
    return h("label", { class: "marca-opcion" }, cajas.get(clave), h("span", {}, t));
  };
  const hora = (v, t) => {
    horas.set(v, h("input", { type: "radio", name: $("horario"), value: v, checked: v === f.horario, onchange: () => (f.horario = v) }));
    return h("label", {}, horas.get(v), h("span", {}, t));
  };
  // Llena solo lo que venga. Lo demás se queda como estaba.
  function poner(x) {
    if (x.espacio) f.espacio = x.espacio;
    if (x.litros) { f.litros = x.litros; if (f.espacio < x.litros && !x.espacio) f.espacio = x.litros; }
    if (x.horario) { f.horario = x.horario; horas.get(x.horario).checked = true; }
    if (x.angosta !== undefined) cajas.get("angosta").checked = f.angosta = x.angosta;
    for (const i of x.indicaciones ?? []) if (cajas.has(i) && !f.indicaciones.includes(i)) { f.indicaciones.push(i); cajas.get(i).checked = true; }
    cajaLitros.value = f.litros;
    rango.value = f.litros;
    cajaEspacio.value = f.espacio;
    if (x.personas) gente.poner(x.personas);
    revisar();
  }

  function revisar() {
    nivelar(rango);
    const l = f.litros;
    const mal = !Number.isInteger(l) || l < 500 || l > 5000 ? "Pide entre 500 y 5,000 litros."
      : !Number.isInteger(f.espacio) || f.espacio < l ? `En tu tinaco o cisterna tienen que caber los ${litros(l)} que pides.` : "";
    falla.textContent = mal;
    falla.hidden = !mal;
    precio.textContent = mal ? "Revisa los litros" : pesos(Math.ceil(l * app.info.precio_max_litro - 1e-6));
    precio.classList.toggle("sin-precio", Boolean(mal));
    detalle.textContent = mal ? "" : `Con la pipa llena baja a ${pesos(Math.round(l * CON_PIPA_LLENA))}. Nunca sube.`;
    const [menos, mas] = diasQueAlcanza(l, gente.n);
    alcanza.textContent = mal ? "" : menos === mas ? "Alcanza para menos de un día." : `Alcanza para ${menos || "menos de 1"} a ${plural(mas, "día", "días")}, con los 50 a 100 litros diarios por persona que la ONU considera suficientes.`;
    enviar.disabled = Boolean(mal);
  }

  const enviar = h("button", { class: "boton principal", type: "submit" }, texto);
  const hueco = h("div", { class: "mapa bajo" });
  const el = h("form", { class: "pedir", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (enviar.disabled) return;
    enviar.disabled = true;
    try { await alEnviar({ litros: f.litros, espacio_libre: f.espacio, horario: f.horario, lat: f.punto[0], lng: f.punto[1], angosta: f.angosta, indicaciones: f.indicaciones }); }
    finally { revisar(); }
  } },
    h("div", { class: "campos" },
      h("div", { class: "campo" }, h("label", { for: $("litros") }, "¿Cuántos litros necesitas?"),
        h("div", { class: "con-rango" }, cajaLitros, rango),
        gente.el, alcanza),
      h("div", { class: "campo" }, h("label", { for: $("espacio") }, "¿Cuántos litros te caben?"),
        h("div", { class: "con-boton" }, cajaEspacio, boton("Calcular", () => calculadora((n) => { f.espacio = n; cajaEspacio.value = n; if (f.litros > n) { f.litros = Math.min(n, 5000); cajaLitros.value = rango.value = f.litros; } revisar(); }))), falla),
      h("fieldset", {}, h("legend", {}, "¿A qué hora puedes recibirla?"),
        h("div", { class: "opciones" }, HORARIOS.map(([v, t]) => hora(v, t)))),
      h("fieldset", {}, h("legend", {}, "¿Qué debe saber el pipero?"),
        h("div", { class: "marcas" }, marca("angosta", "Mi calle es angosta"), Object.entries(app.info.indicaciones).map(([k, t]) => marca(k, t))))),
    h("div", { class: "campo" }, h("p", { class: "como-label" }, "¿Dónde la descargamos?"),
      h("p", { class: "nota" }, "Toca el mapa o arrastra la marca. Es una demo: no pongas tu domicilio real."), hueco),
    h("div", { class: "cierre" }, h("div", { class: "precio-vivo", "aria-live": "polite" }, h("span", {}, "Pagarías máximo"), precio, detalle), enviar));
  revisar();
  return {
    el, poner,
    montar() { mapa = new MapaCasa(hueco, app.info.zona, f.punto, (p) => (f.punto = p)); },
    quitar() { mapa?.quitar(); },
  };
}
