"""Recorre toda la app con un navegador, en celular, tableta y computadora.

El pey de aquí es falso y solo existe en las pruebas. Uso:
    CHROME=/ruta/a/chrome AXE=/ruta/a/axe.min.js python tests/recorrido_navegador.py [carpeta de fotos]
Con PARTES=360,768,1366,extras se elige qué correr y con PUERTO se pueden correr varias a la vez.
Termina con error si algo se sale de la pantalla, queda muy chico, falla en la consola o no cambia como debe.
"""
import json
import os
import re
import sys
import tempfile
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse

RAIZ = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(RAIZ), str(RAIZ / "tests")]

import httpx
import uvicorn
from playwright.sync_api import expect, sync_playwright
from standardwebhooks.webhooks import Webhook

from conftest import SECRETO, PeyFalso, evento, evento_celular, evento_enlace

os.environ.update(DATABASE_PATH=tempfile.mkdtemp() + "/p.db", PEY_API_KEY="llave-de-prueba", PEY_WEBHOOK_SECRET=SECRETO)
from app import cobros, db
from app import main as servidor

PUERTO = int(os.environ.get("PUERTO", "8123"))
U = f"http://127.0.0.1:{PUERTO}"
PARTES = os.environ.get("PARTES", "360,768,1366,extras").split(",")
FOTOS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
AXE = Path(os.environ["AXE"]).read_text("utf-8") if os.environ.get("AXE") else None
MOSAICO = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#EEF1EC" d="M0 0h256v256H0z"/></svg>'
fallas, pey, _avisos = [], PeyFalso(), iter(range(1, 10_000))

REVISION = """() => {
  const W = innerWidth, visible = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && !e.closest(".oculto,.saltar,[hidden]");
  const nombre = (e) => e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.trim().replace(/ +/g, ".") : "") + " «" + (e.textContent || "").trim().slice(0, 24) + "»";
  const todo = [...document.querySelectorAll("body *")].filter((e) => !e.closest("svg,.casa-dibujo") && visible(e));
  const sale = todo.filter((e) => !e.closest(".mapa,.tanque,.tabla,.calle,.marco-foto") && (e.getBoundingClientRect().right > W + 1 || (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== "visible" && e.tagName !== "SELECT")));
  const chico = todo.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 15.99);
  const toque = todo.filter((e) => e.matches("a[href],button,select,summary,input:not([type=checkbox]):not([type=radio])") && getComputedStyle(e).display !== "inline" && e.getBoundingClientRect().height < 47.5);
  return { ancho: document.documentElement.scrollWidth - W, sale: sale.map(nombre).slice(0, 4), chico: chico.map(nombre).slice(0, 4), toque: toque.map(nombre).slice(0, 4) };
}"""


def falla(texto):
    fallas.append(texto)
    print("  FALLA", texto)


def aviso(cuerpo):
    c, t, i = json.dumps(cuerpo), datetime.now(timezone.utc), f"aviso-{next(_avisos)}"
    r = httpx.post(U + "/webhooks/pey", content=c, headers={"webhook-id": i, "webhook-timestamp": str(int(t.timestamp())),
                                                           "webhook-signature": Webhook(SECRETO).sign(i, t, c)})
    return r.json()["resultado"]


def pagar_ultimo():
    """Lo que pasa cuando el banco confirma: pey manda su aviso firmado."""
    n = len(pey.creados)
    ultimo = pey.creados[-1]
    return aviso(evento_celular(f"PN{n:08d}") if "phoneNumber" in ultimo else evento_enlace(f"PL{n:08d}", tx=f"TX{n}")
                 if "successUrl" in ultimo else evento(f"QR{n:08d}", tx=f"TX{n}"))


class Persona:
    """Una pantalla con su sesión."""

    def __init__(self, navegador, ancho, alto, **opciones):
        self.ancho, self.chica = ancho, ancho < 1000
        self.contexto = navegador.new_context(viewport={"width": ancho, "height": alto}, locale="es-MX",
                                              timezone_id="America/Mexico_City", accept_downloads=True, **opciones)
        self.contexto.route("https://tile.openstreetmap.org/**",
                            lambda r: r.fulfill(status=200, content_type="image/svg+xml", body=MOSAICO))
        self.p = self.contexto.new_page()
        self.callar = False
        self.p.on("console", lambda m: m.type in ("error", "warning") and not self.callar and "GL Driver Message" not in m.text and falla(f"{ancho} consola: {m.text}"))
        self.p.on("pageerror", lambda e: falla(f"{ancho} error: {e}"))

    def ir(self, ruta):
        self.p.goto(U + ruta)

    def boton(self, texto, dentro=None):
        return (dentro or self.p).get_by_role("button", name=texto, exact=True).first

    def liga(self, texto):
        return self.p.get_by_role("link", name=texto, exact=True).first

    def ver(self, texto, dentro=None, ms=5000):
        expect((dentro or self.p).get_by_text(texto).first).to_be_visible(timeout=ms)

    def revisar(self, nombre, espera=700):
        self.p.wait_for_timeout(espera)
        r = self.p.evaluate(REVISION)
        for que, donde in (("se sale", r["sale"] or r["ancho"] > 0), ("letra chica", r["chico"]), ("difícil de tocar", r["toque"])):
            if donde:
                falla(f"{self.ancho} {nombre}: {que}: {donde if donde is not True else r['ancho']}")
        if AXE:
            self.p.evaluate(AXE)
            for v in self.p.evaluate("async () => (await axe.run(document, {resultTypes: ['violations'], rules: {region: {enabled: false}}})).violations.map(v => [v.id, v.impact, v.nodes.slice(0, 2).map(n => n.target.join(' ') + ' ' + (n.any[0]?.message ?? ''))])"):
                falla(f"{self.ancho} {nombre}: accesibilidad: {v}")
        if FOTOS:
            self.p.screenshot(path=FOTOS / f"{self.ancho}-{nombre}.png", full_page=not self.p.locator("dialog[open]").count())

    def demo(self):
        self.ir("/")
        self.boton("Probar la demo").click()
        self.p.wait_for_url("**/viaje")

    def hasta_cobro(self):
        self.p.locator(".paradas").get_by_role("button", name="Llegó la pipa").first.click()
        self.p.wait_for_url("**/puerta*")
        self.boton("Generar cobro").click()
        if self.chica:
            self.liga("Enseñar el QR al vecino").click()
        expect(self.vecino.locator(".qr")).to_be_visible()

    @property
    def vecino(self):
        return self.p.locator(".panel.vecino")


def camino_del_jurado(g):
    g.ir("/")
    g.revisar("inicio", 1800)
    g.p.locator(".calle").evaluate("e => e.scrollIntoView({block: 'center'})")
    g.ver("La pipa va llena.", ms=15000)
    g.p.locator(".sube").nth(1).click()
    g.ver("Si la comparte con 3 vecinos")
    g.demo()
    g.revisar("viajes")
    recorrido_del_dia(g)
    g.boton("Cancelar casa 2", g.p.locator(".guia")).click()
    g.ver("Salió la casa 2 y entró la 9")
    g.ver("9.7 km")
    g.revisar("cancelada", 1500)
    g.boton("Llegó la pipa", g.p.locator(".guia")).click()
    g.p.wait_for_url("**/puerta*")
    g.boton("Bajar 100 litros").click()
    g.boton("Subir 100 litros").click()
    g.revisar("puerta")
    g.boton("Generar cobro").click()
    if g.chica:
        g.liga("Enseñar el QR al vecino").click()
    qr = g.vecino.locator(".qr")
    expect(qr).to_be_visible()
    if (lado := qr.bounding_box()["width"]) < 260:
        falla(f"{g.ancho} el QR mide {lado} px")
    total = g.vecino.locator(".total")
    tam = total.evaluate("e => parseFloat(getComputedStyle(e).fontSize)")
    otros = g.vecino.evaluate("e => Math.max(...[...e.querySelectorAll('*')].filter(x => !x.matches('.total') && x.getClientRects().length && !x.closest('svg')).map(x => parseFloat(getComputedStyle(x).fontSize)))")
    if tam < 48 or otros >= tam:
        falla(f"{g.ancho} el total mide {tam} px y hay algo de {otros} px")
    if g.p.get_by_text(re.compile("simular", re.I)).count():
        falla("hay algo para simular un pago")
    g.revisar("pagar")
    g.vecino.locator("summary", has_text="¿Es tu primera vez con CoDi?").click()
    g.ver("Revisa que el monto sea el mismo que en la pantalla.", g.vecino)
    g.boton("Ver el QR más grande").click()
    g.revisar("qr-grande", 300)
    if g.p.locator(".qr.enorme").bounding_box()["width"] < min(g.ancho, 600) - 10:
        falla(f"{g.ancho} el QR grande no es grande")
    assert pagar_ultimo() == "pagado"
    expect(g.p.locator("dialog")).to_have_count(0)   # con el pago se cierra solo
    t = time.monotonic()
    g.ver(re.compile("^Pagado, descargar 1,500 litros$"), g.vecino)
    print(f"  {g.ancho}: la pantalla cambió {time.monotonic() - t:.2f} s después del aviso")
    g.revisar("pagado", 1800)
    g.vecino.locator("summary", has_text="Así se confirmó").click()
    g.ver("La firma del aviso es válida", g.vecino)
    g.ver("Las pantallas cambiaron solas", g.vecino)
    g.revisar("confirmacion", 200)
    if g.chica:
        g.liga("Ir a descargar").click()
    g.boton("Terminar descarga").click()
    g.p.wait_for_url("**/recibo*")
    g.revisar("recibo")


def recorrido_del_dia(g):
    """La vista previa mueve las pipas con el reloj y no cambia ningún pedido."""
    antes = g.p.evaluate("fetch('/api/viajes').then(r => r.json()).then(e => JSON.stringify(e.viajes))")
    g.boton("Ver el recorrido en el mapa").click()
    g.p.wait_for_timeout(1500)
    g.boton("Pausar").click()
    g.p.locator(".dia-panel input").fill("517")
    expect(g.p.locator(".hora-dia")).to_have_text("8:37")
    g.ver("La Pipa A descarga 3,000 litros en la casa 4. La Pipa B sale a las 9:00. Van 1,500 litros entregados.")
    expect(g.p.locator(".mapa canvas")).to_have_attribute("data-hechas", "1")
    g.revisar("dia", 200)
    g.p.locator(".dia-panel input").fill("606")
    g.ver("Van 15,000 litros entregados.")
    g.boton("Cerrar", g.p.locator(".dia-panel")).click()
    expect(g.p.locator(".mapa canvas")).to_have_attribute("data-hechas", "0")
    if g.p.evaluate("fetch('/api/viajes').then(r => r.json()).then(e => JSON.stringify(e.viajes))") != antes:
        falla("la vista previa del día cambió un pedido")


def recibo_y_resumen(g):
    with g.p.expect_download() as d:
        g.boton("Mandar como imagen").click()
    if not d.value.suggested_filename.startswith("recibo-PJ-"):
        falla("la imagen del recibo no se llama como debe")
    if FOTOS:
        d.value.save_as(FOTOS / f"{g.ancho}-recibo-imagen.png")
    g.boton("Sí, completos").click()
    g.ver("confirmó que recibió sus 1,500 litros")
    g.p.locator(".estrellas label").nth(3).click()
    expect(g.p.locator(".estrellas .puesta")).to_have_count(4)
    g.boton("Una persona menos").click()
    g.ver("Les alcanza para 5 a 10 días, con 50 a 100 litros diarios por persona.")
    with g.p.expect_download() as d:
        g.p.get_by_role("button", name=re.compile("^Recordármelo el ")).click()
    ics = Path(d.value.path()).read_bytes()
    if b"\r\nSUMMARY:Pedir agua\r\n" not in ics or max(map(len, ics.split(b"\r\n"))) > 75:
        falla("el recordatorio no trae un evento bien escrito")
    g.revisar("recibo-calificado", 200)
    e = g.p.evaluate("fetch('/api/viajes').then(r => r.json())")
    verificar = next(p["pago"]["verificar"] for v in e["viajes"] for p in v["paradas"] if p["pago"])
    g.ir(verificar)
    g.ver("Recibo auténtico")
    g.revisar("verificar")
    g.ir(verificar.replace("&l=1500", "&l=2500"))
    g.ver("no es auténtico")
    g.revisar("verificar-falso")
    g.ir("/verificar")
    g.boton("Comprobar").click()
    g.ver("Ese texto no trae el enlace de un recibo de PipaJunta.")
    g.p.locator("#recibo-pegado").fill(f"Mira mi recibo: {U}{verificar} gracias")
    g.revisar("verificar-pegar", 200)
    g.boton("Comprobar").click()
    g.ver("Recibo auténtico")
    g.ir("/viaje")
    g.ver("4.0 de 5 estrellas, 1 casa.")
    g.revisar("avance", 1500)
    g.ir("/resumen")
    g.ver("Cobros reales confirmados")
    g.p.locator("summary", has_text="Ver todo en una tabla").click()
    g.p.locator(".barra-casa").first.hover()
    expect(g.p.locator(".globo")).to_be_visible()
    g.p.mouse.move(0, 0)
    g.revisar("resumen")


def vecino(g):
    g.ir("/pedir")
    g.revisar("pedir")
    g.p.locator("#frase").fill("hola")
    g.boton("Llenar el pedido").click()
    g.ver("No encontré litros ni horario.")
    g.p.locator("#frase").fill("Quiero dos mil quinientos litros en la mañana, somos cinco y mi calle es angosta")
    g.p.keyboard.press("Enter")
    g.ver("Entendí: 2,500 litros, 5 personas, de 8 a 12 y calle angosta. Revísalo antes de confirmar.")
    expect(g.p.locator("#pedido-litros")).to_have_value("2500")
    expect(g.p.get_by_label("Mi calle es angosta")).to_be_checked()
    expect(g.p.get_by_label("De 8 a 12")).to_be_checked()
    g.revisar("dictado", 200)
    g.ir("/pedir?litros=1500&espacio=1800")
    expect(g.p.locator("#pedido-litros")).to_have_value("1500")
    expect(g.p.locator("#pedido-espacio")).to_have_value("1800")
    g.p.locator("#pedido-litros").fill("3000")
    g.ver("En tu tinaco o cisterna tienen que caber los 3,000 litros que pides.")
    g.revisar("pedir-mal", 200)
    g.boton("Calcular").click()
    g.revisar("calcular", 300)
    g.p.locator("dialog label", has_text="Cisterna").click()
    g.p.locator("#cisterna-largo").fill("3")
    g.ver("4,700 litros")
    g.revisar("calcular-cisterna", 300)
    g.boton("Usar estos litros").click()
    expect(g.p.locator("#pedido-espacio")).to_have_value("4700")
    g.p.locator("label", has_text="Lleva manguera larga").click()
    g.boton("Confirmar pedido").click()
    g.p.wait_for_url("**/viaje")
    g.ver(re.compile("^Tu pedido es la casa 11"))
    g.revisar("pedido")
    g.ir("/casa")
    g.ver("Casa 11", g.p.locator("h1"))
    g.revisar("seguimiento-espera")
    g.boton("Casa 4", g.p.locator(".selector")).click()
    g.revisar("seguimiento")
    g.boton("Casa 6", g.p.locator(".selector")).click()
    g.p.locator(".curva input").fill("2500")
    g.ver("por tus 1,500 litros si la pipa junta 2,500. Todavía no sale: le faltan 1,500.")
    g.p.locator(".curva summary").click()
    g.revisar("curva", 200)
    g.boton("Casa 4", g.p.locator(".selector")).click()
    with g.p.expect_download() as d:
        g.liga("Agregar a mi calendario").click()
    if "BEGIN:VCALENDAR" not in Path(d.value.path()).read_text("utf-8"):
        falla("el calendario no trae un evento")
    g.p.locator("summary", has_text="Escribirle al pipero").click()
    g.p.locator(".rapidos button").first.click()
    expect(g.p.locator(".hilo li.mio")).to_have_count(1)
    g.revisar("mensajes", 300)
    g.boton("Cambiar pedido").click()
    g.p.locator("#cambio-litros").fill("2000")
    g.revisar("cambiar", 500)
    g.boton("Guardar cambios").click()
    expect(g.p.locator("dialog")).to_have_count(0)
    g.ver("con su pedido nuevo")


def pipero(g):
    g.ir("/pipero")
    g.revisar("pipero")
    antes = g.p.locator(".sigue-hora").inner_text()
    g.boton("15 minutos más").click()
    g.ver("va 15 minutos tarde")
    if g.p.locator(".sigue-hora").inner_text() == antes:
        falla("el retraso no movió la hora")
    with g.p.expect_download() as d:
        g.liga("Descargar para Excel").click()
    if "Casa" not in Path(d.value.path()).read_text("utf-8-sig"):
        falla("el corte del día está vacío")
    maps = parse_qs(urlparse(g.liga("Ruta en Google Maps").get_attribute("href")).query)
    if len(maps["waypoints"][0].split("|")) != 3 or not maps["destination"]:
        falla(f"la ruta de Google Maps no trae las paradas que faltan: {maps}")
    g.liga("Hoja de ruta").click()
    g.ver("Hoja de ruta de la Pipa A", g.p.locator("h1"))
    g.ver(re.compile("^PJ-"))
    g.revisar("hoja-de-ruta", 300)
    g.p.emulate_media(media="print")
    if FOTOS:
        g.p.screenshot(path=FOTOS / f"{g.ancho}-hoja-impresa.png", full_page=True)
    g.p.emulate_media(media="screen")
    g.liga("Volver al panel").click()
    g.boton("Ofrecer otra pipa").click()
    g.revisar("ofrecer", 300)
    g.p.locator("#pipa-capacidad").fill("3100")
    expect(g.boton("Ofrecer esta pipa")).to_be_disabled()
    g.p.locator("#pipa-capacidad").fill("3000")
    g.boton("Ofrecer esta pipa").click()
    g.ver(re.compile("ya está disponible"))
    g.boton("Pipa A", g.p.locator(".pipas")).click()
    g.boton("Suspender la Pipa A").click()
    g.revisar("suspender", 300)
    g.boton("Sí, suspender").click()
    g.ver("La Pipa A no puede seguir")
    g.revisar("suspendida")


def herramientas(g):
    """Lo que sirve sin la demo: cuentas, tinaco, cartel, reto y trampas."""
    g.ir("/herramientas")
    g.revisar("herramientas", 200)
    g.p.locator(".grupos a", has_text="Cuentas claras").click()
    g.ver("Este es un ejemplo ficticio.")
    g.ver("Faltan 2,000 litros")
    g.revisar("cuentas")
    g.boton("Agregar casa").click()
    nueva = g.p.locator(".reparto li").last
    nueva.locator("input[type=text]").fill("Doña Lupe <b>")
    nueva.locator("input[type=number]").fill("2000")
    g.ver("Va llena")
    g.ver("La suma da $1,800.00 exactos.")
    whats = parse_qs(urlparse(g.liga("Mandar por WhatsApp").get_attribute("href")).query)["text"][0]
    if "Doña Lupe <b>: 2,000 litros, $360.00" not in whats or "/repartir#l=10000" not in whats:
        falla(f"el mensaje de la cuenta no sale bien: {whats}")
    nueva.locator("input[type=number]").fill("2500")
    g.ver("Se pasan por 500 litros.")
    g.revisar("cuentas-pasada", 200)
    g.boton("Quitar Doña Lupe <b>").click()
    g.ver("Faltan 2,000 litros")
    g.ir("/repartir#l=3000&p=900&c=1000-Ana&c=500-Beto")
    g.p.reload()
    g.ver("Faltan 1,500 litros")
    expect(g.p.locator(".reparto input[type=text]").first).to_have_value("Ana")
    g.liga("Hacer un cartel").click()
    expect(g.p.locator(".hoja-cartel canvas")).to_have_attribute("aria-label", re.compile("Faltan 1,500 litros"))
    g.ver("El código abre la calculadora con los litros que ya van, sin los nombres de tus vecinos.")
    g.revisar("cartel-cuenta")
    g.ir("/cartel")
    expect(g.p.locator(".hoja-cartel canvas")).to_be_visible()
    with g.p.expect_download() as d:
        g.boton("Mandar la imagen").click()
    if d.value.suggested_filename != "cartel-pipa.png":
        falla("el cartel no se descarga")
    if FOTOS:
        d.value.save_as(FOTOS / f"{g.ancho}-cartel-imagen.png")
    g.revisar("cartel")

    g.ir("/medir")
    expect(g.p.locator("#cisterna-largo")).to_have_value("3")   # se acuerda de la que se midió al pedir
    g.p.locator("label", has_text="Tinaco").click()
    g.p.locator("#nivel").fill("100")
    g.p.locator("#uso").fill("50")
    g.ver(re.compile("^Te alcanza para 4 días$"))   # 1,100 litros entre 5 personas
    g.revisar("medir")
    g.p.locator("label", has_text="Cisterna").click()
    g.p.locator("#nivel").fill("40")
    with g.p.expect_download():
        g.boton("Recordármelo ese día").click()
    g.liga("Pedir 4,000 litros").click()   # a la cisterna de 6,750 le faltan 4,050
    expect(g.p.locator("#pedido-litros")).to_have_value("4000")

    g.ir("/reto")
    expect(g.p.locator(".selector button")).to_have_count(6)
    g.p.wait_for_timeout(900)
    g.revisar("reto", 100)
    g.p.locator(".mapa.lista canvas").wait_for(timeout=40000)
    g.p.locator(".selector button").nth(0).click()
    g.ver("Llevas 1 de 6 casas, contando el regreso.")
    g.boton("Deshacer").click()
    for i in range(6):
        g.p.locator(".selector button").nth(i).click()
    g.ver("Tu navegador comparó los 720 órdenes posibles")
    g.ver("Llevas 1 intento")
    if g.boton("Ver la de PipaJunta").count():
        g.boton("Ver la de PipaJunta").click()
    g.revisar("reto-terminado", 300)

    g.ir("/trampas")
    g.callar = True   # aquí los errores del servidor son la respuesta que se busca
    g.boton("Probar todas").click()
    g.ver("Tu demo sigue igual: ningún pedido cambió de estado, de litros ni de precio.", ms=20_000)
    g.ver("9 de 9")
    expect(g.p.locator(".intentos .estado.pagado")).to_have_count(9)
    g.callar = False
    g.revisar("trampas", 200)


def de_noche(g):
    """Todas las páginas con el modo noche, para revisar que se lean."""
    g.ir("/viaje")
    g.p.locator("[data-ajustes]").click()
    g.p.get_by_role("switch", name=re.compile("Modo noche")).click()
    g.revisar("noche-ajustes", 300)
    g.p.keyboard.press("Escape")
    g.p.locator(".paradas").get_by_role("button", name="Llegó la pipa").first.click()
    g.p.wait_for_url("**/puerta*")
    for ruta in ("/", "/viaje", "/pedir", "/casa", "/puerta", "/pipero", "/resumen", "/laboratorio", "/herramientas", "/repartir", "/medir", "/cartel", "/reto", "/trampas",
                 "/hoja", "/como-funciona", "/privacidad", "/estado", "/verificar"):
        g.ir(ruta)
        g.revisar("noche" + ruta.replace("/", "-"), 4300 if ruta == "/" else 1300)
    g.p.locator("[data-ajustes]").click()
    g.p.get_by_role("switch", name=re.compile("Más contraste")).click()
    g.p.get_by_role("switch", name=re.compile("Letra más grande")).click()
    g.p.keyboard.press("Escape")
    for ruta in ("/viaje", "/repartir", "/medir", "/trampas", "/pipero"):
        g.ir(ruta)
        g.revisar("noche-contraste" + ruta.replace("/", "-"), 900)
    g.p.locator("[data-ajustes]").click()
    for nombre in ("Más contraste", "Letra más grande", "Modo noche"):
        g.p.get_by_role("switch", name=re.compile(nombre)).click()
    g.p.keyboard.press("Escape")


def otras_paginas(g):
    g.ir("/laboratorio")
    g.ver(re.compile("menos camino"))
    g.ver("Compartiendo, en el orden en que pidieron")
    g.revisar("laboratorio", 1200)
    g.boton("Una pipa por casa").click()
    g.p.locator("#lab-casas").fill("19")
    g.ver("19 casas")
    g.boton("Inventar otra colonia").click()
    g.boton("Poner casas en el mapa").click()
    g.boton("Poner una en el centro").click()
    g.ver("Quitar mis 1 casa")
    g.boton("Poner una en el centro").click()
    g.ver("Caben hasta 20 casas.")
    g.revisar("laboratorio-veinte", 1200)
    g.p.locator("#lab-casas").fill("0")
    g.p.locator(".mapa.lista canvas").click(position={"x": 170, "y": 150})
    g.ver("Quitar mis 2 casas")
    expect(g.p.locator(".resultado[aria-busy]")).to_have_count(0)
    g.p.locator(".mapa.lista canvas").click(position={"x": 170, "y": 150})   # encima de una casa que ya está también se puede
    g.ver("Quitar mis 3 casas")
    g.boton("Quitar mis 3 casas").click()
    g.ver("Sin casas")
    g.ir("/como-funciona")
    g.revisar("como-funciona")
    g.boton("Ver el recorrido paso a paso").click()
    g.revisar("recorrido-del-dinero", 400)
    g.ver("Volver a la demo")
    g.ir("/gracias")
    g.ver("Ver mi pedido")
    g.revisar("gracias")
    g.ir("/gracias?pago=no")
    g.ver("No se te cobró nada.")
    g.ir("/estado")
    g.ver("La llave del API está puesta")
    g.revisar("estado")
    g.callar = True
    g.ir("/algo-que-no-existe")
    g.callar = False
    g.revisar("no-existe")
    g.ir("/viaje")
    g.p.locator("[data-ajustes]").click()
    g.revisar("ajustes", 300)
    for nombre in ("Letra más grande", "Más contraste"):
        g.p.get_by_role("switch", name=re.compile(nombre)).click()
    g.p.keyboard.press("Escape")
    g.revisar("letra-grande")
    g.ir("/pagar")
    g.revisar("letra-grande-pagar")
    g.p.locator("[data-ajustes]").click()
    for nombre in ("Letra más grande", "Más contraste"):
        g.p.get_by_role("switch", name=re.compile(nombre)).click()
    g.p.keyboard.press("Escape")
    if g.chica:
        g.p.locator("#mas").click()
        g.revisar("menu", 300)
        g.p.keyboard.press("Escape")
    g.ir("/viaje")
    g.boton("Invitar a un vecino").click()
    g.revisar("invitar", 300)
    g.p.keyboard.press("Escape")
    g.ir("/privacidad")
    g.revisar("privacidad")
    with g.p.expect_download() as d:
        g.boton("Descargar mis datos").click()
    if not json.loads(Path(d.value.path()).read_text("utf-8"))["pagos"]:
        falla("mis datos no trae el pago de esta demo")
    g.boton("Borrar lo de este aparato").click()
    g.ver("Ahorita no hay nada guardado en este aparato.")
    g.boton("Borrar mi sesión").click()
    g.p.wait_for_url(U + "/")


def dos_pantallas(navegador):
    """El jurado abre la demo en la computadora y paga desde su celular."""
    pc, cel = Persona(navegador, 1366, 768), Persona(navegador, 390, 844, has_touch=True, is_mobile=True)
    pc.demo()
    enlace = pc.p.evaluate("fetch('/api/viajes').then(r => r.json()).then(e => e.enlace)")
    cel.ir(enlace)
    cel.p.wait_for_url("**/viaje")
    pc.ver("2 pantallas ven esta demo en vivo.")
    pc.hasta_cobro()
    cel.ir("/pagar")
    cel.ver("Escanea este QR con la app de tu banco. Esta pantalla cambia sola cuando llegue tu pago.")
    cel.boton("Celular").click()
    cel.boton("Mandar el cobro a mi celular").click()
    cel.ver("Escribe los 10 dígitos de tu celular.")
    cel.revisar("celular-numero", 200)
    cel.p.locator("#telefono").fill("55 1234 5678")
    cel.boton("Mandar el cobro a mi celular").click()
    cel.ver("Te mandamos el cobro.")
    if pey.creados[-1]["phoneNumber"] != "5512345678":
        falla("el número de celular no llegó como debe")
    cel.revisar("celular-enviado", 200)
    cel.boton("Ya pagué, revisar ahora").click()
    cel.ver("Todavía no llega tu pago")
    cel.boton("Enlace").click()
    cel.revisar("enlace", 200)
    cel.boton("Crear enlace de pago").click()
    cel.ver("El enlace está listo.")
    if not cel.liga("Abrir el enlace de pago").get_attribute("href").startswith("https://app.pey.mx/payment-link/"):
        falla("el enlace de pago no lleva a pey")
    cel.revisar("enlace-listo", 200)
    assert pagar_ultimo() == "pagado"
    for g in (pc, cel):
        g.ver(re.compile("^Pagado, descargar"), g.vecino)
    pc.p.locator(".pipero summary").click()
    pc.p.locator(".pipero .rapidos button").first.click()
    expect(cel.vecino.locator(".hilo li.suyo")).to_have_count(1)
    print("  dos pantallas: las dos cambiaron solas y el mensaje llegó")
    pc.contexto.close()
    cel.contexto.close()


def le_toca_a_tu_casa(navegador):
    """Cuando la pipa termina en la casa de antes, a quien pidió le avisan que sigue."""
    g = Persona(navegador, 390, 844)
    g.demo()
    api = """([m, r, c]) => fetch(r, {method: m, headers: {"Content-Type": "application/json"}, body: c && JSON.stringify(c)}).then(async (x) => x.status === 204 ? null : x.json())"""

    def llamar(metodo, ruta, cuerpo=None):
        return g.p.evaluate(api, [metodo, ruta, cuerpo])
    mia = llamar("POST", "/api/pedidos", {"litros": 3000, "espacio_libre": 3000, "horario": "todo", "lat": 19.3602, "lng": -99.2895, "angosta": False, "indicaciones": []})
    assert mia["pipa"] == "Pipa C"
    paradas = next(v for v in llamar("GET", "/api/viajes")["viajes"] if v["pipa"] == "Pipa C")["paradas"]
    g.ir(f"/casa?p={mia['id']}")
    g.ver("Casa 11", g.p.locator("h1"))
    for p in paradas:
        if p["id"] == mia["id"]:
            g.ver("Eres la siguiente parada.")
            break
        llamar("POST", f"/api/pedidos/{p['id']}/llegada")
        llamar("POST", f"/api/pedidos/{p['id']}/cobro", {"litros": p["litros"]})
        assert pagar_ultimo() == "pagado"
        llamar("POST", f"/api/pedidos/{p['id']}/descarga")
        g.ver("La pipa ya va para la casa 11. Eres la siguiente parada.")
        print("  aviso de que sigue tu casa: bien")
    g.contexto.close()


def cuando_algo_falla(navegador):
    g = Persona(navegador, 360, 740)
    g.demo()
    g.p.locator(".paradas").get_by_role("button", name="Llegó la pipa").first.click()
    g.p.wait_for_url("**/puerta*")
    pey.falla, g.callar = 503, True
    g.boton("Generar cobro").click()
    g.ver("No se pudo crear el cobro. No se te cobró nada. Intenta otra vez.")
    g.revisar("falla-api", 200)
    pey.falla, g.callar = None, False
    g.boton("Generar cobro").click()
    g.liga("Enseñar el QR al vecino").click()
    expect(g.vecino.locator(".qr")).to_be_visible()
    with db.transaccion() as con:
        con.execute("UPDATE cobros SET vence=1, consultado=1 WHERE estado='vigente'")
    g.ver("Este QR venció. Genera otro para pagar.", ms=12_000)
    g.revisar("vencido", 200)
    g.boton("Generar otro QR", g.vecino).click()
    expect(g.vecino.locator(".qr")).to_be_visible()
    n = len(pey.creados)
    assert aviso(evento(f"QR{n:08d}", tx=f"TX{n}", monto=0.02)) == "en_revision"
    g.ver("Llegó un pago con otro monto. La descarga queda detenida hasta revisarlo.", g.vecino)
    g.revisar("otro-monto", 200)
    g.liga("Pipero").click()
    if g.boton("Terminar descarga").count() and g.boton("Terminar descarga").is_visible():
        falla("se puede descargar con un pago que no coincide")
    g.contexto.close()

    # Sin señal: se ve lo último que se guardó.
    g = Persona(navegador, 360, 740)
    g.demo()
    g.p.evaluate("navigator.serviceWorker.ready.then((r) => new Promise((ok) => { const listo = () => (navigator.serviceWorker.controller ? ok() : setTimeout(listo, 50)); listo(); }))")
    g.callar = True
    g.contexto.set_offline(True)
    g.ver("Sin conexión. Ves lo último que se guardó en este aparato.")
    g.ir("/viaje")
    g.ver("Viajes de hoy", g.p.locator("h1"))
    g.ver("Casa 3")
    g.ver("Sin conexión. Ves lo último que se guardó en este aparato.")
    g.boton("Cancelar casa 3").click()
    g.ver("No hay conexión. Revisa tu internet e intenta otra vez.")
    g.revisar("sin-senal", 200)
    g.contexto.set_offline(False)
    expect(g.p.locator("#sin-red")).to_be_hidden(timeout=10_000)
    print("  fallas del API, QR vencido, otro monto y sin señal: bien")
    g.contexto.close()


def profesional(g):
    """El Estudio, los documentos, el 3D y las páginas para planear y registrar."""
    for ruta in ("/estudio", "/estudio?h=junta", "/estudio?h=equilibrio", "/documentos", "/documentos?d=recepcion", "/gemelo", "/mando", "/riesgo", "/puntos", "/semana", "/prioridad", "/turnos"):
        g.ir(ruta)
        g.p.locator("main h1").wait_for()
        g.revisar(ruta.strip("/").replace("?", "-").replace("=", "-"), 1100)
    g.ir("/estudio?h=junta")
    g.p.get_by_label("Precio de la pipa completa").first.fill("2000")
    g.ver("De $2,000 a ")
    g.boton("Comparar con otro escenario").click()
    g.p.get_by_label("Precio de la pipa completa").first.fill("1000")
    g.ver("Escenario guardado:")
    g.ir("/estudio?h=cisterna#personas=2&dias=10&uso=100&margen=0&alto=2")
    g.ver("2,000 litros")
    g.ir("/bitacora")
    for f, l in (("2026-12-01", "1000"), ("2026-12-05", "600")):
        g.p.get_by_label("Fecha").fill(f)
        g.p.get_by_label("Litros").first.fill(l)
        g.boton("Anotar").click()
    g.ver("Gastas 100 litros al día")
    g.ver("Te alcanza para 6 días")
    g.revisar("bitacora")
    g.ir("/entrega")
    g.boton("Guardar la constancia").click()
    g.ver("Falta la firma de quien recibe.")
    g.p.locator(".firma").scroll_into_view_if_needed()
    caja = g.p.locator(".firma").bounding_box()
    g.p.mouse.move(caja["x"] + 40, caja["y"] + 40)
    g.p.mouse.down()
    g.p.mouse.move(caja["x"] + 150, caja["y"] + 70, steps=6)
    g.p.mouse.up()
    with g.p.expect_download():
        g.boton("Guardar la constancia").click()
    g.revisar("entrega")
    g.ir("/asistente")
    g.p.get_by_label("Tu pregunta").fill("¿Cuánto paga la casa 99?")
    g.boton("Preguntar").click()
    g.ver("No hay una casa 99 en esta demo.")
    g.boton("¿A qué hora terminan?").click()
    g.ver("La última pipa regresa a las")
    g.revisar("asistente")
    g.boton("Buscar").click()
    g.p.get_by_role("combobox").fill("fugas")
    g.ver("Detector de fugas")
    g.revisar("buscador", 300)
    g.p.keyboard.press("Enter")
    g.p.wait_for_url("**/estudio?h=fugas")


def simuladores(g):
    """Manejo, laboratorio de agua y manguera: cargan, se mueven y se pueden usar con botones."""
    g.ir("/manejar")
    g.p.locator(".escena-manejo.lista").wait_for(timeout=40000)
    g.ver("Primera entrega")
    g.revisar("manejar", 1500)
    g.p.keyboard.down("w")
    g.p.wait_for_timeout(3500)
    g.p.keyboard.up("w")
    if int(g.p.locator(".tablero strong").first.inner_text()) < 1:
        falla("la pipa no avanzó")
    g.ir("/agua")
    g.revisar("agua", 1500)
    g.ir("/agua?e=4")
    g.boton("Abrir: Válvula 1").click()
    g.boton("Abrir: Válvula 2").click()
    g.ver(re.compile("Niveles: "))
    g.ir("/manguera")
    g.p.locator(".escena-manguera.lista").wait_for(timeout=40000)
    g.ver("Conecta la punta")
    g.boton("Conectarla sola").click()
    g.ver("Conectada", ms=60000)
    g.boton("Abrir la válvula").click()
    g.ver("Llenando", ms=45000)
    g.revisar("manguera")


def recorrer():
    if FOTOS:
        FOTOS.mkdir(parents=True, exist_ok=True)
    cobros.cliente = httpx.Client(base_url=cobros.API, transport=httpx.MockTransport(pey))
    cobros.enlace_disponible = lambda: True   # aquí no hay https; el pey falso lo acepta
    cobros.sitio = lambda: "https://pipajunta.ejemplo"
    for nombre in ("cobros", "demo", "celular", "laboratorio", "verificar"):
        setattr(servidor, f"limite_{nombre}", servidor.Limite(10_000))
    s = uvicorn.Server(uvicorn.Config(servidor.app, port=PUERTO, log_level="error", timeout_graceful_shutdown=1))
    threading.Thread(target=s.run, daemon=True).start()
    while not s.started:
        time.sleep(0.05)
    with sync_playwright() as pw:
        navegador = pw.chromium.launch(executable_path=os.environ.get("CHROME"))
        for ancho, alto in ((360, 740), (768, 1024), (1366, 768)):
            if str(ancho) not in PARTES:
                continue
            print(f"{ancho} px")
            g = Persona(navegador, ancho, alto)
            for parte in (camino_del_jurado, recibo_y_resumen, vecino, pipero, herramientas, profesional, simuladores, de_noche, otras_paginas):
                parte(g)
            g.contexto.close()
        if "extras" in PARTES:
            dos_pantallas(navegador)
            le_toca_a_tu_casa(navegador)
            cuando_algo_falla(navegador)
        navegador.close()
    s.should_exit = True
    time.sleep(1.2)
    print("Todo bien" if not fallas else f"{len(fallas)} fallas")
    return 1 if fallas else 0


if __name__ == "__main__":
    sys.exit(recorrer())
