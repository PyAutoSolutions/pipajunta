// ¿Cuánta agua me queda? Con el nivel del tinaco y cuántos son, dice para cuántos días alcanza y cuándo pedir.
import { liga } from "../aparato.js";
import { avisar, descargar, fecha, guardado, h, icono, litros, nivelar, numero, plural, recordatorio } from "../util.js";
import { boton, cambiar, enlace } from "../nucleo.js";
import { Deposito } from "../deposito.js";
import { Gente } from "../piezas.js";

const DIAS = 7;

export function medir() {
  let uso = guardado.leer("uso", 75);
  if (!(uso >= 30 && uso <= 200)) uso = 75;
  const respuesta = h("div", { class: "respuesta-agua", "aria-live": "polite" }), semana = h("ol", { class: "semana" }), acciones = h("div", { class: "botones" });
  const rango = h("input", { id: "uso", type: "range", min: "30", max: "200", step: "5" }), cuanto = h("output", { for: "uso" });
  rango.value = uso;
  rango.addEventListener("input", () => { uso = Number(rango.value); guardado.poner("uso", uso); pintar(); });
  const gente = new Gente(() => pintar()), deposito = new Deposito(() => pintar(), 75);

  function pintar() {
    if (!deposito.capacidad) return;
    nivelar(rango);
    cuanto.textContent = `${uso} L`;
    const porDia = uso * gente.n, dias = deposito.tiene / porDia, enteros = Math.floor(dias), hoy = new Date();
    const pide = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + Math.max(enteros - 1, 0), 9), ya = enteros < 2;
    respuesta.replaceChildren(h("strong", {}, enteros ? `Te alcanza para ${plural(enteros, "día", "días")}` : "Se te acaba hoy"),
      h("p", {}, `Tienes ${litros(deposito.tiene)} y en tu casa se van ${numero(porDia)} al día. ${ya ? "Conviene pedir hoy mismo." : `Pide a más tardar el ${fecha(pide)}.`}`));
    const paso = Math.max(1, Math.ceil((enteros + 1) / DIAS));
    semana.replaceChildren(...Array.from({ length: DIAS }, (_, i) => {
      const dia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i * paso), queda = Math.max(deposito.tiene - i * paso * porDia, 0), agua = h("i");
      agua.style.height = `${(queda / deposito.capacidad) * 100}%`;
      const nombre = `${i === 0 ? "Hoy" : dia.toLocaleDateString("es-MX", { weekday: "short" }).replace(".", "")}\n${dia.getDate()}`;
      const antes = i && deposito.tiene - (i - 1) * paso * porDia >= porDia, poca = queda < porDia;
      return h("li", { class: !poca ? "" : antes || !i ? "seco" : "vacio" }, h("div", { class: "mini-tinaco", "aria-hidden": "true" }, agua), h("strong", {}, nombre), h("span", {}, queda ? [numero(queda), h("span", { class: "oculto" }, " litros")] : "Nada"));
    }));
    const caben = deposito.caben, pido = Math.min(caben, 5000);
    cambiar(acciones, caben >= 500 ? enlace(`Pedir ${litros(pido)}`, `/pedir?litros=${pido}&espacio=${Math.min(caben, 50_000)}`, "principal", icono("gota")) : h("p", { class: "nota" }, "Todavía no te caben los 500 litros del pedido mínimo."),
      !ya && boton("Recordármelo ese día", async () => {
        const listo = await descargar("pedir-agua.ics", recordatorio({ titulo: "Pedir agua", texto: `Según tu cuenta, ya casi se acaba el agua. Pide en ${liga("/pedir")}`, cuando: pide }));
        if (listo !== false) avisar("Abre el archivo para agregarlo a tu calendario.", "bien");
      }, "", icono("calendario")));
  }
  deposito.empezar();
  return { quitar: () => deposito.quitar(), el: h("div", { class: "ancho pagina-medir" },
    h("div", {}, h("h1", {}, "¿Cuánta agua me queda?"), h("p", { class: "entrada" }, "Asómate a tu tinaco o cisterna y mueve el nivel. Lo que pongas se queda en este aparato.")),
    h("div", { class: "dos-col" }, h("section", { class: "pila" }, deposito.el, gente.el,
      h("div", { class: "campo" }, h("label", { for: "uso" }, "¿Cuánto usa cada quien al día?"), h("div", { class: "con-rango" }, rango, cuanto), h("p", { class: "nota" }, "La ONU considera suficientes de 50 a 100 litros."))),
      h("section", { class: "pila" }, respuesta, h("p", { class: "nota" }, "Litros al empezar el día:"), semana, acciones))) };
}
