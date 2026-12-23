"""Cobro CoDi con el API de pey: crear el cobro, recibir el webhook y conciliar.

Hay tres formas de mandarlo: un QR en la pantalla, una notificación al celular o un enlace de pago.
registrar_pago es el único lugar donde un pedido pasa a «pagado».
"""
import json
import logging
import os
import threading
import time
from collections import defaultdict
from decimal import Decimal, InvalidOperation
from statistics import median

import httpx
from standardwebhooks.webhooks import Webhook

from . import eventos, pedidos, recibos
from .bitacora import anotar
from .db import ahora, ahora_ms, transaccion
from .errores import Problema
from .eventos import avisar

log = logging.getLogger("pipajunta.cobros")

API = "https://api.pey.mx"
# Cada forma de cobrar: dónde se crea, qué columna guarda su identificador en pey y cómo llega el aviso de su pago.
METODOS = {
    "qr": {"ruta": "/codi/qr", "columna": "codi_qr_id", "aviso": "codi.qr.payment_received", "campo": "codiQrId"},
    "celular": {"ruta": "/codi/pn", "columna": "transaccion_id", "aviso": "codi.pn.payment_received", "campo": "transactionId"},
    "enlace": {"ruta": "/payment-link/create", "columna": "enlace_id", "aviso": "payment_link.status_updated", "campo": "paymentLinkId"},
}
AVISOS = {m["aviso"]: nombre for nombre, m in METODOS.items()}
DURACION = 600            # segundos que dura un cobro
CADA_CUANTO = 20          # segundos entre consultas directas
SIN_PANTALLAS = 120       # si nadie tiene la demo abierta, se consulta menos
GRACIA = 60               # si el API falla al vencer, cuánto más se insiste
COBROS_POR_SESION = 5     # por hora
FALLA = "No se pudo crear el cobro. No se te cobró nada. Intenta otra vez."
FALLAS = {
    "qr": FALLA,
    "celular": "No se pudo mandar el cobro a ese celular. No se te cobró nada. Revisa que tu banco tenga CoDi activado "
               "con ese número, o paga con el QR.",
    "enlace": "No se pudo crear el enlace de pago. No se te cobró nada. Intenta otra vez o paga con el QR."}
COMO = {"qr": "con QR", "celular": "y se mandó a un celular", "enlace": "con enlace de pago"}

cliente = httpx.Client(base_url=API, timeout=httpx.Timeout(15, connect=5))
_candados: dict[int, threading.Lock] = defaultdict(threading.Lock)
_revisados: dict[int, float] = {}
_pausa_hasta = 0.0        # tras un 429 se deja descansar al API
_diagnostico = {"firmas_invalidas": 0, "ultima_invalida": None, "error_api": None, "error_api_en": None}


def monto_demo() -> int:
    """Centavos reales por cobro. Es una demo: nunca más de un peso."""
    return min(max(int(os.environ.get("DEMO_AMOUNT_CENTS") or 1), 1), 100)


def configurado() -> bool:
    return bool(os.environ.get("PEY_API_KEY") and os.environ.get("PEY_WEBHOOK_SECRET"))


def sitio() -> str:
    """Dirección pública de la app, sin diagonal al final."""
    return os.environ.get("PUBLIC_URL", "").rstrip("/")


def enlace_disponible() -> bool:
    """pey solo acepta regresar a direcciones con https."""
    return configurado() and sitio().startswith("https://")


def a_centavos(monto) -> int | None:
    """Pesos del API a centavos enteros. None si no es un monto exacto."""
    if isinstance(monto, bool):
        return None
    try:
        c = Decimal(str(monto)) * 100
        return int(c) if c.is_finite() and c == c.to_integral_value() else None
    except (InvalidOperation, ValueError):
        return None


def _fecha(valor) -> int:
    """La fecha del pago si es creíble; si no, la de ahora."""
    t = ahora()
    return int(valor) if isinstance(valor, (int, float)) and t - 7 * 86400 < valor < t + 86400 else t


def _pedir_api(metodo: str, ruta: str, **kw) -> httpx.Response:
    r = cliente.request(metodo, ruta, headers={"Authorization": f"Bearer {os.environ['PEY_API_KEY']}"}, **kw)
    if r.status_code >= 400 and r.status_code != 404:
        _diagnostico.update(error_api=r.status_code, error_api_en=ahora())
    return r


# ---------- crear ----------

def con_candado(pedido_id: int):
    """Para que cancelar o cambiar no se cruce con un cobro que se está creando."""
    return _candados[pedido_id]


def _ultimo_cobro(con, pedido_id, metodo=None):
    return con.execute(
        "SELECT * FROM cobros WHERE pedido_id=? AND estado NOT IN ('creando','fallido') AND metodo LIKE ? "
        "ORDER BY id DESC LIMIT 1", (pedido_id, metodo or "%")).fetchone()


def _ya_se_pago(cobro) -> bool:
    """Antes de dar otro cobro se confirma que el anterior no se haya pagado."""
    try:
        return consultar(cobro)
    except httpx.HTTPError:
        raise Problema(502, FALLA) from None


def crear(sesion: str, pedido_id: int, litros: int, permitir) -> None:
    """Confirma los litros y crea el QR. Con doble toque devuelve el mismo QR vigente."""
    with _candados[pedido_id]:
        with transaccion() as con:
            pedidos.la_sesion(con, sesion)
            p = pedidos.cargar_pedido(con, sesion, pedido_id)
            previo, qr = _ultimo_cobro(con, pedido_id), _ultimo_cobro(con, pedido_id, "qr")
        if p["estado"] == "cobrando" and qr and qr["estado"] == "vigente" and qr["vence"] > ahora():
            return
        if p["estado"] not in ("en_puerta", "cobrando", "qr_vencido"):
            raise Problema(409, "Este pedido no está listo para cobrarse.")
        if not configurado():
            raise Problema(503, "El cobro todavía no está conectado. No se te cobró nada.")
        if previo:
            if _ya_se_pago(previo):
                return
            if previo["vence"] <= ahora():
                _vencer(previo["id"])
        if not 100 <= litros <= p["litros_pedidos"]:
            raise Problema(422, f"Los litros van de 100 a {p['litros_pedidos']:,}, que es lo que pidió la casa.")
        with transaccion() as con:
            viaje = pedidos.viaje_de(con, pedido_id)
            total = p["total_centavos"]
            if litros != p["litros"]:
                precio = pedidos.pipa_de(con, viaje)["precio_centavos"]
                total = min(p["precio_max_centavos"], pedidos.por_litros(precio, litros, viaje["litros_precio_fijo"]))
        _emitir(sesion, p, litros, total, "qr", permitir)


def crear_otro(sesion: str, pedido_id: int, metodo: str, permitir, telefono: str | None = None) -> None:
    """El mismo cobro por otro camino: al celular o con un enlace. El número no se guarda ni se registra."""
    with _candados[pedido_id]:
        with transaccion() as con:
            pedidos.la_sesion(con, sesion)
            p = pedidos.cargar_pedido(con, sesion, pedido_id)
            previo, igual = _ultimo_cobro(con, pedido_id), _ultimo_cobro(con, pedido_id, metodo)
        if p["estado"] not in ("cobrando", "qr_vencido"):
            raise Problema(409, "Primero el pipero tiene que confirmar los litros.")
        if igual and igual["estado"] == "vigente":
            # El enlace sirve hasta que vence; la notificación se puede repetir después de 15 segundos.
            if igual["vence"] > ahora() if metodo == "enlace" else igual["creado"] > ahora() - 15:
                return
        if not configurado() or metodo == "enlace" and not enlace_disponible():
            raise Problema(503, "El cobro todavía no está conectado. No se te cobró nada.")
        if previo and _ya_se_pago(previo):
            return
        _emitir(sesion, p, p["litros"], p["total_centavos"], metodo, permitir, telefono)


def _cuerpo(p, litros, metodo, cobro_id, monto, telefono) -> dict:
    """Lo que se le manda a pey. Nada personal en metadata."""
    cuerpo = {"amount": monto / 100,
              "metadata": {"pedido_id": str(p["id"]), "cobro_id": str(cobro_id), "litros": str(litros)}}
    if metodo == "enlace":
        return cuerpo | {"successUrl": f"{sitio()}/gracias", "backUrl": f"{sitio()}/gracias?pago=no",
                         "clientReferenceId": f"pipajunta-{cobro_id}"}
    cuerpo |= {"concept": f"PipaJunta DEMO casa {p['casa']}"[:40], "expiration": DURACION,
               "numRef": str(p["id"] % 10_000_000)}
    return cuerpo | {"phoneNumber": telefono} if metodo == "celular" else cuerpo


def _lo_creado(metodo, datos) -> dict:
    """Las columnas que se guardan de la respuesta de pey. Falla si falta algo."""
    columnas = {"qr": {"codi_qr_id": "id", "qr_string": "qrString"}, "celular": {"transaccion_id": "transactionId"},
                "enlace": {"enlace_id": "id", "enlace_url": "url"}}[metodo]
    creado = {columna: datos[campo] for columna, campo in columnas.items()}
    if not all(isinstance(x, str) and x for x in creado.values()):
        raise ValueError
    if metodo == "enlace" and not creado["enlace_url"].startswith("https://"):
        raise ValueError
    return creado


def _emitir(sesion, p, litros, total, metodo, permitir, telefono=None):
    """Aparta el cobro, lo pide al API y lo guarda. Si algo falla no queda nada a medias."""
    with transaccion() as con:
        usados = con.execute(
            "SELECT COUNT(*) n FROM cobros c JOIN pedidos p ON p.id=c.pedido_id "
            "WHERE p.sesion_id=? AND c.creado>? AND c.estado!='fallido'", (sesion, ahora() - 3600)).fetchone()["n"]
        if usados >= COBROS_POR_SESION or not permitir():
            raise Problema(429, "Ya se generaron muchos cobros en la última hora. Espera un rato y vuelve a intentar.")
        creado, monto = ahora(), monto_demo()
        cobro_id = con.execute(
            "INSERT INTO cobros (pedido_id,metodo,litros,total_ejemplo_centavos,monto_centavos,creado,vence,"
            "consultado,estado) VALUES (?,?,?,?,?,?,?,?,'creando')",
            (p["id"], metodo, litros, total, monto, creado, creado + DURACION, creado)).lastrowid
    try:
        r = _pedir_api("POST", METODOS[metodo]["ruta"], json=_cuerpo(p, litros, metodo, cobro_id, monto, telefono))
        if r.status_code not in (200, 201):
            log.warning("pey respondió %s al crear el cobro %s", r.status_code, cobro_id)
            raise ValueError
        columnas = _lo_creado(metodo, r.json())
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as e:
        log.warning("No se creó el cobro %s (%s)", cobro_id, type(e).__name__)
        with transaccion() as con:
            con.execute("UPDATE cobros SET estado='fallido' WHERE id=?", (cobro_id,))
        raise Problema(502, FALLAS[metodo]) from None
    with transaccion() as con:
        con.execute(f"UPDATE cobros SET {','.join(c + '=?' for c in columnas)}, estado='vigente' WHERE id=?",
                    (*columnas.values(), cobro_id))
        con.execute("UPDATE pedidos SET estado='cobrando', litros=?, total_centavos=? WHERE id=?",
                    (litros, total, p["id"]))
        anotar(con, sesion, "cobro", f"Se generó un cobro real de ${monto / 100:.2f} para la casa {p['casa']} {COMO[metodo]}.")
    avisar(sesion)


# ---------- registrar ----------

def _datos_de(con, cobro):
    return con.execute("SELECT casa, estado, sesion_id FROM pedidos WHERE id=?", (cobro["pedido_id"],)).fetchone()


def registrar_pago(con, cobro, transaction_id: str, centavos: int | None, pagado_en: int, via: str,
                   recibido_ms: int) -> str:
    """Guarda el pago y mueve el pedido. Se llama siempre dentro de una transacción."""
    if con.execute("SELECT 1 FROM pagos WHERE transaction_id=?", (transaction_id,)).fetchone():
        return "ya_registrado"
    folio, n = recibos.folio(transaction_id, pagado_en), 2
    while con.execute("SELECT 1 FROM pagos WHERE folio=?", (folio,)).fetchone():
        folio, n = f"{recibos.folio(transaction_id, pagado_en)}-{n}", n + 1
    p = _datos_de(con, cobro)
    duplicado = p["estado"] in ("pagado", "descargado")
    con.execute(
        "INSERT INTO pagos (folio,transaction_id,cobro_id,monto_centavos,pagado_en,duplicado,via,recibido_ms,guardado_ms) "
        "VALUES (?,?,?,?,?,?,?,?,?)", (folio, transaction_id, cobro["id"], -1 if centavos is None else centavos,
                                      pagado_en, int(duplicado), via, recibido_ms, ahora_ms()))
    if duplicado:
        anotar(con, p["sesion_id"], "duplicado", f"Llegó otro pago de la casa {p['casa']}. Quedó como duplicado.")
        return "duplicado"
    if p["estado"] == "en_revision" or centavos != cobro["monto_centavos"]:
        con.execute("UPDATE cobros SET estado='revision' WHERE id=?", (cobro["id"],))
        con.execute("UPDATE pedidos SET estado='en_revision' WHERE id=?", (cobro["pedido_id"],))
        anotar(con, p["sesion_id"], "revision", f"Llegó un pago con otro monto para la casa {p['casa']}. Está en revisión.")
        return "en_revision"
    con.execute("UPDATE cobros SET estado='vencido' WHERE pedido_id=? AND estado='vigente'", (cobro["pedido_id"],))
    con.execute("UPDATE cobros SET estado='pagado' WHERE id=?", (cobro["id"],))
    # Lo que se descarga es lo que cubre el cobro que sí se pagó.
    con.execute("UPDATE pedidos SET estado='pagado', litros=?, total_centavos=? WHERE id=?",
                (cobro["litros"], cobro["total_ejemplo_centavos"], cobro["pedido_id"]))
    anotar(con, p["sesion_id"], "pago", f"Se confirmó el pago de la casa {p['casa']}. Folio {folio}.")
    return "pagado"


def _transacciones(metodo, o) -> list[tuple[str, int | None, int]]:
    """Los pagos que trae un aviso o una consulta: (transacción, centavos, fecha)."""
    if metodo != "enlace":
        return [(str(o["transactionId"]), a_centavos(o.get("amount")), _fecha(o.get("datePaid")))]
    # En un enlace, «base» es lo que recibe el pipero, sin propina ni comisión.
    return [(str(t["transactionId"]), a_centavos((t.get("amountBreakdown") or {}).get("base", t.get("amount"))), _fecha(t.get("datePaid")))
            for t in o["transactions"]]


def recibir_webhook(crudo: bytes, encabezados: dict, recibido_ms: int | None = None) -> tuple[int, str]:
    secreto, recibido_ms = os.environ.get("PEY_WEBHOOK_SECRET"), recibido_ms or ahora_ms()
    if not secreto:
        return 503, "sin_configurar"
    try:
        Webhook(secreto).verify(crudo, encabezados)
    except Exception:      # firma, fecha o encabezados inválidos: no se toca nada
        if encabezados.get("x-pipajunta-prueba") != "1":   # los de «Intenta hacer trampa» no son una falla
            _diagnostico.update(firmas_invalidas=_diagnostico["firmas_invalidas"] + 1, ultima_invalida=ahora())
        return 401, "firma_invalida"
    try:
        e = json.loads(crudo)
    except ValueError:
        return 400, "cuerpo_invalido"
    if not isinstance(e, dict):
        return 400, "cuerpo_invalido"

    webhook_id, sesion = encabezados["webhook-id"], None
    with transaccion() as con:
        if con.execute("SELECT 1 FROM webhooks WHERE webhook_id=?", (webhook_id,)).fetchone():
            return 200, "repetido"
        metodo = AVISOS.get(e.get("type"))
        if not metodo or metodo == "enlace" and e.get("status") in ("PENDING", "PROCESSING"):
            resultado = "evento_ignorado"
        else:
            m = METODOS[metodo]
            try:
                pagos = _transacciones(metodo, e)
            except (KeyError, TypeError, AttributeError):
                pagos = []
            if not pagos or not e.get(m["campo"]) or not all(tx and tx != "None" for tx, *_ in pagos):
                return 400, "cuerpo_invalido"
            cobro = con.execute(f"SELECT * FROM cobros WHERE {m['columna']}=?", (str(e[m["campo"]]),)).fetchone()
            if cobro:
                resultado = [registrar_pago(con, cobro, *pago, "aviso", recibido_ms) for pago in pagos][-1]
                sesion = _datos_de(con, cobro)["sesion_id"]
            else:
                resultado = "cobro_desconocido"   # por ejemplo, la sesión ya se borró
        con.execute("INSERT INTO webhooks VALUES (?,?,?)", (webhook_id, ahora(), resultado))
    log.info("webhook %s: %s", webhook_id, resultado)   # nunca el cuerpo: trae la CLABE
    if sesion:
        avisar(sesion)
    return 200, resultado


# ---------- conciliar ----------

def _pagados(metodo, o) -> list[tuple[str, int | None, int]]:
    """De la respuesta de una consulta, solo lo que pey da por pagado, del más viejo al más nuevo."""
    if metodo == "enlace":
        pagos = _transacciones(metodo, o) if o["status"] in ("PAID", "PARTIAL") else []
    else:
        pagos = [_transacciones(metodo, i | {"transactionId": i["id"]})[0]
                 for i in (o["items"] if metodo == "qr" else [o]) if i["status"] == "PAID" and i["id"]]
    return sorted(pagos, key=lambda p: p[2])


def consultar(cobro) -> bool:
    """Pregunta directo al API si un cobro ya se pagó. True si encontró algún pago."""
    global _pausa_hasta
    metodo = cobro["metodo"]
    externo = cobro[METODOS[metodo]["columna"]]
    r = _pedir_api("GET", {"qr": "/transaction/codi/qr/", "celular": "/transaction/", "enlace": "/payment-link/"}[metodo] + externo)
    recibido_ms = ahora_ms()
    if r.status_code == 429:
        _pausa_hasta = time.monotonic() + 300
    if r.status_code != 404:
        r.raise_for_status()
    try:
        pagos = [] if r.status_code == 404 else _pagados(metodo, r.json())
    except (ValueError, KeyError, TypeError, AttributeError):
        raise httpx.DecodingError("respuesta inesperada del API") from None
    with transaccion() as con:
        if not con.execute("UPDATE cobros SET consultado=? WHERE id=?", (ahora(), cobro["id"])).rowcount:
            return False   # la sesión se borró mientras se consultaba
        nuevos = [registrar_pago(con, cobro, *pago, "consulta", recibido_ms) for pago in pagos]
        sesion = _datos_de(con, cobro)["sesion_id"]
    if any(n != "ya_registrado" for n in nuevos):
        log.info("conciliación del cobro %s: %s", cobro["id"], nuevos)
        avisar(sesion)
    return bool(pagos)


def revisar(sesion: str, pedido_id: int) -> bool:
    """«Ya pagué»: consulta en ese momento en vez de esperar la siguiente vuelta."""
    with transaccion() as con:
        pedidos.la_sesion(con, sesion)
        p = pedidos.cargar_pedido(con, sesion, pedido_id)
        cobros = con.execute("SELECT * FROM cobros WHERE pedido_id=? AND estado IN ('vigente','vencido') "
                             "ORDER BY id DESC LIMIT 3", (pedido_id,)).fetchall()
    if p["estado"] in ("pagado", "descargado"):
        return True
    if p["estado"] not in ("cobrando", "qr_vencido") or not cobros:
        raise Problema(409, "Este pedido no tiene ningún cobro por revisar.")
    if time.monotonic() - _revisados.get(pedido_id, -60) < 5:
        raise Problema(429, "Acabamos de revisar. Espera unos segundos.")
    _revisados[pedido_id] = time.monotonic()
    try:
        return any([consultar(c) for c in cobros])
    except httpx.HTTPError:
        raise Problema(502, "No se pudo revisar en este momento. Seguimos esperando el aviso de tu pago.") from None


def _vencer(cobro_id: int) -> None:
    with transaccion() as con:
        if not con.execute("UPDATE cobros SET estado='vencido' WHERE id=? AND estado='vigente'", (cobro_id,)).rowcount:
            return
        cobro = con.execute("SELECT * FROM cobros WHERE id=?", (cobro_id,)).fetchone()
        p = _datos_de(con, cobro)
        # Si hay otro cobro vigente (por ejemplo, el del celular), el pedido sigue cobrándose.
        if con.execute(
                "UPDATE pedidos SET estado='qr_vencido' WHERE id=? AND estado='cobrando' AND NOT EXISTS "
                "(SELECT 1 FROM cobros WHERE pedido_id=pedidos.id AND estado='vigente')", (cobro["pedido_id"],)).rowcount:
            anotar(con, p["sesion_id"], "vencido", f"Venció el cobro de la casa {p['casa']} sin que llegara un pago.")
    avisar(p["sesion_id"])


def conciliar() -> None:
    """Corre cada pocos segundos: consulta los cobros vigentes y vence los que ya pasaron."""
    if not configurado():
        return
    t = ahora()
    with transaccion() as con:
        vigentes = con.execute(
            "SELECT c.*, p.sesion_id FROM cobros c JOIN pedidos p ON p.id=c.pedido_id "
            "WHERE c.estado='vigente' ORDER BY c.consultado").fetchall()

    def toca(c):
        if c["vence"] <= t:
            return c["consultado"] <= t - 5
        return c["consultado"] <= t - (CADA_CUANTO if eventos.abiertas(c["sesion_id"]) else SIN_PANTALLAS)

    for c in [c for c in vigentes if toca(c)][:20]:
        limpio = False
        if time.monotonic() >= _pausa_hasta:
            try:
                consultar(c)
                limpio = True
            except httpx.HTTPError as e:
                log.warning("No se pudo consultar el cobro %s (%s)", c["id"], type(e).__name__)
                with transaccion() as con:
                    con.execute("UPDATE cobros SET consultado=? WHERE id=?", (ahora(), c["id"]))
        if c["vence"] <= t and (limpio or t > c["vence"] + GRACIA):
            _vencer(c["id"])


# ---------- diagnóstico ----------

def diagnostico() -> dict:
    """Lo que hace falta para revisar la conexión con pey, sin enseñar ningún secreto."""
    with transaccion() as con:
        ultimo = con.execute("SELECT recibido_en, resultado FROM webhooks ORDER BY recibido_en DESC LIMIT 1").fetchone()
        pagos = con.execute("SELECT COUNT(*) n FROM pagos WHERE duplicado=0").fetchone()["n"]
        tardo = [f["ms"] for f in con.execute("SELECT guardado_ms-recibido_ms ms FROM pagos WHERE via='aviso' AND duplicado=0")]
    return {
        "llave": bool(os.environ.get("PEY_API_KEY")), "secreto": bool(os.environ.get("PEY_WEBHOOK_SECRET")),
        "ultimo_aviso": ultimo["recibido_en"] if ultimo else None, "pagos": pagos,
        "mediana_ms": round(median(tardo)) if tardo else None, "avisos_medidos": len(tardo), **_diagnostico}
