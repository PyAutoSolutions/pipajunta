// Movimiento al bajar (parallax): las fotos se abren como ventana y se mueven más lento que la página.
// En la portada hay escenas que detienen la página: una foto que crece, una calle de lado, una gota que se abre. Usa GSAP y ScrollTrigger.
import { quieto } from "./util.js";
import { trazoGota } from "./escenas.js";

let listo = null, ctx = null, vigila = null;
const guion = (n) => new Promise((si, no) => { const e = document.createElement("script"); e.src = new URL(`./vendor/${n}.js`, import.meta.url).href; e.onload = si; e.onerror = no; document.head.append(e); });
const cargar = () => (listo ??= (async () => { for (const n of ["gsap", "scrolltrigger"]) await guion(n); const { gsap, ScrollTrigger } = globalThis; gsap.registerPlugin(ScrollTrigger); return { gsap, ScrollTrigger }; })().catch((e) => { listo = null; throw e; }));

const ancho = () => document.documentElement.clientWidth;
const fija = (s, pin, largo, mas = {}) => ({ trigger: s, start: "top top", end: `+=${largo}%`, scrub: 0.6, pin: s.querySelector(pin), anticipatePin: 1, invalidateOnRefresh: true, ...mas });

// ---------- escenas que detienen la página mientras pasan ----------
const FIJAS = {
  // La foto grande de la portada: empieza como tarjeta y crece hasta ocupar toda la pantalla.
  ".expande"(gsap, s) {
    const f = s.querySelector(".expande-foto"), img = f.querySelector("img"), t = s.querySelectorAll(".expande-texto > *");
    gsap.timeline({ scrollTrigger: fija(s, ".expande-pin", 140) })
      .fromTo(f, { width: () => Math.min(innerWidth * 0.72, 820), height: () => innerHeight * 0.52, borderRadius: 28 }, { width: ancho, height: () => innerHeight, borderRadius: 0, ease: "power2.inOut", duration: 1 })
      .fromTo(img, { scale: 1.35, yPercent: -6 }, { scale: 1, yPercent: 0, ease: "power2.out", duration: 1 }, 0)
      .fromTo(t, { y: 60, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.12, duration: 0.45, ease: "power3.out" }, 0.55);
  },
  // La calle de lado: cada capa corre a su velocidad y la pipa se detiene en cada casa.
  ".travesia"(gsap, s) {
    const q = (c) => s.querySelector(c), lotes = [...s.querySelectorAll(".tv-lote")], mundo = q(".tv-mundo"), pipa = q(".tv-pipa"), n = lotes.length;
    const x = (i) => ancho() / 2 - (lotes[i].offsetLeft + lotes[i].offsetWidth / 2), sale = () => ancho() * 0.35 - lotes[0].offsetLeft;
    const pone = () => { const w = -Number(gsap.getProperty(mundo, "x")) + sale(), avance = w + Number(gsap.getProperty(pipa, "x")); pipa.style.setProperty("--giro", `${avance / Math.max(pipa.offsetWidth * 0.0543, 1)}rad`); };
    const tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: fija(s, ".tv-pin", 520), onUpdate: () => { pone(); let k = 0; const t = tl.time(); while (k < n && t > k * 1.7 + 1.05) k++; s.avanza(k); } });
    const fin = n * 1.7 + 1.1;
    lotes.forEach((l, i) => { tl.fromTo(mundo, { x: i ? () => x(i - 1) : sale }, { x: () => x(i), ease: "power2.inOut", duration: 1.05, immediateRender: !i }, i * 1.7); tl.fromTo(l.querySelector(".tv-globo"), { scale: 0, rotation: -14, autoAlpha: 0 }, { scale: 1, rotation: 0, autoAlpha: 1, ease: "back.out(2)", duration: 0.35 }, i * 1.7 + 1); if (i < n - 1) tl.to(l.querySelector(".tv-globo"), { autoAlpha: 0, scale: 0.7, duration: 0.3 }, i * 1.7 + 1.75); });
    tl.fromTo(pipa, { x: () => -ancho() * 0.9 }, { x: 0, ease: "power2.out", duration: 1.05 }, 0).to(pipa, { x: () => ancho() * 1.15, ease: "power2.in", duration: 1.1 }, n * 1.7)
      .fromTo(q(".tv-cielo"), { xPercent: 0 }, { xPercent: -22, duration: fin }, 0).fromTo(q(".tv-lejos"), { xPercent: 0 }, { xPercent: -26, duration: fin }, 0).fromTo(q(".tv-medio"), { xPercent: 0 }, { xPercent: -46, duration: fin }, 0)
      .fromTo(q(".tv-frente"), { x: () => ancho() * 0.4 }, { x: () => -q(".tv-frente").offsetWidth * 0.72, duration: fin }, 0).fromTo(q(".tv-alba"), { opacity: 1 }, { opacity: 0, duration: fin * 0.6 }, 0);
  },
  // Siete fotos: la de en medio llena la pantalla y las demás salen volando.
  ".acerca"(gsap, s) {
    const c = [...s.querySelectorAll(".ac-capa")], f = c[0].firstElementChild, llena = () => Math.max(ancho() / f.offsetWidth, innerHeight / f.offsetHeight) * 1.01, tl = gsap.timeline({ defaults: { ease: "power1.in", duration: 1 }, scrollTrigger: fija(s, ".acerca-pin", 190) });
    c.forEach((x, i) => tl.fromTo(x, { scale: 1 }, { force3D: false, scale: () => llena() * [1, 1.35, 1.6, 1.3, 1.7, 1.5, 2][i] }, 0));
    tl.fromTo(c[0].firstElementChild, { borderRadius: 18 }, { borderRadius: 0 }, 0).fromTo(s.querySelector(".ac-texto"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: "none" }, 0.86)
      .fromTo(s.querySelectorAll(".ac-texto > *"), { y: 70, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.1, duration: 0.35, ease: "power3.out" }, 0.9).to({}, { duration: 0.25 });
  },
  // Una gota cae, hace ondas y se abre hasta que se ve toda la foto.
  ".gota"(gsap, s) {
    const f = s.querySelector(".gota-foto"), l = s.querySelectorAll(".gota-lema span"), o = { y: -0.25, r: 0.09 };
    const pinta = () => { const w = ancho(), a = f.offsetHeight; f.style.setProperty("--gy", `${(o.y * 100).toFixed(1)}%`); f.style.clipPath = `path("${trazoGota(w / 2, a * o.y, o.r * Math.min(w * 1.5, a))}")`; };
    gsap.timeline({ onUpdate: pinta, scrollTrigger: fija(s, ".gota-pin", 210, { onRefresh: pinta }) })
      .fromTo(o, { y: -0.25 }, { y: 0.55, duration: 0.8, ease: "bounce.out" }, 0).fromTo(l, { yPercent: 0 }, { yPercent: 0, duration: 0.8 }, 0)
      .fromTo(s.querySelectorAll(".gota-ondas i"), { scale: 0, opacity: 0.9 }, { scale: 1, opacity: 0, duration: 0.8, stagger: 0.14, ease: "power1.out" }, 0.3)
      .fromTo(o, { r: 0.09 }, { r: 0.16, duration: 0.25, ease: "back.out(3)", immediateRender: false }, 0.55).to(o, { r: () => (Math.hypot(ancho(), f.offsetHeight) / Math.min(ancho() * 1.5, f.offsetHeight)) * 0.72, duration: 1, ease: "power2.in" }, 0.85)
      .to(l[0], { x: () => -ancho(), duration: 0.8, ease: "power2.in" }, 0.95).to(l[1], { x: ancho, duration: 0.8, ease: "power2.in" }, 0.95)
      .fromTo(f.querySelector("img"), { scale: 1.7 }, { scale: 1.02, duration: 1.85, ease: "none" }, 0).fromTo(s.querySelector(".gota-brillo"), { opacity: 1 }, { opacity: 0, duration: 0.5 }, 1)
      .fromTo(s.querySelector(".gota-texto"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4, ease: "none" }, 1.4).fromTo(s.querySelectorAll(".gota-texto > *"), { y: 70, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.12, duration: 0.45, ease: "power3.out" }, 1.6).to({}, { duration: 0.25 });
    pinta();
  },
  // La noche se arma con tiras que suben y bajan.
  ".telon"(gsap, s) {
    gsap.timeline({ scrollTrigger: fija(s, ".telon-pin", 150) })
      .fromTo(s.querySelectorAll(".telon-tira"), { yPercent: (i) => (i % 2 ? 72 : -72) }, { yPercent: 0, duration: 0.8, stagger: { each: 0.09, from: "center" }, ease: "power2.inOut" }, 0)
      .fromTo(s.querySelectorAll(".telon-tira img"), { scale: 1.5 }, { scale: 1, duration: 1.3, ease: "power1.out" }, 0)
      .fromTo(s.querySelector(".telon-texto"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4, ease: "none" }, 0.95).fromTo(s.querySelectorAll(".telon-texto > *"), { y: 80, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.12, duration: 0.45, ease: "power3.out" }, 1.15).to({}, { duration: 0.2 });
  },
};

// ---------- lo que se mueve sin detener la página ----------
function sueltas(gsap, ScrollTrigger, main) {
  const pasa = (t, mas = {}) => ({ trigger: t, start: "top bottom", end: "bottom top", scrub: 0.5, invalidateOnRefresh: true, ...mas });
  // Las letras gigantes corren en sentidos contrarios y sus fotos se abren.
  for (const c of main.querySelectorAll(".cinta")) {
    c.classList.add("gs"); const [a, b] = c.children, mueve = (f, de, hasta) => gsap.fromTo(f, { xPercent: de }, { xPercent: hasta, ease: "none", scrollTrigger: pasa(c) }); mueve(a, -4, -30); mueve(b, -34, -8);
    gsap.fromTo(c.querySelectorAll(".cinta-foto"), { "--abre": 0.35 }, { "--abre": 2.3, ease: "power1.inOut", scrollTrigger: pasa(c, { end: "center 40%" }) });
  }
  // Los vecinos se asoman desde abajo, cada uno a su paso, y la pared se queda atrás.
  for (const v of main.querySelectorAll(".vecindario")) {
    v.classList.add("gs"); gsap.fromTo(v.querySelector(".vc-pared"), { xPercent: 0 }, { xPercent: -14, ease: "none", scrollTrigger: pasa(v) });
    v.querySelectorAll(".vc-persona").forEach((p, i) => { gsap.fromTo(p, { yPercent: 75 + (i % 3) * 22 }, { yPercent: 0, ease: "back.out(1.3)", scrollTrigger: { trigger: p.parentElement, start: "top 105%", end: "top 45%", scrub: 0.8 } }); });
  }
  // La foto del final de cada página crece de tarjeta a toda la pantalla.
  for (const c of main.querySelectorAll(".cierre-foto")) {
    c.classList.add("gs"); const m = c.querySelector(".cf-marco");
    gsap.fromTo(m, { clipPath: "inset(14% 13% 14% 13% round 28px)" }, { clipPath: "inset(0% 0% 0% 0% round 0px)", ease: "none", scrollTrigger: { trigger: c, start: "top 92%", end: "top 25%", scrub: 0.4 } });
    gsap.fromTo(m.querySelector("img"), { yPercent: -10, scale: 1.3 }, { yPercent: 8, scale: 1.15, ease: "none", scrollTrigger: pasa(c, { scrub: true }) });
    gsap.fromTo(c.querySelectorAll(".cf-texto > *"), { y: 50, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.1, ease: "power2.out", scrollTrigger: { trigger: c, start: "top 60%", end: "top 25%", scrub: 0.5 } });
  }
  for (const f of main.querySelectorAll(".flota")) { const v = Number(f.dataset.vel); gsap.fromTo(f, { y: v * 90, rotation: -Number(f.dataset.giro) }, { y: v * -90, rotation: Number(f.dataset.giro), ease: "none", scrollTrigger: pasa(f.parentElement.parentElement, { scrub: 0.8 }) }); }
  // El papel picado se mece con la velocidad de la página.
  const hojas = main.querySelectorAll(".picado"); if (hojas.length) {
    const mece = gsap.quickTo(hojas, "--mece", { duration: 0.7, ease: "power2.out" }); let calma;
    ScrollTrigger.create({ start: 0, end: "max", onUpdate: (t) => { mece(gsap.utils.clamp(-26, 26, t.getVelocity() / -70)); clearTimeout(calma); calma = setTimeout(() => mece(0), 90); } });
  }
  // Los títulos de la portada suben palabra por palabra.
  for (const h of main.querySelectorAll(".inicio section > h2, .inicio .cierre-inicio > h2, .inicio .escena h2, .inicio .vc-letrero h2")) {
    if (h.closest(".gs:not(.vecindario), .recorrido-3d") || h.querySelector(".pal")) continue;
    const p = h.textContent.split(" ").flatMap((x, i) => { const de = document.createElement("span"), a = document.createElement("span"); de.className = "pal"; a.textContent = x; de.append(a); return i ? [" ", de] : [de]; }); h.replaceChildren(...p);
    gsap.fromTo(h.querySelectorAll(".pal > span"), { yPercent: 115, rotation: 7 }, { yPercent: 0, rotation: 0, duration: 0.75, stagger: 0.055, ease: "power4.out", scrollTrigger: { trigger: h, start: "top 90%", once: true } });
  }
}

export function soltar() { vigila?.disconnect(); ctx?.revert(); ctx = null; }
export async function desplazar(main) {
  soltar(); if (quieto()) return; const pagina = main.firstElementChild;
  if (!main.querySelector(".marco-foto, .heroe, .cierre-foto, .franja-aerea")) return;
  let g; try { g = await cargar(); } catch (e) { console.warn(e); return; } if (main.firstElementChild !== pagina) return;
  const { gsap, ScrollTrigger } = g;
  ctx = gsap.context(() => {
    // Primero las escenas que detienen la página, en su orden: cada una recorre todo lo que sigue.
    for (const el of main.querySelectorAll(Object.keys(FIJAS).join(","))) { el.classList.add("gs"); for (const c in FIJAS) if (el.matches(c)) FIJAS[c](gsap, el); }
    // Cada foto entra como una ventana que se abre, y la imagen de adentro se desliza más lento.
    for (const m of main.querySelectorAll(".marco-foto")) {
      m.classList.add("gs");
      gsap.fromTo(m, { "--ci": "26%" }, { "--ci": "0%", ease: "none", scrollTrigger: { trigger: m, start: "top 98%", end: "top 42%", scrub: 0.4 } });
      gsap.fromTo(m, { "--py": "-9%" }, { "--py": "9%", ease: "none", scrollTrigger: { trigger: m, start: "top bottom", end: "bottom top", scrub: true } });
    }
    // Fondos que se mueven más despacio que el texto.
    for (const s of main.querySelectorAll(".franja-aerea")) gsap.fromTo(s, { backgroundPositionY: "30%" }, { backgroundPositionY: "70%", ease: "none", scrollTrigger: { trigger: s, start: "top bottom", end: "bottom top", scrub: true } });
    const h = main.querySelector(".heroe h1"); if (h) gsap.fromTo(h, { yPercent: 0, opacity: 1 }, { yPercent: 35, opacity: 0.15, ease: "none", immediateRender: false, scrollTrigger: { trigger: ".heroe", start: "top top", end: "bottom top", scrub: true } });
    sueltas(gsap, ScrollTrigger, main);
  }, main);
  // Cuando algo termina de cargar cambian las medidas: se recalcula.
  let alto = 0, espera; vigila = new ResizeObserver(() => { const a = Math.round(main.scrollHeight); if (Math.abs(a - alto) < 8) return; alto = a; clearTimeout(espera); espera = setTimeout(() => { if (ctx) { ScrollTrigger.refresh(); alto = Math.round(main.scrollHeight); } }, 200); }); vigila.observe(main);
}
