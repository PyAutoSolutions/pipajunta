// Movimiento al bajar (parallax): las fotos se abren como ventana y se mueven más lento que la página.
// En la portada, una foto de la colonia crece hasta llenar la pantalla. Usa GSAP y ScrollTrigger.
import { quieto } from "./util.js";

let listo = null, ctx = null, vigila = null;
const guion = (n) => new Promise((si, no) => { const e = document.createElement("script"); e.src = new URL(`./vendor/${n}.js`, import.meta.url).href; e.onload = si; e.onerror = no; document.head.append(e); });
const cargar = () => (listo ??= (async () => { for (const n of ["gsap", "scrolltrigger"]) await guion(n); const { gsap, ScrollTrigger } = globalThis; gsap.registerPlugin(ScrollTrigger); return { gsap, ScrollTrigger }; })().catch((e) => { listo = null; throw e; }));

export function soltar() { vigila?.disconnect(); ctx?.revert(); ctx = null; }
export async function desplazar(main) {
  soltar(); if (quieto()) return; const pagina = main.firstElementChild;
  const fotos = main.querySelectorAll(".marco-foto, .expande, .franja-aerea, .heroe"); if (!fotos.length) return;
  let g; try { g = await cargar(); } catch (e) { console.warn(e); return; } if (main.firstElementChild !== pagina) return;
  const { gsap, ScrollTrigger } = g;
  ctx = gsap.context(() => {
    // La foto grande de la portada: empieza como tarjeta y crece hasta ocupar toda la pantalla.
    // Va primero porque al detener la página recorre todo lo de abajo.
    for (const s of main.querySelectorAll(".expande")) {
      const f = s.querySelector(".expande-foto"), img = f.querySelector("img"), t = s.querySelectorAll(".expande-texto > *");
      s.classList.add("gs");
      gsap.timeline({ scrollTrigger: { trigger: s, start: "top top", end: "+=140%", scrub: 0.7, pin: s.querySelector(".expande-pin"), anticipatePin: 1, invalidateOnRefresh: true } })
        .fromTo(f, { width: () => Math.min(innerWidth * 0.72, 820), height: () => innerHeight * 0.52, borderRadius: 28 }, { width: () => document.documentElement.clientWidth, height: () => innerHeight, borderRadius: 0, ease: "power2.inOut", duration: 1 })
        .fromTo(img, { scale: 1.35, yPercent: -6 }, { scale: 1, yPercent: 0, ease: "power2.out", duration: 1 }, 0)
        .fromTo(t, { y: 60, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.12, duration: 0.45, ease: "power3.out" }, 0.55);
    }
    // Cada foto entra como una ventana que se abre, y la imagen de adentro se desliza más lento.
    for (const m of main.querySelectorAll(".marco-foto")) {
      m.classList.add("gs");
      gsap.fromTo(m, { "--ci": "26%" }, { "--ci": "0%", ease: "none", scrollTrigger: { trigger: m, start: "top 98%", end: "top 42%", scrub: 0.4 } });
      gsap.fromTo(m, { "--py": "-9%" }, { "--py": "9%", ease: "none", scrollTrigger: { trigger: m, start: "top bottom", end: "bottom top", scrub: true } });
    }
    // Fondos que se mueven más despacio que el texto.
    for (const s of main.querySelectorAll(".franja-aerea")) gsap.fromTo(s, { backgroundPositionY: "30%" }, { backgroundPositionY: "70%", ease: "none", scrollTrigger: { trigger: s, start: "top bottom", end: "bottom top", scrub: true } });
    const h = main.querySelector(".heroe h1"); if (h) gsap.fromTo(h, { yPercent: 0, opacity: 1 }, { yPercent: 35, opacity: 0.15, ease: "none", immediateRender: false, scrollTrigger: { trigger: ".heroe", start: "top top", end: "bottom top", scrub: true } });
  }, main);
  // Cuando algo termina de cargar cambian las medidas: se recalcula.
  let alto = 0, espera; vigila = new ResizeObserver(() => { const a = Math.round(main.scrollHeight); if (Math.abs(a - alto) < 8) return; alto = a; clearTimeout(espera); espera = setTimeout(() => { if (ctx) { ScrollTrigger.refresh(); alto = Math.round(main.scrollHeight); } }, 200); }); vigila.observe(main);
}
