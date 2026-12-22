"""Cambiar pedidos, acciones del pipero, recibos, mensajes, bitácora y laboratorio."""
import csv
import io
from urllib.parse import parse_qs, urlparse

import pytest
from ayudas import PEDIDO, buscar, cobrar, demo, estado_de, hasta_cobro, llegar, primera, ver, viaje
from conftest import evento, mandar

from app import laboratorio


def cambiar(web, casa, **cambio):
    p = buscar(ver(web), casa)
    datos = {"litros": p["litros"], "espacio_libre": p["espacio_libre"], "horario": "todo", "lat": p["lat"],
             "lng": p["lng"], "angosta": p["angosta"], "indicaciones": p["indicaciones"]} | cambio
    return web.put(f"/api/pedidos/{p['id']}", json=datos)


def suma_exacta(v):
    return sum(p["total"] for p in v["paradas"]) == v["precio"]


# --- cambiar y volver a pedir ---

def test_cambiar_litros_conserva_el_lugar_y_mete_a_quien_quepa(web):
    demo(web)
    r = cambiar(web, 4, litros=1000).json()
    assert r["quedo_en"] == "Pipa A" and r["entraron"] == [9]
    v = viaje(ver(web), "Pipa A")
    assert v["litros"] == 10_000 and suma_exacta(v) and buscar(ver(web), 4)["litros"] == 1000


def test_cambiar_a_mas_litros_de_los_que_caben_busca_otro_lugar(web):
    demo(web)
    r = cambiar(web, 1, litros=4000, espacio_libre=4000).json()
    e = ver(web)
    assert r["quedo_en"] != "Pipa A" and buscar(e, 9)["estado"] == "asignado"
    assert all(suma_exacta(v) and v["litros"] <= v["capacidad"] for v in e["viajes"])


def test_marcar_calle_angosta_saca_la_casa_de_la_pipa_grande(web):
    demo(web)
    r = cambiar(web, 3, angosta=True, indicaciones=["manguera"]).json()
    p = buscar(ver(web), 3)
    assert r["quedo_en"] != "Pipa A" and p["angosta"] and p["indicaciones"] == ["manguera"]


def test_cambiar_horario_respeta_la_regla(web):
    demo(web)
    cambiar(web, 5, horario="tarde")
    e = ver(web)
    for v in e["viajes"]:
        assert all(p["desde"] <= p["hora"] <= p["hasta"] for p in v["paradas"])


def test_no_se_cambia_con_la_pipa_en_la_puerta(web):
    demo(web)
    p = llegar(web)
    assert cambiar(web, p["casa"], litros=1000).status_code == 409


def test_cambiar_despues_de_la_primera_puerta_usa_el_precio_fijo(web):
    demo(web)
    llegar(web)
    otra = viaje(ver(web), "Pipa A")["paradas"][1]
    assert cambiar(web, otra["casa"], litros=1000).status_code == 200
    assert buscar(ver(web), otra["casa"])["total"] == 18_000


def test_volver_a_pedir_despues_de_cancelar(web):
    demo(web)
    pid = buscar(ver(web), 2)["id"]
    assert web.post(f"/api/pedidos/{pid}/regresar").status_code == 409   # no ha cancelado
    web.post(f"/api/pedidos/{pid}/cancelar")
    r = web.post(f"/api/pedidos/{pid}/regresar")
    assert r.status_code == 201 and r.json()["casa"] == 2
    assert buscar(ver(web), 2)["litros"] == 2000 and web.post(f"/api/pedidos/{pid}/regresar").status_code == 409


# --- pipero ---

def test_retraso_mueve_las_horas(web):
    v = viaje(demo(web), "Pipa A")
    assert web.post(f"/api/viajes/{v['id']}/retraso", json={"minutos": 30}).json()["salieron"] == []
    d = viaje(ver(web), "Pipa A")
    assert [p["hora"] for p in d["paradas"]] == [p["hora"] + 30 for p in v["paradas"]] and d["retraso"] == 30
    web.post(f"/api/viajes/{v['id']}/retraso", json={"minutos": 0})
    assert [p["hora"] for p in viaje(ver(web), "Pipa A")["paradas"]] == [p["hora"] for p in v["paradas"]]


def test_retraso_que_rompe_un_horario_reacomoda_esa_casa(web):
    demo(web)
    cambiar(web, 5, horario="manana")
    cambiar(web, 3, horario="manana")
    vid = viaje(ver(web), "Pipa A")["id"]
    r = web.post(f"/api/viajes/{vid}/retraso", json={"minutos": 180}).json()
    e = ver(web)
    assert all(p["hora"] <= p["hasta"] for v in e["viajes"] for p in v["paradas"])
    assert set(r["salieron"]) <= {3, 5}
    assert web.post(f"/api/viajes/{vid}/retraso", json={"minutos": 200}).status_code == 422


def test_suspender_reacomoda_sin_cobrar(web):
    demo(web)
    vid = viaje(ver(web), "Pipa B")["id"]
    r = web.post(f"/api/viajes/{vid}/suspender").json()
    e = ver(web)
    assert sorted(r["movidas"] + r["esperan"]) == [6, 7, 8] and "Pipa C" in r["viajes_nuevos"]
    assert "Pipa B" not in [v["pipa"] for v in e["viajes"]]
    libre = next(p for p in e["pipas_libres"] if p["nombre"] == "Pipa B")
    assert not libre["activa"]
    assert web.post(f"/api/pipas/{libre['id']}/activar").status_code == 200
    assert web.post(f"/api/pipas/{libre['id']}/activar").status_code == 409


def test_suspender_respeta_lo_entregado(web):
    pid = hasta_cobro(web)
    vid = viaje(ver(web), "Pipa A")["id"]
    r = web.post(f"/api/viajes/{vid}/suspender")
    assert r.status_code == 409 and "Primero termina" in r.json()["error"]
    mandar(web, evento("QR00000001"))
    web.post(f"/api/pedidos/{pid}/descarga")
    assert web.post(f"/api/viajes/{vid}/suspender").status_code == 200
    v = viaje(ver(web), "Pipa A")
    assert [p["id"] for p in v["paradas"]] == [pid] and v["terminado"] and not v["activa"]
    assert web.post(f"/api/viajes/{vid}/suspender").status_code == 409


NUEVA = {"capacidad": 3000, "precio": 500, "angosta_ok": True, "inicio": 10 * 60}


def test_ofrecer_pipa_arma_un_viaje_con_la_lista_de_espera(web):
    demo(web)
    r = web.post("/api/pipas", json=NUEVA)
    assert r.status_code == 201 and r.json()["pipa"] == "Pipa D" and r.json()["viajes_nuevos"] == ["Pipa D"]
    e = ver(web)
    assert e["espera"] == [] and suma_exacta(viaje(e, "Pipa D"))


def test_una_pipa_cara_no_rompe_el_precio_maximo(web):
    demo(web)
    assert web.post("/api/pipas", json=NUEVA | {"precio": 3000}).json()["viajes_nuevos"] == []
    e = ver(web)
    assert len(e["espera"]) == 2 and next(p for p in e["pipas_libres"] if p["nombre"] == "Pipa D")["juntos"] == 0


def test_limites_de_una_pipa_nueva(web):
    demo(web)
    for cambio in ({"capacidad": 100}, {"precio": -5}, {"inicio": 0}, {"capacidad": 3100}, {"nombre": "<b>"}):
        assert web.post("/api/pipas", json=NUEVA | cambio).status_code == 422
    codigos = [web.post("/api/pipas", json=NUEVA | {"precio": 3000}).status_code for _ in range(4)]
    assert codigos == [201, 201, 201, 429]


def test_el_precio_nunca_sube_pase_lo_que_pase(web):
    """Muchos cambios seguidos: nadie paga más de su máximo y los litros nunca rebasan la pipa."""
    import random
    r = random.Random(11)
    demo(web)
    for _ in range(60):
        e = ver(web)
        casas = [p for v in e["viajes"] for p in v["paradas"]] + e["espera"]
        que = r.choice(["cancelar", "cambiar", "pedir", "retraso", "suspender", "activar", "llegada"])
        if que == "cancelar" and len(casas) > 4:
            web.post(f"/api/pedidos/{r.choice(casas)['id']}/cancelar")
        elif que == "cambiar" and casas:
            litros = r.randrange(500, 5001, 100)
            cambiar(web, r.choice(casas)["casa"], litros=litros, espacio_libre=5000,
                    horario=r.choice(["manana", "tarde", "todo"]), angosta=r.random() < .3)
        elif que == "pedir":
            web.post("/api/pedidos", json=PEDIDO | {"litros": r.randrange(500, 2501, 100)})
        elif que == "retraso" and e["viajes"]:
            web.post(f"/api/viajes/{r.choice(e['viajes'])['id']}/retraso", json={"minutos": r.choice([0, 15, 60, 180])})
        elif que == "suspender" and e["viajes"]:
            web.post(f"/api/viajes/{r.choice(e['viajes'])['id']}/suspender")
        elif que == "activar" and (malas := [p for p in e["pipas_libres"] if not p["activa"]]):
            web.post(f"/api/pipas/{malas[0]['id']}/activar")
        elif que == "llegada" and e["viajes"] and r.random() < .3:
            web.post(f"/api/pedidos/{e['viajes'][0]['paradas'][0]['id']}/llegada")
        e = ver(web)
        numeros = [p["casa"] for v in e["viajes"] for p in v["paradas"]] + [p["casa"] for p in e["espera"]]
        assert len(numeros) == len(set(numeros))
        for v in e["viajes"]:
            assert v["litros"] <= v["capacidad"]
            assert all(p["total"] <= p["precio_max"] for p in v["paradas"])
            assert all(v["angosta_ok"] or not p["angosta"] for p in v["paradas"])
            assert all(p["hora"] <= p["hasta"] for p in v["paradas"] if p["estado"] == "asignado")
            if not v["precio_fijo"]:
                assert suma_exacta(v) and v["litros"] * 100 >= v["capacidad"] * 80


# --- mensajes, entrega y bitácora ---

def test_mensajes_rapidos_sin_texto_libre(web):
    demo(web)
    p = primera(web)
    assert web.post(f"/api/pedidos/{p['id']}/mensaje", json={"de": "pipero", "codigo": "camino"}).status_code == 204
    assert web.post(f"/api/pedidos/{p['id']}/mensaje", json={"de": "vecino", "codigo": "camino"}).status_code == 422
    assert web.post(f"/api/pedidos/{p['id']}/mensaje", json={"de": "vecino", "texto": "<b>hola"}).status_code == 422
    assert [m["texto"] for m in primera(web)["mensajes"]] == ["Ya voy en camino."]
    assert web.post(f"/api/pedidos/{buscar(ver(web), 9)['id']}/mensaje",
                    json={"de": "vecino", "codigo": "abro"}).status_code == 409


def test_confirmar_o_reportar_la_entrega(web):
    pid = hasta_cobro(web)
    assert web.post(f"/api/pedidos/{pid}/recepcion", json={}).status_code == 409
    mandar(web, evento("QR00000001"))
    web.post(f"/api/pedidos/{pid}/descarga")
    assert web.post(f"/api/pedidos/{pid}/recepcion", json={"problema": "menos"}).status_code == 204
    e = ver(web)
    assert viaje(e, "Pipa A")["paradas"][0]["recepcion"] == "menos"
    assert e["bitacora"][0]["texto"].endswith("reportó un problema: llegó menos agua.")
    assert web.post(f"/api/pedidos/{pid}/recepcion", json={"problema": "otra"}).status_code == 422
    assert web.post(f"/api/pedidos/{pid}/recepcion", json={}).status_code == 204
    assert viaje(ver(web), "Pipa A")["paradas"][0]["recepcion"] == "completo"


def test_la_bitacora_cuenta_todo_el_recorrido(web):
    demo(web)
    web.post(f"/api/pedidos/{buscar(ver(web), 2)['id']}/cancelar")
    pid = hasta_cobro(web)
    mandar(web, evento("QR00000001"))
    web.post(f"/api/pedidos/{pid}/descarga")
    e = ver(web)
    assert [b["tipo"] for b in reversed(e["bitacora"])] == ["inicio", "cancelacion", "llegada", "cobro", "pago", "descarga"]
    assert {"cancelacion", "llegada", "cobro", "pago", "descarga"} <= set(e["hechos"])


# --- recibo, corte y calendario ---

def test_recibo_que_se_puede_comprobar(web):
    pid = hasta_cobro(web)
    mandar(web, evento("QR00000001"))
    g = primera(web)["pago"]
    q = {k: v[0] for k, v in parse_qs(urlparse(g["verificar"]).query).items()}
    assert g["folio"].startswith("PJ-") and q["f"] == g["folio"] and g["referencia"] == str(pid)
    web.delete("/api/demo")   # el recibo se puede comprobar aunque la demo ya no exista
    assert web.get("/api/verificar", params=q).json() == {"autentico": True}
    for cambio in ({"l": "9000"}, {"m": "100"}, {"f": "PJ-000000-AAAAA"}, {"c": "0000000000"}, {"t": "1"}):
        assert web.get("/api/verificar", params=q | cambio).json() == {"autentico": False}
    assert web.get("/api/verificar", params={"f": "x"}).status_code == 422


def test_corte_del_dia_en_csv(web):
    hasta_cobro(web)
    mandar(web, evento("QR00000001"))
    r = web.get("/api/corte.csv")
    filas = list(csv.reader(io.StringIO(r.content.decode("utf-8-sig"))))
    assert "attachment" in r.headers["content-disposition"] and len(filas) == 9
    assert filas[1][4] == "Pagado" and filas[1][7] == "0.01" and filas[1][8].startswith("PJ-")


def test_evento_de_calendario(web):
    demo(web)
    p = primera(web)
    r = web.get(f"/api/pedidos/{p['id']}/calendario.ics")
    assert r.headers["content-type"].startswith("text/calendar") and "BEGIN:VEVENT\r\n" in r.text
    assert "Datos ficticios" in r.text
    assert web.get(f"/api/pedidos/{buscar(ver(web), 9)['id']}/calendario.ics").status_code == 404


# --- laboratorio ---

COLONIA = {"casas": 12, "semilla": 7, "grandes": 1, "chicas": 1, "angostas": True, "horarios": True}


def test_laboratorio_cumple_las_reglas(web):
    for semilla in range(6):
        r = web.post("/api/laboratorio", json=COLONIA | {"semilla": semilla}).json()
        casas = {c["n"]: c for c in r["casas"]}
        usadas = [n for x in r["rutas"] for n in x["orden"]]
        assert len(usadas) == len(set(usadas)) and r["metodo"] in ("OR-Tools", "propio")
        for x in r["rutas"]:
            assert x["litros"] == sum(casas[n]["litros"] for n in x["orden"]) <= x["capacidad"]
            assert all(casas[n]["desde"] <= h <= casas[n]["hasta"] for n, h in zip(x["orden"], x["horas"]))
        if r["litros_entregados"]:
            assert r["km_juntos"] < r["km_separados"]


def test_laboratorio_repetible_y_con_limites(web):
    def sin_tiempo(r):
        return {k: v for k, v in r.items() if k not in ("ms", "propuestas")}, [(x["metodo"], x["litros"], x["km"]) for x in r["propuestas"]]
    a, b = (laboratorio.correr(**COLONIA) for _ in range(2))
    assert sin_tiempo(a) == sin_tiempo(b)
    assert laboratorio.correr(**COLONIA | {"casas": 15})["casas"][:12] == a["casas"]
    for cambio in ({"casas": 500}, {"grandes": 9}, {"grandes": 0, "chicas": 0}, {"semilla": "x"}, {"casas": 0}):
        assert web.post("/api/laboratorio", json=COLONIA | cambio).status_code == 422


def test_laboratorio_con_casas_puestas_a_mano(web):
    mia = {"lat": 19.36, "lng": -99.28, "litros": 2000}
    solas = COLONIA | {"casas": 0, "angostas": False, "horarios": False}
    r = web.post("/api/laboratorio", json=solas | {"propias": [mia | {"lat": 19.35 + i / 200} for i in range(5)]}).json()
    assert [c["litros"] for c in r["casas"]] == [2000] * 5 and r["litros_entregados"] == 10_000
    assert r["km_juntos"] <= r["km_como_piden"] <= r["km_separados"]
    mezcla = web.post("/api/laboratorio", json=COLONIA | {"casas": 3, "propias": [mia]}).json()
    assert [c["n"] for c in mezcla["casas"]] == [1, 2, 3, 4] and mezcla["casas"][3]["lat"] == 19.36
    for mal in ({"lat": 25.0}, {"lng": 0}, {"litros": 100}, {"litros": 9000}, {"nombre": "x"}):
        assert web.post("/api/laboratorio", json=solas | {"propias": [mia | mal]}).status_code == 422
    assert web.post("/api/laboratorio", json=COLONIA | {"casas": 15, "propias": [mia] * 6}).status_code == 422


def test_el_laboratorio_dice_que_consiguio_cada_metodo(web):
    for semilla in range(8):
        r = web.post("/api/laboratorio", json=COLONIA | {"semilla": semilla}).json()
        gana = next(p for p in r["propuestas"] if p["metodo"] == r["metodo"])
        assert {p["metodo"] for p in r["propuestas"]} == {"OR-Tools", "propio"}
        assert all((-gana["litros"], gana["km"]) <= (-p["litros"], p["km"]) for p in r["propuestas"])
        assert r["km_juntos"] <= r["km_como_piden"]


# --- calificar ---

def test_calificar_solo_despues_de_la_descarga(web):
    pid = hasta_cobro(web)
    ruta = f"/api/pedidos/{pid}/calificacion"
    assert web.post(ruta, json={"estrellas": 5}).status_code == 409
    mandar(web, evento("QR00000001"))
    assert web.post(ruta, json={"estrellas": 5}).status_code == 409
    web.post(f"/api/pedidos/{pid}/descarga")
    for mal in (0, 6, "5", 4.5, None):
        assert web.post(ruta, json={"estrellas": mal}).status_code == 422
    assert viaje(ver(web), "Pipa A")["calificacion"] is None
    assert web.post(ruta, json={"estrellas": 2}).status_code == 204
    assert web.post(ruta, json={"estrellas": 4}).status_code == 204   # cambió de opinión
    v = viaje(ver(web), "Pipa A")
    assert v["calificacion"] == {"promedio": 4.0, "cuantas": 1} and v["paradas"][0]["estrellas"] == 4
    assert "Estrellas" in web.get("/api/corte.csv").text
    web.cookies.clear()
    demo(web)
    assert web.post(ruta, json={"estrellas": 1}).status_code == 404   # otra sesión no puede


# --- tus datos ---

def test_mis_datos_trae_todo_menos_las_llaves(web):
    assert web.get("/api/mis-datos").status_code == 404
    pid = hasta_cobro(web)
    web.post(f"/api/pedidos/{pid}/mensaje", json={"de": "vecino", "codigo": "gracias"})
    mandar(web, evento("QR00000001", tx="TXMIA"))
    r = web.get("/api/mis-datos")
    d = r.json()
    assert "attachment" in r.headers["content-disposition"] and r.headers["cache-control"] == "no-store"
    assert len(d["pedidos"]) == 10 and len(d["pipas"]) == 3 and len(d["paradas"]) == 8
    assert d["pagos"][0]["monto_centavos"] == 1 and d["cobros"][0]["estado"] == "pagado" and d["mensajes"][0]["codigo"] == "gracias"
    assert d["empezo"].endswith("-06:00") and d["movimientos"]
    for secreto in (web.cookies["pipajunta"], "QR00000001", "000000000000000000", "llave-de-prueba"):
        assert secreto not in r.text
    web.cookies.clear()
    demo(web)
    assert web.get("/api/mis-datos").json()["pagos"] == []   # cada quien ve lo suyo


# --- intenta hacer trampa ---

def test_las_trampas_de_la_pagina_no_cambian_nada(web):
    """Los mismos nueve intentos de /trampas, contra el servidor."""
    e = demo(web)
    p, antes = primera(web), ver(web)
    completo = {"litros": p["litros_pedidos"], "espacio_libre": p["espacio_libre"], "horario": "todo", "lat": p["lat"], "lng": p["lng"],
                "angosta": p["angosta"], "indicaciones": p["indicaciones"]}
    ids = [x["id"] for v in e["viajes"] for x in v["paradas"]] + [x["id"] for x in e["espera"]]
    ultima = viaje(e, "Pipa A")["paradas"][-1]
    cuerpo = {"type": "codi.qr.payment_received", "amount": 0.01, "codiQrId": "inventado", "transactionId": "inventada", "datePaid": 1}
    firma = {"webhook-id": "trampa-1", "webhook-timestamp": "1", "webhook-signature": "v1,aW52ZW50YWRh", "x-pipajunta-prueba": "1"}
    intentos = [
        (web.post(f"/api/pedidos/{p['id']}/descarga"), 409, "falta la confirmación del pago"),
        (web.put(f"/api/pedidos/{p['id']}", json=completo | {"estado": "pagado"}), 422, "los decide el servidor"),
        (web.post(f"/api/pedidos/{p['id']}/cobro", json={"litros": p["litros"], "monto": 0}), 422, "los decide el servidor"),
        (web.post(f"/api/pedidos/{max(ids) + 1000}/cancelar"), 404, "no existe en tu sesión"),
        (web.post(f"/api/pedidos/{ultima['id']}/llegada"), 409, "Primero hay que terminar"),
        (web.post("/api/pedidos", json=PEDIDO | {"litros": 5000, "espacio_libre": 1000}), 422, "solo caben 1,000 litros"),
        (web.post(f"/api/pedidos/{p['id']}/mensaje", json={"de": "vecino", "codigo": "<b>hola</b>"}), 422, "no existe")]
    for r, codigo, texto in intentos:
        assert r.status_code == codigo and texto in r.json()["error"], r.text
    r = web.post("/webhooks/pey", json=cuerpo, headers=firma)
    assert r.status_code == 401 and r.json() == {"resultado": "firma_invalida"}
    assert web.get("/api/verificar?f=PJ-261215-7K4MX&m=1&t=1&l=9000&c=0123456789").json() == {"autentico": False}
    assert [x["estado"] for v in ver(web)["viajes"] for x in v["paradas"]] == [x["estado"] for v in antes["viajes"] for x in v["paradas"]]


def test_la_firma_de_prueba_no_ensucia_el_estado(web):
    from app import cobros
    antes = cobros.diagnostico()["firmas_invalidas"]
    web.post("/webhooks/pey", json={}, headers={"x-pipajunta-prueba": "1"})
    assert cobros.diagnostico()["firmas_invalidas"] == antes
    assert web.post("/webhooks/pey", json={}).status_code == 401
    assert cobros.diagnostico()["firmas_invalidas"] == antes + 1


def test_el_estado_mide_cuanto_tarda_un_aviso(web):
    assert web.get("/api/estado").json()["mediana_ms"] is None
    hasta_cobro(web)
    mandar(web, evento("QR00000001"))
    e = web.get("/api/estado").json()
    assert e["avisos_medidos"] == 1 and 0 <= e["mediana_ms"] < 1000


# --- estado del servicio ---

def test_estado_no_ensena_secretos(web, monkeypatch):
    monkeypatch.setenv("PUBLIC_URL", "https://pipajunta.ejemplo")
    r = web.get("/api/estado")
    assert "llave-de-prueba" not in r.text and "whsec" not in r.text
    assert r.json()["webhook"] == "https://pipajunta.ejemplo/webhooks/pey" and r.json()["ultimo_aviso"] is None
    monkeypatch.delenv("PUBLIC_URL")   # con https la cookie no viaja en las pruebas
    hasta_cobro(web)
    mandar(web, evento("QR00000001"))
    e = web.get("/api/estado").json()
    assert e["ultimo_aviso"] and e["pagos"] == 1


@pytest.mark.parametrize("pipa", ["Pipa A", "Pipa B"])
def test_viaje_completo_hasta_la_ultima_casa(web, pipa):
    """Todas las casas de una pipa: llegada, cobro, pago, descarga, y el viaje termina."""
    demo(web)
    n = len(viaje(ver(web), pipa)["paradas"])
    for i in range(1, n + 1):
        p = llegar(web, pipa)
        assert cobrar(web, p).status_code == 200, i
        assert mandar(web, evento(f"QR{i:08d}", tx=f"T{i}"), wid=f"w{i}").json()["resultado"] == "pagado"
        assert web.post(f"/api/pedidos/{p['id']}/descarga").status_code == 204
    v = viaje(ver(web), pipa)
    assert v["terminado"] and v["cobrado"] == v["precio"] and v["por_cobrar"] == 0 and v["entregados"] == v["litros"]
    assert estado_de(web, v["paradas"][0]["id"]) == "descargado"
