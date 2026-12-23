// Lo que depende de dónde corre la app: direcciones, red, descargas e impresión.
// La versión de un solo enlace (carpeta local/) cambia este archivo por el suyo; el resto de la app es igual.
export const LOCAL = false;
export const lugar = {
  get ruta() { return location.pathname; },
  get busca() { return location.search; },
  get ancla() { return location.hash; },
  ir(r) { history.pushState(null, "", r); },
  cambiar(r) { history.replaceState(null, "", r); },
};
export const liga = (ruta) => location.origin + ruta;   // una dirección para mandarle a otra persona
export const traer = (ruta, opciones) => fetch(ruta, opciones);
export const modeloDe = async (url) => url;   // de dónde se baja un modelo 3D
export const enVivo = () => new EventSource("/api/eventos");
export const IMPRIMIR = "Imprimir";
export const imprimir = () => print();
export function bajar(nombre, blob) {
  const url = URL.createObjectURL(blob), a = Object.assign(document.createElement("a"), { href: url, download: nombre });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const hayMicrofono = true, hayAvisos = true;
