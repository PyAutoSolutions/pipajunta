"""La página y sus archivos, con una versión en la dirección para que el navegador los guarde sin quedarse atrás."""
import hashlib
import json
import os
from pathlib import Path

from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware

WEB = Path(__file__).resolve().parent.parent / "web"
_FUERA = {"index.html", "sw.js", "app.webmanifest", "social.png"}   # tienen su propia dirección
_NO_PRECARGAR = ("-LICENSE", ".png", ".mp3", "indice.json", "three.js", "cannon.js", ".glb", "calle.webp", "noche.webp", "aerea.webp", "manguera.webp", "celular.webp", "tinaco.webp", "candado.webp", "ruta.webp",
                 "cielo.webp", "fachadas.webp", "arboles.webp", "manejar.webp", "-c.webp", "-n.webp", *(f"{n}{m}.webp" for n in ("asfalto", "muro", "concreto", "ladrillo", "madera", "pasto", "piedra", "metal", "pintura", "azulejo") for m in ("", "-n")))   # pesan: se guardan hasta que se ven

_archivos = sorted(p for p in WEB.rglob("*") if p.is_file() and not p.name.startswith("."))
VERSION = hashlib.sha256(b"".join(p.relative_to(WEB).as_posix().encode() + p.read_bytes() for p in _archivos)).hexdigest()[:12]
RAIZ = f"/v/{VERSION}"

_precarga = ["/"] + [f"{RAIZ}/{p.relative_to(WEB).as_posix()}" for p in _archivos
                     if p.name not in _FUERA and not p.name.endswith(_NO_PRECARGAR)]
SERVICE_WORKER = (WEB / "sw.js").read_text("utf-8").replace("__VERSION__", VERSION).replace("__ARCHIVOS__", json.dumps(_precarga))

# Los módulos se piden todos juntos, en vez de irse descubriendo uno por uno. Estos esperan a que alguien abra su página.
_SIN_PRISA = {"sw.js", "cartel.js", "hoja.js", "medir.js", "repartir.js", "reto.js", "rutas.js", "trampas.js", "camion.js", "colonia.js", "tinaco.js", "motor.js", "calculos.js", "documentos.js",
              "gemelo.js", "mando.js", "asistente.js", "planeacion.js", "registro.js", "gsap.js", "scrolltrigger.js", "ruido.js", "frases.js", "manejo.js", "mundo.js", "materia.js", "vida.js", "gente.js", "animales.js", "platica.js", "efectos.js", "agua.js", "fluido.js", "manguera.js"}
_modulos = "".join(f'<link rel="modulepreload" href="{RAIZ}/{p.relative_to(WEB).as_posix()}">\n' for p in _archivos
                   if p.suffix == ".js" and p.parent.name != "vendor" and p.name not in _SIN_PRISA)
_html = (WEB / "index.html").read_text("utf-8").replace('"/estatico/', f'"{RAIZ}/').replace("</head>", _modulos + "</head>")


def html(sitio: str) -> str:
    return _html.replace("__SITIO__", os.environ.get("PUBLIC_URL", "").rstrip("/") or sitio.rstrip("/"))


class Comprimir(GZipMiddleware):
    """Comprime la página y sus archivos. Las respuestas del API no, porque traen la llave de la sesión."""

    async def __call__(self, scope, receive, send):
        ruta = scope.get("path", "")
        if scope["type"] != "http" or ruta.startswith("/api/") or ruta.endswith((".woff2", ".png", ".webp")):
            await self.app(scope, receive, send)
        else:
            await super().__call__(scope, receive, send)


class Fijos(StaticFiles):
    """Archivos que no cambian: si algo cambia, cambia la versión."""

    def file_response(self, *args, **kwargs):
        r = super().file_response(*args, **kwargs)
        r.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return r
