"""Cobro con QR y al celular, webhook firmado, conciliación y casos que tiene que aguantar."""
import logging
from concurrent.futures import ThreadPoolExecutor

import httpx
import pytest
from ayudas import (cobrar, con_pantalla, demo, estado_de, hasta_cobro, llegar, mover_reloj,
                    pagos_guardados, primera)
from conftest import evento, evento_celular, evento_enlace, mandar
from fastapi.testclient import TestClient

from app import cobros, db

TEL = "5587654321"


def al_celular(web, pid, telefono=TEL):
    return web.post(f"/api/pedidos/{pid}/cobro-celular", json={"telefono": telefono})


def pagar_en_api(pey, qr, tx="TX9", monto=0.01):
    pey.pagos[qr] = [{"id": tx, "status": "PAID", "amount": monto, "datePaid": db.ahora()}]


# --- QR ---

def test_qr_lleva_los_datos_documentados(web, pey):
    pid = hasta_cobro(web)
    c = pey.creados[0]
    assert c["amount"] == .01 and c["expiration"] == 600 and c["numRef"] == str(pid)
    assert c["concept"].startswith("PipaJunta DEMO casa ") and len(c["concept"]) <= 40
    assert set(c["metadata"]) == {"pedido_id", "cobro_id", "litros"} and "phoneNumber" not in c


def test_doble_toque_no_crea_otro_qr(web, pey):
    demo(web)
    p = llegar(web)
    with ThreadPoolExecutor(4) as hilos:
        rs = list(hilos.map(lambda _: cobrar(web, p), range(4)))
    assert {r.status_code for r in rs} == {200} and len(pey.creados) == 1


def test_webhook_valido_paga_y_permite_descargar(web):
    pid = hasta_cobro(web)
    assert web.post(f"/api/pedidos/{pid}/descarga").status_code == 409
    assert mandar(web, evento("QR00000001")).json() == {"resultado": "pagado"}
    p = primera(web)
    assert p["estado"] == "pagado" and p["cobro"] is None and p["pago"]["monto"] == 1
    assert p["pago"]["via"] == "aviso" and p["pago"]["guardado_ms"] >= p["pago"]["recibido_ms"]
    assert web.post(f"/api/pedidos/{pid}/descarga").status_code == 204
    assert estado_de(web, pid) == "descargado"


def test_firma_falsa_no_cambia_nada(web):
    pid = hasta_cobro(web)
    antes = web.get("/api/estado").json()["firmas_invalidas"]
    assert mandar(web, evento("QR00000001"), secreto="whsec_b3RyYS1jb3NhLXF1ZS1uby1lcw==").status_code == 401
    assert web.post("/webhooks/pey", json=evento("QR00000001")).status_code == 401
    assert estado_de(web, pid) == "cobrando" and not pagos_guardados()
    assert web.get("/api/estado").json()["firmas_invalidas"] == antes + 2


def test_webhook_repetido_registra_un_pago(web):
    hasta_cobro(web)
    mandar(web, evento("QR00000001"))
    assert mandar(web, evento("QR00000001")).json()["resultado"] == "repetido"
    assert mandar(web, evento("QR00000001"), wid="msg_2").json()["resultado"] == "ya_registrado"
    assert len(pagos_guardados()) == 1


def test_segundo_pago_del_mismo_qr_es_duplicado(web):
    pid = hasta_cobro(web)
    mandar(web, evento("QR00000001"))
    assert mandar(web, evento("QR00000001", tx="TX2"), wid="msg_2").json()["resultado"] == "duplicado"
    assert [p["duplicado"] for p in pagos_guardados()] == [0, 1] and estado_de(web, pid) == "pagado"
    assert primera(web)["duplicados"] == 1


@pytest.mark.parametrize("monto", [0.02, 5, 0.014, None, "x", True, float("1e400")])
def test_monto_distinto_queda_en_revision(web, monto):
    pid = hasta_cobro(web)
    assert mandar(web, evento("QR00000001", monto=monto)).json()["resultado"] == "en_revision"
    assert estado_de(web, pid) == "en_revision"
    assert web.post(f"/api/pedidos/{pid}/descarga").status_code == 409


@pytest.mark.parametrize("cuerpo,resultado,codigo", [
    ({"type": "payment_link.status_update"}, "evento_ignorado", 200),
    ({"type": "codi.qr.payment_received"}, "cuerpo_invalido", 400),
    ([1, 2], "cuerpo_invalido", 400), (evento("QR-de-otro"), "cobro_desconocido", 200)])
def test_avisos_que_no_son_de_un_cobro_nuestro(web, cuerpo, resultado, codigo):
    pid = hasta_cobro(web)
    r = mandar(web, cuerpo)
    assert (r.json()["resultado"], r.status_code) == (resultado, codigo) and estado_de(web, pid) == "cobrando"


def test_fecha_absurda_no_rompe_el_registro(web):
    hasta_cobro(web)
    assert mandar(web, evento("QR00000001", datePaid=10**18)).json()["resultado"] == "pagado"


# --- consulta directa y vencimiento ---

def test_sin_webhook_la_consulta_encuentra_el_pago(web, pey, monkeypatch):
    pid = hasta_cobro(web)
    pagar_en_api(pey, "QR00000001")
    con_pantalla(monkeypatch)
    mover_reloj(monkeypatch, 19)
    cobros.conciliar()
    assert pey.consultas == 0
    mover_reloj(monkeypatch, 22)
    cobros.conciliar()
    assert estado_de(web, pid) == "pagado" and primera(web)["pago"]["via"] == "consulta"
    mandar(web, evento("QR00000001", tx="TX9"))   # el webhook llega tarde
    assert len(pagos_guardados()) == 1


def test_sin_pantallas_abiertas_se_consulta_menos(web, pey, monkeypatch):
    hasta_cobro(web)
    con_pantalla(monkeypatch, 0)
    mover_reloj(monkeypatch, 60)
    cobros.conciliar()
    assert pey.consultas == 0
    mover_reloj(monkeypatch, 125)
    cobros.conciliar()
    assert pey.consultas == 1


def test_ya_pague_revisa_en_ese_momento(web, pey):
    pid = hasta_cobro(web)
    assert web.post(f"/api/pedidos/{pid}/revisar").json() == {"encontrado": False}
    assert web.post(f"/api/pedidos/{pid}/revisar").status_code == 429
    pagar_en_api(pey, "QR00000001")
    cobros._revisados.clear()
    assert web.post(f"/api/pedidos/{pid}/revisar").json() == {"encontrado": True}
    assert estado_de(web, pid) == "pagado"
    pey.falla = 500
    assert web.post(f"/api/pedidos/{pid}/revisar").json() == {"encontrado": True}   # ya pagado: no consulta


def test_revisar_con_el_api_caido_no_marca_nada(web, pey):
    pid = hasta_cobro(web)
    pey.falla = 503
    r = web.post(f"/api/pedidos/{pid}/revisar")
    assert r.status_code == 502 and estado_de(web, pid) == "cobrando"


def test_qr_vence_y_se_puede_generar_otro(web, pey, monkeypatch):
    pid = hasta_cobro(web)
    mover_reloj(monkeypatch, 601)
    cobros.conciliar()
    assert estado_de(web, pid) == "qr_vencido"
    assert web.post(f"/api/pedidos/{pid}/cobro", json={"litros": 1000}).status_code == 200
    assert len(pey.creados) == 2
    mandar(web, evento("QR00000001"))   # pagó el primero en el último segundo
    assert estado_de(web, pid) == "pagado" and primera(web)["litros"] == 1500
    assert mandar(web, evento("QR00000002", tx="TX2"), wid="m2").json()["resultado"] == "duplicado"


def test_al_vencer_hace_una_ultima_consulta(web, pey, monkeypatch):
    pid = hasta_cobro(web)
    pagar_en_api(pey, "QR00000001")
    mover_reloj(monkeypatch, 601)
    cobros.conciliar()
    assert estado_de(web, pid) == "pagado"


def test_al_vencer_con_el_api_caido_insiste_un_minuto(web, pey, monkeypatch):
    pid = hasta_cobro(web)
    pey.falla = 500
    mover_reloj(monkeypatch, 601)
    cobros.conciliar()
    assert estado_de(web, pid) == "cobrando"
    mover_reloj(monkeypatch, 671)
    cobros.conciliar()
    assert estado_de(web, pid) == "qr_vencido"


def test_429_deja_descansar_al_api(web, pey, monkeypatch):
    hasta_cobro(web)
    con_pantalla(monkeypatch)
    pey.falla = 429
    mover_reloj(monkeypatch, 25)
    cobros.conciliar()
    pey.falla = None
    mover_reloj(monkeypatch, 50)
    cobros.conciliar()
    assert pey.consultas == 0


@pytest.mark.parametrize("codigo", [400, 429, 500, 503])
def test_falla_del_api_no_marca_nada(web, pey, codigo):
    demo(web)
    p = llegar(web)
    pey.falla = codigo
    r = cobrar(web, p)
    assert r.status_code == 502
    assert r.json()["error"] == "No se pudo crear el cobro. No se te cobró nada. Intenta otra vez."
    assert primera(web)["estado"] == "en_puerta"
    pey.falla = None
    assert cobrar(web, p).status_code == 200


def test_ajustar_litros_baja_el_total(web):
    demo(web)
    p = llegar(web)
    q = cobrar(web, p, 1000).json()["viajes"][0]["paradas"][0]
    assert q["litros"] == 1000 and q["total"] == 18000 and q["cobro"]["total_ejemplo"] == 18000
    assert web.post(f"/api/pedidos/{p['id']}/cobro", json={"litros": 1000, "monto": 5}).status_code == 422


def test_no_cobra_mas_litros_de_los_pedidos(web):
    demo(web)
    p = llegar(web)
    assert cobrar(web, p, p["litros"] + 1).status_code == 422 and cobrar(web, p, 50).status_code == 422


def test_limite_de_5_cobros_por_sesion(web, pey):
    pid, codigos = hasta_cobro(web), []
    for _ in range(5):
        with db.transaccion() as con:
            con.execute("UPDATE cobros SET vence=1 WHERE estado='vigente'")
        codigos.append(web.post(f"/api/pedidos/{pid}/cobro", json={"litros": 1000}).status_code)
    assert codigos == [200] * 4 + [429] and len(pey.creados) == 5


def test_limite_de_15_cobros_por_conexion(web, pey):
    codigos = []
    for _ in range(16):
        web.cookies.clear()
        demo(web)
        codigos.append(cobrar(web, llegar(web)).status_code)
    assert codigos == [200] * 15 + [429]


def test_sin_llave_avisa_y_no_cobra(web, monkeypatch):
    demo(web)
    p = llegar(web)
    monkeypatch.delenv("PEY_API_KEY")
    assert cobrar(web, p).status_code == 503
    assert web.get("/salud").json()["cobro_configurado"] is False
    assert web.get("/api/estado").json()["llave"] is False


def test_el_monto_real_nunca_pasa_de_un_peso(monkeypatch):
    for puesto, real in (("1", 1), ("", 1), ("0", 1), ("36000", 100)):
        monkeypatch.setenv("DEMO_AMOUNT_CENTS", puesto)
        assert cobros.monto_demo() == real


# --- al celular ---

def test_cobro_al_celular_completo(web, pey):
    pid = hasta_cobro(web)
    r = al_celular(web, pid)
    assert r.status_code == 200, r.text
    c = pey.creados[1]
    assert c["phoneNumber"] == TEL and c["amount"] == .01 and c["expiration"] == 600
    p = primera(web)
    assert p["estado"] == "cobrando" and p["cobro"] and p["cobro_celular"]["monto"] == 1
    assert mandar(web, evento_celular("PN00000002")).json()["resultado"] == "pagado"
    p = primera(web)
    assert p["estado"] == "pagado" and p["pago"]["metodo"] == "celular"
    # Si además paga el QR, queda como duplicado.
    assert mandar(web, evento("QR00000001"), wid="m2").json()["resultado"] == "duplicado"


def test_el_celular_no_se_guarda_ni_se_registra(web, caplog):
    caplog.set_level(logging.DEBUG)
    al_celular(web, hasta_cobro(web))
    with db.transaccion() as con:
        assert TEL not in "\n".join(con.iterdump())
    assert TEL not in caplog.text and TEL not in web.get("/api/viajes").text


def test_consulta_directa_del_cobro_al_celular(web, pey, monkeypatch):
    pid = hasta_cobro(web)
    al_celular(web, pid)
    pey.pagos["PN00000002"] = {"id": "PN00000002", "status": "PAID", "amount": 0.01, "datePaid": db.ahora()}
    con_pantalla(monkeypatch)
    mover_reloj(monkeypatch, 25)
    cobros.conciliar()
    assert estado_de(web, pid) == "pagado" and primera(web)["pago"]["metodo"] == "celular"


def test_si_vence_el_qr_sigue_vigente_el_del_celular(web, monkeypatch):
    pid = hasta_cobro(web)
    al_celular(web, pid)
    with db.transaccion() as con:
        con.execute("UPDATE cobros SET vence=1, consultado=1 WHERE metodo='qr'")
    cobros.conciliar()
    p = primera(web)
    assert p["estado"] == "cobrando" and p["cobro"] is None and p["cobro_celular"]
    with db.transaccion() as con:
        con.execute("UPDATE cobros SET vence=1, consultado=1 WHERE metodo='celular'")
    cobros.conciliar()
    assert estado_de(web, pid) == "qr_vencido"


def test_primero_el_pipero_confirma_los_litros(web, pey):
    demo(web)
    p = llegar(web)
    assert al_celular(web, p["id"]).status_code == 409 and not pey.creados


@pytest.mark.parametrize("telefono", ["123", "55876543210", "55-8765-43", "<b>5587654", "", None, 5587654321])
def test_celular_invalido(web, pey, telefono):
    pid = hasta_cobro(web)
    assert al_celular(web, pid, telefono).status_code == 422 and len(pey.creados) == 1


def test_doble_toque_no_manda_dos_notificaciones(web, pey):
    pid = hasta_cobro(web)
    assert al_celular(web, pid).status_code == al_celular(web, pid).status_code == 200
    assert len(pey.creados) == 2


def test_maximo_3_cobros_por_hora_al_mismo_celular(web, pey):
    codigos = []
    for _ in range(4):
        web.cookies.clear()
        codigos.append(al_celular(web, hasta_cobro(web)).status_code)
    assert codigos == [200, 200, 200, 429]


def test_si_el_banco_no_acepta_el_celular_queda_el_qr(web, pey):
    pid = hasta_cobro(web)
    pey.falla_celular = 400
    r = al_celular(web, pid)
    assert r.status_code == 502 and "paga con el QR" in r.json()["error"]
    assert estado_de(web, pid) == "cobrando" and primera(web)["cobro"] and not primera(web)["cobro_celular"]


def test_antes_de_mandarlo_al_celular_revisa_si_ya_pago_el_qr(web, pey):
    pid = hasta_cobro(web)
    pagar_en_api(pey, "QR00000001")
    assert al_celular(web, pid).status_code == 200
    assert estado_de(web, pid) == "pagado" and len(pey.creados) == 1


# --- con enlace de pago, para que pague otra persona ---

@pytest.fixture
def segura(pey, monkeypatch):
    """La app como queda publicada: con dirección https."""
    monkeypatch.setenv("PUBLIC_URL", "https://pipajunta.ejemplo/")
    from app.main import app
    with TestClient(app, base_url="https://pipajunta.ejemplo") as c:
        yield c


def con_enlace(web):
    pid = hasta_cobro(web)
    r = web.post(f"/api/pedidos/{pid}/cobro-enlace")
    assert r.status_code == 200, r.text
    return pid, next(p for v in r.json()["viajes"] for p in v["paradas"] if p["id"] == pid)["cobro_enlace"]


def test_cobro_con_enlace_completo(segura, pey):
    pid, enlace = con_enlace(segura)
    assert enlace["url"] == "https://app.pey.mx/payment-link/PL00000002" and enlace["monto"] == 1
    assert pey.creados[-1] == {
        "amount": 0.01, "successUrl": "https://pipajunta.ejemplo/gracias", "clientReferenceId": "pipajunta-2",
        "backUrl": "https://pipajunta.ejemplo/gracias?pago=no",
        "metadata": {"pedido_id": str(pid), "cobro_id": "2", "litros": "1500"}}
    r = mandar(segura, evento_enlace("PL00000002", estado="PROCESSING"), "msg_p")
    assert r.json()["resultado"] == "evento_ignorado" and estado_de(segura, pid) == "cobrando"
    assert mandar(segura, evento_enlace("PL00000002")).json()["resultado"] == "pagado"
    assert estado_de(segura, pid) == "pagado"
    assert mandar(segura, evento_enlace("PL00000002"), "msg_2").json()["resultado"] == "ya_registrado"
    assert mandar(segura, evento("QR00000001", "TXQ"), "msg_3").json()["resultado"] == "duplicado"


def test_el_enlace_compara_lo_que_recibe_el_pipero(segura):
    pid, _ = con_enlace(segura)
    assert mandar(segura, evento_enlace("PL00000002", comision=3.5)).json()["resultado"] == "pagado"
    assert pagos_guardados()[0]["monto_centavos"] == 1 and estado_de(segura, pid) == "pagado"


def test_enlace_con_otro_monto_queda_en_revision(segura):
    pid, _ = con_enlace(segura)
    assert mandar(segura, evento_enlace("PL00000002", base=0.02)).json()["resultado"] == "en_revision"
    assert estado_de(segura, pid) == "en_revision"


def test_doble_toque_devuelve_el_mismo_enlace(segura, pey):
    pid, enlace = con_enlace(segura)
    segura.post(f"/api/pedidos/{pid}/cobro-enlace")
    e = segura.get("/api/viajes").json()
    assert next(p for v in e["viajes"] for p in v["paradas"] if p["id"] == pid)["cobro_enlace"] == enlace
    assert len(pey.creados) == 2


def test_consulta_directa_del_enlace(segura, pey, monkeypatch):
    pid, _ = con_enlace(segura)
    con_pantalla(monkeypatch)
    pey.pagos["PL00000002"] = {"id": "PL00000002", "status": "PAID", "transactions": evento_enlace("x", "TXC")["transactions"]}
    mover_reloj(monkeypatch, 21)
    cobros.conciliar()
    assert estado_de(segura, pid) == "pagado" and pagos_guardados()[0]["via"] == "consulta"


def test_sin_https_no_se_ofrece_el_enlace(web, pey):
    pid = hasta_cobro(web)
    assert web.get("/api/info").json()["enlace_listo"] is False
    assert web.post(f"/api/pedidos/{pid}/cobro-enlace").status_code == 503 and len(pey.creados) == 1


@pytest.mark.parametrize("respuesta", [{"id": "PL1"}, {"id": "PL1", "url": "javascript:alert(1)"}, {"id": "", "url": "https://x"}])
def test_respuesta_rara_al_crear_el_enlace(segura, monkeypatch, respuesta):
    pid = hasta_cobro(segura)
    monkeypatch.setattr(cobros, "_pedir_api", lambda m, ruta, **_: httpx.Response(
        200, json=respuesta if m == "POST" else {"items": []}, request=httpx.Request(m, "https://x")))
    r = segura.post(f"/api/pedidos/{pid}/cobro-enlace")
    assert r.status_code == 502 and "No se pudo crear el enlace de pago" in r.json()["error"]
    assert estado_de(segura, pid) == "cobrando"


@pytest.mark.parametrize("roto", [{"transactions": None}, {"transactions": [{}]}, {"transactions": [{"transactionId": None}]},
                                  {"paymentLinkId": None}, {"transactions": [{"transactionId": "T", "amountBreakdown": 3}]}])
def test_aviso_de_enlace_incompleto(segura, roto):
    pid, _ = con_enlace(segura)
    assert mandar(segura, evento_enlace("PL00000002") | roto).status_code == 400
    assert estado_de(segura, pid) == "cobrando" and not pagos_guardados()
