"""Las partes de la página que hacen cuentas, probadas con Node contra el servidor. Sin Node se saltan."""
import json
import random
import shutil
import subprocess
from itertools import permutations
from pathlib import Path

import pytest

from app import datos_demo as demo
from app.optimizador import Casa, metros
from app.pedidos import repartir

WEB = Path(__file__).resolve().parent.parent / "web"
pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="falta Node")


def js(modulo, codigo, dato):
    """Corre `codigo` con lo que exporta el módulo en `m` y el dato en `x`."""
    guion = (f"import * as m from {json.dumps((WEB / modulo).as_uri())};"
             f"const x = JSON.parse(await new Response(process.stdin).text()); console.log(JSON.stringify({codigo}));")
    r = subprocess.run(["node", "--input-type=module", "-e", guion], input=json.dumps(dato), capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_la_calculadora_reparte_igual_que_el_servidor():
    azar = random.Random(5)
    casos = [[azar.randrange(1, 10_000_001), [azar.randrange(1, 9001) for _ in range(azar.randrange(1, 31))]] for _ in range(400)]
    partes = js("cuentas.js", "x.map(([p, l]) => m.repartir(p, l))", casos)
    for (precio, litros), de_la_pagina in zip(casos, partes):
        assert de_la_pagina == repartir(precio, litros)
        assert sum(de_la_pagina) == precio and min(de_la_pagina) >= 0


def test_el_enlace_de_la_cuenta_va_y_vuelve():
    cuenta = {"capacidad": 10_000, "precio": 1800, "casas": [{"litros": 2000, "nombre": "Doña Lupe & hijos #3"},
                                                            {"litros": 1500, "nombre": "Casa-azul 100% ñ"}, {"litros": 0, "nombre": ""}]}
    assert js("cuentas.js", "m.deEnlace(m.aEnlace(x))", cuenta) == cuenta


def test_un_enlace_raro_no_rompe_la_cuenta():
    raros = ["", "#", "#l=10000", "#p=100", "#l=-5&p=100", "#l=abc&p=1", "#l=1e9&p=5", "#%%%", "#l=0&p=0&c=1-a"]
    assert js("cuentas.js", "x.map(m.deEnlace)", raros) == [None] * len(raros)
    largo = "#l=99999&p=999999&" + "&".join(["c=999999-" + "x" * 500] * 100)
    r = js("cuentas.js", "m.deEnlace(x)", largo)
    assert r["capacidad"] == 40_000 and r["precio"] == 100_000 and len(r["casas"]) == 30
    assert {len(c["nombre"]) for c in r["casas"]} == {24} and {c["litros"] for c in r["casas"]} == {40_000}
    sucio = js("cuentas.js", "m.deEnlace(x)", "#l=5000&p=900&c=500-%00a%0A%E2%80%AEb&c=sin guion&c=-&c=<img src=x>")
    assert [c["nombre"] for c in sucio["casas"]] == ["a b", "sin guion", "", "<img src=x>"]
    assert [c["litros"] for c in sucio["casas"]] == [500, 0, 0, 0]
    guardadas = js("cuentas.js", "x.map(m.revisarCuenta)", [None, "hola", {"casas": 3}, {"casas": [None, 5]}, {"capacidad": 5000, "precio": 0, "casas": [{"litros": 800}]}])
    vacia = {"litros": 0, "nombre": ""}
    assert guardadas == [None, None, None, {"capacidad": 0, "precio": 0, "casas": [vacia, vacia]},
                         {"capacidad": 5000, "precio": 0, "casas": [{"litros": 800, "nombre": ""}]}]


def test_las_distancias_y_la_ruta_mas_corta():
    azar = random.Random(11)
    punto = lambda: [round(azar.uniform(19.34, 19.39), 5), round(azar.uniform(-99.325, -99.255), 5)]   # noqa: E731
    pares = [[punto(), punto()] for _ in range(300)]
    casa = lambda p: Casa(0, *p, 0)   # noqa: E731
    assert js("rutas.js", "x.map(([a, b]) => m.metros(a, b))", pares) == [metros(casa(a), casa(b)) for a, b in pares]
    casos = [[punto() for _ in range(n)] for n in (1, 2, 4, 6, 7)]
    for puntos, r in zip(casos, js("rutas.js", f"x.map((p) => m.masCorta({json.dumps(demo.SALIDA)}, p))", casos)):
        def total(orden):
            vuelta = [demo.SALIDA, *[puntos[i] for i in orden], demo.SALIDA]
            return sum(metros(casa(a), casa(b)) for a, b in zip(vuelta, vuelta[1:]))
        assert r["metros"] == total(r["orden"]) == min(total(o) for o in permutations(range(len(puntos))))


@pytest.mark.parametrize("frase, espera", [
    ("Quiero dos mil litros en la tarde, mi calle es angosta", {"litros": 2000, "horario": "tarde", "angosta": True}),
    ("2 mil 500 litros mañana en la mañana", {"litros": 2500, "horario": "manana"}),
    ("necesito 2,500 litros, somos cinco en casa y tengo cisterna", {"litros": 2500, "personas": 5, "indicaciones": ["cisterna"]}),
    ("me caben 1,100 y quiero 900 litros", {"espacio": 1100, "litros": 900}),
    ("tengo un tinaco de 1100 litros en la azotea, quiero mil", {"espacio": 1100, "litros": 1000, "indicaciones": ["azotea"]}),
    ("2.5 metros cúbicos, no hay timbre", {"litros": 2500, "indicaciones": ["porton"]}),
    ("a las 10 por favor, mil quinientos", {"litros": 1500, "horario": "manana"}),
    ("mi calle no es angosta, 2000 litros todo el día", {"litros": 2000, "horario": "todo", "angosta": False}),
    ("no tengo cisterna, mil litros", {"litros": 1000}),
    ("quiero agua", {}), ("", {}), ("somos 25 personas", {}), ("<script>alert(1)</script>", {}),
])
def test_entiende_lo_que_se_dice(frase, espera):
    assert js("entender.js", "m.entender(x)", frase) == espera


def test_agua_de_particulas():
    """Lo ligero flota, lo pesado se hunde, los vasos quedan al mismo nivel y el agua no se sale."""
    r = js("fluido.js", "x.map((d) => { const f = new m.Fluido(); f.reiniciar({ agua: [[0, 0, 160, 34]], cuerpos: [{ x: 80, y: 60, r: 8, d }] }); for (let i = 0; i < 700; i++) f.paso(); return [f.cuerpos[0].y, f.nivel(0, 160), f.n]; })", [0.3, 2.5])
    assert r[0][0] > r[0][1] - 4 and r[1][0] < 14 and all(n > 1300 for _, _, n in r)
    a, b = js("fluido.js", "(() => { const f = new m.Fluido(); f.reiniciar({ agua: [[2, 0, 50, 80]], muros: [[54, 6, 54, 100]] }); for (let i = 0; i < 1500; i++) f.paso(); return [f.nivel(2, 48), f.nivel(60, 90)]; })()", None)
    assert abs(a - b) < 4


def test_calculos_del_estudio():
    """Cada calculadora da números de verdad en sus valores iniciales, mínimos y máximos."""
    r = js("estudio/calculos.js", "x.map((n) => m.CALCULOS.map((c) => { const r = c.f(Object.fromEntries(c.c.map((q) => [q[0], q[n]]))); return [c.id, JSON.stringify(r), r.s.every((q) => Number.isFinite(q[1]))]; }))", [2, 3, 4])
    for grupo in r:
        assert len({c[0] for c in grupo}) == 40
        for nombre, texto, bien in grupo:
            assert bien and not any(x in texto for x in ("NaN", "Infinity", "undefined")), nombre
