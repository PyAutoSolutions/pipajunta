// De qué está hecho todo: asfalto, aplanado, acero, hule, madera, pasto… y el cielo con sus nubes y volcanes.
// Las texturas se proyectan por los tres lados, así cualquier pieza tiene grano, manchas y relieve sin necesitar un mapa propio.
import * as T from "../vendor/three.js";

const fotos = new Map(), FOTO = (n) => new URL(`../fotos/${n}.webp`, import.meta.url).href;
const traer = (n) => { if (!fotos.has(n)) fotos.set(n, new Promise((si, no) => { const i = new Image(); i.onload = () => si(i); i.onerror = no; i.src = FOTO(n); })); return fotos.get(n); };
export const imagen = traer, viento = { value: 0 };
function base(r, g, b, a = 1) { const c = document.createElement("canvas"); c.width = c.height = 2; const x = c.getContext("2d"); x.fillStyle = `rgb(${r} ${g} ${b} / ${a})`; x.fillRect(0, 0, 2, 2); return c; }
const fuentes = new Map();
let avisa; const listo = () => { clearTimeout(avisa); avisa = setTimeout(() => dispatchEvent(new Event("regreso")), 60); };
// Una textura que se puede usar de inmediato y se llena cuando llega la foto.
export function textura(n, { rep = [1, 1], color = true, normal = false, tono = [200, 200, 195] } = {}) {
  const t = new T.Texture(normal ? base(128, 128, 255) : base(...tono)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 8; if (color && !normal) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true;
  // Todas las copias comparten la misma foto en la tarjeta de video.
  traer(n).then((i) => { t.dispose(); const f = fuentes.get(n); if (f) { t.source = f; t.version++; } else { t.image = i; fuentes.set(n, t.source); t.needsUpdate = true; } listo(); }).catch(() => {}); return t;
}

// ---------- materiales por proyección ----------
// tipo: [textura, tamaño, relieve, cuánto pinta]
const TIPOS = { muro: ["muro", 0.42, 0.8, 1.06], concreto: ["concreto", 0.4, 1, 1.32], poste: ["concreto", 0.7, 0.6, 1.3], asfalto: ["asfalto", 0.3, 1, 1], ladrillo: ["ladrillo", 0.45, 1, 1], madera: ["madera", 0.55, 0.8, 1], tronco: ["madera", 1.2, 1, 1.4], pintura: ["pintura", 0.35, 0.16, 1.16], metal: ["metal", 0.6, 0.25, 1.08], hule: ["concreto", 1.7, 0.9, 1.35], hoja: ["pasto", 1.1, 1, 1.9], pasto: ["pasto", 0.16, 0.9, 1.1], piedra: ["piedra", 0.25, 1, 1.1], roca: ["concreto", 1.1, 1.3, 1.35], azulejo: ["azulejo", 0.5, 0.35, 1.05] };
const guarda = new Map(), par = (n) => { if (!guarda.has(n)) guarda.set(n, [n, `${n}-n`]); return guarda.get(n).map((x, i) => textura(`t-${x}`, { normal: i === 1 })); };
export function detallar(m, tipo, o = {}) {
  if (!TIPOS[tipo] || m.userData.tipo) return m; const [n, esc, rel, k] = TIPOS[tipo]; m.userData.tipo = tipo; const [a, b] = par(n), u = { triA: { value: a }, triN: { value: b }, triE: { value: o.escala ?? esc }, triR: { value: o.relieve ?? rel }, triK: { value: o.pinta ?? k } }; m.texturas = [a, b];
  const polvo = o.polvo ?? 0, macro = tipo === "muro" || tipo === "concreto"; if (polvo) u.triP = { value: polvo };
  const antes = m.onBeforeCompile; m.customProgramCacheKey = () => `tri${tipo === "muro" ? "muro" : macro ? "macro" : ""}${polvo ? "polvo" : ""}${antes === T.Material?.prototype?.onBeforeCompile ? "" : m.type}${o.clave ?? ""}`;
  m.onBeforeCompile = (s, r) => {
    antes?.call(m, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vTp, vTn, vB0, vB1, vB2; varying float vBase;" + (polvo ? " varying float vMu;" : "")).replace("#include <begin_vertex>", `#include <begin_vertex>
      { vec3 e = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); mat3 ro = mat3(1.);
      #ifdef USE_INSTANCING
        vec3 f = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); e *= f; ro = mat3(instanceMatrix[0].xyz / max(f.x, 1e-5), instanceMatrix[1].xyz / max(f.y, 1e-5), instanceMatrix[2].xyz / max(f.z, 1e-5));
      #endif
      vTp = position * e; ${polvo ? "vMu = (modelMatrix * vec4(position, 1.)).y;" : ""} ${tipo === "muro" ? `vBase = position.y * e.y;
      #ifdef USE_INSTANCING
        vTp += floor(instanceMatrix[3].xyz * 3.7) * vec3(.731, .39, .557);
      #endif\n` : ""} vTn = normalize(normal / max(e, vec3(1e-5))); vB0 = normalize(normalMatrix * ro[0]); vB1 = normalize(normalMatrix * ro[1]); vB2 = normalize(normalMatrix * ro[2]); }`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vTp, vTn, vB0, vB1, vB2; varying float vBase; uniform sampler2D triA, triN; uniform float triE, triR, triK; ${polvo ? "varying float vMu; uniform float triP; float polvo;" : ""}
      vec3 triW() { vec3 w = pow(abs(normalize(vTn)), vec3(5.)); return w / (w.x + w.y + w.z); }
      // Solo se lee la textura de los lados que de verdad se ven: en un celular, eso cuesta la tercera parte.
      vec3 tri(sampler2D t) { vec3 w = triW(), p = vTp * triE, a = dFdx(p), b = dFdy(p), c = vec3(0.); float s = 0.;
        if (w.x > .04) { c += textureGrad(t, p.zy, a.zy, b.zy).rgb * w.x; s += w.x; } if (w.y > .04) { c += textureGrad(t, p.xz, a.xz, b.xz).rgb * w.y; s += w.y; } if (w.z > .04) { c += textureGrad(t, p.xy, a.xy, b.xy).rgb * w.z; s += w.z; } return c / s; }
      vec3 triB() { vec3 w = triW(), p = vTp * triE, a = dFdx(p), b = dFdy(p), q = vec3(0.); vec2 n;
        if (w.x > .04) { n = textureGrad(triN, p.zy, a.zy, b.zy).xy * 2. - 1.; q += vec3(0., n.y, n.x) * w.x; } if (w.y > .04) { n = textureGrad(triN, p.xz, a.xz, b.xz).xy * 2. - 1.; q += vec3(n.x, 0., n.y) * w.y; } if (w.z > .04) { n = textureGrad(triN, p.xy, a.xy, b.xy).xy * 2. - 1.; q += vec3(n, 0.) * w.z; } return q; }`)
      .replace("#include <color_fragment>", "#include <color_fragment>\nvec3 triC = tri(triA); diffuseColor.rgb *= triC * triK;" + (macro ? " { vec2 g = abs(vTn.y) > .6 ? vTp.xz : vec2(vTp.x + vTp.z, vTp.y); float l = texture2D(triA, g * triE * .19 + .37).g; diffuseColor.rgb *= mix(.8, 1.06, smoothstep(.0, .95, l)); }" : "") + (tipo === "muro" ? " diffuseColor.rgb *= mix(vec3(.74, .70, .66), vec3(1.), smoothstep(-.1, 1.1, vBase + (triC.r - .9) * 3.));" : "") + (polvo ? " { vec2 g = vec2(vTp.x + vTp.z * .8, vTp.y); float l = texture2D(triA, g * .31).g * .6 + texture2D(triA, g * vec2(1.7, .16)).r * .4; polvo = clamp(smoothstep(1.75, .1, vMu + (l - .78) * 3.2) * .75 + smoothstep(.92, .7, l) * .22, 0., 1.) * triP; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.205, .165, .12), polvo); }" : ""))
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * mix(1.5, .82, dot(triC, vec3(.333))), .03, 1.);" + (polvo ? " roughnessFactor = mix(roughnessFactor, .96, min(polvo * 1.3, 1.));" : ""))
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>" + (polvo ? "\nmetalnessFactor *= 1. - polvo;" : ""))
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n{ vec3 q = triB(); normal = normalize(normal + (vB0 * q.x + vB1 * q.y + vB2 * q.z) * triR); }");
  };
  return m;
}
// Cada material del modelo, por su nombre, recibe su textura y su color.
const PIEZAS = [["pinturaC", "pintura"], ["pintura", "pintura", "#ffd21f"], ["muro", "muro"], ["concreto", "concreto"], ["hule", "hule", "#2c2f31"], ["negro", "pintura"], ["acero", "metal"], ["gris", "metal"], ["cromo", "metal"], ["franja", "pintura"], ["poste", "poste", "#b9b8b0"], ["madera", "madera", "#ffffff"], ["tronco", "tronco", "#b08a66"], ["hojita", "hoja", "#6f9a50"], ["hoja", "hoja", "#5f8f48"], ["copa", "hoja", "#55803e"], ["puerta", "pintura"], ["barro", "roca", "#d8683c"], ["tinaco", "pintura", "#1d2124"], ["varilla", "metal", "#b2643c"], ["naranja", "pintura"], ["gas", "metal"], ["herrer", "metal"], ["alum", "metal"], ["med", "pintura"]];
const vestidos = new WeakSet();
export function vestir(raiz) {
  raiz.traverse((o) => { if (!o.isMesh || vestidos.has(o)) return; vestidos.add(o); const una = (m) => { const p = PIEZAS.find(([k]) => m.name.startsWith(k)); if (!p) return m; const c = m.clone(); if (p[2]) c.color.set(p[2]); c.userData = {}; if (/^(pintura|franja)/.test(m.name)) { c.clearcoat = 1; c.clearcoatRoughness = 0.06; } return detallar(c, p[1], /^(pintura|metal|hule)$/.test(p[1]) ? { polvo: p[1] === "hule" ? 0.6 : 0.42 } : {}); }; o.material = Array.isArray(o.material) ? o.material.map(una) : una(o.material); }); return raiz;
}
// Un piso con su textura. rep: cuántas veces se repite en cada lado.
export function piso(tipo, w, d, rep = [w / 4, d / 4], o = {}) { const mojado = { value: o.mojado ?? 0.3 }; delete o.mojado; const m = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: textura(`t-${tipo}`, { rep }), normalMap: textura(`t-${tipo}-n`, { rep, normal: true }), roughness: 0.9, ...o })); m.receiveShadow = true; if (tipo !== "asfalto") return m;
  // Charcos: donde el piso está hundido, el asfalto queda oscuro, liso y refleja el cielo.
  m.material.mojado = mojado; m.material.onBeforeCompile = (s) => { s.uniforms.mojado = mojado; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPi;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPi = (modelMatrix * vec4(position, 1.)).xz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec2 vPi; uniform float mojado; float az2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.85); } float ru(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(az2(i), az2(i + vec2(1., 0.)), f.x), mix(az2(i + vec2(0., 1.)), az2(i + 1.), f.x), f.y); }
      float charco() { float n = ru(vPi * vec2(.33, .55)) * .62 + ru(vPi * 1.4) * .28 + ru(vPi * 4.) * .1; float u = mix(.8, .3, mojado); return smoothstep(u, u + .07, n); }`)
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat ch = charco(); diffuseColor.rgb *= mix(1. - mojado * .3, .38, ch);").replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (1. - mojado * .45), .035, ch);").replace("#include <normal_fragment_maps>", "vec3 liso = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(normal, liso, ch * .97));"); };
  return m; }

// Luz de un cielo real fotografiado en HDR (Poly Haven, CC0): el acero, el vidrio y el agua reflejan un cielo de verdad.
// Viene como PNG con el brillo en el canal alfa (RGBE) para que pese poco.
const datosCielo = {};
function leerCielo(noche) {
  const n = noche ? "noche" : "dia";
  return (datosCielo[n] ??= fetch(new URL(`../fotos/hdr-${n}.png`, import.meta.url)).then((r) => r.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: "none", premultiplyAlpha: "none" })).then((im) => {
    const l = document.createElement("canvas"); l.width = im.width; l.height = im.height; const g = l.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0); const p = g.getImageData(0, 0, im.width, im.height).data, f = new Float32Array(im.width * im.height * 4);
    for (let i = 0; i < p.length; i += 4) { const e = p[i + 3] ? 2 ** (p[i + 3] - 136) : 0; f[i] = p[i] * e; f[i + 1] = p[i + 1] * e; f[i + 2] = p[i + 2] * e; f[i + 3] = 1; }
    return { f, w: im.width, h: im.height };
  }).catch((e) => { delete datosCielo[n]; throw e; }));
}
export async function cieloReal(r, noche) {
  const { f, w, h } = await leerCielo(noche), t = new T.DataTexture(f, w, h, T.RGBAFormat, T.FloatType); t.magFilter = t.minFilter = T.LinearFilter; t.flipY = false; t.needsUpdate = true;
  const p = new T.PMREMGenerator(r), m = p.fromEquirectangular(t).texture; p.dispose(); t.dispose(); return m;
}

// ---------- cielo ----------
// Pone el panorama de fondo y también lo usa como luz: por eso el acero y el agua reflejan nubes.
export function cielo(e, { radio = 180, baja = 0, gira = 0, luz = 1 } = {}) {
  const { s, r } = e, m = new T.MeshBasicMaterial({ map: textura("cielo", { tono: [120, 182, 232] }), side: T.BackSide, fog: false, toneMapped: false, depthWrite: false }); m.map.wrapT = T.ClampToEdgeWrapping;
  const g = new T.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, (98 / 180) * Math.PI), d = new T.Mesh(g, m); d.scale.setScalar(radio); d.position.y = baja; d.rotation.y = gira; d.renderOrder = -10; d.frustumCulled = false; s.add(d);
  const p = []; for (let i = 0; i < 900; i++) { const a = Math.random() * 6.283, y = 0.1 + Math.random() * 0.9, q = Math.sqrt(1 - y * y); p.push(Math.cos(a) * q * 0.95, y * 0.95, Math.sin(a) * q * 0.95); }
  const k = new T.BufferGeometry(); k.setAttribute("position", new T.Float32BufferAttribute(p, 3)); const es = new T.Points(k, new T.PointsMaterial({ color: "#dfe9ff", size: 1.7, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9 })); es.frustumCulled = false; d.add(es);
  d.pon = (noche, gris = false) => {
    m.color.set(noche ? "#1c2f63" : gris ? "#8d9aa3" : "#ffffff"); es.visible = noche; s.background = new T.Color(noche ? "#0b1830" : gris ? "#68747a" : "#8fb3a6"); const clave = `${noche}${gris}`; if (clave === d.clave) return; d.clave = clave;
    traer("cielo").then((im) => {
      if (e.fin || d.clave !== clave) return; const q = new T.Scene(), t = new T.Texture(im); t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; const k = noche ? 0.22 : gris ? 0.75 : 1.15, cu = new T.Mesh(g, new T.MeshBasicMaterial({ map: t, side: T.BackSide, color: new T.Color(k, k, k * (noche ? 1.6 : 1)) })); cu.scale.setScalar(50); cu.rotation.y = gira; const pi = new T.Mesh(new T.CircleGeometry(60, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: noche ? "#0c1216" : "#7d7a70" })); pi.position.y = -4; const so = new T.Mesh(new T.SphereGeometry(2.6, 16, 12), new T.MeshBasicMaterial({ color: noche ? new T.Color(2, 2.4, 4) : gris ? new T.Color(2, 2, 2) : new T.Color(34, 31, 25) })); so.position.copy(e.sol.position).normalize().multiplyScalar(45); q.add(cu, pi, so);
      t.dispose(); e.conCielo = true; cieloReal(r, noche).then((w) => { if (e.fin || d.clave !== clave) { w.dispose(); return; } s.environment?.dispose(); s.environment = w; s.environmentIntensity = luz * (noche ? 1.1 : gris ? 0.5 : 0.8); e.alCielo?.(w); listo(); }).catch(() => { const p = new T.PMREMGenerator(r), w = p.fromScene(q, 0.01).texture; p.dispose(); s.environment?.dispose(); s.environment = w; s.environmentIntensity = luz * 0.97; e.alCielo?.(w); listo(); });
    }).catch(() => {});
  };
  d.pon(e.noche); return d;
}

// ---------- casas y árboles ----------
export const TINTES = ["#e6dcc0", "#ecbd62", "#e06a30", "#96c4de", "#9ccdbd", "#e69aa4", "#3f9a82", "#e76233"];
// lista: [{ x, y, z, w, h, d, g, n }]. n escoge la fachada; las pares son de un piso y las nones, de dos.
export function casas(s, lista, { sombra = true, tinaco = true, lados = 14, noche = document.documentElement.classList.contains("noche") } = {}) {
  const n = lista.length, g = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), ce = new Float32Array(n), m = new T.MeshStandardMaterial({ map: textura("fachadas"), roughness: 0.88 }); m.map.wrapS = m.map.wrapT = T.ClampToEdgeWrapping;
  const luz = { value: noche ? 1 : 0 };
  g.setAttribute("celda", new T.InstancedBufferAttribute(ce, 1)); m.onBeforeCompile = (q) => {
    q.uniforms.luz = luz;
    q.vertexShader = q.vertexShader.replace("#include <common>", "#include <common>\nattribute float celda; varying float vAz; varying vec3 vFa; varying vec2 vLo; varying float vCe; varying vec3 vMe;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAz = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9, 78.2))) * 4375.5); vFa = normal; vLo = uv; vCe = celda; vMe = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));");
    q.fragmentShader = q.fragmentShader.replace("#include <common>", "#include <common>\nuniform float luz; varying float vAz; varying vec3 vFa; varying vec2 vLo; varying float vCe; varying vec3 vMe;")
      .replace("#include <map_pars_fragment>", "#include <map_pars_fragment>\nvec4 cel(float c, vec2 p) { p = clamp(p, .008, .992); return texture2D(map, (vec2(mod(c, 4.), 3. - floor(c / 4.)) + p) / 4., -.6); }")
      .replace("#include <map_fragment>", "float ce = floor(vCe + .5); vec4 fa; if (vFa.y > .5) { fa = cel(8., vLo); fa.rgb *= mod(ce, 3.) < .5 ? vec3(1.35, .56, .4) : vec3(1.08, 1., .88); } else if (abs(vFa.z) > .5) fa = cel(ce, vLo); else { fa = cel(9., fract(vLo * vec2(vMe.z, vMe.y) / max(vMe.x, .01))); fa.rgb *= 1.12; } diffuseColor *= fa;").replace("#include <color_fragment>", "if (vFa.y < .5 && abs(vFa.z) < .5) diffuseColor.rgb *= vColor;")
      .replace("#include <emissivemap_fragment>", `if (luz > .5 && abs(vFa.z) > .5) { vec2 p = vLo; bool dos = mod(ce, 2.) > .5; bool v = dos ? (p.y > .7 && p.y < .88 && (abs(p.x - .25) < .16 || abs(p.x - .76) < .17)) || (p.y > .16 && p.y < .37 && abs(p.x - .73) < .16) : p.y > .32 && p.y < .75 && abs(p.x - .74) < .16;
        if (v && fract(vAz * 7. + (dos ? floor(p.x * 2.) * .37 + floor(p.y * 2.) * .61 : 0.)) < .6) totalEmissiveRadiance += vec3(1.5, .86, .34) * smoothstep(.42, .2, dot(fa.rgb, vec3(.333))); }`);
  };
  const a = new T.InstancedMesh(g, m, n); a.castShadow = a.receiveShadow = sombra; const o = new T.Object3D(), c = new T.Color(), pa = [];
  for (const [x, z, w, d] of [[0, 0.485, 1.05, 0.05], [0, -0.485, 1.05, 0.05], [0.5, 0, 0.05, 1], [-0.5, 0, 0.05, 1]]) { const b = new T.BoxGeometry(w, 1, d).translate(x, 0.5, z).toNonIndexed(); pa.push(b); }
  const ju = new T.BufferGeometry(); for (const k of ["position", "normal"]) ju.setAttribute(k, new T.Float32BufferAttribute(pa.flatMap((b) => [...b.attributes[k].array]), 3)); const pr = new T.InstancedMesh(ju, detallar(new T.MeshStandardMaterial({ roughness: 0.95 }), "muro"), n); pr.castShadow = pr.receiveShadow = sombra;
  const ti = tinaco && new T.InstancedMesh(tinaquito(lados), detallar(new T.MeshStandardMaterial({ color: "#23282b", roughness: 0.45 }), "pintura"), n); if (ti) ti.castShadow = sombra;
  const poner = (i, h, k = 1) => { ce[i] = h.n; o.position.set(h.x, h.y, h.z); o.rotation.set(0, h.g ?? 0, 0); o.scale.set(h.w * k, h.h * k, h.d * k); o.updateMatrix(); a.setMatrixAt(i, o.matrix); a.setColorAt(i, c.set(TINTES[h.n])); o.position.y = h.y + h.h; o.scale.set(h.w * k, h.w * 0.1 * k, h.d * k); o.updateMatrix(); pr.setMatrixAt(i, o.matrix); pr.setColorAt(i, c); if (ti) { const u = h.w / 4.2, co = Math.cos(h.g ?? 0), se = Math.sin(h.g ?? 0), x = 0.95 * u, z = -0.6 * u; o.position.set(h.x + x * co + z * se, h.y + h.h + 0.1 * u, h.z - x * se + z * co); o.scale.setScalar(u * k); o.updateMatrix(); ti.setMatrixAt(i, o.matrix); } };
  lista.forEach((h, i) => poner(i, h)); const todas = [a, pr, ...(ti ? [ti] : [])]; for (const x of todas) { x.frustumCulled = false; s.add(x); }
  return { todas, poner, luz, listo() { for (const x of todas) x.instanceMatrix.needsUpdate = true; } };
}
function tinaquito(lados) { const p = [[0.5, 0]]; for (let i = 0; i < (lados > 10 ? 6 : 0); i++) p.push([0.54, 0.04 + i * 0.16], [0.5, 0.1 + i * 0.16]); p.push([0.5, 1], [0.3, 1.16], [0.24, 1.17], [0.24, 1.26], [0, 1.28]); return new T.LatheGeometry(p.map(([x, y]) => new T.Vector2(x, y + 0.55)), lados); }
// lista: [[x, y, z, alto]]. Tres hojas cruzadas con la foto de un árbol.
export function arboles(s, lista, { sombra = true, arriba = false } = {}) {
  const pos = [], uv = [], nor = [], idx = []; for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3, c = Math.cos(a) * 0.45, d = Math.sin(a) * 0.45, b = pos.length / 3; pos.push(-c, 0, -d, c, 0, d, c, 1, d, -c, 1, -d); uv.push(0, 0, 1, 0, 1, 1, 0, 1); nor.push(-0.3, 0.6, 0.6, 0.3, 0.6, 0.6, 0.2, 1, 0.2, -0.2, 1, 0.2); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  // Dos hojas acostadas para que la copa también se vea llena desde arriba.
  if (arriba) for (const [y, r, a] of [[0.62, 0.4, 0.3], [0.8, 0.3, 1.1]]) { const b = pos.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = (u - 0.5) * 2 * r, q = (v - 0.5) * 2 * r; pos.push(p * Math.cos(a) - q * Math.sin(a), y, p * Math.sin(a) + q * Math.cos(a)); uv.push(0.08 + u * 0.84, 0.42 + v * 0.56); nor.push(0, 1, 0); } idx.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.setAttribute("cual", new T.InstancedBufferAttribute(new Float32Array(lista.map((_, i) => i % 2)), 1));
  const m = new T.MeshStandardMaterial({ map: textura("arboles", { tono: [90, 140, 60, 0] }), alphaTest: 0.45, side: T.DoubleSide, roughness: 0.85, color: "#ffffff" }); m.map.wrapS = m.map.wrapT = T.ClampToEdgeWrapping; m.onBeforeCompile = (q) => { q.uniforms.viento = viento; q.fragmentShader = q.fragmentShader.replace("#include <alphatest_fragment>", "{ vec2 q = vMapUv * vec2(1440., 800.); float l = .5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q)))); diffuseColor.a *= 1. + max(l, 0.) * .32; }\n#include <alphatest_fragment>"); q.vertexShader = q.vertexShader.replace("#include <common>", "#include <common>\nuniform float viento; attribute float cual;").replace("#include <begin_vertex>", "#include <begin_vertex>\n{ vec2 w = instanceMatrix[3].xz; float k = position.y * position.y * .035; transformed.x += k * (sin(viento * 1.7 + w.x * .6) + .5 * sin(viento * 4.1 + position.y * 9. + w.y)); transformed.z += k * cos(viento * 1.3 + w.y * .7); }").replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x * .98 + .01 + cual) * .5, uv.y);"); };
  const a = new T.InstancedMesh(g, m, lista.length), o = new T.Object3D(); lista.forEach(([x, y, z, h], i) => { o.position.set(x, y, z); o.rotation.y = i * 1.7; o.scale.setScalar(h); o.updateMatrix(); a.setMatrixAt(i, o.matrix); }); a.castShadow = sombra; a.receiveShadow = true; a.frustumCulled = false; s.add(a); return a;
}
// Una calle de fondo: piso, banqueta con guarnición amarilla, casas pegadas y árboles. Se repite cada PASO metros, así puede avanzar.
export const PASO = 36.48;
export function cuadra(s, { z = -6, piso: tipo = "asfalto", rayas = true, frente = 40 } = {}) {
  const g = new T.Group(), k = PASO / 8, p = piso(tipo, PASO * 4, frente * 2, [32, (frente * 2) / k]); g.add(p); s.add(g);
  const con = (w, h, d, x, y, q, c, t) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), detallar(new T.MeshStandardMaterial({ color: c, roughness: 0.9 }), t)); m.position.set(x, y, q); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  con(PASO * 4, 0.2, 2.6, 0, 0.1, z + 1.3, "#e2dfd4", "concreto"); for (let i = -16; i < 16; i++) con(k - 0.04, 0.22, 0.2, (i + 0.5) * k, 0.11, z + 2.7, i % 2 ? "#FFC21A" : "#f7f7f0", "pintura");
  const l = []; for (let v = -2; v < 2; v++) for (let i = 0; i < 8; i++) { const n = [1, 2, 5, 3, 0, 7, 4, 6][i]; l.push({ x: v * PASO + i * 4.26 + (i > 3 ? 2.4 : 0) + 2.13, y: 0.2, z: z - 2.1, w: 4.2, d: 4.2, h: n % 2 ? 5.7 : 2.85, g: 0, n }); } casas(g, l, { lados: 8 });
  const a = []; for (let v = -2; v < 2; v++) a.push([v * PASO + 18.2, 0.2, z - 1.2, 5], [v * PASO + 4.4, 0.2, z + 0.9, 3.9], [v * PASO + 29.6, 0.2, z + 0.9, 4.3]); arboles(g, a);
  const pa = piso("pasto", PASO * 4, 30, [40, 8]); pa.position.set(0, 0.02, z - 19); g.add(pa);
  if (rayas) for (let i = -16; i < 16; i++) { const r = new T.Mesh(new T.PlaneGeometry(2.3, 0.14).rotateX(-Math.PI / 2), detallar(new T.MeshStandardMaterial({ color: "#FFC21A", roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), "pintura")); r.position.set((i + 0.5) * k, 0.012, 2.7); r.receiveShadow = true; g.add(r); }
  g.avanzar = (x) => (g.position.x = -(((x % PASO) + PASO) % PASO) + PASO / 2); return g;
}
export { T };
