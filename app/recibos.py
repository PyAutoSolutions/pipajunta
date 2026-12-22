"""Folios, recibos que se pueden comprobar, corte del día y evento de calendario."""
import csv
import hashlib
import hmac
import io
import os
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

CDMX = timezone(timedelta(hours=-6))                  # sin horario de verano desde 2022
ALFABETO = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"         # sin I, L, O ni U, que se confunden


def _letras(datos: bytes, n: int) -> str:
    x, letras = int.from_bytes(hashlib.sha256(datos).digest(), "big"), ""
    for _ in range(n):
        x, resto = divmod(x, 32)
        letras += ALFABETO[resto]
    return letras


def folio(transaction_id: str, pagado_en: int) -> str:
    """PJ-261215-7K4MX: el día del pago y cinco letras que salen de la transacción."""
    return f"PJ-{datetime.fromtimestamp(pagado_en, CDMX):%y%m%d}-{_letras(transaction_id.encode(), 5)}"


def codigo(folio: str, monto: int, pagado_en: int, litros: int) -> str:
    """Firma del recibo. Solo este servidor la puede calcular, así que no se puede inventar."""
    llave = hashlib.sha256(b"recibos:" + os.environ.get("PEY_WEBHOOK_SECRET", "").encode()).digest()
    datos = f"{folio}|{monto}|{pagado_en}|{litros}".encode()
    return _letras(hmac.new(llave, datos, hashlib.sha256).digest(), 10)


def enlace(folio: str, monto: int, pagado_en: int, litros: int) -> str:
    return "/verificar?" + urlencode(
        {"f": folio, "m": monto, "t": pagado_en, "l": litros, "c": codigo(folio, monto, pagado_en, litros)})


def es_autentico(folio: str, monto: int, pagado_en: int, litros: int, firma: str) -> bool:
    return hmac.compare_digest(codigo(folio, monto, pagado_en, litros), firma.strip().upper())


def hora(minutos: int) -> str:
    return f"{minutos // 60}:{minutos % 60:02d}"


NOMBRES = {"asignado": "Asignado", "en_puerta": "En la puerta", "cobrando": "Cobrando", "qr_vencido": "QR vencido",
           "en_revision": "En revisión", "pagado": "Pagado", "descargado": "Descargado"}


def corte_csv(estado: dict) -> str:
    """El corte del día de todas las pipas, listo para abrirse en Excel."""
    salida = io.StringIO()
    w = csv.writer(salida, lineterminator="\r\n")
    w.writerow(["Pipa", "Parada", "Casa", "Litros", "Estado", "Hora estimada", "Total del ejemplo", "Cobro real",
                "Folio", "Hora del pago", "Estrellas"])
    for v in estado["viajes"]:
        for i, p in enumerate(v["paradas"], 1):
            g = p["pago"]
            w.writerow([v["pipa"], i, p["casa"], p["litros"], NOMBRES[p["estado"]], hora(p["hora"]),
                        f"{p['total'] / 100:.2f}", f"{g['monto'] / 100:.2f}" if g else "", g["folio"] if g else "",
                        f"{datetime.fromtimestamp(g['pagado_en'], CDMX):%Y-%m-%d %H:%M}" if g else "", p["estrellas"] or ""])
    return "﻿" + salida.getvalue()   # la marca inicial hace que Excel lea bien los acentos


def calendario(pedido: dict, viaje: dict, ahora: int) -> str:
    """Un evento con la hora estimada de llegada: hoy si todavía no pasa, si no mañana."""
    local = datetime.fromtimestamp(ahora, CDMX)
    llega = local.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(minutes=pedido["hora"])
    if llega <= local:
        llega += timedelta(days=1)

    def utc(t):
        return f"{t.astimezone(timezone.utc):%Y%m%dT%H%M%SZ}"

    texto = (f"{pedido['litros']:,} litros para la casa {pedido['casa']}. Datos ficticios de la demo de PipaJunta."
             .replace(",", "\\,"))
    return "\r\n".join([
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PipaJunta//Demo//ES", "BEGIN:VEVENT",
        f"UID:{_letras(str((pedido['id'], pedido['lat'], pedido['lng'])).encode(), 16)}@pipajunta",
        f"DTSTAMP:{utc(local)}", f"DTSTART:{utc(llega)}", f"DTEND:{utc(llega + timedelta(minutes=20))}",
        f"SUMMARY:Llega la {viaje['pipa']} (demo)", f"DESCRIPTION:{texto}",
        "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:La pipa llega en 30 minutos", "END:VALARM",
        "END:VEVENT", "END:VCALENDAR", ""])
