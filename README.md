# PipaJunta

Una pipa, varias casas, cada quien paga sus litros.

PipaJunta junta a varios vecinos para compartir una pipa de agua. Cada casa paga con CoDi solo sus litros, directo al pipero, y la descarga se abre cuando llega la confirmación del pago.

**Las casas, las pipas, los precios y las distancias de la demo son ficticios. El cobro de $0.01 es real y no se devuelve.** La demo no vende ni entrega agua.

## Qué hace

**Para el vecino**

- Pide agua con un formulario, escribiendo una frase o hablando («Quiero dos mil litros en la tarde»). Ve su precio máximo en vivo, calcula cuánta le cabe y para cuántos días le alcanza.
- Sigue su pedido: hora estimada, casas que faltan, aviso cuando es la siguiente parada, mensajes con el pipero, evento para el calendario y una curva que explica por qué cambia su precio.
- Cambia, cancela o vuelve a pedir. Si alguien cancela, entra una casa de la lista de espera y se recalcula la ruta.
- Paga de tres formas: QR de CoDi, notificación de CoDi en su celular o enlace de pago para que pague otra persona.
- Guarda un recibo firmado que cualquiera puede comprobar, confirma la entrega o reporta un problema, califica a la pipa y agenda cuándo volver a pedir.

**Para el pipero**

- Ve su siguiente parada, abre la ruta completa en Google Maps, la lleva en una hoja impresa y confirma los litros que caben.
- Avisa retrasos, pasa sus casas a otra pipa si la suya se descompone y ofrece pipas nuevas.
- Descarga el corte del día para Excel.

**Para usar hoy, con pipas de verdad**

- Cuentas claras: divide el precio de una pipa entre vecinos, exacto al centavo, y manda la cuenta por WhatsApp. La cuenta viaja dentro del enlace, en la parte que el navegador no manda al servidor.
- ¿Cuánta agua me queda?: con el nivel del tinaco o la cisterna dice para cuántos días alcanza y cuándo pedir.
- Cartel para la calle, en imagen o impreso, con los litros que faltan y un código para apuntarse.

**Para entenderlo y ponerlo a prueba**

- Guía de cinco pasos, resumen con ahorro y kilómetros, bitácora de todo lo que pasa y vista previa del día con las pipas avanzando en el mapa.
- Laboratorio de rutas: el mismo optimizador con colonias inventadas o con casas puestas a mano, lo que consiguió cada método y cuánto se ahorra por compartir y por ordenar bien.
- Gánale a la ruta: la persona ordena las casas y el navegador comprueba contra todos los órdenes posibles.
- Intenta hacer trampa: nueve intentos de verdad contra el servidor, con lo que contestó a cada uno.
- Los siete pasos con los que se confirmó cada pago, con sus tiempos.

Se puede abrir la misma demo en varios aparatos, instalarla en el celular y ver la última ruta sin señal. Tiene modo noche, letra grande, más contraste y lectura en voz alta.

La versión 4 agregó el Estudio, los documentos y el 3D; la 5, los simuladores con física; la 6, el color y las texturas; la 7, los íconos en 3D, la luz realista y la colonia viva: la lista completa está en [NOVEDADES.md](NOVEDADES.md).

### Versión de un solo enlace

`local/` arma la misma app con su servidor adentro, para abrirla sin instalar nada: `python local/construir.py carpeta`. Las reglas de `app/` están pasadas a JavaScript y se comparan con las de Python con peticiones al azar. Guarda la demo en el aparato y no cobra: la llave del API solo puede vivir en el servidor.

## Correrlo en tu computadora

```
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

Abre http://localhost:8000. Sin `PEY_API_KEY` y `PEY_WEBHOOK_SECRET` todo funciona menos generar el cobro. No hay ningún modo de simular pagos.

## Pruebas

```
python -m pytest                        # reglas, cobro, webhook, rutas y cuentas (estas últimas usan Node si está)
python tests/recorrido_navegador.py     # recorrido completo en 360, 768 y 1366 px
```

Las pruebas usan una imitación local del API de pey y nunca hacen cobros. El recorrido también revisa que nada se salga de la pantalla, que la letra y los botones tengan el tamaño mínimo y que no haya errores en la consola. Con `AXE=/ruta/a/axe.min.js` revisa además la accesibilidad.

## Cómo está armado

| Archivo | Qué hace |
| --- | --- |
| `app/main.py` | Arranque, rutas, límites y encabezados de seguridad |
| `app/optimizador.py` | Reparte casas entre pipas y ordena la ruta con OR-Tools y un método propio |
| `app/pedidos.py` | Estados, precios, cancelación, cambios y recálculo |
| `app/piperos.py` | Retrasos, suspensión y pipas nuevas |
| `app/cobros.py` | Crea el cobro, verifica el webhook y consulta el pago directo al API |
| `app/recibos.py` | Folio, firma del recibo, corte del día y calendario |
| `app/vista.py` | Todo lo que ven las pantallas, en una sola respuesta |
| `app/eventos.py` | Cambios en vivo |
| `app/laboratorio.py` | Colonias inventadas para probar el optimizador |
| `app/mis_datos.py` | Todo lo que se guarda de una demo, para que la persona lo descargue |
| `app/db.py` | SQLite, con el dinero siempre en centavos enteros |
| `web/` | Pantallas en HTML, CSS y JavaScript, sin framework |
| `web/cuentas.js`, `web/rutas.js`, `web/entender.js` | Reparto, distancias y lectura de frases, sin pantalla para poder probarlos |

Un pedido solo pasa a «pagado» dentro de `cobros.registrar_pago`, con un webhook de firma válida o con la consulta directa al API de pey.

## Publicarlo

Un solo servicio con el `Dockerfile`, una sola réplica y las variables de `.env.example`. Con un volumen en `/data`, las demos y los pagos sobreviven a un reinicio; sin él, la app funciona igual pero empieza de cero.

El webhook de pey apunta a `PUBLIC_URL/webhooks/pey` y usa los avisos de pago con QR, con notificación y con enlace. La página `/estado` dice si falta algo por conectar, sin enseñar ningún secreto.

## Componentes de terceros

FastAPI, Uvicorn, HTTPX, OR-Tools, Standard Webhooks, Leaflet, Three.js, cannon-es, mapas de OpenStreetMap, qrcode-generator y la tipografía Barlow, cada uno con su licencia. Los cuerpos y los gestos de los vecinos parten de la malla de MakeHuman (CC0) y sus movimientos son de la biblioteca de captura de movimiento de la Universidad Carnegie Mellon (mocap.cs.cmu.edu, uso libre). La ropa, el pelo, los animales, la pipa, la colonia y las fotos en 3D se hicieron con Blender para este proyecto. La piel, el pelo, los ojos y los zapatos de los vecinos usan fotos de MakeHuman (CC0, del paquete ara3d-data). Las paredes, el asfalto, la madera, el pasto y las telas son superficies escaneadas de ambientCG y Poly Haven (CC0); los árboles, las macetas, los tanques de gas y otros objetos de las fotos son modelos escaneados de Poly Haven (CC0). La luz de las escenas 3D sale de cielos HDR reales de Poly Haven (CC0, tomados del paquete @pmndrs/assets). El movimiento al bajar usa GSAP y ScrollTrigger (licencia estándar sin costo de GreenSock). Las voces se generaron con Supertonic 3 (sherpa-onnx) y se revisaron con Whisper; los sonidos son grabaciones de dominio público (CC0) de freesound.org y otros hechos con código: la lista completa, con cada autor, está en `voces/CREDITOS.md`. Se usaron herramientas de inteligencia artificial para programar, diseñar y escribir. Se construyó durante el Hackatón México 2026 y no reutiliza código de proyectos anteriores.
