// Mapa con Leaflet y OpenStreetMap. Si los mosaicos no cargan, la ruta se sigue viendo.
import { LOCAL } from "./aparato.js";
import { h, icono, numero, quieto } from "./util.js";
const L = window.L;

// Terna que se distingue con daltonismo. Además cada parada lleva la letra de su pipa.
const COLORES = ["#0077A8", "#8A6A00", "#C0307A"];
export const colorDe = (i) => COLORES[i % COLORES.length];

function base(el, opciones = {}) {
  const m = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, ...opciones });
  m.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  m.zoomControl.setPosition("bottomleft");
  if (!LOCAL) L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(m);
  return m;
}
// Leaflet falla si se le quita la página a media animación: primero se termina.
function quitarMapa(m) {
  if (m._animatingZoom) m._onZoomTransitionEnd();
  m.remove();
}
function punto(clase, texto, color = null, ancho = 34, alto = ancho) {
  const el = h("div", { class: `punto ${clase}` }, texto);
  if (color) el.style.background = color;
  return L.divIcon({ className: "", iconSize: [ancho, alto], html: el });
}

/* viajes: [{clave, letra, salida, paradas: [{lat, lng, texto, clase}], camion: índice de la última parada visitada o -1}]
   sueltas: [{lat, lng, texto, ayuda}] */
export class MapaRutas {
  constructor(el) {
    this.m = base(el);
    this.capa = L.layerGroup().addTo(this.m);
    this.camiones = new Map();
    this.firma = "";
  }

  pintar(viajes, sueltas = [], { encuadrar = true, animar = true, camiones = true } = {}) {
    const firma = JSON.stringify([viajes, sueltas]);
    if (firma === this.firma) return;
    const primera = !this.firma;
    this.firma = firma;
    this.capa.clearLayers();
    const todos = [], lineas = [];
    viajes.forEach((v, i) => {
      const color = colorDe(i), ruta = [v.salida, ...v.paradas.map((p) => [p.lat, p.lng]), v.salida];
      todos.push(...ruta);
      if (v.paradas.length) {
        L.polyline(ruta, { color: "#fff", weight: 9, opacity: 0.9, interactive: false }).addTo(this.capa);
        lineas.push(L.polyline(ruta, { color, weight: 4, interactive: false, dashArray: i >= COLORES.length ? "2 9" : null }).addTo(this.capa));
      }
      v.paradas.forEach((p, n) => L.marker([p.lat, p.lng], {
        icon: punto(p.clase ?? "", `${v.letra}${n + 1}`, p.clase ? null : color), title: p.texto, alt: p.texto, zIndexOffset: p.clase === "actual" ? 500 : 0,
      }).bindPopup(h("span", {}, p.texto)).addTo(this.capa));
      if (camiones) this._camion(v, primera || !animar, (i - (viajes.length - 1) / 2) * 40);
    });
    for (const [clave, c] of this.camiones) if (!viajes.some((v) => v.clave === clave)) { c.remove(); this.camiones.delete(clave); }
    for (const p of sueltas) {
      todos.push([p.lat, p.lng]);
      L.marker([p.lat, p.lng], { icon: punto("espera", String(p.texto)), title: p.ayuda, alt: p.ayuda }).bindPopup(h("span", {}, p.ayuda)).addTo(this.capa);
    }
    if (viajes[0]) L.marker(viajes[0].salida, { icon: punto("salida", "Salida", null, 60, 26), interactive: false, keyboard: false }).addTo(this.capa);
    if (todos.length && (encuadrar || primera)) this.m.fitBounds(todos, { padding: [30, 30] });
    if (animar && !primera && !quieto()) lineas.forEach((l) => trazar(l.getElement()));
  }

  // La pipa amarilla se desliza hasta la última parada que visitó. En la salida se forman una junto a otra.
  _camion(v, deGolpe, fila) {
    const p = v.paradas[v.camion], destino = p ? [p.lat, p.lng] : v.salida;
    let c = this.camiones.get(v.clave);
    if (!c) {
      const dibujo = h("div", { class: "punto camion" }, icono("pipa"), v.letra);
      c = L.marker(destino, { icon: L.divIcon({ className: "", iconSize: [36, 26], iconAnchor: [18, 45], html: dibujo }), interactive: false, keyboard: false, zIndexOffset: 1000 });
      c.dibujo = dibujo;
      this.camiones.set(v.clave, c.addTo(this.m));
    }
    c.fila = fila;
    c.dibujo.style.transform = p ? "" : `translateX(${fila}px)`;
    const desde = c.getLatLng(), a = L.latLng(destino);
    if (desde.equals(a)) return;
    if (deGolpe || quieto()) { c.setLatLng(a); return; }
    const inicio = performance.now();
    const paso = (t) => {
      const x = Math.min((t - inicio) / 1100, 1), e = x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2;
      c.setLatLng([desde.lat + (a.lat - desde.lat) * e, desde.lng + (a.lng - desde.lng) * e]);
      if (x < 1 && this.camiones.has(v.clave)) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }
  // Vista previa del día: pone cada pipa en su punto. Sin punto, se forma en la salida.
  poner(clave, punto, salida) {
    const c = this.camiones.get(clave);
    if (!c) return;
    c.dibujo.style.transform = punto ? "" : `translateX(${c.fila}px)`;
    c.setLatLng(punto ?? salida);
  }
  quitar() { this.camiones.clear(); quitarMapa(this.m); }
}

// La línea nueva se dibuja de principio a fin.
function trazar(camino) {
  if (!camino?.getTotalLength) return;
  const largo = camino.getTotalLength(), antes = camino.getAttribute("stroke-dasharray");
  camino.style.strokeDasharray = `${largo}`;
  camino.animate([{ strokeDashoffset: largo }, { strokeDashoffset: 0 }], { duration: 900, easing: "ease-in-out" })
    .finished.then(() => { camino.style.strokeDasharray = ""; if (antes) camino.setAttribute("stroke-dasharray", antes); }, () => {});
}

// Los viajes de la demo, en la forma que pide MapaRutas.
export function deLaDemo(e) {
  return [e.viajes.map((v) => {
    const actual = v.paradas.find((p) => !["descargado", "asignado"].includes(p.estado));
    return {
      clave: v.pipa_id, letra: v.pipa.at(-1), salida: v.salida,
      camion: v.paradas.findLastIndex((p) => p.estado !== "asignado"),
      paradas: v.paradas.map((p, n) => ({
        lat: p.lat, lng: p.lng, clase: p === actual ? "actual" : p.estado === "descargado" ? "hecha" : null,
        texto: `${v.pipa}, parada ${n + 1}: casa ${p.casa}, ${numero(p.litros)} litros` })),
    };
  }), e.espera.map((p) => ({ lat: p.lat, lng: p.lng, texto: p.casa, ayuda: `Casa ${p.casa}, en lista de espera` }))];
}

// Mapa del reto: se tocan las casas en el orden en que se visitarían.
export class MapaOrden {
  constructor(el, salida, alTocar) {
    this.m = base(el);
    this.salida = salida;
    this.alTocar = alTocar;
    this.casas = L.layerGroup().addTo(this.m);
    this.lineas = L.layerGroup().addTo(this.m);
  }
  colonia(puntos) {
    this.puntos = puntos;
    this.casas.clearLayers();
    this.marcas = puntos.map((p, i) => L.marker(p, { icon: punto("libre", String(i + 1), null, 44), title: `Casa ${i + 1}`, alt: `Casa ${i + 1}` })
      .on("click", () => this.alTocar(i)).addTo(this.casas));
    L.marker(this.salida, { icon: punto("salida", "Salida", null, 60, 26), interactive: false, keyboard: false }).addTo(this.casas);
    this.m.fitBounds([this.salida, ...puntos], { paddingTopLeft: [76, 40], paddingBottomRight: [38, 40] });   // que los botones de acercar no tapen una casa
    this.pintar([], null);
  }
  // orden: lo que lleva la persona. otra: la ruta de PipaJunta, si ya se enseña.
  pintar(orden, otra) {
    this.lineas.clearLayers();
    const recorrer = (ids) => [this.salida, ...ids.map((i) => this.puntos[i]), ...(ids.length === this.puntos.length ? [this.salida] : [])];
    const linea = (ids, color, ancho) => ids.length && L.polyline(recorrer(ids), { color, weight: ancho, interactive: false }).addTo(this.lineas);
    if (otra) { linea(otra, "#10262E", 15); linea(otra, "#FFC21A", 10); }
    linea(orden, "#fff", otra ? 5 : 9);
    linea(orden, COLORES[0], 4);
    this.marcas.forEach((m, i) => (m.getElement().firstChild.className = `punto ${orden.includes(i) ? "elegida" : "libre"}`));
  }
  quitar() { quitarMapa(this.m); }
}

export class MapaPunto {
  constructor(el, zona, inicio, alMover) {
    const limites = [[zona.sur, zona.oeste], [zona.norte, zona.este]];
    this.m = base(el, { maxBounds: L.latLngBounds(limites).pad(0.15), minZoom: 12 });
    this.m.setView(inicio, 14);
    L.rectangle(limites, { color: "#10262E", weight: 2, dashArray: "6 6", fill: false, interactive: false }).addTo(this.m);
    this.marca = L.marker(inicio, { draggable: true, icon: punto("tuya", "Tú", null, 48), title: "Tu casa", alt: "Tu casa, arrástrala para moverla" }).addTo(this.m);
    const poner = (ll) => {
      const lat = Math.min(Math.max(ll.lat, zona.sur), zona.norte), lng = Math.min(Math.max(ll.lng, zona.oeste), zona.este);
      this.marca.setLatLng([lat, lng]);
      alMover([lat, lng]);
    };
    this.m.on("click", (e) => poner(e.latlng));
    this.marca.on("dragend", () => poner(this.marca.getLatLng()));
    // Con el teclado: las flechas mueven la marca.
    this.marca.getElement().addEventListener("keydown", (e) => {
      const d = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      e.stopPropagation();
      const { lat, lng } = this.marca.getLatLng();
      poner({ lat: lat + d[0] * 0.0004, lng: lng + d[1] * 0.0004 });
    });
  }
  quitar() { quitarMapa(this.m); }
}
