// Panel del pipero: su siguiente parada, su avance, retrasos y el corte del día.
import { avisar, dialogo, etiqueta, h, hora, icono, litros, numero, pesos, pesosCortos, plural, porLitro } from "../util.js";
import { app, boton, cambiar, enlace, hacer, ir, parametro, reemplazar } from "../nucleo.js";
import { Cambios, comisionTarjeta, enGoogleMaps, porSalir, siCambia } from "../piezas.js";
import { pantallaEncendida } from "../pantalla.js";
import { Pipa } from "../pipa.js";

const ABIERTOS = ["en_puerta", "cobrando", "qr_vencido", "en_revision", "pagado"];
const CARGA_MINIMA = 80;

function ofrecerPipa() {
  const f = { capacidad: 3000, precio: 500, angosta_ok: true, inicio: 10 * 60 };
  const aviso = h("p", { class: "nota", "aria-live": "polite" });
  const campo = (clave, texto, atributos) => {
    const i = h("input", { id: `pipa-${clave}`, type: "number", inputmode: "numeric", ...atributos });
    i.value = f[clave];
    i.addEventListener("input", () => { f[clave] = Number(i.value); revisar(); });
    return h("div", { class: "campo" }, h("label", { for: i.id }, texto), i);
  };
  const horas = h("select", { id: "pipa-inicio", onchange: (e) => (f.inicio = Number(e.target.value)) }, Array.from({ length: 11 }, (_, i) => (i + 7) * 60).map((m) => h("option", { value: String(m), selected: m === f.inicio }, hora(m))));
  const listo = boton("Ofrecer esta pipa", async () => { await hacer("POST", "/api/pipas", f); d.close(); document.querySelector(".hueco-cambio")?.scrollIntoView({ block: "nearest" }); }, "principal");
  function revisar() {
    const bien = f.capacidad >= 3000 && f.capacidad <= 20000 && f.capacidad % 500 === 0 && f.precio >= 300 && f.precio <= 8000 && Number.isInteger(f.precio);
    const minimo = f.precio / f.capacidad / (CARGA_MINIMA / 100), aceptan = app.info.precio_max_litro / 100;
    listo.disabled = !bien;
    aviso.textContent = !bien ? "La capacidad va de 3,000 a 20,000 litros, de 500 en 500. El precio, de $300 a $8,000."
      : minimo <= aceptan + 1e-9 ? `Sale con ${litros(f.capacidad * CARGA_MINIMA / 100)} o más. Con esa carga cobra ${porLitro(minimo)} por litro; las casas en espera aceptan hasta ${porLitro(aceptan)}.`
        : `Con la carga mínima cobraría ${porLitro(minimo)} por litro y las casas en espera aceptan hasta ${porLitro(aceptan)}. Baja el precio para que se suban.`;
  }
  const d = dialogo("Ofrecer otra pipa", h("p", { class: "nota" }, "Es una pipa ficticia. En uso real solo se darían de alta piperos con sus permisos vigentes."),
    campo("capacidad", "Capacidad en litros", { min: "3000", max: "20000", step: "500" }), campo("precio", "Precio de la pipa completa, en pesos", { min: "300", max: "8000", step: "50" }),
    h("div", { class: "campo" }, h("label", { for: "pipa-inicio" }, "¿A qué hora sale?"), horas),
    h("label", { class: "marca-opcion" }, h("input", { type: "checkbox", checked: f.angosta_ok, onchange: (e) => (f.angosta_ok = e.target.checked) }), h("span", {}, "Entra a calles angostas")),
    aviso, listo);
  revisar();
}

const cifras = (filas) => h("dl", { class: "cifras" }, filas.map(([a, b]) => h("div", {}, h("dt", {}, a), h("dd", {}, b))));

export function pipero() {
  const cambios = new Cambios(), pipa = new Pipa(), si = siCambia();
  const selector = h("nav", { class: "pipas", "aria-label": "Elegir pipa" }), sigue = h("section", { class: "sigue" }), avance = h("div");
  const acciones = h("section", { class: "pila" }), lista = h("ol", { class: "paradas corta" }), otras = h("section", { class: "pila" });
  const deLaPipa = h("div", { class: "de-la-pipa" }, sigue, pipa.el, avance, h("div", { class: "dos-col" }, h("section", {}, h("h2", {}, "Paradas"), lista), acciones));

  function pintarSigue(v) {
    const p = v.paradas.find((x) => x.estado !== "descargado");
    sigue.classList.toggle("fin", !p);
    if (!p) {
      cambiar(sigue, h("h2", {}, `La ${v.pipa} terminó su viaje`), h("p", {}, `Entregó ${litros(v.entregados)} y cobró ${pesosCortos(v.cobrado)} en el ejemplo, sin comisión. Con una terminal de tarjeta se habrían ido cerca de ${pesosCortos(Math.round(comisionTarjeta(v.cobrado) / 100) * 100)}.`));
      return;
    }
    const abierta = ABIERTOS.includes(p.estado), destino = `${p.lat},${p.lng}`;
    cambiar(sigue,
      h("div", { class: "sigue-cabeza" }, h("div", {}, h("p", {}, abierta ? "Estás en la puerta" : "Siguiente parada"), h("h2", {}, `Casa ${p.casa}`)), h("p", { class: "sigue-hora" }, hora(p.hora))),
      h("ul", { class: "sigue-datos" }, h("li", {}, icono("gota"), litros(p.litros)), p.angosta && h("li", {}, icono("alerta"), "Calle angosta"), p.indicaciones.map((i) => h("li", {}, icono("casa"), app.info.indicaciones[i]))),
      p.mensajes.at(-1)?.de === "vecino" && h("p", { class: "ultimo-mensaje" }, icono("mensaje"), `El vecino dice: «${p.mensajes.at(-1).texto}»`),
      h("div", { class: "botones" },
        abierta ? enlace(p.estado === "pagado" ? "Descargar" : "Ver el cobro", `/puerta?p=${p.id}`, "tinta")
          : boton("Llegó la pipa", async () => { await hacer("POST", `/api/pedidos/${p.id}/llegada`); await ir(`/puerta?p=${p.id}`); }, "tinta"),
        !abierta && h("a", { class: "boton", href: `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${destino}`, target: "_blank", rel: "noopener" }, icono("ruta"), "Google Maps"),
        !abierta && h("a", { class: "boton", href: `https://waze.com/ul?navigate=yes&ll=${destino}`, target: "_blank", rel: "noopener" }, icono("ruta"), "Waze")));
  }

  function pintarAcciones(v) {
    const retrasar = (n, texto) => boton(texto, () => hacer("POST", `/api/viajes/${v.id}/retraso`, { minutos: n }), "chico");
    const abierta = v.paradas.find((p) => ABIERTOS.includes(p.estado));
    const problemas = v.paradas.filter((p) => p.recepcion && p.recepcion !== "completo");
    cambiar(acciones,
      problemas.length > 0 && h("div", { class: "alto" }, icono("alerta"), h("div", {}, problemas.map((p) => h("p", {}, `La casa ${p.casa} reportó que ${app.info.problemas[p.recepcion]}.`)))),
      !v.terminado && v.activa && [
        h("h2", {}, "¿Vas tarde?"),
        h("p", { class: "nota" }, v.retraso ? `Avisaste ${v.retraso} minutos de retraso.` : "Se mueven las horas de todas las casas que faltan."),
        h("div", { class: "botones juntos" }, retrasar(Math.min(v.retraso + 15, 180), "15 minutos más"), retrasar(Math.min(v.retraso + 60, 180), "1 hora más"), v.retraso > 0 && retrasar(0, "Ya voy a tiempo")),
        h("h2", {}, "¿No puedes seguir?"),
        h("p", { class: "nota" }, abierta ? `Primero termina en la casa ${abierta.casa}. Después puedes pasar las que faltan a otra pipa.` : "Las casas que faltan buscan lugar en otra pipa y a nadie se le cobra."),
        !abierta && boton(`Suspender la ${v.pipa}`, () => {
          const d = dialogo(`¿Suspender la ${v.pipa}?`, h("p", {}, `${plural(v.paradas.filter((p) => p.estado === "asignado").length, "casa buscará", "casas buscarán")} lugar en otra pipa o quedarán en lista de espera.`),
            h("div", { class: "botones" }, boton("Sí, suspender", async () => { try { await hacer("POST", `/api/viajes/${v.id}/suspender`); } finally { d.close(); } }, "peligro"), boton("No, seguir", () => d.close())));
        }, "discreto")],
      h("h2", {}, "Tu ruta"),
      h("p", { class: "nota" }, "Todas las paradas que faltan, en orden. La hoja sirve si te quedas sin señal o sin pila."),
      h("div", { class: "botones" }, enGoogleMaps(v) && h("a", { class: "boton", href: enGoogleMaps(v), target: "_blank", rel: "noopener" }, icono("ruta"), "Ruta en Google Maps"),
        enlace("Hoja de ruta", `/hoja?pipa=${v.pipa_id}`, "", icono("imprimir"))),
      h("h2", {}, "Corte del día"),
      h("p", { class: "nota" }, "Todas las paradas con su estado, total, folio y hora."),
      h("a", { class: "boton", href: "/api/corte.csv", download: "" }, icono("grafica"), "Descargar para Excel"));
  }

  return {
    el: h("div", { class: "ancho pagina-pipero" }, h("h1", {}, "Panel del pipero"), selector, cambios.el, deLaPipa, otras),
    montar() { pantallaEncendida(true); },
    quitar() { pantallaEncendida(false); },
    pintar(e) {
      cambios.pintar(e);
      const v = e.viajes.find((x) => x.pipa_id === Number(parametro("pipa"))) ?? e.viajes.find((x) => !x.terminado) ?? e.viajes[0];
      deLaPipa.hidden = !v;
      si([e.viajes, e.pipas_libres, v?.id], () => {
        cambiar(selector, e.viajes.map((x) => h("button", { type: "button", "data-clave": x.pipa, "aria-pressed": String(x === v), onclick: () => reemplazar(`/pipero?pipa=${x.pipa_id}`) }, x.pipa)));
        if (v) {
          pipa.pintar(v.paradas, v.capacidad);
          pintarSigue(v);
          const hechas = v.paradas.filter((p) => p.estado === "descargado").length;
          cambiar(avance, cifras([["Paradas", `${hechas} de ${v.paradas.length}`], ["Litros entregados", `${numero(v.entregados)} de ${numero(v.litros)}`], ["Cobrado en el ejemplo", pesosCortos(v.cobrado)], ["Por cobrar", pesosCortos(v.por_cobrar)],
            v.calificacion && ["Calificación", `${v.calificacion.promedio.toFixed(1)} de 5`]].filter(Boolean)));
          cambiar(lista, v.paradas.map((p) => h("li", { class: p.estado }, h("a", { class: "datos-parada", href: ABIERTOS.includes(p.estado) ? `/puerta?p=${p.id}` : p.pago ? `/recibo?p=${p.id}` : `/casa?p=${p.id}`, "data-clave": `casa${p.id}` },
            h("strong", {}, `Casa ${p.casa}`), h("time", {}, hora(p.hora)), h("span", {}, litros(p.litros)), h("span", {}, pesos(p.total))), h("div", { class: "pie-parada" }, etiqueta(p.estado)))));
          pintarAcciones(v);
        }
        cambiar(otras, h("h2", {}, "Otras pipas"),
          e.pipas_libres.length ? h("ul", { class: "pipas-libres" }, e.pipas_libres.map((p) => h("li", {},
            h("div", {}, h("strong", {}, `${p.nombre}${p.activa ? "" : ", suspendida"}`), h("span", {}, `${litros(p.capacidad)} por ${pesosCortos(p.precio)}, sale a las ${hora(p.inicio)}${p.angosta_ok ? ", entra a calles angostas" : ""}`)),
            p.activa ? porSalir(p) : boton(`La ${p.nombre} ya puede salir`, () => hacer("POST", `/api/pipas/${p.id}/activar`), "chico")))) : h("p", {}, "Todas las pipas tienen viaje."),
          boton("Ofrecer otra pipa", () => (e.pipas_libres.length + e.viajes.length >= 6 ? avisar("En la demo caben hasta 6 pipas.") : ofrecerPipa()), "", icono("mas")));
      });
    },
  };
}
