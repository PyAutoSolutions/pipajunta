// Gánale a la ruta: la persona ordena las casas y se compara con lo que calcula el servidor.
import { avisar, guardado, h, icono, km, numero, pedir, plural } from "../util.js";
import { app, boton, cambiar } from "../nucleo.js";
import { MapaReto } from "../mapas.js";
import { largo, masCorta } from "../rutas.js";

const factorial = (n) => (n < 2 ? 1 : n * factorial(n - 1));

// Puntos al azar, separados para que se puedan tocar bien.
function inventar(cuantas, z) {
  const puntos = [], alto = z.norte - z.sur, ancho = z.este - z.oeste;
  for (let intento = 0; puntos.length < cuantas; intento++) {
    const p = [z.sur + alto * (0.06 + 0.88 * Math.random()), z.oeste + ancho * (0.05 + 0.9 * Math.random())].map((x) => Number(x.toFixed(5)));
    const lejos = Math.max(0.16 - intento / 2000, 0);
    if ([app.info.salida, ...puntos].every((q) => Math.hypot((p[0] - q[0]) / alto, (p[1] - q[1]) / ancho) > lejos)) puntos.push(p);
  }
  return puntos;
}

export function reto() {
  const hueco = h("div", { class: "mapa" }), panel = h("div", { class: "pila", "aria-live": "polite" }), lista = h("div", { class: "selector", role: "group", "aria-label": "Casas por visitar" });
  const marca = { jugadas: 0, empates: 0, ...guardado.leer("reto", {}) };
  let mapa, cuantas = 6, puntos = [], orden = [], plan = null, comparando = false, turno = 0;
  const salida = app.info.salida, metrosDe = (ids) => largo(salida, ids.map((i) => puntos[i]));

  async function nueva() {
    const este = ++turno;
    puntos = inventar(cuantas, app.info.zona);
    orden = [];
    plan = null;
    comparando = false;
    mapa.colonia(puntos);
    pintar();
    const r = await pedir("POST", "/api/laboratorio", { casas: 0, semilla: 0, grandes: 1, chicas: 0, angostas: false, horarios: false, propias: puntos.map(([lat, lng]) => ({ lat, lng, litros: 1000 })) });
    if (este !== turno) return;
    plan = { orden: r.rutas[0].orden.map((n) => n - 1), ms: r.ms };
    if (orden.length === puntos.length) terminar();
  }
  function tocar(i) {
    if (orden.length === puntos.length) return;
    if (orden.at(-1) === i) orden.pop(); else if (!orden.includes(i)) orden.push(i); else { avisar("Esa casa ya va en tu ruta. Usa «Deshacer» para regresar."); return; }
    if (orden.length === puntos.length && plan) terminar(); else pintar();
  }
  function terminar() {
    marca.jugadas++;
    if (metrosDe(orden) <= metrosDe(plan.orden)) marca.empates++;
    guardado.poner("reto", marca);
    pintar();
  }

  function resultado() {
    const mia = metrosDe(orden), suya = metrosDe(plan.orden), mejor = masCorta(salida, puntos).metros, dif = mia - suya, rutas = factorial(puntos.length);
    return [
      h("p", { class: "cifra-grande" }, h("strong", {}, dif > 0 ? `${km(dif / 1000)} de más` : dif === 0 ? "¡Empate!" : "¡Le ganaste!"),
        h("span", {}, dif > 0 ? `Tu ruta mide ${km(mia / 1000)} y la de PipaJunta, ${km(suya / 1000)}.` : dif === 0 ? `Las dos miden ${km(mia / 1000)}.` : `Tu ruta mide ${km(mia / 1000)} y la de PipaJunta, ${km(suya / 1000)}.`)),
      h("p", {}, suya === mejor ? `Tu navegador comparó los ${numero(rutas)} órdenes posibles y ninguno mide menos que el de PipaJunta, que lo calculó en ${numero(Math.max(plan.ms, 1))} milésimas de segundo.` : `De los ${numero(rutas)} órdenes posibles, el más corto mide ${km(mejor / 1000)}.`),
      dif > 0 && h("button", { type: "button", class: "boton", "data-clave": "comparar", "aria-pressed": String(comparando), onclick: () => { comparando = !comparando; pintar(); } }, icono("ruta"), comparando ? "Quitar la de PipaJunta" : "Ver la de PipaJunta"),
      h("p", { class: "nota" }, `Llevas ${plural(marca.jugadas, "intento", "intentos")} y en ${numero(marca.empates)} encontraste la más corta.`)];
  }
  function pintar() {
    const completa = puntos.length && orden.length === puntos.length;
    mapa.pintar(orden, comparando && plan ? plan.orden : null);
    cambiar(lista, puntos.map((_, i) => h("button", { type: "button", "data-clave": `c${i}`, "aria-pressed": String(orden.includes(i)), "aria-label": `Casa ${i + 1}${orden.includes(i) ? `, parada ${orden.indexOf(i) + 1}` : ""}`, onclick: () => tocar(i) }, String(i + 1))));
    cambiar(panel,
      completa ? (plan ? resultado() : h("p", {}, "Calculando la ruta de PipaJunta…"))
        : [h("p", { class: "cifra-grande" }, h("strong", {}, orden.length ? km(metrosDe(orden) / 1000) : "Tú decides"), h("span", {}, orden.length ? `Llevas ${orden.length} de ${puntos.length} casas, contando el regreso.` : `Toca las ${puntos.length} casas en el orden en que las visitarías. La pipa sale y regresa a «Salida».`))],
      h("div", { class: "botones" }, orden.length > 0 && !completa && boton("Deshacer", () => { orden.pop(); pintar(); }, "", icono("deshacer")),
        orden.length > 0 && boton(completa ? "Intentar otra vez" : "Borrar mi ruta", () => { orden = []; comparando = false; pintar(); }), boton("Otra colonia", nueva, completa ? "principal" : "")));
  }
  const nivel = h("div", { class: "opciones", role: "radiogroup", "aria-label": "Cuántas casas" }, [5, 6, 7, 8, 9].map((n) => h("label", {}, h("input", { type: "radio", name: "cuantas", checked: n === cuantas, onchange: () => { cuantas = n; nueva().catch((e) => avisar(e.message, "mal")); } }), h("span", {}, `${n} casas`))));

  return {
    el: h("div", { class: "ancho pagina-reto" },
      h("div", {}, h("h1", {}, "Gánale a la ruta"), h("p", { class: "entrada" }, "Seis casas se pueden visitar en 720 órdenes distintos. ¿Encuentras el más corto antes que el optimizador?"), nivel),
      h("div", { class: "mapa-y-dia" }, hueco, lista), panel),
    montar() { mapa = new MapaReto(hueco, salida, tocar, app.info.zona); nueva().catch((e) => avisar(e.message, "mal")); },
    quitar() { turno++; mapa?.quitar(); },
  };
}
