// 7 y 8. Cómo funciona y aviso de privacidad, más comprobar un recibo y el estado del servicio.
import { LOCAL } from "../aparato.js";
import { avisar, copiar, descargar, esperar, h, icono, litros, pedir, pesos, plural, quieto, reloj, s, puede3D } from "../util.js";
import { boton, cambiar, conDemo, datos, enlace, ir, olvidar, parametro } from "../nucleo.js";
import { CurvaPrecio } from "../graficas.js";
import { comisionTarjeta, primeraVez } from "../piezas.js";

// ---------- el recorrido del cobro ----------

const RECORRIDO = [
  ["Crea el QR", "PipaJunta le pide a pey un cobro por los litros exactos."],
  ["Muestra el QR", "El código sale en la pantalla del vecino."],
  ["Escanea y autoriza", "El vecino lo abre con la app de su banco."],
  ["El dinero va directo por CoDi", "Pasa del banco del vecino a la cuenta del pipero. PipaJunta no lo toca."],
  ["Pago confirmado", "pey se entera de que el dinero llegó."],
  ["Aviso firmado", "pey le avisa a PipaJunta. Se revisan la firma y el monto."],
  ["Pagado", "La pantalla cambia sola y se abre la descarga."],
];

class Recorrido {
  constructor() {
    const caja = (x, y, lineas, clase = "") => s("g", { class: `caja ${clase}` }, s("rect", { x, y, width: 190, height: 84, rx: 10 }),
      lineas.map((t, i) => s("text", { x: x + 95, y: y + (lineas.length === 1 ? 50 : 38 + i * 24), "text-anchor": "middle" }, t)));
    const flecha = (n, d, tx, ty, texto, clase = "", ancla = "middle") => s("g", { class: `flecha ${clase}`, "data-paso": n }, s("path", { d, "marker-end": `url(#punta${clase ? "-dinero" : ""})` }), s("text", { x: tx, y: ty, "text-anchor": ancla }, `${n}. ${texto}`));
    const punta = (id, clase, ancho) => s("marker", { id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: ancho, markerHeight: ancho, orient: "auto-start-reverse" }, s("path", { d: "M0 0 10 5 0 10z", class: clase }));
    this.dibujo = s("svg", { viewBox: "0 0 940 330", class: "recorrido", role: "img", "aria-label": "El dinero va del vecino al pipero. PipaJunta solo recibe el aviso. Los siete pasos están escritos abajo." },
      s("defs", {}, punta("punta", "punta", 7), punta("punta-dinero", "punta dinero", 4)),
      flecha(2, "M372 32H196", 284, 22, "Muestra el QR"), flecha(7, "M372 62H196", 284, 84, "Pagado"),
      flecha(1, "M566 32H742", 654, 22, "Crea el QR"), flecha(6, "M746 62H570", 654, 84, "Aviso firmado"),
      flecha(3, "M97 92V232", 112, 168, "Escanea y autoriza", "", "start"), flecha(5, "M843 236V96", 828, 168, "Pago confirmado", "", "end"),
      flecha(4, "M196 280H738", 470, 264, "El dinero va directo por CoDi", "dinero"),
      caja(4, 6, ["Pantalla", "del vecino"]), caja(375, 6, ["Servidor", "de PipaJunta"]), caja(746, 6, ["API de pey"]),
      caja(4, 238, ["App del banco", "del vecino"]), caja(746, 238, ["Cuenta", "del pipero"], "destino"));
    this.lista = h("ol", { class: "siete" }, RECORRIDO.map(([t, x], i) => h("li", { class: i === 3 ? "dinero" : "" }, h("strong", {}, t), h("span", {}, x))));
    this.hueco = h("div", { class: "escena-dinero", hidden: !puede3D() }); this.el = h("div", { class: `con-recorrido${puede3D() ? " en3d" : ""}` }, this.hueco, this.dibujo, this.lista);
  }
  async traer() {
    if (!puede3D()) return; try { const { Dinero3D } = await import("../tres/dinero.js"); if (this.hueco.isConnected) this.tres = new Dinero3D(this.hueco); } catch (e) { console.error(e); this.hueco.hidden = true; this.el.classList.remove("en3d"); }
  }
  quitar() { this.turno = -1; this.tres?.quitar(); }
  async andar() {
    const turno = (this.turno = (this.turno ?? 0) + 1);
    this.el.classList.add("andando");
    for (let n = 1; n <= 7; n++) {
      if (turno !== this.turno || !this.el.isConnected) return;
      this.dibujo.querySelectorAll(".flecha").forEach((g) => g.classList.toggle("activa", Number(g.dataset.paso) === n));
      [...this.lista.children].forEach((li, i) => li.classList.toggle("activa", i === n - 1));
      this.tres?.paso(n); const camino = this.dibujo.querySelector(`[data-paso="${n}"] path`), largo = this.tres ? 0 : camino.getTotalLength();
      if (!quieto() && !this.tres) camino.animate([{ strokeDasharray: largo, strokeDashoffset: largo }, { strokeDasharray: largo, strokeDashoffset: 0 }], { duration: 700, easing: "ease-in-out" });
      await esperar(n === 4 ? 2200 : 1500);
    }
    if (turno !== this.turno) return;
    this.tres?.paso(0); this.el.classList.remove("andando");
    this.el.querySelectorAll(".activa").forEach((x) => x.classList.remove("activa"));
  }
}

const PIPA_DE_EJEMPLO = 180_000;   // centavos

// La curva del precio, para una casa de 1,000, 2,000 o 3,000 litros.
function curvaDeEjemplo() {
  const hueco = h("div");
  const poner = (mios) => hueco.replaceChildren(new CurvaPrecio({ precio: 180_000, capacidad: 10_000, mios, juntos: 8000 }).el);
  poner(2000);
  return h("div", { class: "con-curva" }, h("p", {}, "Es una pipa de 10,000 litros que cuesta $1,800. ¿Cuántos litros quieres tú?"),
    h("div", { class: "opciones", role: "radiogroup", "aria-label": "Tus litros" }, [1000, 2000, 3000].map((n) => h("label", {}, h("input", { type: "radio", name: "mios", checked: n === 2000, onchange: () => poner(n) }), h("span", {}, litros(n))))), hueco);
}

export function comoFunciona() {
  const recorrido = new Recorrido(), volver = h("div", { class: "botones" });
  const pagina = { el: h("article", { class: "ancho texto" }, h("h1", {}, "Cómo funciona"),
    h("ol", { class: "pasos" }, [
      ["Pides tus litros", "Dices cuánta agua necesitas, cuánta te cabe y a qué hora puedes recibirla. Ves lo máximo que pagarías."],
      ["Se llena la pipa", "PipaJunta junta los pedidos cercanos y calcula la ruta. Si alguien cancela, entra una casa de la lista de espera y la ruta se vuelve a calcular."],
      ["Pagas al llegar la pipa", "El pipero confirma los litros que te caben. Pagas con un QR de CoDi, con un cobro que llega a tu celular o con un enlace, si paga alguien más."],
      ["Se descarga", "Cuando se confirma tu pago, la pantalla cambia sola y el pipero puede descargar."]].map(([t, x]) => h("li", {}, h("h2", {}, t), h("p", {}, x)))),
    h("section", { class: "ancha" }, h("h2", {}, "El dinero va del vecino al pipero; PipaJunta solo recibe el aviso"),
      h("p", {}, "PipaJunta nunca junta ni guarda el dinero de los vecinos. En uso real, cada pipero cobraría en su propia cuenta. " + (LOCAL ? "Esta versión no cobra; en la que tiene servidor, cada pago de $0.01 llega a una cuenta de pruebas y no se devuelve." : "En esta demo, cada pago de $0.01 llega a una cuenta de pruebas y no se devuelve.")),
      h("div", { class: "botones" }, boton("Ver el recorrido paso a paso", () => { recorrido.andar(); }, "", icono("dinero"))), recorrido.el),
    h("h2", {}, "Cómo se calcula el precio"),
    h("p", {}, "El precio de la pipa se divide entre los litros confirmados. Tu precio máximo se calcula con la pipa al 80% de su carga: si se llena más, pagas menos. Desde que la pipa llega a la primera casa, el precio por litro ya no cambia."),
    curvaDeEjemplo(),
    h("h2", {}, "Cómo se arma la ruta"),
    h("p", {}, "Primero se busca entregar la mayor cantidad de litros y después recorrer menos. Ninguna pipa lleva más de lo que le cabe, se respeta el horario de cada casa y las pipas grandes no entran a calles angostas. Una casa pagada ya no se mueve."),
    h("p", {}, h("a", { href: "/laboratorio" }, "Pruébalo con otra colonia"), " o ", h("a", { href: "/reto" }, "intenta ganarle con tu propia ruta"), "."),
    h("h2", {}, "Por qué CoDi y no efectivo o tarjeta"),
    h("dl", { class: "datos-personales formas" }, [
      ["Efectivo", `El pipero anda por la calle con ${pesos(PIPA_DE_EJEMPLO)} o más, alguien tiene que juntarlos casa por casa y nadie trae cambio.`],
      ["Tarjeta", ["La terminal se queda una parte: con ", h("a", { href: "https://www.mercadopago.com.mx/blog/comisiones-point-mercado-pago-mexico", target: "_blank", rel: "noopener" }, "3.50% más IVA"), `, de una pipa de ${pesos(PIPA_DE_EJEMPLO)} se van ${pesos(comisionTarjeta(PIPA_DE_EJEMPLO))}.`]],
      ["CoDi", `Llegan los ${pesos(PIPA_DE_EJEMPLO)} completos a la cuenta del pipero, en el momento, y cada casa se queda con su comprobante.`]].map(([que, como]) => h("div", {}, h("dt", {}, que), h("dd", {}, como)))),
    h("h2", {}, "Cómo se paga con CoDi por primera vez"),
    ...primeraVez(),
    h("h2", {}, "Por qué no se puede hacer trampa"),
    h("p", {}, "El servidor calcula el monto, revisa la firma de cada aviso y solo enseña los pedidos de tu sesión. ", h("a", { href: "/trampas" }, "Intenta engañarlo"), "."),
    h("h2", {}, "Qué es ficticio en esta demo"),
    h("p", {}, `Las casas, las pipas, los precios y los puntos del mapa son inventados. Las distancias son estimadas en línea recta, con un ajuste por las calles. ${LOCAL ? "Esta versión no cobra: el pago real con CoDi se hace en la versión con servidor." : "El cobro CoDi y su confirmación son reales."}`),
    h("p", {}, "La demo no vende ni entrega agua. En uso real, solo podrían darse de alta piperos con sus permisos vigentes."),
    h("h2", {}, "Con qué está hecha"),
    h("p", {}, "Se construyó durante el Hackatón México 2026 y usa CoDi con el API de pey. También usa FastAPI, OR-Tools, Three.js, GSAP, Leaflet, mapas de OpenStreetMap, la tipografía Barlow, qrcode-generator y Standard Webhooks, cada uno con su licencia."),
    volver),
  montar: () => recorrido.traer(), quitar: () => recorrido.quitar(),
  pintar() { cambiar(volver, enlace("Volver a la demo", "/viaje", "principal")); } };
  cambiar(volver, boton("Probar la demo", async () => { await conDemo(); await ir("/viaje"); }, "principal"));
  return pagina;
}

// ---------- privacidad ----------

const DATOS = LOCAL ? [
  ["Los pedidos de tu demo", "Litros, horario, tipo de calle, indicaciones y el punto que marcas. Sirven para armar la ruta.", "A las 24 horas, o cuando borras tu sesión."],
  ["Tus ajustes y tus cuentas", "Lo que escribes en las herramientas y cómo prefieres ver la app.", "Cuando los borras aquí abajo."],
] : [
  ["Los pedidos de tu demo", "Litros, horario, tipo de calle, indicaciones y el punto que marcas. Sirven para armar la ruta.", "A las 24 horas, o cuando borras tu sesión."],
  ["Una cookie", "Identifica tu demo en este navegador. No sirve para publicidad ni para seguirte.", "A las 24 horas."],
  ["De cada pago", "Folio, identificador de la transacción, monto y hora. Son el comprobante del cobro.", "Se conservan mientras la demo esté en línea."],
  ["Tu número de celular", "Solo si pides que el cobro llegue a tu banco. Se le manda a pey en ese momento.", "No se guarda."],
  ["Tu voz", "Solo si tocas «Hablar» al pedir agua. Tu navegador la convierte en texto; en Chrome lo hace un servicio de Google. PipaJunta no recibe el audio.", "No se guarda."],
  ["Tu dirección IP", "Para evitar que alguien abuse de los cobros.", "Está un rato en memoria y no se guarda en la base de datos."],
];

// Lo que la app escribe en este navegador, con palabras que se entienden.
const EN_EL_APARATO = { ajustes: "Tus ajustes", ultima: "La última ruta que viste", info: "Precios y horarios de la demo", laboratorio: "Tu última prueba del laboratorio", cuentas: "Tus cuentas del reparto",
  deposito: "El tamaño de tu tinaco o cisterna", personas: "Cuántas personas son en tu casa", reto: "Tus marcas del reto", documentos: "Lo que escribiste en los documentos", turnos: "Los turnos de tus vecinos", "turnos-t": "Las tareas de los turnos", "turnos-d": "Las deudas entre vecinos", semana: "Tus pipas de la semana", "semana-pipa": "Los litros de tu pipa semanal",
  bitacora: "Tu bitácora del agua", mision: "La misión que elegiste en el juego", misiones: "Tus misiones terminadas", uso: "Cuánta agua gastan en tu casa", servidor: "Los pedidos y las pipas de tu demo", graficos: "La calidad del 3D", "sin-guia": "Que cerraste la guía", "cambio-visto": "El último aviso que cerraste" };
function enEsteAparato() {
  const lugar = h("div", { class: "pila" });
  const claves = () => { try { return Object.keys(localStorage).filter((k) => k.startsWith("pipajunta-")); } catch { return []; } };
  const pintar = () => cambiar(lugar, claves().length ? [
    h("ul", {}, [...new Set(claves().map((k) => EN_EL_APARATO[k.slice(10)] ?? "Lo último que pusiste en el Estudio"))].map((t) => h("li", {}, t))),
    boton("Borrar lo de este aparato", () => { claves().forEach((k) => localStorage.removeItem(k)); pintar(); avisar("Se borró lo que estaba guardado en este aparato.", "bien"); })]
    : h("p", {}, "Ahorita no hay nada guardado en este aparato."));
  pintar();
  return lugar;
}

export const privacidad = () => ({ el: h("article", { class: "ancho texto" }, h("h1", {}, "Aviso de privacidad"),
  h("p", { class: "entrada" }, `PipaJunta es una demo. No te pide nombre, correo ni domicilio: en el mapa marca un punto cualquiera, no tu casa.${LOCAL ? " En esta versión todo se queda en tu aparato: no hay servidor, cookies ni cobros." : ""}`),
  h("h2", {}, "Qué datos usa, para qué y cuándo se borran"),
  h("dl", { class: "datos-personales" }, DATOS.map(([que, para, cuando]) => h("div", {}, h("dt", {}, que), h("dd", {}, para), h("dd", { class: "cuando" }, icono("reloj"), cuando)))),
  !LOCAL && h("h2", {}, "Qué no guarda"),
  !LOCAL && h("p", {}, "El aviso de pago trae la CLABE de quien paga. PipaJunta no la guarda ni la escribe en ningún registro."),
  h("h2", {}, "En este aparato"),
  h("p", {}, "Esto no sale de tu navegador. Sirve para que la app se acuerde de ti y para ver la última ruta sin señal."),
  enEsteAparato(),
  h("h2", {}, "Quién más recibe datos"),
  h("p", {}, LOCAL ? "Nadie. Si mandas algo por WhatsApp o lo compartes, eso lo recibe quien tú elijas." : "Los cobros se crean con el servicio de pey y los pagos pasan por tu banco. El mapa en 3D se dibuja en tu aparato. Si no puede con el 3D, carga imágenes de OpenStreetMap, que recibe tu dirección IP."),
  h("h2", {}, "Tus datos son tuyos"),
  h("p", {}, `Puedes descargar todo lo que ${LOCAL ? "se guarda" : "el servidor guarda"} de tu demo, o borrarlo en este momento.`),
  h("div", { class: "botones" }, boton("Descargar mis datos", async () => {
    const r = await pedir("GET", "/api/mis-datos");
    descargar("mis-datos-pipajunta.json", new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }));
  }, "", icono("bajar")), boton("Borrar mi sesión", async () => {
    try { await pedir("DELETE", "/api/demo"); } catch (e) { if (e.codigo !== 404) throw e; }
    olvidar();
    await ir("/");
    document.getElementById("voz").textContent = "Tu sesión se borró.";
  }, "peligro"))) });

// ---------- comprobar un recibo ----------

export function verificar() {
  const cuerpo = h("div", { "aria-live": "polite" });
  const q = Object.fromEntries(["f", "m", "t", "l", "c"].map((k) => [k, parametro(k)]));
  const listo = Object.values(q).every(Boolean);
  return {
    el: h("article", { class: "ancho texto" }, h("h1", {}, "Comprobar un recibo"), cuerpo),
    async montar() {
      if (!listo) {
        const caja = h("textarea", { id: "recibo-pegado", rows: "3", maxlength: "2000", autocomplete: "off", spellcheck: false });
        cambiar(cuerpo, h("p", { class: "entrada" }, "Cada recibo trae un código. Escanéalo con la cámara de tu celular y aquí verás si es auténtico."),
          h("div", { class: "campo" }, h("label", { for: caja.id }, "¿Te lo mandaron por mensaje? Pégalo aquí"), caja),
          boton("Comprobar", () => {
            const busca = caja.value.match(/\/verificar\?(\S+)/)?.[1], llegan = new URLSearchParams(busca ?? "");
            if (!["f", "m", "t", "l", "c"].every((k) => llegan.get(k))) { caja.focus(); throw new Error("Ese texto no trae el enlace de un recibo de PipaJunta."); }
            return ir(`/verificar?${llegan}`);
          }, "principal"));
        return;
      }
      cambiar(cuerpo, h("p", {}, "Revisando…"));
      let ok;
      try { ok = (await pedir("GET", `/api/verificar?${new URLSearchParams(q)}`)).autentico; }
      catch (e) { if (e.codigo !== 422) { cambiar(cuerpo, h("p", {}, e.message), boton("Intentar otra vez", () => this.montar(), "principal")); return; } ok = false; }
      cambiar(cuerpo, ok ? [
        h("div", { class: "listo" }, icono("listo"), h("p", {}, "Recibo auténtico")),
        datos([["Folio", q.f], ["Cobro real", pesos(Number(q.m))], ["Litros del ejemplo", litros(Number(q.l))], ["Hora del pago", new Date(Number(q.t) * 1000).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" })]]),
        h("p", { class: "nota" }, "Este pago sí se confirmó en PipaJunta. Los litros son ficticios y el cobro de la demo fue real."),
      ] : [h("p", { class: "alto" }, icono("alerta"), "Este recibo no es auténtico o alguien cambió sus datos."), h("p", {}, "Pide que te lo manden otra vez desde PipaJunta.")]);
    },
  };
}

// ---------- estado del servicio ----------

export function estado() {
  const cuerpo = h("div", { "aria-live": "polite" });
  if (LOCAL) return { el: h("article", { class: "ancho texto" }, h("h1", {}, "Estado del servicio"), h("ul", { class: "revision" }, [["bien", "listo", "La app funciona completa en tu aparato", "Pedidos, rutas, pipas, 3D, juegos, cuentas y documentos."], ["bien", "listo", "Tu demo se guarda sola en este navegador", "Dura 24 horas o hasta que la borres."], ["pendiente", "reloj", "El cobro CoDi no está conectado aquí", "Necesita la llave del API, que solo puede vivir en el servidor. Esta versión no cobra ni inventa pagos."]].map(([c, i, t, d]) => h("li", { class: c }, icono(i), h("div", {}, h("strong", {}, t), h("span", {}, d)))))) };
  let sigue = true, firma;
  const renglon = (bien, texto, detalle) => h("li", { class: bien ? "bien" : bien === null ? "pendiente" : "falta" }, icono(bien ? "listo" : bien === null ? "reloj" : "alerta"), h("div", {}, h("strong", {}, texto), detalle && h("span", {}, detalle)));
  async function revisar() {
    while (sigue) {
      try {
        const e = await pedir("GET", "/api/estado"), hace = (t) => `a las ${reloj(t * 1000)}`;
        const { ahora: _a, ...fijo } = e;
        if (JSON.stringify(fijo) !== firma) {
          firma = JSON.stringify(fijo);
          cambiar(cuerpo, h("ul", { class: "revision" },
            renglon(true, "La app y la base de datos funcionan"),
            renglon(e.llave, e.llave ? "La llave del API está puesta" : "Falta la llave del API", !e.llave && "Se pone en Railway, en la variable PEY_API_KEY."),
            renglon(e.secreto, e.secreto ? "El secreto del aviso está puesto" : "Falta el secreto del aviso", !e.secreto && "Se pone en Railway, en la variable PEY_WEBHOOK_SECRET."),
            renglon(e.ultimo_aviso ? true : null, e.ultimo_aviso ? `El último aviso de pey llegó ${hace(e.ultimo_aviso)}` : "Todavía no llega ningún aviso de pey", !e.ultimo_aviso && "Aparece aquí después del primer pago real."),
            e.firmas_invalidas > 0 && renglon(false, `${plural(e.firmas_invalidas, "aviso llegó", "avisos llegaron")} con una firma que no coincide`, `El último, ${hace(e.ultima_invalida)}. Si era de pey, revisa que PEY_WEBHOOK_SECRET sea el secreto de este webhook.`),
            e.error_api && renglon(false, `La última falla de pey fue un error ${e.error_api}`, `Pasó ${hace(e.error_api_en)}. ${e.error_api === 401 || e.error_api === 403 ? "Revisa PEY_API_KEY." : e.error_api === 429 ? "Se llegó al límite de consultas." : ""}`),
            e.pagos > 0 && renglon(true, `${plural(e.pagos, "pago confirmado", "pagos confirmados")} en total`),
            e.mediana_ms !== null && renglon(true, `Cada aviso se revisa y se guarda en ${e.mediana_ms < 1 ? "menos de 1 milésima" : plural(e.mediana_ms, "milésima", "milésimas")} de segundo`, `Es la mediana de ${plural(e.avisos_medidos, "pago real", "pagos reales")}.`)),
            h("h2", {}, "Dirección para los avisos de pago"), h("p", {}, "Va en portal.pey.mx, en la sección Desarrollador, al crear el webhook de la llave. Si te pide elegir eventos, marca los de pago con QR, con notificación y con enlace."),
            h("div", { class: "copiar" }, h("code", {}, e.webhook), boton("Copiar", () => copiar(e.webhook))));
        }
      } catch (x) { firma = null; cambiar(cuerpo, h("p", { class: "alto" }, icono("alerta"), x.message)); }
      await esperar(5000);
    }
  }
  return { el: h("article", { class: "ancho texto" }, h("h1", {}, "Estado del servicio"), cuerpo), montar: () => { revisar(); }, quitar: () => { sigue = false; } };
}

// A donde regresa pey a quien pagó con un enlace. No se da nada por pagado aquí: eso solo lo hace el aviso firmado.
export function gracias() {
  const pago = parametro("pago") !== "no", mas = h("div", { class: "botones" }, enlace("Conocer PipaJunta", "/"));
  return {
    el: h("article", { class: "ancho texto" }, h("h1", {}, pago ? "Gracias" : "No se hizo el pago"),
      h("p", { class: "entrada" }, pago ? "Si tu banco confirmó el pago, la pantalla de la casa cambia sola en unos segundos. Ya puedes cerrar esta página."
        : "No se te cobró nada. Puedes volver a abrir el enlace que te mandaron mientras siga vigente."), mas),
    pintar() { cambiar(mas, enlace("Ver mi pedido", "/pagar", "principal")); },
  };
}

export const noExiste = () => ({ el: h("div", { class: "ancho texto" }, h("h1", {}, "Esta página no existe"), h("p", {}, "Revisa la dirección o empieza desde el inicio."), h("div", { class: "botones" }, enlace("Ir al inicio", "/", "principal"))) });
