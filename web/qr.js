// Dibuja un QR en el navegador, negro sobre blanco y con margen para que cualquier lector lo entienda.
import { s } from "./util.js";

const MARGEN = 4;

function modulos(texto) {
  window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs["UTF-8"];
  const q = window.qrcode(0, "M");
  q.addData(texto);
  q.make();
  const n = q.getModuleCount(), puntos = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) puntos.push([x + MARGEN, y + MARGEN]);
  return { lado: n + 2 * MARGEN, puntos };
}

export function dibujarQR(texto, etiqueta, clase = "qr") {
  const { lado, puntos } = modulos(texto);
  return s("svg", { viewBox: `0 0 ${lado} ${lado}`, "shape-rendering": "crispEdges", role: "img", "aria-label": etiqueta, class: clase },
    s("rect", { width: "100%", height: "100%", fill: "#fff" }),
    s("path", { fill: "#000", d: puntos.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join("") }));
}

export function pintarQR(ctx, texto, x0, y0, tam) {
  const { lado, puntos } = modulos(texto), m = Math.floor(tam / lado), orilla = Math.floor((tam - m * lado) / 2);
  ctx.fillStyle = "#fff";
  ctx.fillRect(x0, y0, tam, tam);
  ctx.fillStyle = "#000";
  for (const [x, y] of puntos) ctx.fillRect(x0 + orilla + x * m, y0 + orilla + y * m, m, m);
}

export function imagenQR(texto) {
  const c = document.createElement("canvas");
  c.width = c.height = 900;
  pintarQR(c.getContext("2d"), texto, 0, 0, 900);
  return new Promise((r) => c.toBlob(r, "image/png"));
}
