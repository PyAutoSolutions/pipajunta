// 1. Inicio: una calle donde los vecinos se van subiendo a la misma pipa.
import { esperar, h, icono, litros, numero, pesos, pesosCortos, plural, puede3D, quieto } from "../util.js";
import { boton, enlace, ir, nuevaDemo } from "../nucleo.js";
import { Pipa } from "../pipa.js";
import { CasaDibujo } from "../casa.js";
import { mostrarGuia } from "../guia.js";
import { paisaje } from "../paisaje.js";
import { repartir } from "../cuentas.js";
import { Ola } from "../ola.js";
import { contar } from "../movimiento.js";
import { presentar } from "../presentacion.js";
import { acerca, cinta, flotan, gotaViva, picado, telon, travesia, vecindario } from "../escenas.js";

const foto = (n) => new URL(`../fotos/${n}.webp`, import.meta.url).href;
const conFoto = (n, titulo, texto, href, accion) => h("li", { class: "con-foto" }, h("div", { class: "marco-foto" }, h("img", { src: foto(n), alt: "", loading: "lazy", decoding: "async", width: "1300", height: "950" })), h("h3", {}, titulo), h("p", {}, texto), enlace(accion, href, "chico"));

const VECINOS = [[1, 2000], [2, 2000], [3, 1500], [4, 3000], [5, 1500]];
const CAPACIDAD = 10_000, PRECIO = 180_000, SALE_CON = 8_000;

class Calle {
  constructor() {
    this.dentro = new Set([1]);
    this.pipa = new Pipa();
    this.casas = new Map();
    this.tocada = false;
    const fila = h("div", { class: "fila-casas" }, VECINOS.map(([n, l]) => {
      const dibujo = new CasaDibujo({ numero: n });
      const signo = h("span", { class: "signo", "aria-hidden": "true" });
      const b = h("button", { type: "button", class: "sube", disabled: n === 1, onclick: () => { this.tocada = true; this.alternar(n); } },
        dibujo.el, h("span", { class: "nombre" }, signo, `Casa ${n}`, h("span", { class: "oculto" }, `, ${litros(l)}`)));
      this.casas.set(n, { b, dibujo, signo });
      return b;
    }));
    this.estado = h("p", { class: "estado-calle", "aria-live": "polite" });
    this.pago = h("dd", {});
    this.con = h("dt", {});
    this.el = h("div", { class: "calle" }, h("div", { class: "cielo-calle" }, paisaje(), fila), h("div", { class: "asfalto" }, this.pipa.el));
    if (!quieto()) this.pipa.el.classList.add("llegando");
    this.cuenta = h("div", { class: "comparar" },
      h("p", {}, "La casa 1 necesita 2,000 litros. La pipa de 10,000 cuesta $1,800."),
      h("dl", {}, h("div", {}, h("dt", {}, "Si la pide sola"), h("dd", {}, "$1,800")), h("div", { class: "junta" }, this.con, this.pago)), this.estado);
    this.pintar(false);
  }
  alternar(n) {
    if (this.dentro.has(n)) this.dentro.delete(n); else this.dentro.add(n);
    this.pintar(true);
  }
  pintar(animar) {
    const suben = VECINOS.filter(([n]) => this.dentro.has(n)), total = suben.reduce((t, [, l]) => t + l, 0);
    this.pipa.pintar(suben.map(([n, l]) => ({ id: n, casa: n, litros: l, estado: "asignado" })), CAPACIDAD, animar);
    for (const [n, c] of this.casas) {
      const va = this.dentro.has(n);
      c.dibujo.poner(va ? 0.95 : 0.08, va);
      c.b.classList.toggle("dentro", va);
      c.b.setAttribute("aria-pressed", String(va));
      c.signo.replaceChildren(n === 1 ? "" : icono(va ? "listo" : "mas"));
    }
    const otros = suben.length - 1;
    this.con.textContent = otros ? `Si la comparte con ${plural(otros, "vecino", "vecinos")}` : "Si nadie más se sube";
    this.pago.textContent = pesosCortos(Math.round(PRECIO * VECINOS[0][1] / total / 100) * 100);
    this.estado.textContent = total >= CAPACIDAD ? "La pipa va llena. Toca una casa para bajarla y ver cómo cambia."
      : total >= SALE_CON ? `Con ${numero(total)} litros la pipa ya sale.` : `Van ${numero(total)} litros. La pipa sale desde ${numero(SALE_CON)}.`;
  }
  // Llega la pipa y los vecinos se suben uno por uno, una sola vez al abrir la página.
  async llenar() {
    if (quieto()) { VECINOS.forEach(([n]) => this.dentro.add(n)); this.pintar(false); return; }
    await esperar(1300);
    this.pipa.el.classList.remove("llegando");
    for (const [n] of VECINOS.slice(1)) {
      if (this.tocada || !this.el.isConnected) return;
      this.dentro.add(n);
      this.pintar(true);
      await esperar(650);
    }
  }
}

const puede = (titulo, cosas) => h("section", {}, h("h2", {}, titulo), h("ul", { class: "puede" }, cosas.map(([dibujo, que, como, href]) =>
  h("li", {}, icono(dibujo), h("div", {}, h("a", { href }, que), h("span", {}, como))))));

// El mensaje que sale de «Cuentas claras», con los mismos números de la calle de arriba.
function mensajeDeEjemplo() {
  const partes = repartir(PRECIO, VECINOS.map(([, l]) => l));
  return h("figure", { class: "globo-mensaje" }, h("p", {}, h("strong", {}, `Pipa de ${litros(CAPACIDAD)}: ${pesos(PRECIO)}`)), h("ul", {}, VECINOS.map(([n, l], i) => h("li", {}, h("span", {}, `Casa ${n}: ${litros(l)}`), h("b", {}, pesos(partes[i]))))),
    h("figcaption", {}, "Así queda el mensaje para el grupo de la calle"));
}

const prueba = (dibujo, titulo, texto, href) => h("li", {}, h("div", { class: "marco-foto" }, h("img", { src: foto(dibujo), alt: "", loading: "lazy", decoding: "async", width: "1100", height: "800" })), h("h3", {}, h("a", { href }, titulo)), h("p", {}, texto));

// El recorrido en 3D: la cámara y el agua avanzan conforme se baja la página.
const PASOS = [["Una pipa completa para una sola casa", "Pides 2,000 litros y pagas 10,000.", "frente", "lado", 1], ["Tus vecinos se suben al viaje", "Cada quien aparta sus litros y el precio por litro baja.", "lado", "tanque", 5], ["La ruta se arma sola", "Una parada tras otra, sin dar vueltas de más.", "tanque", "atras", 5], ["Llega, se paga y se abre la descarga", "El pago va directo al pipero y la válvula espera la confirmación.", "atras", "valvula", 5]];
class Recorrido3D {
  constructor() {
    this.escena = h("div", { class: "escena-recorrido" });
    this.textos = PASOS.map(([t, d], i) => h("div", { class: `paso-3d${i ? "" : " activo"}` }, h("h2", {}, t), h("p", {}, d)));
    this.puntos = h("div", { class: "puntos-3d", "aria-hidden": "true" }, PASOS.map((_, i) => h("i", { class: i ? "" : "activo" })));
    this.el = h("section", { class: "recorrido-3d", "aria-label": "Cómo funciona, en cuatro pasos" }, h("div", { class: "fijo-3d" }, this.escena, h("div", { class: "textos-3d" }, this.textos), this.puntos));
    this.paso = -1; this.y = scrollY;
    this.alBajar = () => this.mover();
  }
  async montar() {
    if (!puede3D() || quieto()) { this.el.classList.add("plano"); return; }
    addEventListener("scroll", this.alBajar, { passive: true });
    this.cerca = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return; this.cerca.disconnect();
      try { const { Camion3D } = await import("../tres/camion.js"); if (!this.escena.isConnected) return; this.camion = new Camion3D(this.escena, { vista: "frente", conTexto: true, etiqueta: "Pipa en 3D que se va llenando con los litros de cada casa" }); this.escena.addEventListener("pointerdown", () => this.camion.salpicar(-1.4, 40)); this.paso = -1; this.mover(); } catch (x) { console.error(x); this.el.classList.add("plano"); }
    }, { rootMargin: "900px" });
    this.cerca.observe(this.el);
  }
  mover() {
    const r = this.el.getBoundingClientRect(), total = r.height - innerHeight, f = Math.min(Math.max(-r.top / Math.max(total, 1), 0), 0.9999) * PASOS.length, i = Math.floor(f), d = scrollY - this.y; this.y = scrollY;
    this.camion?.entre(PASOS[i][2], PASOS[i][3], Math.min((f - i) * 1.25, 1)); if (d) this.camion?.empujar(Math.max(Math.min(d * 0.22, 9), -9) || 0);
    if (i !== this.paso) { this.paso = i; this.textos.forEach((t, n) => t.classList.toggle("activo", n === i)); [...this.puntos.children].forEach((t, n) => t.classList.toggle("activo", n === i)); this.camion?.pintar(VECINOS.slice(0, PASOS[i][4]).map(([n, l]) => ({ id: n, casa: n, litros: l, estado: i === 3 && n < 3 ? "pagado" : "asignado" })), CAPACIDAD); if (this.camion && i === 1) this.camion.salpicar(-1.4, 30); }
  }
  quitar() { removeEventListener("scroll", this.alBajar); this.cerca?.disconnect(); this.camion?.quitar(); }
}

export function inicio() {
  const calle = new Calle(), recorrido = new Recorrido3D(), ola = new Ola(), ola2 = new Ola({ alto: 130 }), gente = vecindario();
  const fondo = h("div", { class: "fondo-heroe", "aria-hidden": "true" }), cifra = (n, f, t) => { const b = h("strong"); contar(b, n, f); return h("div", {}, b, h("span", {}, t)); };
  const alBajar = () => { if (!quieto()) fondo.style.transform = `translate3d(0, ${Math.min(scrollY * 0.28, 260)}px, 0) scale(${1.02 + Math.min(scrollY / 9000, 0.08)})`; };
  return {
    el: h("div", { class: "inicio" },
      h("div", { class: "heroe" }, fondo, picado(),
        h("div", { class: "ancho portada" },
          h("h1", {}, "Una pipa, varias casas, cada quien paga sus litros"),
          h("div", { class: "entrada-inicio" },
            h("p", { class: "entrada" }, "Cuando falta el agua, PipaJunta junta los pedidos de tu colonia, arma la ruta y le cobra a cada casa solo lo suyo. La descarga se abre cuando llega el pago."),
            h("div", { class: "botones" },
              boton("Probar la demo", async () => { mostrarGuia(); await nuevaDemo(); await ir("/viaje"); }, "principal"),
              enlace("Pedir agua", "/pedir"), boton("Ver la presentación", () => { presentar(); }, "fantasma", icono("empezar"))))), ola.el),
      h("div", { class: "cifras-portada ancho" }, cifra(80, (n) => `${Math.round(n)}%`, "menos paga la casa 1 al compartir la pipa del ejemplo"), cifra(29.7, (n) => `${n.toFixed(1)} km`, "menos de recorrido en el día de ejemplo"), cifra(0, () => "$0", "junta o guarda PipaJunta: el pago va directo al pipero")),
      cinta(),
      h("section", { class: "expande", "aria-label": "La colonia desde arriba" },
        h("div", { class: "expande-pin" },
          h("div", { class: "expande-foto" }, h("img", { src: foto("noche"), alt: "La pipa llega de noche a una calle de casas de colores", loading: "lazy", decoding: "async", width: "1600", height: "1000" })),
          h("div", { class: "expande-texto ancho" },
            h("h2", {}, "Una colonia, una sola pipa"),
            h("p", {}, "En lugar de un viaje por casa, la pipa hace uno solo: recorre las casas en orden y cada quien paga sus litros."),
            enlace("Ver los viajes de hoy", "/viaje", "principal")))),
      recorrido.el,
      h("div", { class: "escena" }, h("div", { class: "ancho" }, h("h2", {}, "Pruébalo: sube o baja una casa"), h("p", { class: "entrada" }, "Toca las casas y mira cómo cambia lo que paga la casa 1.")), calle.el),
      h("div", { class: "ancho dos-col" }, calle.cuenta,
        h("section", { class: "motivo" }, h("h2", {}, "Por qué hace falta"),
          h("p", {}, "En Lomas de Vista Hermosa, en Cuajimalpa, los vecinos cuentan que el agua no llega estable desde 2019. ",
            h("a", { href: "https://www.nmas.com.mx/sociedad/crisis-de-agua-en-cdmx-vecinos-de-cuajimalpa-denuncian-escasez-extrema-desde-hace-anos/", target: "_blank", rel: "noopener" }, "N+, marzo de 2026")),
          h("p", {}, "En la Gustavo A. Madero ya se juntaban para pagar pipas de 10,000 litros, que costaban de $1,400 a $2,200. ",
            h("a", { href: "https://www.jornada.com.mx/2024/01/29/capital/031n2cap", target: "_blank", rel: "noopener" }, "La Jornada, enero de 2024")),
          h("p", {}, "Lo difícil es juntar los pedidos, hacer las cuentas y cobrarle a cada quien. De eso se encarga PipaJunta."))),
      travesia(VECINOS, CAPACIDAD, PRECIO),
      h("section", { class: "ancho galeria" }, flotan(["o-garrafon", "uno", 1.1, 12], ["gota", "dos", 0.6]), h("h2", {}, "De tu tinaco a la puerta"), h("ul", { class: "fotos" },
        conFoto("tinaco", "Sabe cuánta agua te queda", "Mueve el nivel de tu tinaco en 3D y te dice qué día conviene pedir.", "/medir", "Medir mi tinaco"),
        conFoto("manguera", "Mira la pipa por dentro", "Gírala, acércate a la válvula y ve la parte de cada casa.", "/gemelo", "Abrir el gemelo digital"),
        conFoto("celular", "Paga y se abre la descarga", "La pantalla cambia sola cuando llega la confirmación.", "/como-funciona", "Ver cómo funciona"))),
      acerca(),
      h("div", { class: "franja" }, h("div", { class: "ancho dos-col" },
        puede("Si necesitas agua", [
          ["tinaco", "Revisa cuánta te queda", "Con el nivel de tu tinaco sabes cuándo pedir.", "/medir"],
          ["microfono", "Pídela hablando", "«Quiero dos mil litros en la tarde». Ves tu precio máximo antes de confirmar.", "/pedir"],
          ["reloj", "Sigue tu pipa", "A qué hora llega y cuántas casas faltan.", "/casa"],
          ["qr", "Paga como te acomode", "Con un QR, desde tu celular o con un enlace para que pague alguien más.", "/pagar"],
          ["listo", "Guarda tu recibo", "Cualquiera puede comprobar que es auténtico.", "/recibo"]]),
        puede("Si manejas la pipa", [
          ["ruta", "Ve tu siguiente parada", "Con sus litros, su entrada y toda la ruta en Google Maps.", "/pipero"],
          ["dinero", "Cobra los litros exactos", "Sin cargar efectivo en la calle.", "/puerta"],
          ["alerta", "Avisa si vas tarde", "Se mueven las horas de todas las casas.", "/pipero"],
          ["pipa", "Pasa tus casas a otra pipa", "Si la tuya se descompone, se les busca lugar en otra.", "/pipero"],
          ["grafica", "Descarga el corte del día", "Cada parada con su folio, listo para Excel.", "/pipero"]]))),
      gotaViva(),
      h("div", { class: "franja-cuentas" }, h("div", { class: "ancho dos-col" },
        h("section", {}, h("h2", {}, "¿Ya van a pedir una pipa? Haz la cuenta aquí"),
          h("p", { class: "entrada" }, "Pon cuánto cuesta y cuántos litros quiere cada quien. Sale exacta al centavo y se manda por WhatsApp. Sirve con pipas de verdad, gratis y sin registrarte."),
          h("div", { class: "botones" }, enlace("Hacer la cuenta", "/repartir", "tinta", icono("cuentas")), enlace("Hacer un cartel", "/cartel", "", icono("cartel")))),
        mensajeDeEjemplo())),
      gente,
      h("section", { class: "ancho galeria" }, flotan(["o-pelota", "uno", 1.2, 90], ["o-barco", "dos", 0.7, 10]), h("h2", {}, "Juega con la pipa"), h("p", { class: "entrada" }, "Tres simuladores con física real."), h("ul", { class: "fotos" },
        conFoto("manejar", "Maneja la pipa", "Una colonia viva: los vecinos te hablan según cómo manejas.", "/manejar", "Manejar"),
        conFoto("candado", "Laboratorio de agua", "24 experimentos con agua que mueves con el dedo.", "/agua", "Entrar al laboratorio"),
        conFoto("manguera", "Conecta la manguera", "Jálala hasta el tinaco y abre la válvula.", "/manguera", "Conectarla"))),
      h("section", { class: "franja-aerea" }, h("div", { class: "ancho" }, h("h2", {}, "Un estudio completo para decidir con números"), h("p", { class: "entrada" }, "Cuarenta calculadoras, doce documentos listos para firmar y herramientas para planear la colonia entera."), h("div", { class: "botones" }, enlace("Abrir el Estudio", "/estudio", "principal"), enlace("Centro de mando", "/mando"))), ola2.el),
      h("div", { class: "ancho cierre-inicio" }, h("h2", {}, "No nos creas: ponla a prueba"),
        h("ul", { class: "pruebas" },
          prueba("aerea", "Inventa otra colonia", "Pon casas y pipas donde quieras. El reparto se calcula en ese momento.", "/laboratorio"),
          prueba("ruta", "Gánale a la ruta", "Ordena las casas a tu modo y compara tus kilómetros con los del optimizador.", "/reto"),
          prueba("candado", "Intenta hacer trampa", "Trata de descargar sin pagar o de falsificar un aviso, y mira qué contesta el servidor.", "/trampas"))),
      telon([boton("Probar la demo", async () => { mostrarGuia(); await nuevaDemo(); await ir("/viaje"); }, "principal"), enlace("Pedir agua", "/pedir")])),
    montar() { addEventListener("scroll", alBajar, { passive: true }); recorrido.montar(); const v = new IntersectionObserver(([e]) => { if (e.isIntersecting) { v.disconnect(); calle.llenar(); } }, { threshold: 0.1 }); v.observe(calle.el); },
    quitar() { removeEventListener("scroll", alBajar); recorrido.quitar(); gente.calla(); ola.quitar(); ola2.quitar(); },
  };
}
