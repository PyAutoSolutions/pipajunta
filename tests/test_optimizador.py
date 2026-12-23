import random

from app import datos_demo as d
from app import optimizador as o


def casa(i, litros, lat, lng, h=d.TODO, angosta=False, *_):
    return o.Casa(i, lat, lng, litros, *h, angosta)


PIPAS = [o.Pipa(i, cap, *d.SALIDA, ini, ok) for i, (_, cap, _, ok, ini) in enumerate(d.PIPAS, 1)]
CASAS = [casa(*c) for c in d.CASAS]


def ids(ruta):
    return {c.id for c in ruta}


def test_ejemplo_queda_en_las_pipas_de_la_tabla():
    plan = o.planear(CASAS, PIPAS)
    assert ids(plan[1]) == {1, 2, 3, 4, 5} and ids(plan[2]) == {6, 7, 8}
    km = [o.metros_ruta(p, plan[p.id]) / 1000 for p in PIPAS]
    assert round(km[0], 1) == 9.8 and round(sum(km), 1) == 17.4
    assert round(sum(2 * o.metros(PIPAS[0], c) for c in CASAS) / 1000, 1) == 47.1


def test_ortools_y_respaldo_coinciden_en_el_ejemplo(monkeypatch):
    con = o.planear(CASAS, PIPAS)

    def roto(*_):
        raise RuntimeError
    monkeypatch.setattr(o, "_planear_ortools", roto)
    sin = o.planear_con_detalle(CASAS, PIPAS)
    assert sin["metodo"] == "propio"
    assert {k: ids(v) for k, v in sin["plan"].items()} == {k: ids(v) for k, v in con.items()}


def azar(r):
    casas = [casa(i, r.randrange(500, 5001, 100), r.uniform(19.34, 19.39), r.uniform(-99.325, -99.255),
                  r.choice([d.MANANA, d.TARDE, d.TODO]), r.random() < .2) for i in range(1, r.randint(2, 13))]
    pipas = [o.Pipa(i, r.choice([5000, 8000, 10000]), *d.SALIDA, r.choice([480, 780]), r.random() < .5)
             for i in range(1, r.randint(2, 4))]
    return casas, pipas


def test_200_casos_al_azar_cumplen_las_reglas():
    r = random.Random(89)
    for _ in range(200):
        casas, pipas = azar(r)
        plan = o.planear(casas, pipas)
        usadas = [c.id for ruta in plan.values() for c in ruta]
        assert len(usadas) == len(set(usadas))
        for p in pipas:
            ruta = plan[p.id]
            assert o.litros_de(ruta) <= p.capacidad
            assert all(p.angosta_ok or not c.angosta for c in ruta)
            assert all(h <= c.hasta and h >= c.desde for h, c in zip(o.llegadas(p, ruta), ruta))


def test_mismo_resultado_con_los_mismos_datos():
    for semilla in range(20):
        casas, pipas = azar(random.Random(semilla))
        assert o.planear(casas, pipas) == o.planear(list(reversed(casas)), pipas)


def test_un_plan_que_espera_de_mas_se_repara():
    tarde, normal = casa(1, 1000, 19.369, -99.2786, d.TARDE), casa(2, 1500, 19.3736, -99.2747)
    assert o._reparar(PIPAS[0], [normal, tarde]) == [normal]


def test_rellenar_no_mueve_las_fijas():
    ruta = o.planear(CASAS, PIPAS)[1]
    resto = [c for c in ruta if c.id != ruta[-1].id]
    nueva, entraron = o.rellenar(PIPAS[0], resto, [casa(*c) for c in d.CASAS_EN_ESPERA], fijas=2)
    assert nueva[:2] == resto[:2] and [c.id for c in entraron] in ([9], [])


def test_la_pipa_no_espera_horas_a_que_abra_un_horario():
    tarde = casa(1, 1000, 19.369, -99.2786, d.TARDE)
    assert o.planear([tarde], [PIPAS[0]])[1] == []                           # sale a las 8 y la casa abre a las 12
    de_tarde = o.Pipa(3, 5000, *d.SALIDA, 11 * 60 + 30)
    assert ids(o.planear([tarde], [de_tarde])[3]) == {1}
    assert o.llegadas(de_tarde, [tarde]) == [12 * 60]


def test_nadie_va_en_una_pipa_que_cobraria_mas_de_su_maximo():
    cara = o.Pipa(1, 5000, *d.SALIDA, precio=200_000)
    vecina = o.Casa(1, 19.369, -99.2786, 2000, precio_max=47_500)
    assert not o.le_sirve(cara, vecina) and o.planear([vecina], [cara])[1] == []
    justa = o.Pipa(1, 5000, *d.SALIDA, precio=95_000)
    assert o.le_sirve(justa, vecina)


def test_ordenar_encuentra_un_orden_a_tiempo_o_avisa_que_no_hay():
    temprano = casa(1, 1000, 19.3817, -99.2719, (8 * 60, 8 * 60 + 12))
    tarde = casa(2, 1000, 19.369, -99.2786)
    assert [c.id for c in o.ordenar(PIPAS[0], [tarde, temprano])] == [1, 2]
    imposible = casa(3, 1000, 19.3555, -99.3043, (8 * 60, 8 * 60 + 3))
    assert o.ordenar(PIPAS[0], [temprano, imposible]) is None
    # Una parada que ya pasó no se vuelve a revisar.
    assert o.ordenar(PIPAS[0], [tarde, imposible], fijas=2) == [tarde, imposible]


def test_mejor_carga_usa_pedidos_enteros_que_si_le_sirven():
    pipa = o.Pipa(1, 3000, *d.SALIDA, 480, False)

    def carga(*litros, angosta=False):
        return o.mejor_carga(pipa, [casa(i, n, 19.36, -99.28, angosta=angosta) for i, n in enumerate(litros)])
    assert carga() == 0 and carga(2000, 2000, 2000) == 2000
    assert carga(2000, 1500, 1500) == 3000 and carga(500, 2000) == 2500
    assert carga(3000, angosta=True) == 0
