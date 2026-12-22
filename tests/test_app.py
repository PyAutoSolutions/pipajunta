"""Demo, precios, cancelación, sesiones y privacidad."""
import random

import pytest
from ayudas import PEDIDO, buscar, demo, estado_de, hasta_cobro, pagos_guardados, primera, ver, viaje
from conftest import evento, mandar
from fastapi.testclient import TestClient

from app import db, pedidos


def test_demo_inicial(web):
    e = demo(web)
    a, b = e["viajes"]
    assert {p["casa"]: p["total"] for p in a["paradas"]} == {1: 36000, 2: 36000, 3: 27000, 4: 54000, 5: 27000}
    assert {p["casa"]: p["total"] for p in b["paradas"]} == {6: 28500, 7: 19000, 8: 47500}
    assert [p["casa"] for p in e["espera"]] == [9, 10]
    assert (a["libres"], b["libres"]) == (0, 0)
    assert a["precio_litro"] == .18 and abs(a["precio_litro_max"] - .225) < 1e-9
    assert round(a["km"] + b["km"], 1) == 17.4 and round(a["km_separados"] + b["km_separados"], 1) == 47.1


def test_horas_de_llegada_en_orden(web):
    for v in demo(web)["viajes"]:
        horas = [p["hora"] for p in v["paradas"]]
        assert horas == sorted(horas) and v["inicio"] < horas[0] and horas[-1] < v["regreso"] < 18 * 60


def test_cancelar_casa_2_mete_la_9(web):
    demo(web)
    r = web.post(f"/api/pedidos/{buscar(ver(web), 2)['id']}/cancelar").json()
    assert r["entraron"] == [9] and (round(r["km_antes"], 1), round(r["km_despues"], 1)) == (9.8, 9.7)
    e = ver(web)
    assert [p["casa"] for p in e["espera"]] == [10]
    assert e["bitacora"][0]["texto"] == "La casa 2 canceló. Entró la casa 9 y la ruta de la Pipa A quedó en 9.7 km."
    assert "cancelacion" in e["hechos"]


def test_cancelar_no_mueve_casas_pagadas(web):
    pid = hasta_cobro(web)
    mandar(web, evento("QR00000001"))
    web.post(f"/api/pedidos/{buscar(ver(web), 2)['id']}/cancelar")
    p = viaje(ver(web), "Pipa A")["paradas"][0]
    assert p["id"] == pid and p["estado"] == "pagado" and buscar(ver(web), 9)["total"] == 36000


def test_reparto_exacto_con_ajuste_en_la_ultima_casa():
    assert pedidos.repartir(100_000, [1000, 1000, 1000]) == [33333, 33333, 33334]
    assert pedidos.repartir(200_000, [1000, 1000, 1000]) == [66667, 66667, 66666]


def test_sumas_exactas_y_nunca_arriba_del_maximo():
    r = random.Random(3)
    for _ in range(2000):
        cap, precio = r.choice([(10000, 180000), (5000, 95000)])
        litros = []
        while sum(litros) < cap * .8:
            litros.append(min(r.randrange(500, 5001, 10), cap - sum(litros)))
        maximos = [pedidos.precio_maximo(l) for l in litros]
        # El caso más apretado: cada quien con el máximo justo de esa pipa.
        justos = [-(-precio * l * 100 // (cap * 80)) for l in litros]
        for tope in (maximos, justos):
            partes = pedidos.repartir(precio, litros, tope)
            assert sum(partes) == precio
            assert all(0 < t <= m for t, m in zip(partes, tope))


def test_viaje_bajo_80_por_ciento_se_reprograma_sin_cobrar(web):
    demo(web)
    for casa in (4, 3, 1):
        r = web.post(f"/api/pedidos/{buscar(ver(web), casa)['id']}/cancelar").json()
        if r["reprogramado"]:
            break
    assert r["reprogramado"] and not pagos_guardados()
    e = ver(web)
    assert "Pipa A" not in [v["pipa"] for v in e["viajes"]]
    assert all(p["total"] is None for p in e["espera"])


def test_pedir_agua_junta_otra_pipa(web):
    demo(web)
    r = web.post("/api/pedidos", json=PEDIDO)
    assert r.status_code == 201 and r.json() == {"id": r.json()["id"], "casa": 11, "pipa": "Pipa C"}
    assert sum(p["total"] for p in viaje(ver(web), "Pipa C")["paradas"]) == 95000


@pytest.mark.parametrize("cambio", [
    {"litros": 3000}, {"litros": 100}, {"lat": 20.0}, {"horario": "noche"}, {"litros": "<b>"}, {"litros": 2000.5},
    {"precio": 1}, {"angosta": "si"}, {"indicaciones": ["<script>"]}, {"lng": None}])
def test_pedido_invalido(web, cambio):
    demo(web)
    assert web.post("/api/pedidos", json=PEDIDO | cambio).status_code == 422
    assert len(ver(web)["espera"]) == 2


def test_por_que_espera_cada_casa(web):
    demo(web)
    assert buscar(ver(web), 9)["motivo"] == "Ninguna pipa con viaje tiene 2,000 litros libres."
    web.post(f"/api/pedidos/{buscar(ver(web), 1)['id']}/cancelar")   # entra la 9
    web.post(f"/api/pedidos/{buscar(ver(web), 5)['id']}/cancelar")   # quedan 1,500 libres en la A
    assert buscar(ver(web), 10)["motivo"] == "Hay lugar en la Pipa A, pero no entra a calles angostas."
    web.post("/api/pedidos", json=PEDIDO | {"litros": 500, "horario": "tarde"})
    assert buscar(ver(web), 11)["motivo"] == "Hay lugar en la Pipa A, pero no pasa en su horario."


# --- sesiones, orden y privacidad ---

def test_dos_sesiones_no_se_mezclan(web):
    demo(web)
    p = primera(web)
    otra = TestClient(web.app)
    demo(otra)
    vid = viaje(ver(web), "Pipa A")["id"]
    for metodo, ruta, cuerpo in (
            ("POST", f"pedidos/{p['id']}/cancelar", None), ("POST", f"pedidos/{p['id']}/llegada", None),
            ("POST", f"pedidos/{p['id']}/cobro", {"litros": 1000}), ("PUT", f"pedidos/{p['id']}", PEDIDO),
            ("POST", f"pedidos/{p['id']}/cobro-celular", {"telefono": "5512345678"}),
            ("POST", f"pedidos/{p['id']}/revisar", None), ("POST", f"pedidos/{p['id']}/regresar", None),
            ("POST", f"pedidos/{p['id']}/mensaje", {"de": "vecino", "codigo": "abro"}),
            ("POST", f"pedidos/{p['id']}/recepcion", {}), ("POST", f"pedidos/{p['id']}/descarga", None),
            ("GET", f"pedidos/{p['id']}/calendario.ics", None), ("POST", f"viajes/{vid}/suspender", None),
            ("POST", f"viajes/{vid}/retraso", {"minutos": 15})):
        assert otra.request(metodo, f"/api/{ruta}", json=cuerpo).status_code == 404, ruta
    web.post(f"/api/pedidos/{buscar(ver(web), 2)['id']}/cancelar")
    assert len(ver(otra)["espera"]) == 2 and len(ver(web)["espera"]) == 1


def test_sin_sesion_no_hay_datos(web):
    assert web.get("/api/viajes").status_code == 404
    web.cookies.set("pipajunta", "inventada")
    assert web.get("/api/viajes").status_code == 404 and web.get("/api/corte.csv").status_code == 404


def test_la_pipa_va_en_orden(web):
    demo(web)
    segunda = viaje(ver(web), "Pipa A")["paradas"][1]
    r = web.post(f"/api/pedidos/{segunda['id']}/llegada")
    assert r.status_code == 409 and "Primero" in r.json()["error"]


def test_con_cobro_vigente_no_se_cancela(web):
    pid = hasta_cobro(web)
    assert web.post(f"/api/pedidos/{pid}/cancelar").status_code == 409


def test_no_se_guarda_la_clabe_y_borrar_conserva_solo_el_pago(web, caplog):
    hasta_cobro(web)
    mandar(web, evento("QR00000001", metadata={"clabe": "123456789012345678"}))
    assert web.delete("/api/demo").status_code == 204
    assert web.get("/api/viajes").status_code == 404
    with db.transaccion() as con:
        volcado = "\n".join(con.iterdump())
        for tabla in ("pedidos", "viajes", "pipas", "cobros", "bitacora", "mensajes", "paradas"):
            assert con.execute(f"SELECT COUNT(*) n FROM {tabla}").fetchone()["n"] == 0, tabla
    assert "123456789012345678" not in volcado + caplog.text and len(pagos_guardados()) == 1


def test_no_hay_ruta_para_marcar_pagado(web):
    rutas = {r.path for r in web.app.routes}
    assert not [r for r in rutas if "simul" in r or "pagado" in r]
    pid = hasta_cobro(web)
    for cuerpo in ({"estado": "pagado"}, {"litros": 1000, "estado": "pagado"}):
        assert web.post(f"/api/pedidos/{pid}/cobro", json=cuerpo).status_code == 422
        assert web.put(f"/api/pedidos/{pid}", json=PEDIDO | cuerpo).status_code == 422
    assert estado_de(web, pid) == "cobrando"


def test_unirse_desde_otro_aparato(web):
    enlace = demo(web)["enlace"]
    celular = TestClient(web.app)
    assert celular.get(enlace).status_code == 200
    assert ver(celular)["viajes"] == ver(web)["viajes"]
    assert celular.get("/unirse/inventada", follow_redirects=False).headers["location"] == "/"


def test_las_sesiones_se_borran_a_las_24_horas(web, monkeypatch):
    demo(web)
    with db.transaccion() as con:
        con.execute("UPDATE sesiones SET vence=1")
    pedidos.borrar_vencidas()
    assert web.get("/api/viajes").status_code == 404
    with db.transaccion() as con:
        assert con.execute("SELECT COUNT(*) n FROM pedidos").fetchone()["n"] == 0


def test_paginas_y_encabezados(web):
    for ruta in ("/", "/pedir", "/viaje", "/casa", "/puerta", "/pagar", "/recibo", "/pipero", "/resumen",
                 "/laboratorio", "/como-funciona", "/privacidad", "/verificar", "/estado"):
        r = web.get(ruta)
        assert r.status_code == 200 and "PipaJunta" in r.text, ruta
        assert web.head(ruta).status_code == 200
        assert "default-src 'self'" in r.headers["content-security-policy"]
    assert web.get("/no-existe", headers={"accept": "text/html"}).status_code == 404
    assert "PipaJunta" in web.get("/no-existe", headers={"accept": "text/html"}).text
    assert web.get("/api/no-existe").json() == {"error": "Eso no existe."}
    assert web.post("/api/pedidos", content=b"x" * 70_000).status_code == 413


def test_limites_por_conexion(web, monkeypatch):
    from app import main
    monkeypatch.setattr(main, "limite_demo", main.Limite(2))
    assert [web.post("/api/demo").status_code for _ in range(3)] == [201, 201, 429]


def test_cambiar_el_esquema_conserva_los_pagos(web):
    hasta_cobro(web)
    mandar(web, evento("QR00000001"))
    db._con.execute("PRAGMA user_version=99")
    db.cerrar()
    db.abrir()
    assert len(pagos_guardados()) == 1 and web.get("/api/viajes").status_code == 404
