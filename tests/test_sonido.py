"""Cada sonido que pide la app existe, y cada frase que puede decir alguien tiene su grabación."""
import json, re, shutil, subprocess
from pathlib import Path

import pytest

WEB = Path(__file__).resolve().parent.parent / "web"
JS = "\n".join(p.read_text("utf-8") for p in WEB.rglob("*.js") if "vendor" not in p.parts)


def test_sonidos_existen():
    hay = json.loads((WEB / "sonidos/indice.json").read_text())
    pedidos = set(re.findall(r'(?:suena|aqui|sonar|new Ciclo)\("([a-z0-9-]+)"', JS)) | set(re.findall(r'\bc\("([a-z0-9-]+)", \{', JS)) | {n for l in re.findall(r"alguno\(([^)]*)\)", JS) for n in re.findall(r'"([a-z0-9-]+)"', l)}
    antes = {"ola", "claxon", "ladrido", "cohete"}
    assert pedidos - antes - set(hay) == set()
    for n, (paquete, de, largo, *ciclo) in hay.items():
        assert de + largo <= (WEB / f"sonidos/{paquete}.mp3").stat().st_size, n


@pytest.mark.skipif(not shutil.which("node"), reason="hace falta node")
def test_todas_las_frases_tienen_voz():
    pide = json.loads(subprocess.check_output(["node", str(WEB.parent / "voces/textos.mjs")]))
    hay = json.loads((WEB / "voces/indice.json").read_text("utf-8"))
    faltan = [(v, t) for v, gs in pide.items() for t in {t for l in gs.values() for t in l} if not any(t in g["textos"] for g in hay.get(v, {}).values())]
    assert not faltan, faltan[:10]
    for v, gs in hay.items():
        for g, d in gs.items():
            assert sum(d["largos"]) == (WEB / f"voces/{v}-{g}.mp3").stat().st_size
