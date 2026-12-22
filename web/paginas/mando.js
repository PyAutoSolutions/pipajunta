// Centro de mando: todo el día en una pantalla, para una tele o una computadora en la base.
import { ESTADOS, h, hora, icono, km, litros, numero, pesos, puede3D } from "../util.js";
import { boton, cambiar, casas } from "../nucleo.js";
import { deLaDemo } from "../mapa.js";
import { Dia } from "../dia.js";

export function mando() {
  const reloj = h("time", { class: "reloj-mando" }), kpis = h("dl", { class: "kpis" }), lugar = h("div", { class: "mapa3d" }), llegadas = h("ol", { class: "llegadas" }), alertas = h("ul", { class: "alertas" }), flota = h("div", { class: "flota" });
  let mapa, e, tic, dia;
  const raiz = h("div", { class: "mando" });
  function pintar(estado) {
    e = estado;
    const c = casas(e), hechas = c.filter((p) => p.estado === "descargado"), pagadas = c.filter((p) => ["pagado", "descargado"].includes(p.estado)), suma = (x, k) => x.reduce((t, p) => t + p[k], 0);
    cambiar(kpis, [["Casas atendidas", `${hechas.length} de ${c.length}`], ["Litros entregados", numero(suma(hechas, "litros"))], ["Total del ejemplo confirmado", pesos(suma(pagadas, "total"))], ["Kilómetros de ruta", km(suma(e.viajes, "km"))], ["Carga de la flota", `${Math.round((suma(c, "litros") / Math.max(suma(e.viajes, "capacidad"), 1)) * 100)}%`], ["En lista de espera", String(e.espera.length)]].map(([a, b]) => h("div", {}, h("dt", {}, a), h("dd", {}, b))));
    const sig = e.viajes.flatMap((v) => v.paradas.filter((p) => p.estado !== "descargado").map((p) => ({ ...p, pipa: v.pipa }))).sort((a, b) => a.hora - b.hora).slice(0, 6);
    cambiar(llegadas, sig.map((p) => h("li", {}, h("time", {}, hora(p.hora)), h("span", {}, h("strong", {}, `Casa ${p.casa}`), ` ${p.pipa}, ${litros(p.litros)}`), h("i", { class: `luz ${p.estado}`, title: ESTADOS[p.estado][0] }, h("span", { class: "oculto" }, ESTADOS[p.estado][0])))));
    const al = [...e.viajes.filter((v) => v.retraso).map((v) => `La ${v.pipa} va ${v.retraso} minutos tarde.`), ...c.filter((p) => p.estado === "en_revision").map((p) => `Casa ${p.casa}: pago en revisión.`), ...c.filter((p) => p.estado === "qr_vencido").map((p) => `Casa ${p.casa}: el QR venció.`), ...c.filter((p) => p.estado === "asignado" && p.hora > p.hasta).map((p) => `Casa ${p.casa}: llega fuera de su horario.`), ...(e.espera.length ? [`${e.espera.length} casas esperan pipa.`] : [])];
    cambiar(alertas, al.length ? al.map((t) => h("li", {}, icono("alerta"), t)) : [h("li", { class: "bien" }, icono("listo"), "Todo en orden.")]);
    cambiar(flota, e.viajes.map((v) => { const n = v.paradas.filter((p) => p.estado === "descargado").length, b = h("i"); b.style.width = `${(n / Math.max(v.paradas.length, 1)) * 100}%`; return h("div", {}, h("p", {}, h("strong", {}, v.pipa), h("span", {}, `${n} de ${v.paradas.length} paradas, regresa ${hora(v.regreso)}`)), h("div", { class: "avance-flota" }, b)); }));
    if (!dia?.activo) mapa?.pintar(...deLaDemo(e));
    if (mapa) dia?.pintar(e, mapa);
  }
  raiz.append(h("div", { class: "mando-cabeza" }, h("h1", {}, "Centro de mando"), reloj, boton("Pantalla completa", () => (document.fullscreenElement ? document.exitFullscreen() : raiz.requestFullscreen?.()), "chico", icono("ampliar"))), kpis,
    h("div", { class: "mando-cuerpo" }, h("section", { class: "mando-mapa" }, lugar), h("div", { class: "mando-lado" }, h("section", {}, h("h2", {}, "Próximas llegadas"), llegadas), h("section", {}, h("h2", {}, "Alertas"), alertas), h("section", {}, h("h2", {}, "Avance de la flota"), flota))));
  return {
    el: raiz, pintar,
    async montar() {
      const t = () => (reloj.textContent = new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })); t(); tic = setInterval(t, 1000);
      if (!puede3D()) { lugar.append(h("p", { class: "nota" }, "Este aparato no puede mostrar el mapa en 3D.")); return; }
      try { const { Colonia3D } = await import("../tres/colonia.js"); if (!lugar.isConnected) return; mapa = new Colonia3D(lugar); dia = new Dia(() => mapa.pintar(...deLaDemo(e))); lugar.after(dia.el); if (e) pintar(e); } catch (x) { console.error(x); }
    },
    quitar: () => { clearInterval(tic); dia?.pausar(); mapa?.quitar(); },
  };
}
