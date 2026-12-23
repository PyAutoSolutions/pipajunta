// Las escenas que se mueven al bajar la página: aquí se arman; el movimiento está en desplazar.js.
// Sin GSAP, o con «menos movimiento», cada una se ve completa y quieta.
import { h, litros, numero, pesos, quieto, s } from "./util.js";
import { enlace } from "./nucleo.js";
import { Pipa } from "./pipa.js";
import { CasaDibujo } from "./casa.js";
import { repartir } from "./cuentas.js";
import { contexto } from "./sonido.js";
import { callarTodas, decir } from "./voces.js";

const foto = (n) => new URL(`./fotos/${n}.webp`, import.meta.url).href;
const con = (el, vars) => { for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, String(v)); return el; };
const img = (n, alt = "", extra = {}) => h("img", { src: foto(n), alt, loading: "lazy", decoding: "async", ...extra });

// ---------- papel picado ----------
const PAPEL = ["#D81E73", "#0A86BC", "#FFC21A", "#1C8F58", "#E8632B", "#7A47B0"];
const circulo = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const gotita = (x, y, r, g = 0) => { const p = [[0, -2 * r], [0.9 * r, -0.4 * r], [0, r], [-0.9 * r, -0.4 * r]].map(([a, b]) => [x + a * Math.cos(g) - b * Math.sin(g), y + a * Math.sin(g) + b * Math.cos(g)].map((n) => n.toFixed(1))); return `M${p[0]}Q${p[1]} ${p[2]}Q${p[3]} ${p[0]}Z`; };
const ORILLA = `M0 0H60V62${Array.from({ length: 6 }, () => "a5 5 0 0 1 -10 0").join("")}Z`;
const CORTES = [
  Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return gotita(30 + Math.sin(a) * 11, 31 - Math.cos(a) * 11, 4.2, a); }).join("") + circulo(30, 31, 3.4),
  gotita(30, 36, 9.5) + gotita(13, 26, 4) + gotita(47, 26, 4) + circulo(13, 44, 2.6) + circulo(47, 44, 2.6),
  Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3; return circulo(30 + Math.sin(a) * 13, 31 - Math.cos(a) * 13, 4); }).join("") + gotita(30, 33, 5),
];
const PUNTOS = [9, 19, 30, 41, 51].map((x) => circulo(x, 57, 2)).join("") + [9, 19, 30, 41, 51].map((x) => circulo(x, 7, 1.7)).join("");
export function picado(n = innerWidth < 700 ? 8 : 16, desde = 0) {
  const cae = (i) => { const u = (i + 0.5) / n; return 4 * u * (1 - u); };
  return h("div", { class: "picado", "aria-hidden": "true" },
    s("svg", { class: "picado-hilo", viewBox: "0 0 100 40", preserveAspectRatio: "none" }, s("path", { d: "M0 1Q50 55 100 1", fill: "none", stroke: "currentColor", "stroke-width": "1.5", "vector-effect": "non-scaling-stroke" })),
    Array.from({ length: n }, (_, i) => con(h("span", { class: "picado-hoja" },
      s("svg", { viewBox: "0 0 60 68" }, s("path", { d: ORILLA + CORTES[(i + desde) % 3] + PUNTOS, fill: PAPEL[(i + desde) % 6], "fill-rule": "evenodd" }))), { "--cae": cae(i).toFixed(3), "--t": `${((i * 37) % 11) / 10}s` })));
}

// ---------- letras gigantes que corren de lado, con fotos que se abren ----------
export function cinta() {
  const fila = (cosas, clase) => h("div", { class: `cinta-fila ${clase}` }, [0, 1, 2].map(() => cosas.map(([t, f]) => [h("span", {}, t), h("i", { class: "cinta-foto" }, img(f))])));
  return h("div", { class: "cinta", "aria-hidden": "true" },
    fila([["Litros exactos", "tinaco"], ["Una sola pipa", "llega"], ["Cuentas claras", "celular"]], "va"),
    fila([["Vecinos organizados", "vecinos"], ["Ruta corta", "ruta"], ["Pago directo", "candado"]], "viene"));
}

// ---------- la calle de lado: la pipa avanza y surte cinco casas ----------
export function travesia(vecinos, capacidad, precio) {
  const partes = repartir(precio, vecinos.map(([, l]) => l)), pipa = new Pipa(), entregado = h("b", {}, "0");
  const casas = vecinos.map(([n, l], i) => {
    const casa = new CasaDibujo({ numero: n }); casa.poner(0.08, false);
    const el = h("li", { class: "tv-lote" }, h("i", { class: `tv-arbol${i % 2 ? " dos" : ""}`, "aria-hidden": "true" }), casa.el,
      h("div", { class: "tv-globo" }, h("strong", {}, `Casa ${n}`), h("span", {}, litros(l)), h("b", {}, pesos(partes[i]))));
    return { el, casa, l, n };
  });
  const puntos = h("div", { class: "tv-puntos", "aria-hidden": "true" }, casas.map(() => h("i")));
  const el = h("section", { class: "travesia", "aria-label": "Un viaje, cinco casas" }, h("div", { class: "tv-pin" },
    h("div", { class: "tv-cielo", "aria-hidden": "true" }), h("div", { class: "tv-lejos", "aria-hidden": "true" }), h("div", { class: "tv-medio", "aria-hidden": "true" }),
    h("div", { class: "tv-mundo" }, h("div", { class: "tv-banqueta", "aria-hidden": "true" }), h("div", { class: "tv-calle", "aria-hidden": "true" }), h("ul", { class: "tv-casas" }, casas.map((c) => c.el))),
    h("div", { class: "tv-pipa" }, pipa.el),
    h("div", { class: "tv-frente", "aria-hidden": "true" }, [0, 1, 2, 3, 4].map((i) => h("div", { class: "tv-colgado" }, picado(9, i * 2)))),
    h("div", { class: "tv-alba", "aria-hidden": "true" }),
    h("div", { class: "tv-letrero" }, h("h2", {}, "Un viaje, cinco casas"), h("p", {}, "Entregados ", entregado, ` de ${litros(capacidad)}`), puntos)));
  let antes = -1;
  // k: cuántas casas ya tienen agua.
  el.avanza = (k) => {
    if (k === antes) return; antes = k;
    casas.forEach((c, i) => { c.casa.poner(i < k ? 0.95 : 0.08, i < k); c.el.classList.toggle("surtida", i < k); puntos.children[i].classList.toggle("ya", i < k); });
    entregado.textContent = numero(casas.slice(0, k).reduce((t, c) => t + c.l, 0));
    pipa.pintar(casas.slice(k).map((c) => ({ id: c.n, casa: c.n, litros: c.l, estado: "asignado" })), capacidad, true);
  };
  el.avanza(quieto() ? casas.length : 0);
  return el;
}

// ---------- siete fotos; la de en medio crece hasta llenar la pantalla ----------
export const acerca = () => h("section", { class: "acerca", "aria-label": "Todo pasa en la misma calle" },
  h("div", { class: "acerca-pin" },
    [["vecinos", "La pipa llega a una calle donde platican los vecinos"], ["aerea"], ["manguera"], ["tinaco"], ["ruta"], ["celular"], ["candado"]].map(([n, alt]) => h("div", { class: "ac-capa" }, h("div", { class: "ac-foto" }, img(n, alt)))),
    h("div", { class: "ac-texto ancho" }, h("h2", {}, "Todo pasa en la misma calle"), h("p", {}, "La hora de llegada, la ruta, los litros y el pago de cada casa se ven en un solo lugar."), enlace("Ver cómo funciona", "/como-funciona", "principal"))));

// ---------- una gota que cae y se abre como ventana ----------
export const trazoGota = (x, y, r) => `M${x} ${y - 2 * r}C${x + 0.35 * r} ${y - 1.3 * r} ${x + r} ${y - 0.7 * r} ${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}C${x - r} ${y - 0.7 * r} ${x - 0.35 * r} ${y - 1.3 * r} ${x} ${y - 2 * r}Z`;
export const gotaViva = () => h("section", { class: "gota", "aria-label": "Cada litro cuenta" }, h("div", { class: "gota-pin" },
  h("div", { class: "gota-ondas", "aria-hidden": "true" }, h("i"), h("i"), h("i")),
  h("p", { class: "gota-lema", "aria-hidden": "true" }, h("span", {}, "Cada litro"), h("span", {}, "cuenta")),
  h("div", { class: "gota-foto" }, img("tinaco", "Un tinaco en la azotea de una casa amarilla"), h("i", { class: "gota-brillo", "aria-hidden": "true" })),
  h("div", { class: "gota-texto ancho" }, h("h2", {}, "Pide justo lo que le cabe a tu tinaco"), h("p", {}, "Mueve el nivel del agua y te dice cuántos litros pedir y qué día conviene."), enlace("Medir mi tinaco", "/medir", "principal"))));

// ---------- los vecinos: se tocan y hablan con su propia voz ----------
const GENTE = [
  ["dona", "dona1", "la señora del mandil", ["Yo te aviso cuando la vea venir.", "Con dos cubetas y mucha paciencia.", "¡Tanta falta que nos hace!", "Ahí nos vemos, yo llevo el café."]],
  ["luis", "luis1", "el vecino de la playera roja", ["¡Por fin, agua!", "Yo también. Entre seis sale mejor.", "Luego, luego. Cambió solito a pagado."]],
  ["nina", "nina1", "la niña de las coletas", ["¡Mira, viene la pipa!", "¡Está enorme!", "¿Cuánta agua cabe ahí?"]],
  ["ana", "ana1", "la vecina de la blusa rosa", ["Cada quien pagó lo suyo, qué fácil.", "¿Ya pediste tu parte de la pipa?", "Claro, la pipa entera me costaba el triple."]],
  ["nino", "nino1", "el niño de los shorts", ["De grande yo quiero manejar una.", "¡Ya me puedo bañar!", "¿Me das un paseo?"]],
  ["don", "don1", "el señor del sombrero", ["Antes el agua llegaba así, en burro.", "Da gusto ver a alguien que maneja bien.", "Y nosotros cuidando cada cubeta."]],
];
export function vecindario() {
  let turno = 0;
  const gente = GENTE.map(([n, voz, quien, dice]) => {
    let i = 0, reloj; const globo = h("span", { class: "vc-globo", role: "status" });
    const b = h("button", { type: "button", class: `vc-persona ${n}`, "aria-label": `Escuchar a ${quien}`.replace("a el ", "al ") }, img(`g-${n}`, "", { width: "560", height: "980" }));
    const caja = h("li", { class: `vc-lugar ${n}` }, globo, b);
    b.addEventListener("click", (e) => {
      // Las figuras se enciman: contesta la que está más cerca del dedo.
      if (!e.detail) { caja.contesta(); return; }
      let cual = caja, cerca = 9; for (const x of caja.parentElement.children) { const q = x.lastChild.getBoundingClientRect(), d = Math.abs(e.clientX - q.left - q.width / 2) / q.width; if (e.clientY > q.top + q.height * 0.05 && e.clientY < q.bottom && d < cerca) { cerca = d; cual = x; } }
      cual.contesta();
    });
    caja.contesta = async () => {
      const t = dice[i++ % dice.length], mio = ++turno; callarTodas();
      for (const x of caja.parentElement.children) x.classList.remove("habla"); globo.textContent = t; caja.classList.add("habla"); clearTimeout(reloj);
      const cierra = () => { if (mio === turno) caja.classList.remove("habla"); }; reloj = setTimeout(cierra, 2200 + t.length * 60);
      // El primer toque también despierta el sonido: se espera un momento a que esté listo.
      for (let k = 0; k < 8 && contexto()?.state !== "running"; k++) await new Promise((r) => setTimeout(r, 60));
      if (mio === turno && caja.isConnected) decir(voz, [t], { espera: 4, vigente: () => mio === turno }).catch(() => {});
    };
    return caja;
  });
  const el = h("section", { class: "vecindario" }, picado(undefined, 3), h("div", { class: "vc-pared", "aria-hidden": "true" }), h("div", { class: "vc-piso", "aria-hidden": "true" }),
    h("div", { class: "ancho vc-letrero" }, h("h2", {}, "La gente de la calle"), h("p", {}, "Tócalos y te cuentan algo.")), h("ul", { class: "vc-gente" }, gente));
  el.calla = () => { turno++; callarTodas(); };
  return el;
}

// ---------- el final: la noche se arma por tiras ----------
export const telon = (botones) => h("section", { class: "telon", "aria-label": "La siguiente pipa" }, h("div", { class: "telon-pin" },
  h("div", { class: "telon-tiras" }, Array.from({ length: 7 }, (_, i) => con(h("div", { class: "telon-tira" }, img("fiesta", i ? "" : "Una calle de noche con papel picado: la pipa llega y los vecinos platican en la banqueta")), { "--i": i }))),
  h("div", { class: "telon-texto ancho" }, h("h2", {}, "La siguiente pipa puede salir completa"), h("p", {}, "Junta a tus vecinos, aparten sus litros y que cada quien pague lo suyo."), h("div", { class: "botones" }, botones))));

// ---------- cosas que flotan junto a los títulos ----------
export const flotan = (...l) => h("div", { class: "flotan", "aria-hidden": "true" }, l.map(([n, clase, vel, giro = 0]) => h("i", { class: `flota ${clase}`, "data-vel": String(vel), "data-giro": String(giro) }, n === "gota" ? h("b", { class: "gota-3d" }) : img(n))));

// ---------- al final de las demás páginas: una foto que se abre y lleva a otra parte ----------
const SIGUE = {
  "/como-funciona": ["llega", "Mírala llegar", "Maneja la pipa por la colonia y habla con los vecinos.", "/manejar", "Manejar la pipa"],
  "/herramientas": ["vecinos", "Empieza por tu calle", "Pon cuánto cuesta la pipa y cuántos litros quiere cada quien.", "/repartir", "Hacer la cuenta"],
  "/estudio": ["aerea", "Ahora con toda la colonia", "Pon casas y pipas donde quieras y mira la ruta en el momento.", "/laboratorio", "Inventar una colonia"],
  "/documentos": ["fiesta", "Avísale a tu calle", "Haz un cartel con la fecha, el precio y un código para apuntarse.", "/cartel", "Hacer un cartel"],
  "/laboratorio": ["ruta", "¿Le ganas a la ruta?", "Ordena las casas a tu modo y compara tus kilómetros.", "/reto", "Aceptar el reto"],
  "/reto": ["llega", "Ahora al volante", "Dieciséis misiones con agua que pesa y se mueve.", "/manejar", "Manejar la pipa"],
  "/repartir": ["fiesta", "Invita a los que faltan", "Entre más casas se suben, menos paga cada una.", "/cartel", "Hacer un cartel"],
  "/medir": ["manguera", "¿Ya te hace falta?", "Marca tu casa, di cuántos litros quieres y a qué hora te queda bien.", "/pedir", "Pedir agua"],
  "/cartel": ["vecinos", "Ya que se apunten", "Reparte el costo exacto y manda la cuenta por WhatsApp.", "/repartir", "Hacer la cuenta"],
  "/agua": ["manguera", "Ahora conéctala", "Jala la manguera hasta el tinaco y abre la válvula.", "/manguera", "Conectar la manguera"],
  "/manguera": ["tinaco", "¿Cuánto te cabe?", "Mueve el nivel de tu tinaco y te dice cuándo pedir.", "/medir", "Medir mi tinaco"],
  "/gemelo": ["manejar", "Sácala a pasear", "La misma pipa, ahora en la calle.", "/manejar", "Manejar la pipa"],
  "/manejar": ["candado", "Juega con el agua", "Veinticuatro experimentos que mueves con el dedo.", "/agua", "Entrar al laboratorio"],
  "/semana": ["aerea", "Acomoda la ruta", "Prueba cuántas pipas necesita tu colonia.", "/laboratorio", "Inventar una colonia"],
  "/gracias": ["fiesta", "Vuelve a la calle", "Mira otra vez cómo se comparte una pipa.", "/", "Ir al inicio"],
};
export function cierreDe(ruta) {
  const c = SIGUE[ruta]; if (!c) return null; const [n, t, d, href, a] = c;
  return h("section", { class: "cierre-foto", "aria-label": t }, h("div", { class: "cf-marco" }, img(n)), picado(undefined, ruta.length), h("div", { class: "cf-texto ancho" }, h("h2", {}, t), h("p", {}, d), enlace(a, href, "principal")));
}
