// Cuentas claras: divide una pipa de verdad entre vecinos. Todo se queda en el navegador; la cuenta viaja dentro del enlace.
import { IMPRIMIR, imprimir, liga, lugar } from "../aparato.js";
import { compartir, copiar, dialogo, guardado, h, icono, litros, numero, pesos, porLitro, porWhatsApp } from "../util.js";
import { boton, enlace } from "../nucleo.js";
import { aEnlace, deEnlace, repartir, revisarCuenta, TOPE } from "../cuentas.js";
import { Pipa } from "../pipa.js";

const EJEMPLO = { capacidad: 10_000, precio: 1800, casas: [["Casa 1", 2000], ["Casa 2", 2000], ["Casa 3", 1500], ["Casa 4", 2500]].map(([nombre, l]) => ({ nombre, litros: l })) };

// La última cuenta de este aparato. «ejemplo» dice si todavía es la ficticia con la que empieza la página.
export function cuentaGuardada() {
  const g = guardado.leer("cuentas"), c = revisarCuenta(g);
  return c?.casas.length ? { ...c, ejemplo: g.ejemplo === true } : null;
}

export function cuentasClaras() {
  const mandada = deEnlace(lugar.ancla), guardada = cuentaGuardada();
  let c = mandada ?? guardada ?? structuredClone(EJEMPLO), siguiente = 0;
  c.ejemplo = !mandada && (guardada?.ejemplo ?? true);
  const pipa = new Pipa(), filas = h("ol", { class: "reparto" }), resumen = h("div", { class: "reparto-resumen", "aria-live": "polite" }), nota = h("p", { class: "nota" });
  const whats = h("a", { class: "boton principal", target: "_blank", rel: "noopener" }, icono("mensaje"), "Mandar por WhatsApp");
  const nombreDe = (x, i) => x.nombre.trim() || `Casa ${i + 1}`, url = () => liga(`/repartir${aEnlace(c)}`);
  let partes = [];

  const numerico = (id, clave, maximo, paso) => {
    const i = h("input", { id, type: "number", inputmode: "numeric", min: "0", max: String(maximo), step: String(paso) });
    i.value = c[clave];
    i.addEventListener("input", () => { c[clave] = Math.min(Math.max(Math.round(Number(i.value)) || 0, 0), maximo); cambio(); });
    return i;
  };
  const precio = numerico("cuenta-precio", "precio", TOPE.precio, 50), capacidad = numerico("cuenta-capacidad", "capacidad", TOPE.capacidad, 500);

  function cambio() {
    c.ejemplo = false;
    if (lugar.ancla) lugar.cambiar(lugar.ruta);
    guardado.poner("cuentas", c);
    pintar();
  }
  function fila(x) {
    x.clave = `fila${siguiente++}`;
    const nombre = h("input", { type: "text", maxlength: String(TOPE.nombre), autocomplete: "off" }), cuantos = h("input", { type: "number", inputmode: "numeric", min: "0", max: String(TOPE.capacidad), step: "100" });
    const numeroDe = h("i", { "aria-hidden": "true" }), paga = h("output");
    nombre.value = x.nombre;
    cuantos.value = x.litros || "";
    nombre.addEventListener("input", () => { x.nombre = nombre.value; cambio(); });
    cuantos.addEventListener("input", () => { x.litros = Math.min(Math.max(Math.round(Number(cuantos.value)) || 0, 0), TOPE.capacidad); cambio(); });
    const quitar = h("button", { type: "button", class: "cerrar", onclick: () => {
      const i = c.casas.indexOf(x);
      c.casas.splice(i, 1);
      x.el.remove();
      cambio();
      (c.casas[i]?.cuantos ?? c.casas.at(-1)?.cuantos ?? agregar).focus();
    } }, icono("equis"));
    Object.defineProperties(x, Object.fromEntries(Object.entries({ el: h("li", {}, numeroDe, nombre, h("label", {}, cuantos, h("span", {}, "litros")), paga, quitar), nombreEl: nombre, cuantos, numeroDe, paga, quitar }).map(([k, value]) => [k, { value }])));
    filas.append(x.el);
    return x;
  }
  const agregar = boton("Agregar casa", () => {
    if (c.casas.length >= TOPE.casas) throw new Error(`Caben hasta ${TOPE.casas} casas.`);
    const x = fila({ nombre: "", litros: 0 });
    c.casas.push(x);
    cambio();
    x.cuantos.focus();
  }, "", icono("mas"));

  const total = () => c.casas.reduce((t, x) => t + x.litros, 0);
  const enTexto = () => [`Pipa de ${litros(c.capacidad)}: ${pesos(c.precio * 100)}`, ...c.casas.flatMap((x, i) => (x.litros ? [`${nombreDe(x, i)}: ${litros(x.litros)}, ${pesos(partes[i])}`] : [])),
    total() < c.capacidad ? `Faltan ${litros(c.capacidad - total())} para llenarla.` : "Va llena.", "Cuenta hecha con PipaJunta:"].join("\n");

  function pintar() {
    const van = total(), sobran = van - c.capacidad, bien = van > 0 && sobran <= 0 && c.precio > 0 && c.capacidad > 0;
    partes = bien ? repartir(c.precio * 100, c.casas.map((x) => x.litros)) : [];
    c.casas.forEach((x, i) => {
      x.numeroDe.textContent = i + 1;
      x.nombreEl.placeholder = `Casa ${i + 1}`;
      x.nombreEl.setAttribute("aria-label", `Nombre de la casa ${i + 1}`);
      x.cuantos.setAttribute("aria-label", `Litros de ${nombreDe(x, i)}`);
      x.quitar.setAttribute("aria-label", `Quitar ${nombreDe(x, i)}`);
      x.paga.textContent = bien && x.litros ? pesos(partes[i]) : "";
    });
    pipa.pintar(c.casas.flatMap((x, i) => (x.litros ? [{ id: x.clave, casa: i + 1, litros: x.litros, estado: "asignado" }] : [])), Math.max(c.capacidad, van, 1));
    const llena = c.capacidad ? c.precio / c.capacidad : 0;
    resumen.replaceChildren(...(sobran > 0 ? [h("p", { class: "alto" }, icono("alerta"), `Se pasan por ${litros(sobran)}. Quita litros o consigue una pipa más grande.`)]
      : bien ? [h("p", { class: "reparto-total" }, sobran === 0 ? "Va llena" : `Faltan ${litros(-sobran)}`),
          h("p", {}, `Van ${numero(van)} de ${litros(c.capacidad)}. Cada litro sale en ${porLitro(c.precio / van)}${sobran < 0 ? ` y bajaría a ${porLitro(llena)} con la pipa llena` : ""}. La suma da ${pesos(partes.reduce((t, p) => t + p, 0))} exactos.`)]
        : [h("p", { class: "reparto-total" }, "Falta un dato"), h("p", {}, "Pon el precio de la pipa, su capacidad y los litros de cada casa.")]));
    nota.textContent = !c.ejemplo ? "La cuenta se queda en este aparato. Si mandas el enlace, va escrita en el mismo enlace y no pasa por nuestro servidor. Aquí no se cobra nada."
      : "Este es un ejemplo ficticio. Cámbialo por tu pipa: no se guarda en ningún servidor y aquí no se cobra nada.";
    acciones.hidden = !bien;
    if (bien) whats.href = porWhatsApp(`${enTexto()} ${url()}`);
  }

  const acciones = h("div", { class: "botones" }, whats, boton("Copiar la cuenta", () => copiar(`${enTexto()} ${url()}`)),
    boton("Compartir enlace", () => compartir({ titulo: "Cuenta de la pipa", texto: enTexto(), url: url() }), "", icono("compartir")),
    enlace("Hacer un cartel", "/cartel?de=cuentas", "", icono("cartel")), boton(IMPRIMIR, () => imprimir("Cuentas claras"), "", icono("imprimir")));
  acciones.addEventListener("click", () => guardado.poner("cuentas", c));   // el cartel usa esta misma cuenta
  const vaciar = boton("Empezar de cero", () => {
    const d = dialogo("¿Borrar esta cuenta?", h("p", {}, "Se quitan todas las casas, el precio y los litros."), h("div", { class: "botones" }, boton("Sí, borrar", () => {
      c = { capacidad: 10_000, precio: 0, casas: [], ejemplo: false };
      filas.replaceChildren();
      for (let i = 0; i < 3; i++) c.casas.push(fila({ nombre: "", litros: 0 }));
      precio.value = "";
      capacidad.value = c.capacidad;
      cambio();
      d.close();
      precio.focus();
    }, "peligro"), boton("No, seguir", () => d.close())));
  }, "discreto");

  c.casas = c.casas.map(fila);
  pintar();
  return {
    el: h("div", { class: "ancho pagina-cuentas" },
      h("div", {}, h("h1", {}, "Cuentas claras"), h("p", { class: "entrada" }, "¿Ya se van a juntar para pedir una pipa? Pon cuánto cuesta y cuántos litros quiere cada quien. La cuenta sale exacta y se la mandas a todos."), nota),
      pipa.el,
      h("div", { class: "dos-col" },
        h("section", {}, h("div", { class: "datos-pipa" }, h("div", { class: "campo" }, h("label", { for: precio.id }, "¿Cuánto cuesta la pipa?"), h("div", { class: "con-signo" }, h("span", { "aria-hidden": "true" }, "$"), precio)),
          h("div", { class: "campo" }, h("label", { for: capacidad.id }, "¿De cuántos litros es?"), capacidad)),
          h("h2", {}, "¿Quién va?"), filas, agregar),
        h("section", { class: "pila" }, resumen, acciones, vaciar))),
  };
}
