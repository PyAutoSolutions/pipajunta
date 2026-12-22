// La pipa dividida: un bloque por casa, del tamaño de sus litros.
import { darVida } from "./vivo.js";
import { h, icono, numero, quieto, ESTADOS } from "./util.js";

const FOTO = new URL("fotos/pipa.webp", import.meta.url).href;

export class Pipa {
  constructor({ chica = false } = {}) {
    this.tanque = h("div", { class: "tanque" });
    this.bloques = new Map();
    this.el = h("div", { class: "pipa" + (chica ? " chica" : ""), role: "img" },
      h("img", { class: "foto-pipa", src: FOTO, alt: "", width: "1600", height: "681", decoding: "async" }), this.tanque);
    darVida(this);
  }

  _bloque(clave) {
    const b = h("div", { class: "bloque" }, h("div", { class: "agua" }),
      h("div", { class: "rotulo" }, h("b"), h("small")));
    this.bloques.set(clave, b);
    return b;
  }

  // paradas: [{id, casa, litros, estado}]
  pintar(paradas, capacidad, animar = true) {
    const usados = paradas.reduce((t, p) => t + p.litros, 0);
    const piezas = [...paradas].sort((a, b) => a.casa - b.casa)
      .map((p) => ({ clave: p.id, n: p.casa, l: p.litros, estado: p.estado }));
    if (usados < capacidad) piezas.push({ clave: "libre", n: "", l: capacidad - usados, estado: "libre" });
    const firma = JSON.stringify(piezas);
    if (firma === this.firma) return;
    this.firma = firma;
    const vivas = new Set(piezas.map((p) => p.clave));
    const mover = animar && this.bloques.size > 0 && !quieto();

    for (const [clave, b] of [...this.bloques]) {
      if (vivas.has(clave)) continue;
      this.bloques.delete(clave);
      if (!mover) { b.remove(); continue; }
      b.classList.add("sale");
      b.style.flexGrow = 0;
      setTimeout(() => b.remove(), 650);
    }
    let previo = null;
    for (const p of piezas) {
      let b = this.bloques.get(p.clave);
      if (!b) {
        b = this._bloque(p.clave);
        if (mover) { b.style.flexGrow = 0; b.classList.add("entra"); }
        if (previo) previo.after(b); else this.tanque.prepend(b);
        if (mover) b.getBoundingClientRect();
      }
      previo = b;
      b.classList.remove("entra", ...Object.keys(ESTADOS), "libre");
      b.classList.add(p.estado);
      b.style.flexGrow = p.l;
      b.querySelector("b").replaceChildren(p.estado === "pagado" ? icono("listo") : "", String(p.n));
      b.querySelector("small").replaceChildren(...(p.estado === "libre" ? ["Libre"] : [numero(p.l), h("i", {}, " L")]));
    }
    if (mover) {
      this.tanque.classList.add("mueve");
      clearTimeout(this.reposo);
      this.reposo = setTimeout(() => this.tanque.classList.remove("mueve"), 1600);
    }
    this.el.setAttribute("aria-label", `Pipa de ${numero(capacidad)} litros. ` +
      piezas.map((p) => p.estado === "libre" ? `Libres ${numero(p.l)} litros`
        : `Casa ${p.n}, ${numero(p.l)} litros, ${ESTADOS[p.estado][0].toLowerCase()}`).join(". "));
  }
}
