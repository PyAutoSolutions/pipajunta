// Lo que en los juegos llaman «shaders»: sombras de contacto, resplandor, rayos de sol y ajuste de color sobre la imagen ya dibujada.
import * as T from "../vendor/three.js";

const V = "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }", m = (u, f) => new T.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(u).map(([k, x]) => [k, { value: x }])), vertexShader: V, fragmentShader: `varying vec2 v;\n${f}`, depthTest: false, depthWrite: false, blending: T.NoBlending });
export class Efectos {
  constructor(e) {
    this.e = e; const { r } = e; this.mide = new T.Vector2(); this.q = new T.Scene(); this.o = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.p = new T.Mesh(new T.PlaneGeometry(2, 2)); this.p.frustumCulled = false; this.q.add(this.p);
    // Sombra de contacto: mira qué tan tapado está cada punto por lo que tiene alrededor.
    this.ao = m({ z: null, px: this.px = new T.Vector2(), inv: new T.Matrix4(), pro: new T.Matrix4(), radio: 0.9, lejos: 60 }, `uniform sampler2D z; uniform vec2 px; uniform mat4 inv, pro; uniform float radio, lejos;
      vec3 pos(vec2 u) { vec4 p = inv * vec4(vec3(u, texture2D(z, u).r) * 2. - 1., 1.); return p.xyz / p.w; }
      void main() { float d = texture2D(z, v).r; if (d > .99999) { gl_FragColor = vec4(1.); return; } vec3 p = pos(v), a = pos(v + vec2(px.x, 0.)) - p, a2 = p - pos(v - vec2(px.x, 0.)), b = pos(v + vec2(0., px.y)) - p, b2 = p - pos(v - vec2(0., px.y)); vec3 n = normalize(cross(abs(a.z) < abs(a2.z) ? a : a2, abs(b.z) < abs(b2.z) ? b : b2));
        vec2 g = floor(gl_FragCoord.xy); float giro = mod(g.x + g.y * 2., 4.) * .25 + mod(g.x * 3. + g.y, 4.) * .0625, o = 0.; float r = radio * clamp(-p.z * .12, .35, 2.2), e = clamp(r * pro[1][1] * .5 / -p.z, .004, .16);
        for (int i = 0; i < 12; i++) { float k = (float(i) + giro) / 12., t = k * 18.85 + giro * 6.283; vec2 s = v + vec2(cos(t) * px.x / px.y, sin(t)) * e * (k * .92 + .08); vec3 q = pos(s) - p; float l = length(q); o += max(dot(n, q) / (l + 1e-4) - .1, 0.) * smoothstep(r * 1.6, r * .25, l); }
        gl_FragColor = vec4(vec3(mix(pow(clamp(1. - o * .27, 0., 1.), 1.35), 1., smoothstep(lejos * .5, lejos, -p.z))), 1.); }`);
    // Lo más claro se separa, se difumina en tres tamaños y se suma: el sol, los faros y el acero resplandecen.
    this.claro = m({ t: null, px: new T.Vector2(), u: 1.1 }, "uniform sampler2D t; uniform vec2 px; uniform float u; void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec3 a = min(texture2D(t, v + (vec2(i & 1, i >> 1) * 2. - 1.) * px).rgb, vec3(14.)); c += a * smoothstep(u, u * 2.4, max(a.r, max(a.g, a.b))); } gl_FragColor = vec4(c * .25, 1.); }");
    this.baja = m({ t: null, px: new T.Vector2() }, "uniform sampler2D t; uniform vec2 px; void main() { vec4 c = texture2D(t, v) * 4.; for (int i = 0; i < 4; i++) { vec2 s = vec2(i & 1, i >> 1) * 2. - 1.; c += texture2D(t, v + s * px * 1.5) * 2. + texture2D(t, v + vec2(s.x * (i < 2 ? 3. : 0.), s.x * (i < 2 ? 0. : 3.)) * px); } gl_FragColor = c / 16.; }");
    // Rayos de sol entre casas y árboles.
    this.rayo = m({ z: null, sol: new T.Vector3(), tinte: new T.Color() }, "uniform sampler2D z; uniform vec3 sol, tinte; void main() { vec2 d = (sol.xy - v) / 20.; float a = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5), s = 0.; for (int i = 0; i < 20; i++) { vec2 q = v + d * (float(i) + a); if (q.y < 1.02 && q.y > 0. && q.x > 0. && q.x < 1.) s += step(.99999, texture2D(z, q).r) * exp(-dot(q - sol.xy, q - sol.xy) * 7.); } gl_FragColor = vec4(tinte * s / 20. * sol.z, 1.); }");
    this.fin = m({ t: null, z: null, a: null, b1: null, b2: null, b3: null, ry: null, px: new T.Vector2(), fuerza: 0.5, vivo: 1.3 }, `uniform sampler2D t, z, a, b1, b2, b3, ry; uniform vec2 px; uniform float fuerza, vivo;
      void main() { vec3 c = texture2D(t, v).rgb; float ao = 0.; for (int i = 0; i < 9; i++) ao += texture2D(a, v + (vec2(i % 3, i / 3) - 1.) * 1.34 * px).r / 9.; bool ci = texture2D(z, v).r > .99999;
        vec3 br = texture2D(b1, v).rgb * .4 + texture2D(b2, v).rgb * .35 + texture2D(b3, v).rgb * .35, l = texture2D(ry, v).rgb; vec3 s = c; c = toneMapping((c * mix(vec3(ao), vec3(1.), dot(c, vec3(.15))) + br * fuerza + l) * 1.6); if (ci) c = 1. - (1. - clamp(s, 0., 1.)) * (1. - min(br * fuerza * .5 + l * .8, 1.));
        float y = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(y), c, vivo); c = clamp(c, 0., 1.); c = mix(c, c * c * (3. - 2. * c), .55); vec2 k = v - .5; c *= 1. - dot(k, k) * .34; gl_FragColor = linearToOutputTexel(vec4(c, 1.)); }`); this.fin.toneMapped = true;
    this.antes = r.toneMapping; r.toneMapping = 6; // AgX: el paso de luz a color que usan las cámaras de cine; no quema los blancos
   
    this.sol = new T.Vector3(); this.medir();
  }
  medir() {
    const s = this.e.r.getDrawingBufferSize(this.mide), w = Math.max(s.x, 2), a = Math.max(s.y, 2); if (w === this.w && a === this.a) return; this.w = w; this.a = a; this.soltar(); const l = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, type: T.HalfFloatType, depthBuffer: false }, d = (k) => new T.WebGLRenderTarget(Math.max(w >> k, 1), Math.max(a >> k, 1), l);
    this.r = { s: new T.WebGLRenderTarget(w, a, { ...l, depthBuffer: true, samples: 4, depthTexture: new T.DepthTexture(w, a, T.UnsignedIntType) }), a: d(1), b0: d(1), b1: d(2), b2: d(3), b3: d(4), ry: d(2) };
  }
  soltar() { for (const k in this.r ?? {}) { this.r[k].depthTexture?.dispose(); this.r[k].dispose(); } this.r = null; }
  quitar() { this.e.r.toneMapping = this.antes; this.soltar(); for (const k of ["ao", "claro", "baja", "rayo", "fin"]) this[k].dispose(); }
  paso(mat, a) { this.p.material = mat; this.e.r.setRenderTarget(a); this.e.r.render(this.q, this.o); }
  dibujar() {
    this.medir(); const { e, r: R } = this, { r, s, c, sol } = e, px = (t) => [1 / t.width, 1 / t.height]; r.setRenderTarget(R.s); r.clear(); r.render(s, c); const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    const a = this.ao.uniforms; a.z.value = R.s.depthTexture; a.px.value.set(...px(R.a)); a.inv.value.copy(c.projectionMatrixInverse); a.pro.value.copy(c.projectionMatrix); a.lejos.value = Math.min(c.far, s.fog?.far ?? 120) * 0.5; this.paso(this.ao, R.a);
    this.claro.uniforms.t.value = R.s.texture; this.claro.uniforms.px.value.set(...px(R.s)); this.claro.uniforms.u.value = e.noche2 ?? e.noche ? 0.7 : 1.5; this.paso(this.claro, R.b0); for (const [x, y] of [["b0", "b1"], ["b1", "b2"], ["b2", "b3"]]) { this.baja.uniforms.t.value = R[x].texture; this.baja.uniforms.px.value.set(...px(R[x])); this.paso(this.baja, R[y]); }
    const u = this.rayo.uniforms, q = this.sol.copy(sol.position).sub(sol.target.position).normalize().multiplyScalar(200).add(c.position).project(c), ve = q.z < 1 && !(e.noche2 ?? e.noche) && !e.gris ? Math.max(1 - Math.max(Math.abs(q.x), Math.abs(q.y)) * 0.42, 0) : 0; u.z.value = R.s.depthTexture; u.sol.value.set(q.x * 0.5 + 0.5, q.y * 0.5 + 0.5, ve * 0.6); u.tinte.value.copy(sol.color); this.paso(this.rayo, R.ry);
    const f = this.fin.uniforms; f.t.value = R.s.texture; f.z.value = R.s.depthTexture; f.a.value = R.a.texture; f.b1.value = R.b1.texture; f.b2.value = R.b2.texture; f.b3.value = R.b3.texture; f.ry.value = R.ry.texture; f.px.value.set(...px(R.a)); f.fuerza.value = e.noche2 ?? e.noche ? 0.5 : 0.3; this.paso(this.fin, null); r.shadowMap.autoUpdate = auto;
  }
}
// Con un procesador gráfico de verdad y en automático, los efectos van prendidos; si el aparato se atora, se apagan solos.
export function conEfectos(r, modo) {
  if (modo === "alta") return true; if (modo === "ligera") return false; const g = r.getContext(), x = g.getExtension("WEBGL_debug_renderer_info"); return !/swiftshader|llvmpipe|software|basic render/i.test(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : "") && !sessionStorage.getItem("sin-efectos");
}
