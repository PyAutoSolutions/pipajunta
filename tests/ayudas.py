"""Atajos que comparten las pruebas."""
from app import cobros, db, eventos, pedidos, vista

PEDIDO = {"litros": 2000, "espacio_libre": 2500, "horario": "todo", "lat": 19.365, "lng": -99.28}


def demo(web):
    r = web.post("/api/demo")
    assert r.status_code == 201, r.text
    return r.json()


def ver(web):
    return web.get("/api/viajes").json()


def viaje(estado, pipa):
    return next(v for v in estado["viajes"] if v["pipa"] == pipa)


def buscar(estado, casa):
    """La casa, esté en un viaje o en la lista de espera."""
    return next(p for p in [p for v in estado["viajes"] for p in v["paradas"]] + estado["espera"] if p["casa"] == casa)


def primera(web, pipa="Pipa A"):
    return next(p for p in viaje(ver(web), pipa)["paradas"] if p["estado"] != "descargado")


def estado_de(web, pid):
    e = ver(web)
    return next(p["estado"] for p in [p for v in e["viajes"] for p in v["paradas"]] + e["espera"] if p["id"] == pid)


def llegar(web, pipa="Pipa A"):
    p = primera(web, pipa)
    assert web.post(f"/api/pedidos/{p['id']}/llegada").status_code == 204
    return p


def cobrar(web, p, litros=None):
    return web.post(f"/api/pedidos/{p['id']}/cobro", json={"litros": litros or p["litros"]})


def hasta_cobro(web, pipa="Pipa A"):
    if "pipajunta" not in web.cookies:
        demo(web)
    p = llegar(web, pipa)
    r = cobrar(web, p)
    assert r.status_code == 200, r.text
    return p["id"]


def pagos_guardados():
    with db.transaccion() as con:
        return [dict(x) for x in con.execute("SELECT * FROM pagos ORDER BY n")]


def mover_reloj(monkeypatch, segundos):
    """Adelanta el reloj de la app esos segundos respecto a la hora real."""
    real = db.time.time

    def nuevo():
        return int(real() + segundos)
    for m in (cobros, pedidos, vista, db):
        monkeypatch.setattr(m, "ahora", nuevo)


def con_pantalla(monkeypatch, n=1):
    """Como si hubiera pantallas abiertas, que es cuando se consulta cada 20 segundos."""
    monkeypatch.setattr(eventos, "abiertas", lambda _s: n)
