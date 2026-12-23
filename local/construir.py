"""Arma la versión de un solo enlace: la misma app de web/ con su servidor adentro.

    python local/construir.py carpeta_de_salida [dirección pública] [--sitio]

Con --sitio sale lista para cualquier alojamiento de páginas: con vista previa al compartir y descargas normales.
"""
import base64
import json
import re
import shutil
import struct
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
FUERA = {"sw.js", "app.webmanifest", "social.png", "aparato.js", "index.html"}
QUE_ES = ("PipaJunta, demo para compartir una pipa de agua entre vecinos: cada casa pide sus litros, se arma la ruta y cada quien paga su parte. "
          "Trae mapa y colonia en 3D, panel del pipero, laboratorio de rutas, calculadoras, documentos y minijuegos. Los datos son ficticios y esta versión no cobra.")


def cambiar(texto: str, de: str, a: str) -> str:
    assert texto.count(de) == 1, f"No está una sola vez: {de}"
    return texto.replace(de, a)


def modelo_a_json(origen: Path, destino: Path) -> None:
    """Un modelo .glb como JSON: la escena y sus datos en base64. Las páginas publicadas no sirven archivos .glb."""
    b = origen.read_bytes()
    largo = struct.unpack_from("<I", b, 12)[0]
    datos = struct.unpack_from("<I", b, 20 + largo)[0]
    destino.write_text(json.dumps({"escena": json.loads(b[20:20 + largo]), "datos": base64.b64encode(b[28 + largo:28 + largo + datos]).decode()}), "utf-8")


VENTANA = 'globalThis.claude?.use?.("downloads").catch(() => null) ?? Promise.resolve(null);'
DIRECTA = """Promise.resolve({ save({ filename, data }) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(data), download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
} });"""


def construir(salida: Path, app: str, sitio: bool = False) -> int:
    shutil.rmtree(salida, ignore_errors=True)
    for p in sorted((RAIZ / "web").rglob("*")):
        if not p.is_file() or p.name in FUERA or p.name.startswith("."):
            continue
        destino = salida / p.relative_to(RAIZ / "web")
        if p.name.endswith("-LICENSE"):
            destino = destino.with_name(p.name + ".txt")
        destino.parent.mkdir(parents=True, exist_ok=True)
        if p.suffix == ".glb":
            modelo_a_json(p, destino.with_suffix(".json"))
        else:
            shutil.copyfile(p, destino)
    for nombre in ("aparato.js", "servidor.js", "optimizador.js"):
        (salida / nombre).write_text((RAIZ / "local" / nombre).read_text("utf-8").replace("__APP__", app), "utf-8")
    if sitio:
        (salida / "aparato.js").write_text(cambiar((salida / "aparato.js").read_text("utf-8"), VENTANA, DIRECTA), "utf-8")
        shutil.copyfile(RAIZ / "web/social.png", salida / "social.png")
    renglones = [r for r in (RAIZ / "web/index.html").read_text("utf-8").splitlines()
                 if not any(x in r for x in (('rel="manifest"',) if sitio else ('property="og:', 'name="twitter', 'rel="manifest"', 'name="description"')))]
    html = "\n".join(renglones).replace('"/estatico/', '"')
    if sitio:
        html = html.replace("__SITIO__/estatico", app).replace("__SITIO__", app)
    else:
        html = cambiar(html, "</title>", f'</title>\n<meta name="claude:search" content="{QUE_ES}">')
    html = cambiar(html, "Datos ficticios. El cobro de $0.01 es real y no se devuelve.", "Datos ficticios. Esta versión corre en tu aparato y no hace cobros.")
    perezosos = set(re.findall(r"\w+\.js", re.search(r"_SIN_PRISA = \{(.*?)\}", (RAIZ / "app/pagina.py").read_text("utf-8"), re.S)[1]))
    prontos = [p.relative_to(salida).as_posix() for p in sorted(salida.rglob("*.js")) if p.parent.name != "vendor" and p.name not in perezosos]
    html = cambiar(html, "</head>", "".join(f'<link rel="modulepreload" href="{p}">\n' for p in prontos) + "</head>")
    (salida / "index.html").write_text(html + "\n", "utf-8")
    return sum(p.is_file() for p in salida.rglob("*"))


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--sitio"]
    print(construir(Path(args[0]), args[1] if len(args) > 1 else "https://github.com/PyAutoSolutions/pipajunta", "--sitio" in sys.argv), "archivos")
