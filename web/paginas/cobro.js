// 4 y 5. En la puerta y Pagar: el pipero a la izquierda y el vecino a la derecha.
import { avisar, compartirImagen, copiar, dialogo, etiqueta, h, icono, litros, numero, pedir, pesos, porLitro, porWhatsApp } from "../util.js";
import { ahoraServidor, app, boton, cambiar, casas, datos, enlace, hacer, ir, parametro, recibir, viajeDe } from "../nucleo.js";
import { confirmacion, Mensajes, primeraVez, siCambia } from "../piezas.js";
import { pantallaEncendida } from "../pantalla.js";
import { dibujarQR, imagenQR } from "../qr.js";
import { CasaDibujo } from "../casa.js";
import { Guia } from "../guia.js";
import { invitar } from "../invitar.js";
import { Pipa } from "../pipa.js";

const ABIERTOS = ["en_puerta", "cobrando", "qr_vencido", "en_revision", "pagado"];

// La casa de la dirección; si no hay, la que está en curso o la siguiente.
export function elegido(e) {
  return casas(e).find((p) => p.id === Number(parametro("p"))) ?? casas(e).find((p) => ABIERTOS.includes(p.estado))
    ?? e.viajes.map((v) => v.paradas.find((p) => p.estado === "asignado")).find(Boolean) ?? casas(e)[0];
}

export function cobro(cual) {
  const guia = new Guia(), pipa = new Pipa({ chica: true }), chatPipero = new Mensajes("pipero"), chatVecino = new Mensajes("vecino");
  const cuerpoIzq = h("div", { class: "pila" }), cuerpoDer = h("div", { class: "pila" }), tiempo = h("strong", { class: "tiempo" }), titulo = h("h1");
  const marco = h("div", { class: "marco-casa chica" }), siIzq = siCambia(), siDer = siCambia();
  let ajuste = null, deQuien = null, antes = null, metodo = "qr", qrTexto = null, qrEl = null, vence = 0, dibujo, dibujada;

  const telefono = h("input", { id: "telefono", type: "tel", inputmode: "numeric", autocomplete: "tel-national", maxlength: "14", placeholder: "10 dígitos", "data-clave": "telefono" });
  const mandarCelular = (p, texto = "Mandar el cobro a mi celular") => boton(texto, async () => {
    const t = telefono.value.replace(/\D/g, "");
    if (t.length !== 10) { telefono.focus(); throw new Error("Escribe los 10 dígitos de tu celular."); }
    recibir(await pedir("POST", `/api/pedidos/${p.id}/cobro-celular`, { telefono: t }));
  }, "principal");

  const izq = h("section", { class: "panel pipero", "aria-label": "Pantalla del pipero" }, h("p", { class: "quien" }, icono("pipa"), "Pipero"), pipa.el, cuerpoIzq, chatPipero.el);
  const der = h("section", { class: "panel vecino", "aria-label": "Pantalla del vecino" }, h("p", { class: "quien" }, icono("casa"), "Vecino"), cuerpoDer, chatVecino.el);

  const contar = () => {
    const s = Math.max(0, Math.round((vence * 1000 - ahoraServidor()) / 1000));
    tiempo.textContent = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "Revisando si ya pagaste…";
  };
  const reloj = setInterval(contar, 500);
  const generar = (texto, p) => {
    const b = boton(texto, async () => { recibir(await pedir("POST", `/api/pedidos/${p.id}/cobro`, { litros: ajuste ?? p.litros })); }, "principal");
    b.disabled = !app.info.cobro_listo;
    return b;
  };
  let revisado = 0;
  const revisar = (p) => boton("Ya pagué, revisar ahora", async () => {
    if (Date.now() - revisado < 6000) { avisar("Acabamos de revisar. Espera unos segundos."); return; }
    revisado = Date.now();
    const { encontrado } = await hacer("POST", `/api/pedidos/${p.id}/revisar`);
    if (!encontrado) avisar("Todavía no llega tu pago. Seguimos revisando y la pantalla cambia sola.");
  });

  // ---------- pipero ----------

  function ladoPipero(p, v) {
    const puede = p.estado === "en_puerta" || p.estado === "qr_vencido", real = pesos(app.info.cobro_real_centavos);
    const l = ajuste ?? p.litros, total = l === p.litros ? p.total : Math.min(p.precio_max, Math.round(v.precio_litro * 100 * l));
    const paso = (signo, n) => {
      const b = h("button", { type: "button", class: "paso", "data-clave": signo, "aria-label": `${n > 0 ? "Subir" : "Bajar"} 100 litros`,
        onclick: () => { ajuste = Math.min(p.litros_pedidos, Math.max(100, (ajuste ?? p.litros) + n)); pagina.pintar(app.estado); } }, signo);
      b.disabled = n > 0 ? l >= p.litros_pedidos : l <= 100;
      return b;
    };
    const n = v.paradas.findIndex((x) => x.id === p.id) + 1, siguiente = v.paradas.find((x) => x.estado === "asignado");
    return [
      h("div", { class: "linea" }, h("p", { class: "nota" }, `${v.pipa}, parada ${n} de ${v.paradas.length}`), etiqueta(p.estado)),
      puede ? h("div", { class: "ajuste" }, h("p", {}, "Litros que caben"), h("div", {}, paso("−", -100), h("output", {}, numero(l)), paso("+", 100)), h("p", { class: "nota" }, `Pidió ${litros(p.litros_pedidos)}.`))
        : h("p", { class: "cifra" }, litros(p.litros)),
      p.indicaciones.length > 0 && p.estado !== "descargado" && h("ul", { class: "indicaciones" }, p.indicaciones.map((i) => h("li", {}, app.info.indicaciones[i]))),
      datos([["Precio por litro", porLitro(v.precio_litro)], ["Total del ejemplo", pesos(total)]]),
      p.estado === "asignado" && boton("Llegó la pipa", () => hacer("POST", `/api/pedidos/${p.id}/llegada`), "llego"),
      p.estado === "en_puerta" && generar("Generar cobro", p),
      p.estado === "qr_vencido" && generar("Generar otro QR", p),
      puede && h("p", { class: "nota" }, app.info.cobro_listo ? `Se genera un cobro CoDi real de ${real}, que no se devuelve.` : "El cobro todavía no está conectado en esta demo."),
      puede && app.info.video_url && h("a", { class: "boton", href: app.info.video_url, target: "_blank", rel: "noopener" }, "Ver un pago real grabado"),
      p.estado === "cobrando" && h("p", { class: "nota" }, "Espera a que pague el vecino. La descarga se habilita sola cuando llegue su pago."),
      p.estado === "cobrando" && enlace("Enseñar el QR al vecino", `/pagar?p=${p.id}`, "principal solo-celular"),
      p.estado === "en_revision" && h("p", { class: "alto" }, icono("alerta"), "No descargues. El monto que llegó no coincide."),
      p.estado === "pagado" && h("p", { class: "permiso" }, icono("listo"), `Pagado, descargar ${litros(p.litros)}`),
      p.estado === "pagado" && boton("Terminar descarga", async () => { await hacer("POST", `/api/pedidos/${p.id}/descarga`); await ir(`/recibo?p=${p.id}`); }, "pagado"),
      p.estado === "descargado" && siguiente && enlace(`Seguir a la casa ${siguiente.casa}`, `/puerta?p=${siguiente.id}`, "llego"),
    ];
  }

  // ---------- vecino ----------

  function pagar(p, v) {
    const formas = [["qr", "QR", "qr", p.cobro], ["celular", "Celular", "celular", p.cobro_celular], (app.info.enlace_listo || p.cobro_enlace) && ["enlace", "Enlace", "enlace", p.cobro_enlace]].filter(Boolean);
    const vigente = formas.find(([clave]) => clave === metodo)?.[3], c = vigente ?? formas.find((f) => f[3])[3];
    vence = c.vence;
    contar();
    const espera = h("p", { class: "vence" }, "Este cobro vence en ", tiempo);
    return [
      h("div", { class: "a-pagar" }, h("p", {}, "Cobro real de esta demo"), h("p", { class: "total" }, pesos(c.monto))),
      h("div", { class: "metodos", role: "group", "aria-label": "Cómo quieres pagar" }, formas.map(([clave, texto, dibujo]) =>
        h("button", { type: "button", "aria-pressed": String(metodo === clave), "data-clave": `metodo-${clave}`, onclick: () => elegir(clave) }, icono(dibujo), texto))),
      ...({ qr: porQR, celular: porCelular, enlace: porEnlace })[metodo](p, espera),
      revisar(p),
      app.info.video_url && h("a", { class: "boton", href: app.info.video_url, target: "_blank", rel: "noopener" }, "Ver un pago real grabado"),
      datos([["Total del ejemplo", pesos(c.total_ejemplo)], ["Son", `${litros(c.litros)} a ${porLitro(v.precio_litro)}`]]),
      h("p", { class: "nota" }, `Pagas ${pesos(c.monto)} de verdad y no se devuelve. El total del ejemplo no se cobra.`),
    ];
  }
  const elegir = (clave) => { metodo = clave; pagina.pintar(app.estado); };

  function porQR(p, espera) {
    if (!p.cobro) return [h("p", {}, "El QR ya venció. El cobro que mandaste de otra forma sigue vigente."), generar("Generar otro QR", p)];
    if (qrTexto !== p.cobro.qr) { qrTexto = p.cobro.qr; qrEl = dibujarQR(qrTexto, "Código QR de CoDi para pagar"); }
    return [qrEl, espera, h("p", {}, "Escanea este QR con la app de tu banco. Esta pantalla cambia sola cuando llegue tu pago."),
      boton("Ver el QR más grande", () => dialogo(`Casa ${p.casa}: paga ${pesos(p.cobro.monto)}`, dibujarQR(p.cobro.qr, "Código QR de CoDi para pagar", "qr enorme")).classList.add("grande"), "discreto"),
      h("details", { class: "ayuda" }, h("summary", {}, "¿Es tu primera vez con CoDi?"), h("div", { class: "pila" }, primeraVez())),
      h("details", { class: "ayuda" }, h("summary", {}, "¿Vas a pagar con este mismo aparato?"),
        h("div", { class: "pila" }, h("p", {}, "No puedes escanear tu propia pantalla, pero tienes estas opciones:"),
          boton("Mandarlo a mi celular", () => { elegir("celular"); telefono.focus(); }, "", icono("celular")),
          app.info.enlace_listo && boton("Pagar con un enlace", () => elegir("enlace"), "", icono("enlace")),
          boton("Abrir la demo en otra pantalla", () => invitar("Abre la demo en otra pantalla"), "", icono("compartir")),
          boton("Mandar el QR como imagen", async () => compartirImagen(`cobro-casa-${p.casa}.png`, await imagenQR(p.cobro.qr), `Cobro de la casa ${p.casa}`), "", icono("qr")),
          h("p", { class: "nota" }, "La imagen sirve si la app de tu banco lee códigos desde tus fotos.")))];
  }
  function porCelular(p, espera) {
    if (p.cobro_celular) return [
      h("div", { class: "enviado" }, icono("celular"), h("p", {}, h("strong", {}, "Te mandamos el cobro."), " Ábrelo en la app de tu banco y autorízalo. Esta pantalla cambia sola cuando llegue tu pago.")), espera,
      h("details", { class: "ayuda" }, h("summary", {}, "¿No te llegó?"), h("div", { class: "pila" },
        h("p", {}, "Revisa que tu banco tenga CoDi activado con ese número. También puedes pagar con el QR."),
        h("label", { for: "telefono" }, "Tu número de celular"), telefono, mandarCelular(p, "Mandarlo otra vez")))];
    return [h("div", { class: "campo" }, h("label", { for: "telefono" }, "Tu número de celular"), telefono,
      h("p", { class: "nota" }, "Te llega una notificación de CoDi a la app de tu banco. Usa solo tu propio número: se manda a pey para este cobro y no se guarda.")), mandarCelular(p)];
  }
  function porEnlace(p, espera) {
    const c = p.cobro_enlace;
    if (!c) return [h("div", { class: "enviado" }, icono("enlace"), h("p", {}, h("strong", {}, "¿Paga alguien más?"), " Crea un enlace y mándaselo por mensaje. No tiene que estar en la casa ni tener PipaJunta.")),
      boton("Crear enlace de pago", async () => { recibir(await pedir("POST", `/api/pedidos/${p.id}/cobro-enlace`)); }, "principal")];
    const texto = `Paga aquí el agua de la casa ${p.casa}. Es un cobro real de ${pesos(c.monto)} de la demo de PipaJunta y no se devuelve:`;
    return [h("div", { class: "enviado" }, icono("enlace"), h("p", {}, h("strong", {}, "El enlace está listo."), " Ábrelo aquí o mándalo a quien vaya a pagar. Esta pantalla cambia sola cuando llegue el pago.")), espera,
      h("a", { class: "boton principal", href: c.url, target: "_blank", rel: "noopener" }, "Abrir el enlace de pago"),
      h("a", { class: "boton", href: porWhatsApp(`${texto} ${c.url}`), target: "_blank", rel: "noopener" }, icono("mensaje"), "Mandar por WhatsApp"),
      boton("Copiar enlace", () => copiar(c.url), "discreto")];
  }

  function panelListo(p, nuevo) {
    const el = h("div", { class: "listo" + (nuevo ? " nuevo" : "") }, icono("listo"), h("p", {}, p.estado === "pagado" ? `Pagado, descargar ${litros(p.litros)}` : `Se descargaron ${litros(p.litros)}`));
    if (nuevo) setTimeout(() => el.classList.remove("nuevo"), 1500);   // la animación es solo para el momento en que llega el pago
    return el;
  }

  function ladoVecino(p, v) {
    const nuevo = p.estado === "pagado" && antes === `${p.id}cobrando`;
    switch (p.estado) {
      case "pagado": case "descargado": return [
        panelListo(p, nuevo),
        h("p", {}, `Se recibieron ${pesos(p.pago.monto)}. Folio ${p.pago.folio}.`),
        p.duplicados > 0 && h("p", { class: "nota" }, "Llegó otro pago de este mismo pedido y quedó registrado como duplicado."),
        p.estado === "pagado" && enlace("Ir a descargar", `/puerta?p=${p.id}`, "llego solo-celular"),
        enlace("Ver recibo", `/recibo?p=${p.id}`),
        h("details", { class: "ayuda" }, h("summary", {}, "Así se confirmó este pago"), confirmacion(p))];
      case "en_revision": return [h("p", { class: "alto" }, icono("alerta"), "Llegó un pago con otro monto. La descarga queda detenida hasta revisarlo.")];
      case "cobrando": return pagar(p, v);
      case "qr_vencido": return [h("p", { class: "alto" }, icono("reloj"), "Este QR venció. Genera otro para pagar."), generar("Generar otro QR", p), revisar(p)];
      default: return [h("div", { class: "a-pagar" }, h("p", {}, "Total del ejemplo"), h("p", { class: "total" }, pesos(p.total))),
        h("p", {}, p.estado === "asignado" ? "La pipa todavía no llega a esta casa." : "La pipa ya llegó. El cobro aparece aquí cuando el pipero confirme los litros que caben."),
        enlace("Ver mi seguimiento", `/casa?p=${p.id}`)];
    }
  }

  const pestanas = h("nav", { class: "pestanas", "aria-label": "Quién eres" },
    h("a", { href: "/puerta", "aria-current": cual === "puerta" && "page" }, icono("pipa"), "Pipero"), h("a", { href: "/pagar", "aria-current": cual === "pagar" && "page" }, icono("casa"), "Vecino"));
  const pagina = {
    el: h("div", { class: `ancho cobro ver-${cual}` }, guia.el, h("div", { class: "cobro-cabeza" }, h("div", {}, h("a", { class: "volver", href: "/viaje" }, icono("volver"), "Viajes"), titulo), marco), pestanas, h("div", { class: "paneles" }, izq, der)),
    pintar(e) {
      const p = elegido(e), esperando = e.espera.find((x) => x.id === Number(parametro("p")));
      if (esperando || !p) { ir(esperando ? `/casa?p=${esperando.id}` : "/viaje"); return; }
      const v = viajeDe(e, p);
      guia.pintar(e);
      if (deQuien !== p.id + p.estado) { deQuien = p.id + p.estado; ajuste = null; if (p.estado !== "cobrando") metodo = "qr"; }
      titulo.textContent = `Casa ${p.casa}`;
      pagina.el.classList.toggle("pagando", cual === "pagar" && ["cobrando", "pagado"].includes(p.estado));
      pipa.pintar(v.paradas, v.capacidad);
      if (dibujada !== p.id) {
        dibujada = p.id;
        dibujo = new CasaDibujo({ numero: p.casa, cisterna: p.indicaciones.includes("cisterna") });
        marco.replaceChildren(dibujo.el);
      }
      dibujo.poner(p.estado === "descargado" ? 0.95 : 0.15, true);
      const comun = [p, v.precio_litro, v.paradas.map((x) => x.estado), app.info.cobro_listo, ajuste];
      siIzq(comun, () => cambiar(cuerpoIzq, ladoPipero(p, v)));
      siDer([comun, metodo], () => cambiar(cuerpoDer, ladoVecino(p, v)));
      if (p.estado !== "cobrando" && antes?.endsWith("cobrando")) document.querySelector(".qr.enorme")?.closest("dialog").close();   // ya no hay nada que escanear
      pantallaEncendida(p.estado === "cobrando");
      antes = p.id + p.estado;
      chatPipero.pintar(p);
      chatVecino.pintar(p);
      [...pestanas.children].forEach((a, i) => a.setAttribute("href", `/${i ? "pagar" : "puerta"}?p=${p.id}`));
    },
    quitar() { clearInterval(reloj); pantallaEncendida(false); },
  };
  return pagina;
}
