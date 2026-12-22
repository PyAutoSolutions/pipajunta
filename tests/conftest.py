import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from standardwebhooks.webhooks import Webhook

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
SECRETO = "whsec_" + "cHJ1ZWJhLXBpcGFqdW50YS1zb2xvLWxvY2Fs"   # inventado, solo para pruebas


class PeyFalso:
    """Imita las respuestas documentadas del API. Solo existe en las pruebas."""

    def __init__(self):
        self.creados, self.pagos, self.falla, self.falla_celular, self.consultas = [], {}, None, None, 0

    def __call__(self, pedido: httpx.Request) -> httpx.Response:
        assert pedido.headers["authorization"] == "Bearer llave-de-prueba"
        if self.falla:
            return httpx.Response(self.falla, json={"error": {"type": "X"}})
        ruta = pedido.url.path
        if ruta == "/codi/pn" and self.falla_celular:
            return httpx.Response(self.falla_celular, json={"error": {"type": "X"}})
        if pedido.method == "POST":
            cuerpo = json.loads(pedido.content)
            self.creados.append(cuerpo)
            n = f"{len(self.creados):08d}"
            if ruta == "/codi/pn":
                assert len(cuerpo["phoneNumber"]) == 10
                return httpx.Response(200, json={"transactionId": f"PN{n}", "codiId": n * 2})
            if ruta == "/payment-link/create":
                assert cuerpo["successUrl"].startswith("https://") and cuerpo["backUrl"].startswith("https://")
                return httpx.Response(200, json={"id": f"PL{n}", "url": f"https://app.pey.mx/payment-link/PL{n}"})
            assert ruta == "/codi/qr"
            return httpx.Response(201, json={"id": f"QR{n}", "qrString": json.dumps({"TYP": 1, "IDC": f"QR{n}"})})
        self.consultas += 1
        ultimo = ruta.split("/")[-1]
        if ruta.startswith("/transaction/codi/qr/"):
            return httpx.Response(200, json={"items": self.pagos.get(ultimo, []), "nextToken": None})
        if ruta.startswith("/payment-link/"):
            return httpx.Response(200, json=self.pagos.get(ultimo, {"id": ultimo, "status": "PENDING", "transactions": []}))
        assert ruta == f"/transaction/{ultimo}"
        return httpx.Response(200, json=self.pagos.get(ultimo, {"id": ultimo, "status": "PENDING", "amount": 0.01}))


@pytest.fixture
def pey(monkeypatch, tmp_path):
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "p.db"))
    monkeypatch.setenv("PEY_API_KEY", "llave-de-prueba")
    monkeypatch.setenv("PEY_WEBHOOK_SECRET", SECRETO)
    monkeypatch.delenv("PUBLIC_URL", raising=False)
    from app import cobros, main
    falso = PeyFalso()
    monkeypatch.setattr(cobros, "cliente", httpx.Client(base_url=cobros.API, transport=httpx.MockTransport(falso)))
    monkeypatch.setattr(cobros, "_pausa_hasta", 0.0)
    monkeypatch.setattr(cobros, "_revisados", {})
    for nombre, maximo in (("cobros", 15), ("demo", 60), ("celular", 3), ("laboratorio", 200), ("verificar", 120)):
        monkeypatch.setattr(main, f"limite_{nombre}", main.Limite(maximo))
    return falso


@pytest.fixture
def web(pey):
    from app.main import app
    with TestClient(app) as c:
        yield c


def evento(qr, tx="TX1", monto=0.01, **extra):
    return {"type": "codi.qr.payment_received", "amount": monto, "codiQrId": qr, "transactionId": tx,
            "datePaid": int(time.time()), "metadata": {"clabe": "000000000000000000"}, **extra}


def evento_celular(tx, monto=0.01):
    return {"type": "codi.pn.payment_received", "amount": monto, "transactionId": tx, "datePaid": int(time.time()),
            "metadata": {"clabe": "000000000000000000"}}


def evento_enlace(enlace, tx="TXE", base=0.01, estado="PAID", comision=0):
    return {"type": "payment_link.status_updated", "paymentLinkId": enlace, "status": estado, "remainingAmount": 0,
            "clientReferenceId": "pipajunta-1", "transactions": [] if estado == "PROCESSING" else [
                {"transactionId": tx, "paymentMethod": "CODI", "datePaid": int(time.time()), "amount": base + comision,
                 "amountBreakdown": {"base": base} | ({"fee": comision} if comision else {}), "applicationFee": None,
                 "metadata": {"clabe": "000000000000000000"}}]}


def mandar(web, cuerpo, wid="msg_1", secreto=SECRETO):
    crudo, t = json.dumps(cuerpo), datetime.now(timezone.utc)
    return web.post("/webhooks/pey", content=crudo, headers={
        "webhook-id": wid, "webhook-timestamp": str(int(t.timestamp())),
        "webhook-signature": Webhook(secreto).sign(wid, t, crudo)})
