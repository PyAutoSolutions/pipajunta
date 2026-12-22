// El laboratorio de agua en 3D: una pecera con fondo, agua con volumen y cosas sólidas que se pueden rodear con la cámara.
// El agua se pinta en cuatro pasos: profundidad de las gotas, grosor, alisado y, al final, refracción, reflejo y espuma.
import { modeloDe } from "../aparato.js";
import { Escena, T } from "./base.js";
import { H, MAX, W } from "../fluido.js";
import { arboles, casas, cielo, detallar, piso, vestir } from "./materia.js";

const K = 20, D = 1.05, CAPAS = 10, RADIO = 0.2, NX = 64, NZ = 16, LADO = 64;
const VS = `uniform sampler2D dat, olas; uniform float alto, tiempo, radio; out vec3 vc; out float vr; out float ve;
vec3 lugar(vec3 p){ int n=int(p.x); vec4 a=texelFetch(dat,ivec2(n%${LADO},n/${LADO}),0); float ab=a.w; float z=(p.y+sin(p.z*9.+tiempo*1.3)*.05)*${(D - 0.12).toFixed(2)}*mix(.13,1.,ab);
  vec3 q=vec3(a.x/${K}.-4.,a.y/${K}.,z); q.x+=(p.z-.5)*.06*ab; float o=texture(olas,vec2(a.x/${W}.,z/${(2 * D).toFixed(2)}+.5)).r; q.y+=o*smoothstep(0.,.5,q.y)*ab; ve=a.z; return q; }
void main(){ vec3 q=lugar(position); vec4 m=viewMatrix*vec4(q,1.); gl_Position=projectionMatrix*m; vr=radio*mix(.62,1.,texelFetch(dat,ivec2(int(position.x)%${LADO},int(position.x)/${LADO}),0).w); gl_PointSize=1.12*vr*projectionMatrix[1][1]*alto/-m.z; vc=m.xyz; }`,
  // Cada gota es una esfera exacta, recortada por el vidrio: por eso el agua queda lisa contra la pecera.
  FS = `in vec3 vc; in float vr; in float ve; uniform vec2 res, f2; uniform mat4 inv; out vec4 o;
vec2 corte(){ vec3 d=normalize(vec3((gl_FragCoord.xy/res*2.-1.)*f2,-1.)); float b=dot(d,vc), q=dot(vc,vc)-b*b; if(q>vr*vr) discard; float h=sqrt(vr*vr-q); vec3 ro=inv[3].xyz, rd=mat3(inv)*d; vec3 a=(vec3(-3.99,.0,-${(D - 0.04).toFixed(2)})-ro)/rd, c=(vec3(3.99,9.,${(D - 0.04).toFixed(2)})-ro)/rd; vec3 mi=min(a,c), ma=max(a,c); float t0=max(b-h,max(mi.x,max(mi.y,mi.z))), t1=min(b+h,min(ma.x,min(ma.y,ma.z))); if(t1<=t0) discard; return vec2(t0*d.z,t1-t0); }
`;
const LLENA = `out vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const mat = (vs, fs, uniforms, mas = {}) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: vs, fragmentShader: `precision highp float; ${fs}`, uniforms, depthTest: false, depthWrite: false, ...mas });

export class Liquido {
  constructor(el, f, { alPaso, alCargar }) {
    this.f = f; const e = (this.e = new Escena(el, { etiqueta: "Laboratorio de agua en 3D", campo: 30 })), { s, c, noche, r } = e; r.autoClear = false;
    cielo(e, { gira: 2.5, baja: -8 }); e.alCielo = (w) => { if (this.frente) this.frente.environment = w; }; s.fog = new T.Fog(noche ? "#14243f" : "#c4dcef", 26, 110); e.sombra({ left: -7, right: 7, top: 7, bottom: -4 }); e.sol.position.set(-5, 11, 7);
    this.mesa(noche);
    this.cosas = new T.Group(); this.paredes = new T.Group(); s.add(this.cosas, this.paredes); this.frente = new T.Scene(); this.cristal();
    // La cámara gira alrededor de la pecera.
    this.o = new T.OrbitControls(c, e.lienzo); Object.assign(this.o, { enableDamping: true, enablePan: false, enableZoom: false, minPolarAngle: 0.35, maxPolarAngle: 1.56, enabled: false }); this.o.target.set(0, 2.2, 0); e.lienzo.style.touchAction = "none";
    e.alMedir = () => this.medir(); this.vista(0.5, 1.2, true);
    // Datos de las gotas y de las olas a lo hondo.
    const fl = T.FloatType; this.d = new Float32Array(LADO * LADO * 4); this.td = new T.DataTexture(this.d, LADO, LADO, T.RGBAFormat, fl); this.ol = new Float32Array(NX * NZ * 4); this.to = new T.DataTexture(this.ol, NX, NZ, T.RGBAFormat, T.HalfFloatType === undefined ? fl : fl); this.oh = new Float32Array(NX * NZ); this.ov = new Float32Array(NX * NZ);
    const pos = new Float32Array(MAX * CAPAS * 3); for (let i = 0, k = 0; i < MAX; i++) for (let j = 0; j < CAPAS; j++) { const z = ((i * 0.618) % 1) / CAPAS; pos[k++] = i; pos[k++] = ((j / CAPAS + z) * 2 - 1); pos[k++] = (i * 0.377 + j * 0.719) % 1; }
    const g = (this.g = new T.BufferGeometry()); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); const u = (this.u = { dat: { value: this.td }, olas: { value: this.to }, alto: { value: 1 }, tiempo: { value: 0 }, radio: { value: RADIO }, res: { value: new T.Vector2() }, f2: { value: new T.Vector2() }, inv: { value: new T.Matrix4() } });
    this.mHondo = mat(VS, FS + "void main(){ float z=corte().x; o=vec4(z,0.,0.,1.); gl_FragDepth=clamp(-z/60.,0.,1.); }", u, { depthTest: true, depthWrite: true });
    this.mGrueso = mat(VS, FS + "void main(){ float g=corte().y*.5; o=vec4(g,g*ve,0.,1.); }", u, { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true });
    this.puntos = new T.Points(g, this.mHondo); this.puntos.frustumCulled = false; this.sp = new T.Scene(); this.sp.add(this.puntos);
    this.plano = new T.Mesh(new T.PlaneGeometry(2, 2)); this.plano.frustumCulled = false; this.sq = new T.Scene(); this.sq.add(this.plano); this.cq = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mAlisa = mat(LLENA, `in vec2 u; uniform sampler2D t; uniform vec2 paso; out vec4 o; void main(){ float c=texture(t,u).r; if(c<-900.){ o=vec4(c); return; } float s=0.,w=0.; float esc=clamp(11./-c,.6,1.6); for(int i=-7;i<=7;i++){ float f=float(i); float v=texture(t,u+paso*f*esc).r; if(v<-900.) continue; float e=(v-c)*5.; float k=exp(-f*f*.045-e*e); s+=v*k; w+=k; } o=vec4(s/w); }`, { t: { value: null }, paso: { value: new T.Vector2() } });
    this.mFin = mat(LLENA, `in vec2 u; uniform sampler2D fondo, hondo, grueso, prof; uniform vec2 px; uniform vec2 f2; uniform mat4 inv; uniform float cerca, lejos, tiempo, noche; out highp vec4 pc_fragColor;
      #include <common>
      vec3 ojo(vec2 v){ float z=texture(hondo,v).r; return vec3((v*2.-1.)*f2*-z,z); }
      vec3 cielo(vec3 d){ float y=d.y; vec3 a=mix(vec3(.95,.92,.86),vec3(.42,.66,.82),smoothstep(0.,.7,y)); a=mix(a,vec3(.22,.27,.3),smoothstep(0.,-.35,y)); float p=smoothstep(.04,.0,abs(d.x*.5+d.z*.25-.12)-.2)*smoothstep(.35,.6,y); a+=p*2.2; return mix(a,a*vec3(.16,.24,.32),noche); }
      void main(){ vec4 base=texture(fondo,u); float z=texture(hondo,u).r; vec3 col=base.rgb; float zb=texture(prof,u).r; float zs=-(2.*cerca*lejos)/(lejos+cerca-(zb*2.-1.)*(lejos-cerca));
        if(z>-900. && z>zs-.02){ vec3 p=ojo(u); vec3 dx=ojo(u+vec2(px.x,0.))-p, dx2=p-ojo(u-vec2(px.x,0.)); if(abs(dx.z)>abs(dx2.z)) dx=dx2; vec3 dy=ojo(u+vec2(0.,px.y))-p, dy2=p-ojo(u-vec2(0.,px.y)); if(abs(dy.z)>abs(dy2.z)) dy=dy2;
          vec3 n=normalize(cross(dx,dy)); if(!(n.z>0.)) n=vec3(0.,0.,1.); vec4 g=texture(grueso,u); float gr=g.r*.6+.42*smoothstep(0.,.2,g.r), rap=g.g/max(g.r,.001); vec3 v=normalize(-p); float fr=.03+.97*pow(1.-max(dot(n,v),0.),5.);
          vec2 uv=clamp(u+n.xy*.055*min(gr,1.4),.002,.998); vec3 at=texture(fondo,uv).rgb; vec3 ab=exp(-gr*vec3(1.25,.34,.2)); vec3 nw=(inv*vec4(n,0.)).xyz, pw=(inv*vec4(p,1.)).xyz;
          float luz=pow(.5+.5*sin(pw.x*5.+sin(pw.y*4.+tiempo)*1.4+tiempo*1.1)*sin(pw.y*6.-tiempo*.8+pw.z*5.),3.); vec3 prop=mix(vec3(.05,.5,.7),vec3(.0,.22,.36),smoothstep(0.,2.4,gr))*(.62+.5*max(nw.y,0.)+.25*luz)*mix(1.,.45,noche);
          col=at*ab+prop*(1.-ab.r*ab.r)*.9; vec3 rf=(inv*vec4(reflect(-v,n),0.)).xyz; col=mix(col,cielo(rf),clamp(fr,0.,.85)); vec3 l=normalize(vec3(-.45,.8,.55)), hm=normalize(l+(inv*vec4(v,0.)).xyz); col+=pow(max(dot(nw,hm),0.),160.)*2.2;
          float esp=smoothstep(.6,1.05,rap); col=mix(col,vec3(.9,.97,1.)*mix(1.,.5,noche),esp*.4); }
        pc_fragColor=vec4(col,1.);
        #ifdef TONE_MAPPING
        pc_fragColor.rgb=toneMapping(pc_fragColor.rgb);
        #endif
        pc_fragColor=linearToOutputTexel(pc_fragColor);
      }`, { fondo: { value: null }, hondo: { value: null }, grueso: { value: null }, prof: { value: null }, px: { value: new T.Vector2() }, f2: { value: new T.Vector2() }, inv: { value: new T.Matrix4() }, cerca: { value: 0.1 }, lejos: { value: 400 }, tiempo: u.tiempo, noche: { value: noche ? 1 : 0 } });
    this.ancho = f.an; this.mallas = new Map(); e.dibujar = () => this.dibujar(); let a = 0;
    e.alPaso.push((d) => { a = Math.min(a + d, 0.05); while (a >= 1 / 60) { a -= 1 / 60; alPaso(); this.olear(); } if (this.giro) { this.giro = Math.max(this.giro - d, 0); this.mirar(d); } this.o.update(); });
    modeloDe(new URL("../fotos/barrio.glb", import.meta.url).href).then((u) => new T.GLTFLoader().loadAsync(u)).then((m) => { if (e.fin) return; this.modelos = {}; vestir(m.scene); for (const n of ["garrafon", "tambo"]) { const q = m.scene.getObjectByName(n); if (q) { q.position.set(0, 0, 0); this.modelos[n] = q; } } this.limpiar(); this.dibujar(); }).catch(() => {}).finally(() => alCargar?.());
    e.tamano();
  }
  // ---------- escenario ----------
  mesa(noche) {
    const s = this.e.s, q = (w, h, d, x, y, z, co, ti, mas = {}) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), detallar(new T.MeshStandardMaterial({ color: co, roughness: 0.7, ...mas }), ti)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; s.add(m); return m; };
    // Una mesa de madera en un patio: piso de piedra, barda con azulejo, macetas y casas detrás.
    q(13, 0.3, 5.6, 0, -0.65, 0.2, "#ffffff", "madera"); for (const x of [-5.9, 5.9]) for (const z of [-2.1, 2.5]) q(0.4, 3, 0.4, x, -2.3, z, "#e2c4a0", "madera"); const p = piso("piedra", 60, 34, [15, 8]); p.position.set(0, -3.8, 0); s.add(p);
    q(40, 2.6, 0.4, 0, -2.5, -8, "#ffffff", "azulejo"); q(40, 2.2, 0.36, 0, -0.1, -8.02, "#F0A13A", "muro"); q(40.2, 0.18, 0.6, 0, 1.08, -8, "#e8e4d8", "concreto"); casas(s, [2, 1, 6, 5, 3, 0, 7, 4].map((n, i) => ({ x: (i - 3.5) * 5.6, y: -3.8, z: -15 - (i % 2), w: 5.4, d: 5, h: n % 2 ? 8 : 5.6, g: 0, n }))); arboles(s, [[-9.5, -3.8, -10.5, 8.5], [8.6, -3.8, -10.8, 9], [-16, -3.8, -10, 8], [17, -3.8, -10, 8]]);
    for (const [x, k] of [[-8.6, "#E5007E"], [-6.9, "#FFC20E"], [7, "#F26A21"], [8.8, "#E5007E"]]) { const m = new T.Mesh(new T.CylinderGeometry(0.62, 0.42, 1, 28), detallar(new T.MeshStandardMaterial({ color: "#d8683c", roughness: 0.8 }), "roca")); m.position.set(x, -3.3, -6.6); m.castShadow = true; s.add(m); const f = new T.InstancedMesh(new T.IcosahedronGeometry(0.16, 1), new T.MeshStandardMaterial({ roughness: 0.6 }), 46), o = new T.Object3D(), co = new T.Color(); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = Math.sqrt(i / 46) * 0.75; o.position.set(x + Math.cos(a) * r, -2.55 + (0.75 - r) * 0.8 + (i % 5) * 0.05, -6.6 + Math.sin(a) * r); o.rotation.set(i, a, 0); o.scale.set(1, 0.55, 1.2); o.updateMatrix(); f.setMatrixAt(i, o.matrix); f.setColorAt(i, co.set(i % 3 ? "#4f9a3a" : k)); } f.castShadow = true; s.add(f); }
    const b = new T.Mesh(new T.BoxGeometry(8.7, 0.42, 2 * D + 0.7), new T.MeshStandardMaterial({ color: "#7c8c94", roughness: 0.35, metalness: 0.85 })); b.position.y = -0.27; b.castShadow = b.receiveShadow = true; const a = new T.Mesh(new T.BoxGeometry(8.3, 0.06, 2 * D + 0.3), detallar(new T.MeshStandardMaterial({ color: "#ffffff", roughness: 0.4 }), "azulejo", { escala: 0.62 })); a.position.y = -0.03; a.receiveShadow = true; this.e.s.add(b, a);
  }
  cristal() {
    const v = new T.MeshPhysicalMaterial({ color: "#d9f1f8", roughness: 0.03, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.1, side: T.DoubleSide, depthWrite: false, depthTest: false, envMapIntensity: 2.2 }), ac = new T.MeshStandardMaterial({ color: "#b9c6cb", metalness: 0.95, roughness: 0.2 }), alto = 5.1;
    const pared = (w, x, z, y) => { const m = new T.Mesh(new T.PlaneGeometry(w, alto), v); m.position.set(x, alto / 2, z); m.rotation.y = y; return m; }; this.lados = [pared(8.1, 0, D, 0), pared(8.1, 0, -D, 0), pared(2 * D, 4.05, 0, Math.PI / 2), pared(2 * D, -4.05, 0, Math.PI / 2)];
    for (const m of this.lados) (m === this.lados[1] ? this.e.s : this.frente).add(m); const varilla = (a, b, r = 0.03) => { const l = a.distanceTo(b), m = new T.Mesh(new T.CylinderGeometry(r, r, l, 10), ac); m.position.lerpVectors(a, b, 0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()); return m; };
    this.varilla = varilla; const V = (x, y, z) => new T.Vector3(x, y, z); for (const z of [D, -D]) { for (const y of [0, alto]) this.e.s.add(varilla(V(-4.05, y, z), V(4.05, y, z))); for (const x of [-4.05, 4.05]) this.e.s.add(varilla(V(x, 0, z), V(x, alto, z))); } for (const x of [-4.05, 4.05]) for (const y of [0, alto]) this.e.s.add(varilla(V(x, y, -D), V(x, y, D)));
    this.frente.environment = this.e.s.environment; this.frente.add(this.e.sol.clone());
    this.mPared = new T.MeshPhysicalMaterial({ color: "#a9d3e2", roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.34, side: T.DoubleSide, depthWrite: false, envMapIntensity: 1.6 }); this.mBorde = new T.MeshStandardMaterial({ color: "#c3cfd4", metalness: 0.95, roughness: 0.22 }); this.mRoja = new T.MeshStandardMaterial({ color: "#d8402f", roughness: 0.35, metalness: 0.2, transparent: true, opacity: 0.82 });
  }
  placa(p, roja) {
    const ax = p[0] / K - 4, ay = p[1] / K, bx = p[2] / K - 4, by = p[3] / K, l = Math.hypot(bx - ax, by - ay) || 0.01, g = new T.Group(), m = new T.Mesh(new T.BoxGeometry(l, roja ? 0.13 : 0.07, 2 * D - 0.06), roja ? this.mRoja : this.mPared); m.castShadow = Boolean(roja); m.receiveShadow = true; g.add(m);
    for (const z of [-D + 0.03, D - 0.03]) { const b = new T.Mesh(new T.CapsuleGeometry(0.05, l, 4, 10).rotateZ(Math.PI / 2), roja ? this.mRoja : this.mBorde); b.position.z = z; b.castShadow = true; g.add(b); } g.position.set((ax + bx) / 2, (ay + by) / 2, 0); g.rotation.z = Math.atan2(by - ay, bx - ax); return g;
  }
  llave(q) {
    const g = new T.Group(), ac = this.mBorde, am = (this.mAma ??= new T.MeshStandardMaterial({ color: "#FFC21A", roughness: 0.3, metalness: 0.3 })), t = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.42, 24), ac), b = new T.Mesh(new T.CylinderGeometry(0.15, 0.13, 0.14, 24), am), h = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, D + 0.1, 20).rotateX(Math.PI / 2), ac), v = new T.Mesh(new T.TorusGeometry(0.15, 0.03, 10, 28).rotateX(Math.PI / 2), am); t.position.y = 0.36; b.position.y = 0.12; h.position.set(0, 0.5, -D / 2); v.position.y = 0.66; g.add(t, b, h, v); for (const m of g.children) m.castShadow = true; g.position.set(q.x / K - 4, q.y / K, 0); return g;
  }
  // ---------- cosas ----------
  cosa(q) {
    const g = new T.Group(), pon = (geo, m) => { const x = new T.Mesh(geo, m); x.castShadow = x.receiveShadow = true; g.add(x); return x; }, M = (color, roughness = 0.6, metalness = 0, mas = {}) => new T.MeshPhysicalMaterial({ color, roughness, metalness, ...mas }), w = (q.w ?? q.r * 2) / K, h = (q.h ?? q.r * 2) / K;
    if (q.foto === "pelota") { const c = document.createElement("canvas"); c.width = 256; c.height = 128; const x = c.getContext("2d"); ["#E8432E", "#ffffff", "#FFC21A", "#ffffff", "#0077A8", "#ffffff"].forEach((k, i) => { x.fillStyle = k; x.fillRect(i * 42.7, 0, 43, 128); }); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; pon(new T.SphereGeometry(q.r / K, 40, 28), M("#ffffff", 0.22, 0, { map: t, clearcoat: 0.8 })).rotation.x = 0.7; }
    else if (q.foto === "piedra") { const r = q.r / K, geo = new T.IcosahedronGeometry(r, 4), p = geo.attributes.position, v = new T.Vector3(), z = (q.x * 7.3 + q.y * 3.1) % 6; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const k = 1 + 0.1 * Math.sin(v.x * 3.1 + z) * Math.cos(v.y * 2.7 - z) + 0.05 * Math.sin(v.z * 8 + v.x * 6 + z) + 0.018 * Math.sin(v.y * 23 + v.z * 19); p.setXYZ(i, v.x * r * k, v.y * r * k, v.z * r * k * 1.1); } geo.computeVertexNormals(); pon(geo, detallar(M(["#a9aca6", "#bba98c", "#94a0a8"][Math.floor(q.x) % 3], 0.85), "roca")); }
    else if (q.foto === "madera") { const c = document.createElement("canvas"); c.width = 256; c.height = 128; const x = c.getContext("2d"); x.fillStyle = "#b9854c"; x.fillRect(0, 0, 256, 128); for (let i = 0; i < 46; i++) { x.strokeStyle = `rgb(${110 + (i % 5) * 14} ${70 + (i % 4) * 9} 34 / .4)`; x.lineWidth = 1 + (i % 3); x.beginPath(); for (let a = 0; a <= 256; a += 16) x.lineTo(a, i * 2.9 + Math.sin(a * 0.025 + i * 0.3) * 4); x.stroke(); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; pon(new T.BoxGeometry(w, h, 0.85), detallar(M("#ffffff", 0.7), "madera", { escala: 0.9 })); for (const s of [-0.34, 0.34]) { const a = pon(new T.BoxGeometry(0.06, h + 0.02, 0.87), M("#8c98a0", 0.3, 0.9)); a.position.x = w * s; } }
    else if (q.foto === "barco") { const s = new T.Shape(); s.moveTo(-w / 2, h * 0.32); s.lineTo(w * 0.56, h * 0.42); s.quadraticCurveTo(w * 0.46, -h * 0.4, w * 0.28, -h / 2); s.lineTo(-w * 0.4, -h / 2); s.quadraticCurveTo(-w * 0.5, -h * 0.2, -w / 2, h * 0.32); const geo = new T.ExtrudeGeometry(s, { depth: 0.62, bevelSize: 0.06, bevelThickness: 0.1, bevelSegments: 5, curveSegments: 16 }); geo.translate(0, 0, -0.31); pon(geo, detallar(M("#D9362B", 0.3, 0.1, { clearcoat: 0.8 }), "pintura")); const r = pon(new T.BoxGeometry(w * 0.96, 0.05, 0.8), M("#f3f7f8", 0.5)); r.position.set(0.01, h * 0.36, 0); const c = pon(new T.BoxGeometry(w * 0.34, h * 0.5, 0.48), M("#f3f7f8", 0.4)); c.position.set(-w * 0.14, h * 0.62, 0); const v = pon(new T.BoxGeometry(w * 0.345, h * 0.18, 0.4), M("#123", 0.08, 0.4)); v.position.set(-w * 0.12, h * 0.68, 0); const ch = pon(new T.CylinderGeometry(0.07, 0.08, 0.3, 20), M("#FFC21A", 0.4)); ch.position.set(-w * 0.2, h * 0.87 + 0.13, 0); }
    else if (q.foto === "rueda") { const ma = detallar(M("#ffffff", 0.75), "madera", { escala: 1.1 }), fi = detallar(M("#8c99a0", 0.35, 0.9), "metal"); for (const z of [-0.5, 0.5]) { const a = pon(new T.TorusGeometry(0.72, 0.05, 12, 60), fi); a.position.z = z; } const e = pon(new T.CylinderGeometry(0.13, 0.13, 1.7, 24).rotateX(Math.PI / 2), fi); e.position.z = 0; for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, b = pon(new T.BoxGeometry(1.1, 0.07, 0.1), ma), p = pon(new T.BoxGeometry(0.07, 0.36, 1.06), ma); b.position.set(Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0); b.rotation.z = a; p.position.set(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0); p.rotation.z = a; } }
    else if (q.foto === null) { if (this.f.e.i === 18) { const m = pon(new T.BoxGeometry(w, h, 1.2), M("#FFC21A", 0.3, 0.3)); m.position.y = 0; const e = pon(new T.CylinderGeometry(0.12, 0.12, 2 * D, 20).rotateX(Math.PI / 2), this.mBorde); e.position.y = 0; } }
    else { const m = this.modelos?.[q.foto]; if (m) { const c = m.clone(), b = new T.Box3().setFromObject(c), t = b.getSize(new T.Vector3()), k = (h * 1.04) / t.y, z = b.getCenter(new T.Vector3()); c.position.sub(z); const n = new T.Group(); n.add(c); n.scale.set(w / t.x * 1.04, k, w / t.x * 1.04); n.traverse((o) => { if (o.isMesh) o.castShadow = true; }); g.add(n); } else pon(new T.CylinderGeometry(w / 2, w / 2, h, 28), M(q.foto === "tambo" ? "#0077A8" : "#7cc4e4", 0.3, 0.1)); }
    return g;
  }
  limpiar() { for (const [, m] of this.mallas) this.cosas.remove(m); this.mallas.clear(); this.huella = ""; }
  acomodar() {
    const { f } = this; for (const q of f.cuerpos) { let m = this.mallas.get(q); if (!m) { m = this.cosa(q); this.mallas.set(q, m); this.cosas.add(m); } m.position.set(q.x / K - 4, q.y / K, 0); m.rotation.z = q.a; } for (const [q, m] of this.mallas) if (!f.cuerpos.includes(q)) { this.cosas.remove(m); this.mallas.delete(q); }
    const hu = `${f.e.i}|${f.trazos.length}|${f.trazos.at(-1) ?? ""}|${f.valvulas.map((v) => v.abierta)}|${f.muros.length}`; if (hu === this.huella) return; this.huella = hu; for (const o of [...this.paredes.children]) { o.traverse((x) => x.geometry?.dispose()); this.paredes.remove(o); } for (const p of [...f.muros, ...f.trazos]) this.paredes.add(this.placa(p)); for (const v of f.valvulas) if (!v.abierta) this.paredes.add(this.placa(v.m, true)); for (const q of f.chorros) this.paredes.add(this.llave(q));
  }
  // ---------- olas a lo hondo ----------
  empujar(x, z, k) { const i = Math.round((x / W) * (NX - 1)), j = Math.round((z / (2 * D) + 0.5) * (NZ - 1)); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const p = i + a, q = j + b; if (p >= 0 && p < NX && q >= 0 && q < NZ) this.ov[q * NX + p] += k * Math.exp(-(a * a + b * b) * 0.5); } }
  olear() {
    const { f, oh, ov } = this; for (let k = 0; k < 24 && f.n; k++) { const i = (Math.random() * f.n) | 0, v = f.vy[i]; if (Math.abs(v) > 0.3) this.empujar(f.x[i], (Math.random() - 0.5) * 2 * D * this.ancho[i], v * 0.006); } for (const q of f.cuerpos) if (!q.fijo && Math.abs(q.vy) > 0.05) this.empujar(q.x, 0, q.vy * 0.02);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const p = j * NX + i, a = oh[p]; ov[p] = (ov[p] + (oh[j * NX + Math.max(i - 1, 0)] + oh[j * NX + Math.min(i + 1, NX - 1)] + oh[Math.max(j - 1, 0) * NX + i] + oh[Math.min(j + 1, NZ - 1) * NX + i] - 4 * a) * 0.2 - a * 0.004) * 0.984; } for (let p = 0; p < oh.length; p++) { oh[p] = Math.max(Math.min(oh[p] + ov[p], 0.16), -0.16); this.ol[p * 4] = oh[p]; } this.to.needsUpdate = true;
    for (let i = 0; i < f.n; i++) { const r = f.ro[i], v = Math.hypot(f.vx[i], f.vy[i]), m = Math.min(Math.max((r - 0.25) / 0.6, 0), 1) * (1 - 0.8 * Math.min(Math.max((v - 0.4) / 0.5, 0), 1)); this.ancho[i] += (m - this.ancho[i]) * 0.16; }
  }
  // ---------- cámara ----------
  vista(giro, caida, ya) { this.g1 = giro; this.c1 = caida; if (ya) { this.gi = giro; this.ca = caida; this.mirar(1); } else { const p = this.e.c.position.clone().sub(this.o.target); this.gi = Math.atan2(p.x, p.z); this.ca = Math.acos(T.MathUtils.clamp(p.y / p.length(), -1, 1)); this.giro = 1.4; this.e.andar(); } }
  mirar(d) { const k = d >= 1 ? 1 : Math.min(d * 5, 1); this.gi += (this.g1 - this.gi) * k; this.ca += (this.c1 - this.ca) * k; this.lejos(); }
  lejos() { const a = this.e.c.aspect || 1.6, r = Math.max(13.4, 19.5 / a); this.e.c.position.set(Math.sin(this.gi) * Math.sin(this.ca) * r, this.o.target.y + Math.cos(this.ca) * r, Math.cos(this.gi) * Math.sin(this.ca) * r); this.e.c.lookAt(this.o.target); }
  // Dónde toca el dedo, en las medidas del experimento.
  toque(ev) { const b = this.e.lienzo.getBoundingClientRect(), r = (this.ray ??= new T.Raycaster()), q = new T.Vector3(); r.setFromCamera(new T.Vector2(((ev.clientX - b.left) / b.width) * 2 - 1, 1 - ((ev.clientY - b.top) / b.height) * 2), this.e.c); if (!r.ray.intersectPlane((this.pl ??= new T.Plane(new T.Vector3(0, 0, 1), 0)), q)) return null; return [(q.x + 4) * K, q.y * K]; }
  // ---------- dibujo ----------
  medir() {
    const v = this.e.r.getDrawingBufferSize(new T.Vector2()), w = Math.max(v.x, 2), a = Math.max(v.y, 2), k = Math.min(1, 900 / w); this.lejos(); if (w === this.w && a === this.a) return; this.w = w; this.a = a; for (const t of [this.rs, this.rh, this.r2, this.rg]) { t?.depthTexture?.dispose(); t?.dispose(); }
    const n = { minFilter: T.NearestFilter, magFilter: T.NearestFilter, type: T.FloatType, depthBuffer: true }, l = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, type: T.HalfFloatType }; this.wh = Math.round(w * k); this.ah = Math.round(a * k);
    this.rs = new T.WebGLRenderTarget(w, a, { ...l, samples: 4, depthTexture: new T.DepthTexture(w, a, T.UnsignedIntType) }); this.rh = new T.WebGLRenderTarget(this.wh, this.ah, n); this.r2 = new T.WebGLRenderTarget(this.wh, this.ah, { ...n, depthBuffer: false }); this.rg = new T.WebGLRenderTarget(this.wh >> 1, this.ah >> 1, { ...l, depthBuffer: false });
  }
  paso(m, a) { this.plano.material = m; this.e.r.setRenderTarget(a); this.e.r.render(this.sq, this.cq); }
  dibujar() {
    const { e, f, d, u } = this, { r, c, s } = e; if (e.fin || !this.rs || !this.mFin) return; this.acomodar(); for (let i = 0; i < f.n; i++) { d[i * 4] = f.x[i]; d[i * 4 + 1] = f.y[i]; d[i * 4 + 2] = Math.min(Math.hypot(f.vx[i], f.vy[i]) * 0.75, 1); d[i * 4 + 3] = this.ancho[i]; } this.td.needsUpdate = true; this.g.setDrawRange(0, f.n * CAPAS); u.tiempo.value = f.t;
    const cl = this.cl ??= new T.Color(), tono = r.toneMapping; c.updateMatrixWorld(); r.setRenderTarget(this.rs); r.setClearColor(0, 1); r.clear(); r.render(s, c);
    const tg = Math.tan((c.fov * Math.PI) / 360); u.f2.value.set(tg * c.aspect, tg); u.inv.value.copy(c.matrixWorld); u.res.value.set(this.wh, this.ah); u.alto.value = this.ah; this.puntos.material = this.mHondo; r.setRenderTarget(this.rh); r.setClearColor(cl.setRGB(-1000, 0, 0), 1); r.clear(); const fl = r.getContext(); fl.clearBufferfv?.(fl.COLOR, 0, [-1000, 0, 0, 1]); r.render(this.sp, c);
    u.alto.value = this.ah >> 1; u.res.value.set(this.wh >> 1, this.ah >> 1); this.puntos.material = this.mGrueso; r.setRenderTarget(this.rg); r.setClearColor(0, 0); r.clear(); r.render(this.sp, c);
    const b = this.mAlisa.uniforms; for (let i = 0; i < 2; i++) { const k = i ? 0.8 : 1.7; b.t.value = this.rh.texture; b.paso.value.set(k / this.wh, 0); this.paso(this.mAlisa, this.r2); b.t.value = this.r2.texture; b.paso.value.set(0, k / this.ah); this.paso(this.mAlisa, this.rh); }
    const z = this.mFin.uniforms; z.fondo.value = this.rs.texture; z.prof.value = this.rs.depthTexture; z.hondo.value = this.rh.texture; z.grueso.value = this.rg.texture; z.px.value.set(1 / this.wh, 1 / this.ah); const t = Math.tan((c.fov * Math.PI) / 360); z.f2.value.set(t * c.aspect, t); z.inv.value.copy(c.matrixWorld); z.cerca.value = c.near; z.lejos.value = c.far; r.setRenderTarget(null); r.toneMapping = tono; r.clear(); this.paso(this.mFin, null); r.render(this.frente, c);
  }
  quitar() { for (const t of [this.rs, this.rh, this.r2, this.rg]) { t?.depthTexture?.dispose(); t?.dispose(); } this.td.dispose(); this.to.dispose(); this.g.dispose(); for (const m of [this.mHondo, this.mGrueso, this.mAlisa, this.mFin]) m.dispose(); this.o.dispose(); this.e.quitar(); }
}
