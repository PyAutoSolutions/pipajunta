// Cartel para pegar en la calle o mandar por mensaje: cuántos litros faltan y un código para apuntarse.
import { IMPRIMIR, imprimir, liga, LOCAL } from "../aparato.js";
import { compartirImagen, h, hora, icono, litros, numero, pesos, plural } from "../util.js";
import { app, boton, cambiar, conDemo, enlace, parametro } from "../nucleo.js";
import { aEnlace } from "../cuentas.js";
import { pintarQR } from "../qr.js";
import { cuentaGuardada } from "./repartir.js";

const W = 1700, H = 2200, M = 110;   // hoja carta
const C = { tinta: "#10262E", agua: "#0077A8", pipa: "#FFC21A", fondo: "#F3F7F8", calle: "#A6B8C0", cielo: "#D6E7ED", suave: "#47606A" };

// Escribe en renglones sin pasarse del ancho. Devuelve dónde quedó.
function escribir(x, texto, x0, y, ancho, alto) {
  let renglon = "";
  for (const p of texto.split(" ")) {
    if (renglon && x.measureText(`${renglon} ${p}`).width > ancho) { x.fillText(renglon, x0, y); y += alto; renglon = p; }
    else renglon = renglon ? `${renglon} ${p}` : p;
  }
  x.fillText(renglon, x0, y);
  return y + alto;
}

const FOTO = new URL("../fotos/pipa.webp", import.meta.url).href;
// La foto de la pipa con el agua que ya se juntó dentro del tanque.
async function dibujarPipa(x, y, alto, parte) {
  const i = new Image(); i.src = FOTO; await i.decode();
  const ancho = alto * (i.width / i.height), x0 = (W - ancho) / 2, t = { a: x0 + ancho * 0.0816, b: y + alto * 0.183, w: ancho * 0.596, hh: alto * 0.463 };
  x.drawImage(i, x0, y, ancho, alto);
  x.save(); x.beginPath(); x.roundRect(t.a, t.b, t.w, t.hh, t.hh * 0.3); x.clip();
  x.fillStyle = "rgb(12 28 35 / .82)"; x.fillRect(t.a, t.b, t.w, t.hh);
  const agua = t.w * parte, g = x.createLinearGradient(0, t.b, 0, t.b + t.hh); g.addColorStop(0, "#3CB4E0"); g.addColorStop(0.3, "#0077A8"); g.addColorStop(1, "#00486A");
  if (agua > 4) { x.fillStyle = g; x.beginPath(); x.moveTo(t.a, t.b + t.hh); x.lineTo(t.a, t.b + t.hh * 0.12); for (let k = 0; k < agua; k += 60) x.quadraticCurveTo(t.a + k + 30, t.b + t.hh * 0.12 + (k % 120 ? 14 : -14), t.a + Math.min(k + 60, agua), t.b + t.hh * 0.12); x.lineTo(t.a + agua, t.b + t.hh); x.fill(); }
  const l = x.createLinearGradient(0, t.b, 0, t.b + t.hh); l.addColorStop(0, "rgb(255 255 255 / .5)"); l.addColorStop(0.22, "rgb(255 255 255 / .04)"); l.addColorStop(1, "rgb(0 0 0 / .3)"); x.fillStyle = l; x.fillRect(t.a, t.b, t.w, t.hh); x.restore();
  return { agua: t.a + agua / 2, libre: t.a + agua + (t.w - agua) / 2, anchoAgua: agua, anchoLibre: t.w - agua, medio: t.b + t.hh / 2 };
}

/* o: {faltan, van, capacidad, remate, precio, url, ficticio} */
async function dibujar(o) {
  await Promise.all(["700 200px 'Barlow Condensed'", "600 60px 'Barlow Condensed'", "600 50px Barlow", "400 50px Barlow"].map((f) => document.fonts.load(f)));
  const lienzo = h("canvas"), x = lienzo.getContext("2d");
  lienzo.width = W;
  lienzo.height = H;
  const ajustada = (texto, peso, mayor, ancho) => {   // la letra más grande con la que cabe en un renglón
    x.font = `${peso} ${mayor}px 'Barlow Condensed'`;
    const tam = Math.min(mayor, Math.floor((mayor * ancho) / x.measureText(texto).width));
    x.font = `${peso} ${tam}px 'Barlow Condensed'`;
  };
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
  x.fillStyle = C.pipa; x.fillRect(0, 0, W, 560);
  x.fillStyle = C.tinta; ajustada("¿Te falta agua?", 700, 330, W - 2 * M); x.fillText("¿Te falta agua?", M, 310);
  ajustada("Estamos juntando una pipa entre vecinos", 600, 120, W - 2 * M); x.fillText("Estamos juntando una pipa entre vecinos", M, 468);
  x.fillStyle = C.calle; x.fillRect(0, 560, W, 530);
  x.fillStyle = "#8CA1AA"; x.fillRect(0, 560, W, 16);
  x.fillStyle = "#fff"; for (let i = -40; i < W; i += 220) x.fillRect(i, 1050, 120, 14);
  const d = await dibujarPipa(x, 572, 512, o.van / o.capacidad);
  x.textAlign = "center"; x.fillStyle = "#fff";
  const rotulo = (arriba, n, centro, ancho) => {
    if (ancho < 190) return;
    x.font = "600 58px 'Barlow Condensed'"; x.fillText(arriba, centro, d.medio - 42, ancho - 30);
    x.font = "700 130px 'Barlow Condensed'"; x.fillText(numero(n), centro, d.medio + 66, ancho - 30);
  };
  rotulo("Ya van", o.van, d.agua, d.anchoAgua);
  rotulo("Libres", o.capacidad - o.van, d.libre, d.anchoLibre);
  x.textAlign = "left"; x.fillStyle = C.tinta;
  const columna = W - 2 * M - 660;
  x.font = "600 92px 'Barlow Condensed'"; x.fillText("Faltan", M, 1230);
  ajustada(litros(o.faltan), 700, 230, columna); x.fillText(litros(o.faltan), M, 1400);
  x.font = "600 72px 'Barlow Condensed'"; let y = escribir(x, o.remate, M, 1505, columna, 82);
  x.fillStyle = C.agua; x.font = "700 92px 'Barlow Condensed'"; y = escribir(x, o.precio, M, y + 50, columna, 98);
  const lado = 590, qx = W - M - lado;
  pintarQR(x, o.url, qx, 1150, lado);
  x.strokeStyle = C.tinta; x.lineWidth = 8; x.strokeRect(qx - 4, 1146, lado + 8, lado + 8);
  x.fillStyle = C.tinta; x.textAlign = "center"; x.font = "700 84px 'Barlow Condensed'"; x.fillText("Escanea y apúntate", qx + lado / 2, 1842, lado);
  x.textAlign = "left"; x.font = "600 52px Barlow"; x.fillText("Pregunta en:", M, 2040);
  x.fillRect(M + 330, 2046, W - 2 * M - 330, 5);
  x.fillStyle = C.suave; x.font = "400 40px Barlow"; x.fillText(o.ficticio ? "Cartel de ejemplo de PipaJunta. Los datos son ficticios y aquí no se vende agua." : "Hecho con PipaJunta, para juntar vecinos. PipaJunta no vende ni entrega agua.", M, 2130, W - 2 * M);
  lienzo.setAttribute("role", "img");
  lienzo.setAttribute("aria-label", `Cartel. ¿Te falta agua? Estamos juntando una pipa entre vecinos. Faltan ${litros(o.faltan)}. ${o.remate} ${o.precio} Trae un código para apuntarse.`);
  return lienzo;
}

// Las pipas de la demo a las que todavía les cabe agua.
function deLaDemo(e) {
  const url = liga(e.enlace ?? "/"), mil = (p) => `1,000 litros por máximo ${pesos(p.precio_litro_max * 100_000)}.`;
  return [...e.pipas_libres.filter((p) => p.activa).map((p) => ({ nombre: p.nombre, van: p.juntos, capacidad: p.capacidad, faltan: Math.max(p.juntos < p.minimo ? p.minimo - p.juntos : p.capacidad - p.juntos, 0),
    remate: p.juntos < p.minimo ? `para que salga la ${p.nombre}, a las ${hora(p.inicio)}.` : `para llenar la ${p.nombre}.`, precio: mil(p) })),
  ...e.viajes.filter((v) => v.activa && !v.terminado && v.libres).map((v) => ({ nombre: v.pipa, van: v.litros, capacidad: v.capacidad, faltan: v.libres, remate: `para llenar la ${v.pipa}. Sale a las ${hora(v.inicio)}.`, precio: mil(v) }))]
    .filter((o) => o.faltan > 0).map((o) => ({ ...o, url, ficticio: true }));
}
// La cuenta que la persona hizo en «Cuentas claras». Al enlace del cartel no se le ponen los nombres de los vecinos.
function deLaCuenta(c) {
  const van = c.casas.reduce((t, x) => t + x.litros, 0), faltan = c.capacidad - van;
  if (!c.precio || faltan <= 0) return [];
  return [{ nombre: "Mi pipa", van, capacidad: c.capacidad, faltan, remate: `para llenar una pipa de ${numero(c.capacidad)}.`, precio: `1,000 litros por ${pesos((c.precio * 100_000) / c.capacidad)} si se llena.`,
    url: liga(`/repartir${aEnlace({ ...c, casas: [{ litros: van, nombre: "Ya apuntados" }, { litros: 0, nombre: "Tú" }] })}`), ficticio: c.ejemplo }];
}

export function cartel() {
  const cuerpo = h("div", { class: "con-cartel" }), mias = deLaCuenta(cuentaGuardada() ?? { casas: [], precio: 0, capacidad: 0 }), deVerdad = mias.length > 0 && !mias[0].ficticio;
  let elegida = parametro("de") === "cuentas" && mias.length ? mias[0].nombre : null, deDemo = [], viva = true, firma;

  async function pintar() {
    // Se puede anunciar una pipa de la demo o la de «Cuentas claras».
    const opciones = [...deDemo, ...(deVerdad || elegida === "Mi pipa" ? mias : [])], o = opciones.find((x) => x.nombre === elegida) ?? opciones[0], nueva = JSON.stringify([opciones, o]);
    if (nueva === firma) return;
    firma = nueva;
    if (!o) {
      cambiar(cuerpo, h("p", { class: "entrada" }, "Ahorita todas las pipas de la demo van llenas. Cancela una casa, ofrece otra pipa o haz la cuenta de una pipa de verdad."),
        h("div", { class: "botones" }, enlace("Hacer la cuenta", "/repartir", "principal"), enlace("Ver los viajes", "/viaje"), enlace("Ofrecer otra pipa", "/pipero")));
      return;
    }
    const lienzo = await dibujar(o), mia = o.nombre === "Mi pipa";
    if (!viva || nueva !== firma) return;
    const imagen = () => new Promise((r) => lienzo.toBlob(r, "image/png"));
    cambiar(cuerpo, h("div", { class: "hoja-cartel" }, lienzo), h("div", { class: "pila" },
      opciones.length > 1 && h("div", { class: "campo" }, h("p", { class: "como-label" }, "¿Qué pipa anuncias?"), h("div", { class: "opciones" }, opciones.map((x) =>
        h("button", { type: "button", class: "opcion", "data-clave": x.nombre, "aria-pressed": String(x === o), onclick: () => { elegida = x.nombre; pintar(); } }, x.nombre)))),
      boton("Mandar la imagen", async () => compartirImagen("cartel-pipa.png", await imagen(), `Estamos juntando una pipa. Faltan ${litros(o.faltan)}. ${o.url}`), "principal", icono("compartir")),
      !LOCAL && boton(IMPRIMIR, () => imprimir(), "", icono("imprimir")),
      h("p", { class: "nota" }, "En la línea de abajo escribe a mano tu teléfono o en qué casa preguntar. Aquí no te lo pedimos."),
      h("p", { class: "nota" }, mia ? "El código abre la calculadora con los litros que ya van, sin los nombres de tus vecinos." : `${LOCAL ? "El código abre PipaJunta." : "El código abre esta misma demo para que otra persona pida sus litros."} ${plural(app.estado?.espera.length ?? 0, "casa está", "casas están")} en lista de espera.`),
      mia ? enlace("Volver a la cuenta", "/repartir", "discreto") : !deVerdad && h("p", {}, "¿Es para una pipa de verdad? ", h("a", { href: "/repartir" }, "Haz primero la cuenta"), " y saca de ahí tu cartel.")));
  }
  return {
    el: h("div", { class: "ancho pagina-cartel" }, h("div", {}, h("h1", {}, "Cartel para la calle"), h("p", { class: "entrada" }, "Pégalo en la tienda o mándalo al grupo de la colonia. Entre más vecinos se apunten, menos paga cada quien.")), cuerpo),
    async montar() {
      if (elegida) { pintar(); return; }   // con la cuenta propia no hace falta abrir la demo
      try { await conDemo(); } catch (e) { if (deVerdad) pintar(); else cambiar(cuerpo, h("p", {}, e.message)); }
    },
    pintar(e) { if (LOCAL || e.enlace) { deDemo = deLaDemo(e); pintar(); } },
    quitar() { viva = false; },
  };
}
