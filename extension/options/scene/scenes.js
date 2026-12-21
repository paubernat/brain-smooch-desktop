/* Escenas 3D de la web local (valle, cerebro, estatuas). Sacadas tal cual del
   prototipo del rediseño (brain-smooch-rediseno/setup.html y panel.html) y
   envueltas en una clase con una interfaz mínima para la app:
     const s = new BSScenes.setup(canvas, root, { onReady, onError });
     s.setStep(0|1|2); s.strike(); s.wave(nx, ny); s.move(nx, ny); s.leave(); s.destroy();
   Necesita window.THREE (three-bundle.js) y window.BRAIN_DATA (brain_data.js). */
(function () {
  'use strict';
  function makeHost(proto) {
    function Host(cv, root, opts) {
      this.cv = cv; this.root = root; this.opts = opts || {};
      this.m = { tx: 0, ty: 0, x: 0, y: 0, has: false };
      this.state = { q: 'media', step: 0, ready: false, err: '' };
      this.dead = false;
      try { this.initScene(); } catch (e) { this.setState({ err: String(e && e.message ? e.message : e) }); }
    }
    Host.prototype = Object.assign(Object.create(null), proto, {
      constructor: Host,
      setState: function (u, cb) {
        Object.assign(this.state, typeof u === 'function' ? u(this.state) : u);
        if (this.state.err && this.opts.onError) this.opts.onError(this.state.err);
        if ('ready' in u && this.opts.onReady) this.opts.onReady(this.state.ready);
        if (cb) cb();
      },
      setStep: function (n) { this.state.step = n; },
      strike: function () { if (this.g && this.g.strike) this.g.strike(); },
      resetTour: function () { if (this.g && this.g.resetTour) this.g.resetTour(); },
      wave: function (nx, ny) { return this.g ? this.g.wave(nx, ny) : false; },
      move: function (nx, ny) { this.m.tx = nx; this.m.ty = ny; this.m.has = true; },
      leave: function () { this.m.tx = 0; this.m.ty = 0; this.m.has = false; },
      destroy: function () {
        this.dead = true;
        var g = this.g;
        if (!g) return;
        cancelAnimationFrame(g.raf);
        if (g.ro) g.ro.disconnect();
        document.removeEventListener('visibilitychange', g.onVis);
        g.scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        if (g.composer) g.composer.dispose();
        g.renderer.dispose();
      }
    });
    return Host;
  }
  var setupProto = {
initScene: function () {
const T = window.THREE;
const cv = this.cv, host = this.root;
const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new T.Scene();
const C = (h) => new T.Color(h);
const fogCol = C('#c79bf0');
scene.fog = new T.Fog(fogCol, 20, 120);
const camera = new T.PerspectiveCamera(40, 1, 0.1, 300);
camera.position.set(0, 1.55, 9);

const sky = new T.Mesh(new T.SphereGeometry(150, 32, 16), new T.ShaderMaterial({
side: T.BackSide, depthWrite: false, fog: false,
uniforms: { top: { value: C('#3a148f') }, mid: { value: C('#8257dc') }, hor: { value: C('#f0bdf6') }, gDir: { value: new T.Vector3(0, 0, -1) }, gCol: { value: C('#ffd9fb') }, flash: { value: 0 } },
vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 gDir; uniform vec3 gCol; uniform float flash; varying vec3 vD; void main(){ float gd = max(dot(normalize(vD), gDir), 0.0); float y = vD.y; vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, y)); c = mix(c, top, smoothstep(0.22, 0.75, y)); c = mix(c, hor * 0.7, smoothstep(0.0, -0.15, y)); c += gCol * (pow(gd, 40.0) * 0.45 + pow(gd, 10.0) * 0.3 + pow(gd, 3.0) * 0.14); c += vec3(0.85, 0.8, 1.0) * flash; gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
}));
scene.add(sky);
const NS = 280, sPos = new Float32Array(NS * 3), sSeed = new Float32Array(NS * 2);
for (let i = 0; i < NS; i++) { const az = Math.random() * Math.PI * 2, el = 0.06 + Math.pow(Math.random(), 0.8) * 1.35, r = 140; sPos[i * 3] = Math.cos(az) * Math.cos(el) * r; sPos[i * 3 + 1] = Math.sin(el) * r; sPos[i * 3 + 2] = Math.sin(az) * Math.cos(el) * r; sSeed[i * 2] = Math.random(); sSeed[i * 2 + 1] = Math.random(); }
const sGeo = new T.BufferGeometry(); sGeo.setAttribute('position', new T.BufferAttribute(sPos, 3)); sGeo.setAttribute('aS', new T.BufferAttribute(sSeed, 2));
const stars = new T.Points(sGeo, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, uniforms: { time: { value: 0 }, vis: { value: 1 }, pr: { value: 1 } },
vertexShader: 'attribute vec2 aS; uniform float time; uniform float vis; uniform float pr; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float tw = 0.55 + 0.45 * sin(time * (0.6 + aS.y * 1.8) + aS.x * 40.0); vA = (0.18 + 0.42 * aS.x) * tw * vis; gl_PointSize = (0.9 + 1.3 * aS.y * aS.y) * pr; gl_Position = projectionMatrix * mv; }',
fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.1, d); gl_FragColor = vec4(vec3(0.92, 0.9, 1.0) * a * vA, 1.0); }' }));
stars.frustumCulled = false; stars.renderOrder = -1; scene.add(stars);

const hemi = new T.HemisphereLight(C('#e9cbff'), C('#2a0b63'), 1.5); scene.add(hemi);
const moon = new T.DirectionalLight(C('#8f7bd6'), 0.35); moon.position.set(6, 9, -18); scene.add(moon);
const dl = new T.DirectionalLight(C('#ffd0f6'), 1.6); dl.position.set(-8, 10, -25); scene.add(dl);
const orbPos = new T.Vector3(-14, 13, -70); sky.material.uniforms.gDir.value.copy(orbPos).normalize();
const pl = new T.PointLight(C('#ff9cf2'), 90, 180, 1.4); pl.position.copy(orbPos); scene.add(pl);

let s = 11; const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
const hsh = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
const vn = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy; const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy); const a = hsh(ix, iy), b = hsh(ix + 1, iy), c2 = hsh(ix, iy + 1), d = hsh(ix + 1, iy + 1); return a + (b - a) * ux + (c2 - a) * uy + (a - b - c2 + d) * ux * uy; };
const ridged = (x, y) => { let f = 0, amp = 0.55, fr = 1, w = 1; for (let o = 0; o < 6; o++) { let n = 1 - Math.abs(vn(x * fr, y * fr) * 2 - 1); n = n * n * w; w = Math.min(1, n * 1.6); f += n * amp; fr *= 2.03; amp *= 0.5; } return f; };
const cLow = C('#2a0b63'), cMid = C('#6a34c8'), cTop = C('#f3d4ff'), tmpC = new T.Color();
const rangeMats = [];
const makeRange = (zc, width, depth, hMax, freq, seed, segX, segZ) => {
const geo = new T.PlaneGeometry(width, depth, segX, segZ);
geo.rotateX(-Math.PI / 2);
const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
for (let i = 0; i < pos.count; i++) {
const x = pos.getX(i), z = pos.getZ(i);
const fz = (z + depth / 2) / depth;
const env = Math.sin(Math.min(1, Math.max(0, 1 - fz)) * Math.PI) * (0.55 + 0.45 * vn(x * 0.03 + seed, seed));
const h = Math.pow(ridged(x * freq + seed, z * freq + seed * 1.7), 1.6) * hMax * env;
pos.setY(i, h - 0.3);
const k = Math.min(1, h / hMax);
tmpC.copy(cLow).lerp(cMid, Math.min(1, k * 2.2));
if (k > 0.55) tmpC.lerp(cTop, Math.min(1, (k - 0.55) * 2.4));
cols[i * 3] = tmpC.r; cols[i * 3 + 1] = tmpC.g; cols[i * 3 + 2] = tmpC.b;
}
geo.setAttribute('color', new T.BufferAttribute(cols, 3));
geo.computeVertexNormals();
const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.0 })); rangeMats.push(mesh.material);
mesh.position.z = zc;
scene.add(mesh);
};
makeRange(-40, 150, 16, 7.5, 0.085, 3.1, 260, 40);
makeRange(-56, 190, 22, 15, 0.05, 8.7, 240, 40);
makeRange(-82, 260, 30, 26, 0.03, 15.3, 220, 36);

const waterShader = {
name: 'LakeShader',
uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, fogC: { value: fogCol }, cursor: { value: new T.Vector3(0, -99, 0) }, cAmt: { value: 0 }, glowC: { value: C('#ffb3f4') } },
vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix * vec4(position,1.0); vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
fragmentShader: 'uniform vec3 color; uniform sampler2D tDiffuse; uniform float time; uniform vec3 fogC; uniform vec3 cursor; uniform float cAmt; uniform vec3 glowC; varying vec4 vUv; varying vec3 vW;\nfloat h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat n2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y); }\nfloat fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * n2(p); p *= 2.03; a *= 0.5; } return v; }\nvoid main(){ float d = length(cameraPosition - vW); vec2 q = vW.xz * vec2(0.45, 1.1); vec2 fl = time * vec2(0.04, 0.10); float e = 0.08; float n0 = fbm(q + fl); vec2 g = vec2(fbm(q + vec2(e, 0.0) + fl) - n0, fbm(q + vec2(0.0, e) + fl) - n0) / e; float near = smoothstep(55.0, 4.0, d); vec4 uv = vUv; uv.xy += g * 0.010 * near * uv.w; vec3 refl = texture2DProj(tDiffuse, uv).rgb; vec3 V = normalize(cameraPosition - vW); float fr = pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0); vec3 c = mix(color * 0.6, refl, 0.6 + 0.35 * fr); float gl = pow(n2(vW.xz * vec2(0.9, 2.4) + time * vec2(0.06, 0.18)), 14.0) * near; c += vec3(1.0, 0.9, 1.0) * gl * 0.18; c = mix(c, color * 0.45, smoothstep(-3.0, -0.6, vW.z) * 0.18); float cg = smoothstep(15.0, 0.0, length(vW.xz - cursor.xz)) * cAmt; cg *= cg; c += glowC * cg * 0.12 + glowC * gl * cg * 1.5; c = mix(c, fogC, smoothstep(20.0, 120.0, d)); gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
};
const lake = new T.Reflector(new T.PlaneGeometry(160, 34), { textureWidth: 1024, textureHeight: 576, clipBias: 0.003, color: C('#a77cf0'), shader: waterShader, multisample: 2 });
lake.rotation.x = -Math.PI / 2; lake.position.set(0, 0.0, -17.6);
scene.add(lake);

const shore = new T.Mesh(new T.PlaneGeometry(160, 14), new T.MeshBasicMaterial({ color: C('#2e0d6e') }));
shore.rotation.x = -Math.PI / 2; shore.position.set(0, -0.04, 6.3); scene.add(shore);

const segs = 5, bp = [], bi = [], by = [];
for (let i = 0; i <= segs; i++) { const y = i / segs; const hw = 0.5 * Math.pow(1 - y, 0.85); bp.push(-hw, y, 0, hw, y, 0); by.push(y, y); }
for (let i = 0; i < segs; i++) { const a = i * 2; bi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
const MAXG = 110000;
const gg = new T.InstancedBufferGeometry();
gg.setAttribute('position', new T.Float32BufferAttribute(bp, 3));
gg.setIndex(bi);
const off = new Float32Array(MAXG * 3), prm = new Float32Array(MAXG * 4);
for (let i = 0; i < MAXG; i++) {
const z = -0.4 + Math.pow(rnd(), 0.8) * 9.5;
off[i * 3] = (rnd() - 0.5) * (40 + z * 4); off[i * 3 + 1] = 0; off[i * 3 + 2] = z;
prm[i * 4] = 0.35 + rnd() * 0.55 + (z < 0.6 ? -0.15 : 0); prm[i * 4 + 1] = rnd() * Math.PI; prm[i * 4 + 2] = rnd() * 6.28; prm[i * 4 + 3] = rnd();
}
gg.setAttribute('offset', new T.InstancedBufferAttribute(off, 3));
gg.setAttribute('params', new T.InstancedBufferAttribute(prm, 4));
gg.instanceCount = MAXG;
const grassU = { time: { value: 0 }, mouse: { value: new T.Vector2(99, 99) }, wavePos: { value: new T.Vector3(0, -99, 0) }, waveT: { value: -10 }, cursor: { value: new T.Vector3(0, -99, 0) }, cAmt: { value: 0 }, glowC: { value: C('#ffb3f4') }, base: { value: C('#3a137e') }, tipA: { value: C('#b48bff') }, tipB: { value: C('#f5a8ee') }, fogC: { value: fogCol } };
const grass = new T.Mesh(gg, new T.ShaderMaterial({
side: T.DoubleSide, uniforms: grassU,
vertexShader: 'attribute vec3 offset; attribute vec4 params; uniform float time; uniform vec2 mouse; uniform vec3 wavePos; uniform float waveT; uniform vec3 cursor; uniform float cAmt; varying float vY; varying float vH; varying float vF; varying float vS; varying float vG;\nvoid main(){ float h = params.x; float c = cos(params.y), s = sin(params.y); vec3 p = position; p.x *= 0.07; p.y *= h; p = vec3(p.x * c, p.y, p.x * s); vec3 wp = p + offset; float bend = position.y * position.y; float wind = sin(time*1.5 + offset.x*0.33 + offset.z*0.21 + params.z) * 0.55 + sin(time*0.6 + offset.x*0.11) * 0.45; wp.x += wind * 0.24 * bend * h; wp.z += wind * 0.07 * bend * h; vec2 d = offset.xz - mouse; float md = length(d); float push = smoothstep(2.4, 0.0, md); wp.xz += normalize(d + 0.0001) * push * 0.7 * bend * h; wp.y -= push * 0.3 * bend * h; float wt = time - waveT; float rd = length(offset.xz - wavePos.xz); float ring = smoothstep(1.2, 0.0, abs(rd - wt * 7.0)) * clamp(1.0 - wt / 1.6, 0.0, 1.0); wp.xz += normalize(offset.xz - wavePos.xz + 0.0001) * ring * 0.5 * bend * h; vG = smoothstep(11.0, 0.0, length(wp.xz - cursor.xz)) * cAmt; vY = position.y; vH = params.w; vS = 0.95 + 0.05 * wind + ring * 0.4; vec4 mv = modelViewMatrix * vec4(wp, 1.0); vF = smoothstep(20.0, 120.0, -mv.z); gl_Position = projectionMatrix * mv; }',
fragmentShader: 'uniform vec3 base; uniform vec3 tipA; uniform vec3 tipB; uniform vec3 fogC; uniform vec3 glowC; varying float vY; varying float vH; varying float vF; varying float vS; varying float vG;\nvoid main(){ vec3 tip = mix(tipA, tipB, vH * vH); vec3 c = mix(base, tip, pow(vY, 1.0)) * vS; c += glowC * vG * vG * (0.03 + 0.16 * vY); c = mix(c, fogC, vF); gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
}));
grass.frustumCulled = false; scene.add(grass);

const brainMat = new T.ShaderMaterial({
uniforms: { light: { value: C('#fbe6ff') }, deep: { value: C('#7f4ce0') }, rim: { value: C('#d68cff') }, uDim: { value: 0.1 } },
vertexShader: 'attribute float aCav; varying vec3 vN; varying vec3 vV; varying float vC; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vC = aCav; gl_Position = projectionMatrix * mv; }',
fragmentShader: 'uniform vec3 light; uniform vec3 deep; uniform vec3 rim; uniform float uDim; varying vec3 vN; varying vec3 vV; varying float vC; void main(){ vec3 L = normalize(vec3(-0.35, 0.75, 0.6)); float dif = max(dot(vN, L), 0.0) * 0.65 + 0.35; float f = pow(1.0 - max(dot(vN, vV), 0.0), 2.2); vec3 base = mix(light, deep, smoothstep(0.35, 0.85, vC)); float ao = 1.0 - 0.35 * smoothstep(0.5, 1.0, vC); vec3 R = reflect(-L, vN); float sp = pow(max(dot(R, vV), 0.0), 28.0) * 0.12 * (1.0 - vC); vec3 c = (base * dif * ao * 0.92 + rim * f * 1.3 + vec3(1.0, 0.95, 1.0) * f * 1.1 + sp); c = mix(c, vec3(0.92, 0.8, 1.0), 0.12); gl_FragColor = vec4(c * uDim, 1.0); }'
});
const orb = new T.Group();
const b64 = (s2) => { const bin = atob(s2); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
Promise.resolve(window.BRAIN_DATA).then((data) => {
if (this.dead) return;
data.hemis.forEach((hm) => {
const q = new Int16Array(b64(hm.pos)), idx = new Uint16Array(b64(hm.idx)), sl = new Uint8Array(b64(hm.sulc));
const n = q.length / 3, pos = new Float32Array(n * 3), cv = new Float32Array(n);
const S = 1.1 / 32767;
for (let i = 0; i < n; i++) { pos[i * 3] = -q[i * 3] * S; pos[i * 3 + 1] = q[i * 3 + 2] * S; pos[i * 3 + 2] = q[i * 3 + 1] * S; cv[i] = sl[i] / 255; }
const geo = new T.BufferGeometry();
geo.setAttribute('position', new T.BufferAttribute(pos, 3));
geo.setAttribute('aCav', new T.BufferAttribute(cv, 1));
geo.setIndex(new T.BufferAttribute(idx, 1));
geo.computeVertexNormals();
orb.add(new T.Mesh(geo, brainMat));
});
}).catch((err) => console.warn('No se pudo cargar el cerebro', err));
orb.scale.setScalar(10);
orb.position.copy(orbPos); scene.add(orb);
const spinAxis = new T.Vector3((Math.random() - 0.5) * 0.5, 1, (Math.random() - 0.5) * 0.5).normalize();
if (Math.random() < 0.5) spinAxis.negate();
orb.rotation.set(0, -1.15, 0); orb.rotateOnWorldAxis(new T.Vector3(1, 0, 0), 0.32);
let lastSpin = 0;
const halo = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { col: { value: C('#e79bff') }, amt: { value: 1 }, pw: { value: 2.2 } },
vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
fragmentShader: 'uniform vec3 col; uniform float amt; uniform float pw; varying vec2 vU; void main(){ float d = length(vU - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), pw) * amt; gl_FragColor = vec4(col * a, 1.0); }'
}));
halo.position.copy(orbPos); halo.scale.setScalar(30); halo.material.uniforms.pw.value = 2.6; halo.renderOrder = 10; scene.add(halo);
const haloWide = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone());
halo.material.uniforms.col.value = C('#ffffff');
const camBase = new T.Vector3(0, 1.55, 9), dirB = orbPos.clone().sub(camBase).normalize(), auraPos = camBase.clone().addScaledVector(dirB, 118);
const auraBig = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone()); auraBig.material.depthTest = true;
auraBig.material.uniforms.col.value = C('#fbe8ff'); auraBig.material.uniforms.pw.value = 1.05; auraBig.position.copy(auraPos); auraBig.scale.setScalar(300); auraBig.renderOrder = 1; scene.add(auraBig);
const auraMid = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone()); auraMid.material.depthTest = true;
auraMid.material.uniforms.col.value = C('#ffffff'); auraMid.material.uniforms.pw.value = 1.7; auraMid.position.copy(auraPos); auraMid.scale.setScalar(120); auraMid.renderOrder = 2; scene.add(auraMid);
haloWide.material.uniforms.col.value = C('#f0c4ff');
const fakeBloom = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone());
fakeBloom.material.uniforms.col.value = C('#ffffff'); fakeBloom.material.uniforms.pw.value = 1.7; fakeBloom.position.copy(orbPos); fakeBloom.scale.setScalar(62); fakeBloom.renderOrder = 11; scene.add(fakeBloom); haloWide.material.uniforms.pw.value = 1.15; haloWide.position.copy(orbPos); haloWide.scale.setScalar(95); haloWide.renderOrder = 9; scene.add(haloWide);

const NP = 3200, pPos = new Float32Array(NP * 3), pSeed = new Float32Array(NP * 4), pCol = new Float32Array(NP * 3), pKind = new Float32Array(NP);
const pal = ['#ffffff', '#f7dcff', '#e3b2ff', '#c88dff', '#a46bff', '#ff9fe6', '#d8c6ff'].map(C);
for (let i = 0; i < NP; i++) {
const orbit = i < NP * 0.6;
pKind[i] = orbit ? 0 : 1;
pPos[i * 3] = (rnd() - 0.5) * 46; pPos[i * 3 + 1] = rnd() * 7; pPos[i * 3 + 2] = -28 + rnd() * 34;
pSeed[i * 4] = orbit ? 2.3 + Math.pow(rnd(), 1.6) * 3.6 : 0.3 + rnd() * 0.7;
pSeed[i * 4 + 1] = (orbit ? 0.15 + rnd() * 0.45 : 0.2 + rnd() * 0.6) * (rnd() < 0.5 ? -1 : 1);
pSeed[i * 4 + 2] = rnd() * 6.283; pSeed[i * 4 + 3] = rnd();
const c = pal[Math.floor(rnd() * pal.length)]; pCol[i * 3] = c.r; pCol[i * 3 + 1] = c.g; pCol[i * 3 + 2] = c.b;
}
const pg = new T.BufferGeometry();
pg.setAttribute('position', new T.BufferAttribute(pPos, 3));
pg.setAttribute('aSeed', new T.BufferAttribute(pSeed, 4));
pg.setAttribute('aColor', new T.BufferAttribute(pCol, 3));
pg.setAttribute('aKind', new T.BufferAttribute(pKind, 1));
const partU = { time: { value: 0 }, orb: { value: orbPos }, m3: { value: new T.Vector3(0, -99, 0) }, wavePos: { value: new T.Vector3(0, -99, 0) }, waveT: { value: -10 }, pr: { value: 1 }, uL: { value: 0.1 } };
const parts = new T.Points(pg, new T.ShaderMaterial({
transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: partU,
vertexShader: 'attribute vec4 aSeed; attribute vec3 aColor; attribute float aKind; uniform float time; uniform vec3 orb; uniform vec3 m3; uniform vec3 wavePos; uniform float waveT; uniform float pr; uniform float uL; varying vec3 vC; varying float vA;\nvoid main(){ vec3 p; float a = aSeed.z + time * aSeed.y; float fade = 1.0; if (aKind < 0.5) { float r = (aSeed.x + sin(time * 0.8 + aSeed.z * 3.0) * 0.15) * 4.6; float tilt = (aSeed.w - 0.5) * 1.6; p = orb + vec3(cos(a) * r, sin(a + tilt) * r * 0.45 + tilt * 2.2, sin(a) * r); } else { float rise = mod(time * aSeed.x * 0.35 + aSeed.z * 2.0, 7.0); p = position; p.y = 0.2 + rise; p.x += sin(time * 0.4 + aSeed.z) * 0.6; p.z += cos(time * 0.3 + aSeed.z) * 0.4; fade = smoothstep(0.0, 1.0, rise) * smoothstep(7.0, 5.0, rise); } vec3 d = p - m3; float l = length(d); p += normalize(d + 0.0001) * smoothstep(2.6, 0.0, l) * 1.3; float wt = time - waveT; vec3 dw = p - wavePos; float ring = smoothstep(1.4, 0.0, abs(length(dw) - wt * 6.0)) * clamp(1.0 - wt / 1.8, 0.0, 1.0); p += normalize(dw + 0.0001) * ring * 1.2; vec4 mv = modelViewMatrix * vec4(p, 1.0); float tw = 0.55 + 0.45 * sin(time * (1.5 + abs(aSeed.y) * 4.0) + aSeed.z * 17.0); vA = tw * fade * (1.0 + ring * 1.5 + smoothstep(2.6, 0.0, l) * 0.6) * (aKind < 0.5 ? 1.15 * uL : 1.0); vC = aKind < 0.5 ? mix(aColor, vec3(1.0), 0.45) : aColor; gl_PointSize = min(64.0, (aKind < 0.5 ? (2.0 + aSeed.w * 5.0) * 6.0 : 1.5 + aSeed.w * 3.5) * pr * (14.0 / max(0.5, -mv.z)) * (1.0 + ring)); gl_Position = projectionMatrix * mv; }',
fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a = a * a; gl_FragColor = vec4(vC * a * vA * 1.8, a * vA); }'
}));
parts.frustumCulled = false; scene.add(parts);

const curL = new T.PointLight(C('#e6b0ff'), 0, 45, 1.0); scene.add(curL);
const curHalo = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone());
curHalo.material.uniforms.col.value = C('#f0b8ff'); curHalo.material.uniforms.pw.value = 1.7; curHalo.renderOrder = 11;
const curInner = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone());
curInner.material.uniforms.col.value = C('#ffe2ff'); curInner.material.uniforms.pw.value = 2.4; curInner.renderOrder = 12; scene.add(curInner); scene.add(curHalo);
const curCore = new T.Mesh(new T.SphereGeometry(0.045, 16, 8), new T.MeshBasicMaterial({ color: C('#ffffff') }));
curCore.material.color.multiplyScalar(2); scene.add(curCore);
const curPos = new T.Vector3(0, 1, 0), curTgt = new T.Vector3(0, 1, 0);
let curAmt = 0;
const NT = 520, NORB = 30;
const tPos = new Float32Array(NT * 3), tVel = new Float32Array(NT * 3), tLife = new Float32Array(NT), tMax = new Float32Array(NT), tL = new Float32Array(NT), tCol = new Float32Array(NT * 3), tSz = new Float32Array(NT);
for (let i = 0; i < NT; i++) { tPos[i * 3 + 1] = -99; const c = pal[Math.floor(Math.random() * pal.length)]; tCol[i * 3] = c.r; tCol[i * 3 + 1] = c.g; tCol[i * 3 + 2] = c.b; tSz[i] = 0.6 + Math.random() * 1.6; }
const tGeo = new T.BufferGeometry();
tGeo.setAttribute('position', new T.BufferAttribute(tPos, 3));
tGeo.setAttribute('aL', new T.BufferAttribute(tL, 1));
tGeo.setAttribute('aColor', new T.BufferAttribute(tCol, 3));
tGeo.setAttribute('aSize', new T.BufferAttribute(tSz, 1));
const trail = new T.Points(tGeo, new T.ShaderMaterial({
transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { pr: partU.pr },
vertexShader: 'attribute float aL; attribute vec3 aColor; attribute float aSize; uniform float pr; varying vec3 vC; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aL; vC = aColor; gl_PointSize = min(64.0, aSize * (0.5 + aL) * pr * (24.0 / max(0.5, -mv.z))); gl_Position = projectionMatrix * mv; }',
fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a *= a; gl_FragColor = vec4(vC * a * vA * 1.3, a * vA * 0.8); }'
}));
trail.frustumCulled = false; scene.add(trail);
let tHead = 0, lastT = 0; const lastCur = new T.Vector3();
const noRefl = [grass, trail, curHalo, curInner, curCore, shore, halo, haloWide, auraBig, auraMid, fakeBloom];
const lakeBR = lake.onBeforeRender;
lake.onBeforeRender = function (r, s2, cam) { const v = noRefl.map((o) => o.visible); noRefl.forEach((o) => { o.visible = false; }); lakeBR.call(this, r, s2, cam); noRefl.forEach((o, i) => { o.visible = v[i]; }); };

const posS = new T.Vector3(-7.5, 0, -2.5), posM = new T.Vector3(1.3, 0, -7.2);
const nh = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
const nz3 = (x, y, z) => { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let fx = x - ix, fy = y - iy, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz); const l = (a, b, k) => a + (b - a) * k; return l(l(l(nh(ix, iy, iz), nh(ix + 1, iy, iz), fx), l(nh(ix, iy + 1, iz), nh(ix + 1, iy + 1, iz), fx), fy), l(l(nh(ix, iy, iz + 1), nh(ix + 1, iy, iz + 1), fx), l(nh(ix, iy + 1, iz + 1), nh(ix + 1, iy + 1, iz + 1), fx), fy), fz); };
const cStone = C('#8f879c'), cCrev = C('#3a3346'), cMoss = C('#4b4466'), tc = new T.Color();
const carve = (geo, amp, fq, ox, oy, oz) => {
const g2 = geo.index ? geo.toNonIndexed() : geo; const ps = g2.attributes.position, cs = new Float32Array(ps.count * 3);
for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i); const wx = x + ox, wy = y + oy, wz = z + oz; const n = nz3(wx * fq, wy * fq, wz * fq) * 0.6 + nz3(wx * fq * 3.1, wy * fq * 3.1, wz * fq * 3.1) * 0.4; const len = Math.hypot(x, y, z) || 1; const d = (n - 0.5) * amp; ps.setXYZ(i, x + x / len * d, y + y / len * d, z + z / len * d); const k = Math.min(1, Math.max(0, (n - 0.28) * 2.2)); tc.copy(cCrev).lerp(cStone, k); if (nz3(wx * 0.9 + 7, wy * 0.9, wz * 0.9) > 0.68 && y < 1.2) tc.lerp(cMoss, 0.5); cs[i * 3] = tc.r; cs[i * 3 + 1] = tc.g; cs[i * 3 + 2] = tc.b; }
g2.setAttribute('color', new T.BufferAttribute(cs, 3)); g2.computeVertexNormals(); return g2; };
const stone = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, flatShading: true });
const darkStone = new T.MeshStandardMaterial({ color: C('#3b3448'), roughness: 0.9, flatShading: true });
const iron = new T.MeshStandardMaterial({ color: C('#2a2533'), roughness: 0.5, metalness: 0.6, flatShading: true });
const voidMat = new T.MeshBasicMaterial({ color: C('#050308') });
const glowMats = [], statueLights = [], statueHalos = [];
const mkGlow = (hex) => { const mt = new T.MeshBasicMaterial({ color: C(hex) }); mt.userData.base = C(hex); return mt; };
const part = (grp, geo, mat, x, y, z, rx, ry, rz) => { const ms = new T.Mesh(geo, mat); ms.position.set(x, y, z); ms.rotation.set(rx || 0, ry || 0, rz || 0); grp.add(ms); return ms; };
const sPart = (grp, geo, x, y, z, rx, ry, rz, amp) => part(grp, carve(geo, amp === undefined ? 0.05 : amp, 2.2, x, y, z), stone, x, y, z, rx, ry, rz);
const limb = (grp, a, b, r1, r2, mat) => { const d = b.clone().sub(a), L = d.length(); const geo = new T.CylinderGeometry(r2, r1, L, 9, 3); const useStone = !mat; const ms = new T.Mesh(useStone ? carve(geo, 0.03, 3, a.x, a.y, a.z) : geo, useStone ? stone : mat); ms.position.copy(a).addScaledVector(d, 0.5); ms.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()); grp.add(ms); return ms; };
const statueHalo = (grp, x, y, z, hex, sc) => { const hm = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone()); hm.material.depthTest = true; hm.material.uniforms.col.value = C(hex); hm.material.uniforms.pw.value = 1.8; hm.position.set(x, y, z); hm.scale.setScalar(sc); grp.add(hm); return hm; };
const V = (x, y, z) => new T.Vector3(x, y, z);

const smith = new T.Group(); smith.position.copy(posS); smith.rotation.y = 0.21;
const gS = mkGlow('#ff8f4a'), gS2 = mkGlow('#ffd08a'); glowMats[0] = [gS, gS2];
sPart(smith, new T.CylinderGeometry(2.0, 2.25, 0.42, 9), 0, 0.21, 0.4, 0, 0, 0, 0.08);
sPart(smith, new T.CylinderGeometry(1.7, 1.85, 0.36, 9), 0, 0.6, 0.4, 0, 0.2, 0, 0.06);
const prof = [[1.08, 0.78], [1.04, 1.1], [0.9, 1.8], [0.76, 2.55], [0.72, 3.0], [0.8, 3.45], [0.74, 3.85], [0.5, 4.12], [0.3, 4.2]].map((q) => new T.Vector2(q[0], q[1]));
const robe = new T.LatheGeometry(prof, 30);
{ const ps = robe.attributes.position; for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i); const an = Math.atan2(z, x); const k = Math.max(0, 1 - (y - 0.78) / 3.2); const f = 1 + 0.07 * Math.sin(an * 9 + y * 0.8) * k; let ny = y; if (y < 0.8) ny = y - 0.14 * Math.abs(Math.sin(an * 6.5)) - 0.05 * nz3(an * 3, 1, 1); ps.setXYZ(i, x * f, ny, z * f); } }
part(smith, carve(robe, 0.04, 2.5, 0, 0, 0), stone, 0, 0, 0);
part(smith, new T.TorusGeometry(0.76, 0.07, 6, 28), darkStone, 0, 3.02, 0, Math.PI / 2, 0, 0);
part(smith, new T.BoxGeometry(0.2, 0.16, 0.08), iron, 0, 3.02, 0.8);
part(smith, new T.BoxGeometry(0.26, 0.3, 0.16), darkStone, 0.62, 2.86, 0.42, 0, 0.6, 0); part(smith, new T.BoxGeometry(0.22, 0.26, 0.14), darkStone, -0.66, 2.88, 0.36, 0, -0.7, 0);
const apron = new T.PlaneGeometry(0.95, 1.9, 4, 8); { const ps = apron.attributes.position; for (let i = 0; i < ps.count; i++) ps.setZ(i, -0.12 * Math.pow(ps.getX(i) / 0.48, 2) + 0.03 * Math.sin(ps.getY(i) * 5)); apron.computeVertexNormals(); }
part(smith, apron, new T.MeshStandardMaterial({ color: C('#2e2838'), roughness: 0.85, side: T.DoubleSide, flatShading: true }), 0, 2.0, 0.86, -0.12, 0, 0);
[-1, 1].forEach((sd) => { const pa = sPart(smith, new T.SphereGeometry(0.38, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), sd * 0.8, 3.86, 0, 0, 0, sd * -0.35); pa.scale.set(1.25, 0.9, 1.15); });
const hood = sPart(smith, new T.SphereGeometry(0.52, 16, 12), 0, 4.55, -0.04); hood.scale.set(1, 1.16, 1.12);
sPart(smith, new T.ConeGeometry(0.3, 0.7, 10), 0, 4.72, -0.52, -1.15, 0, 0);
part(smith, new T.TorusGeometry(0.36, 0.08, 6, 18), darkStone, 0, 4.5, 0.34, -0.15, 0, 0);
const face = part(smith, new T.SphereGeometry(0.33, 12, 10), voidMat, 0, 4.48, 0.27); face.scale.set(1, 1.08, 0.55);
part(smith, new T.SphereGeometry(0.045, 8, 6), gS, -0.11, 4.52, 0.45); part(smith, new T.SphereGeometry(0.045, 8, 6), gS, 0.11, 4.52, 0.45);
limb(smith, V(0.86, 3.92, 0.05), V(1.08, 4.75, 0.12), 0.19, 0.16); sPart(smith, new T.SphereGeometry(0.17, 10, 8), 1.08, 4.78, 0.12);
limb(smith, V(1.08, 4.78, 0.12), V(1.12, 5.55, 0.12), 0.16, 0.13); sPart(smith, new T.BoxGeometry(0.26, 0.24, 0.26), 1.12, 5.64, 0.12, 0, 0, 0, 0.03);
part(smith, new T.CylinderGeometry(0.05, 0.055, 1.45, 8), iron, 1.12, 5.9, 0.12);
part(smith, new T.BoxGeometry(0.72, 0.36, 0.38), iron, 1.12, 6.62, 0.12); part(smith, new T.BoxGeometry(0.14, 0.44, 0.44), darkStone, 0.74, 6.62, 0.12); part(smith, new T.BoxGeometry(0.14, 0.44, 0.44), darkStone, 1.5, 6.62, 0.12); part(smith, new T.BoxGeometry(0.2, 0.4, 0.42), darkStone, 1.12, 6.62, 0.12);
limb(smith, V(-0.86, 3.9, 0.05), V(-0.98, 3.15, 0.42), 0.19, 0.16); sPart(smith, new T.SphereGeometry(0.17, 10, 8), -0.98, 3.12, 0.44);
limb(smith, V(-0.98, 3.12, 0.44), V(-0.66, 2.5, 1.02), 0.16, 0.13); sPart(smith, new T.BoxGeometry(0.24, 0.22, 0.26), -0.62, 2.42, 1.08, 0.4, 0, 0, 0.03);
limb(smith, V(-0.6, 2.36, 1.12), V(-0.18, 2.06, 1.72), 0.025, 0.025, iron); limb(smith, V(-0.64, 2.32, 1.14), V(-0.22, 2.0, 1.76), 0.025, 0.025, iron);
sPart(smith, new T.CylinderGeometry(0.36, 0.52, 0.8, 7), 0, 1.15, 1.9, 0, 0.3, 0, 0.06);
part(smith, new T.BoxGeometry(1.45, 0.34, 0.56), iron, 0, 1.72, 1.9); part(smith, new T.BoxGeometry(1.1, 0.12, 0.5), iron, 0, 1.5, 1.9);
part(smith, new T.ConeGeometry(0.22, 0.65, 10), iron, 1.03, 1.74, 1.9, 0, 0, -Math.PI / 2); part(smith, new T.BoxGeometry(0.3, 0.26, 0.44), iron, -0.85, 1.74, 1.9);
part(smith, new T.BoxGeometry(0.68, 0.07, 0.12), gS2, -0.1, 1.93, 1.88);
const braz = new T.Group(); braz.position.set(-1.55, 0.78, 1.3); smith.add(braz);
for (let i = 0; i < 3; i++) { const an = i * 2.094; limb(braz, V(Math.cos(an) * 0.42, 0, Math.sin(an) * 0.42), V(Math.cos(an) * 0.3, 0.55, Math.sin(an) * 0.3), 0.04, 0.04, iron); }
part(braz, new T.CylinderGeometry(0.5, 0.32, 0.38, 10, 1, true), iron, 0, 0.7, 0);
for (let i = 0; i < 9; i++) part(braz, new T.IcosahedronGeometry(0.08 + Math.random() * 0.06, 0), i % 3 ? gS : gS2, (Math.random() - 0.5) * 0.6, 0.82 + Math.random() * 0.06, (Math.random() - 0.5) * 0.6);
statueHalos[0] = statueHalo(smith, -0.6, 2.2, 1.9, '#ff9a5c', 4.2);
const lS = new T.PointLight(C('#ff7a3a'), 0, 11, 1.4); lS.position.set(-0.6, 2.4, 2.4); smith.add(lS);
const lS2 = new T.PointLight(C('#ffb070'), 0, 6, 1.6); lS2.position.set(0, 4.5, 1.2); smith.add(lS2);
statueLights[0] = [[lS, 12], [lS2, 3]];
scene.add(smith); smith.updateMatrixWorld(true);
const emberSrc = [smith.localToWorld(V(-0.1, 1.98, 1.88)), smith.localToWorld(V(-1.55, 1.62, 1.3))];

const mono = new T.Group(); mono.position.copy(posM); mono.rotation.y = -0.07;
const gM = mkGlow('#efe4ff'); glowMats[1] = [gM];
[[4.4, 0.42, 0.21], [3.5, 0.4, 0.62], [2.7, 0.38, 1.01]].forEach((sl, i) => sPart(mono, new T.BoxGeometry(sl[0], sl[1], sl[0], 3, 1, 3), 0, sl[2], 0, 0, i * 0.12, 0, 0.09));
const obG = new T.BoxGeometry(1.5, 8.2, 0.78, 2, 24, 2);
{ const ps = obG.attributes.position; for (let i = 0; i < ps.count; i++) { const y = ps.getY(i); const k = 1 - 0.28 * (y + 4.1) / 8.2; ps.setX(i, ps.getX(i) * k); ps.setZ(i, ps.getZ(i) * k); } obG.computeVertexNormals(); }
const obMat = new T.MeshStandardMaterial({ color: C('#191422'), roughness: 0.32, metalness: 0.25, flatShading: true });
part(mono, obG, obMat, 0, 5.3, 0);
part(mono, new T.CylinderGeometry(0, 0.78, 0.95, 4, 1), obMat, 0, 9.87, 0, 0, Math.PI / 4, 0);
const runes = [];
const glyph = (cx, cy, cz, s, face) => { const n = 2 + Math.floor(Math.random() * 3); const mt = mkGlow('#efe4ff'); for (let k = 0; k < n; k++) { const horiz = Math.random() < 0.5; const len = s * (0.4 + Math.random() * 0.6); const ox = (Math.random() - 0.5) * s * 0.6, oy = (Math.random() - 0.5) * s * 0.6; const gm = new T.Mesh(new T.BoxGeometry(horiz ? len : 0.04, horiz ? 0.04 : len, 0.02), mt); if (face === 0) gm.position.set(cx + ox, cy + oy, cz); else { gm.position.set(cz, cy + oy, cx + ox); gm.rotation.y = Math.PI / 2; } if (Math.random() < 0.25) gm.rotation.z = 0.785; mono.add(gm); } runes.push({ mt: mt, y: cy }); };
for (let i = 0; i < 11; i++) { const y = 1.9 + i * 0.66; const k = 1 - 0.28 * (y - 1.2) / 8.2; glyph(0, y, 0.4 * k, 0.34 * k, 0); if (i % 2 === 0) glyph(0, y + 0.2, 0.76 * k, 0.26 * k, 1); }
const shards = [];
for (let i = 0; i < 7; i++) { const sh = part(mono, carve(new T.IcosahedronGeometry(0.22 + Math.random() * 0.25, 0), 0.08, 3, i, 0, 0), stone, 0, 0, 0); sh.userData = { r: 2.0 + Math.random() * 1.1, a: i * 0.9 + Math.random(), h: 1.6 + Math.random() * 5, sp: (0.15 + Math.random() * 0.2) * (i % 2 ? 1 : -1), ph: Math.random() * 6 }; shards.push(sh); }
const ringM = new T.Mesh(new T.TorusGeometry(1, 0.05, 6, 64), new T.MeshBasicMaterial({ color: C('#ffffff') })); ringM.rotation.x = Math.PI / 2; ringM.position.y = 1.25; ringM.visible = false; mono.add(ringM);
statueHalos[1] = statueHalo(mono, 0, 10.2, 0.4, '#efe2ff', 8);
const lM = new T.PointLight(C('#e6d6ff'), 0, 32, 1.2); lM.position.set(0, 10.2, 1.2); mono.add(lM);
const lM2 = new T.PointLight(C('#d4c0ff'), 0, 8, 1.5); lM2.position.set(0, 3.5, 2.8); mono.add(lM2);
statueLights[1] = [[lM, 70], [lM2, 3]];
scene.add(mono);
const NE = 160, ePos = new Float32Array(NE * 3), eVel = new Float32Array(NE * 3), eLife = new Float32Array(NE), eMax = new Float32Array(NE), eL = new Float32Array(NE);
for (let i = 0; i < NE; i++) ePos[i * 3 + 1] = -99;
const eGeo = new T.BufferGeometry(); eGeo.setAttribute('position', new T.BufferAttribute(ePos, 3)); eGeo.setAttribute('aL', new T.BufferAttribute(eL, 1));
const embers = new T.Points(eGeo, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { pr: partU.pr },
vertexShader: 'attribute float aL; uniform float pr; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aL; gl_PointSize = min(32.0, (1.5 + 2.5 * aL) * pr * (14.0 / max(0.5, -mv.z))); gl_Position = projectionMatrix * mv; }',
fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); vec3 c = mix(vec3(1.0, 0.35, 0.08), vec3(1.0, 0.85, 0.5), vA); gl_FragColor = vec4(c * a * vA * 2.0, 1.0); }' }));
embers.frustumCulled = false; scene.add(embers); let eHead = 0;


const boltGrp = new T.Group(); boltGrp.visible = false; scene.add(boltGrp);
const boltMat = new T.MeshBasicMaterial({ color: new T.Color(4, 3.8, 5) });
const jag = (a, b, depth, amp) => { if (depth === 0) return [a, b]; const mid = a.clone().lerp(b, 0.5); mid.x += (Math.random() - 0.5) * amp; mid.z += (Math.random() - 0.5) * amp * 0.6; mid.y += (Math.random() - 0.5) * amp * 0.3; const l = jag(a, mid, depth - 1, amp * 0.55); return l.slice(0, -1).concat(jag(mid, b, depth - 1, amp * 0.55)); };
const makeBolt = () => {
while (boltGrp.children.length) { const ch = boltGrp.children.pop(); ch.geometry.dispose(); }
const top = new T.Vector3(posM.x + (Math.random() - 0.5) * 10, 46, posM.z - 12), end = new T.Vector3(posM.x, 10.3, posM.z);
const main = jag(top, end, 6, 9);
boltGrp.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(main), 160, 0.11, 5, false), boltMat));
for (let k = 0; k < 4; k++) { const st = main[6 + Math.floor(Math.random() * Math.max(1, main.length - 20))]; const en = st.clone().add(new T.Vector3((Math.random() - 0.5) * 12, -6 - Math.random() * 8, (Math.random() - 0.5) * 4)); boltGrp.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(jag(st, en, 4, 4)), 60, 0.045, 4, false), boltMat)); }
};
const nightC = { top: C('#010006'), mid: C('#050212'), hor: C('#120a26'), fog: C('#06030f'), base: C('#010004'), tipA: C('#0c0720'), tipB: C('#140a24'), lake: C('#07051a'), gcol: C('#000000') };
const dayC = { top: C('#3a148f'), mid: C('#8257dc'), hor: C('#f0bdf6'), fog: C('#c79bf0'), base: C('#3a137e'), tipA: C('#b48bff'), tipB: C('#f5a8ee'), lake: C('#a77cf0'), gcol: C('#ffd9fb') };
const stations = [
{ p: new T.Vector3(0, 2.2, 12.5), l: new T.Vector3(-1, 3.8, -20) },
{ p: new T.Vector3(-5.4, 2.7, 7.6), l: new T.Vector3(-5.5, 3.4, -2.5) },
{ p: new T.Vector3(-0.8, 2.4, 9.0), l: new T.Vector3(4.2, 5.0, -7.2) },
{ p: new T.Vector3(0, 1.55, 9), l: new T.Vector3(-0.6, 2.4, -13) }
];
const camP = stations[0].p.clone(), camL = stations[0].l.clone();
const litS = [0, 0]; let Lv = 0.02, strikeT = null;
const composer = new T.EffectComposer(renderer);
composer.addPass(new T.RenderPass(scene, camera));
const bloom = new T.UnrealBloomPass(new T.Vector2(512, 512), 0.75, 0.6, 0.93);
composer.addPass(bloom);
composer.addPass(new T.OutputPass());

const ray = new T.Raycaster(), ground = new T.Plane(new T.Vector3(0, 1, 0), 0), orbPlane = new T.Plane(new T.Vector3(0, 0, 1), 13);
const hitG = new T.Vector3(), hitO = new T.Vector3(), ndc = new T.Vector2();
const g = { renderer, scene, camera, composer, bloom, grass, gg, MAXG, partU, grassU, lake, halo, orb, raf: 0, reduce, t0: performance.now(), lastW: 0, lastH: 0 };
this.g = g;

const size = () => {
const w = host.clientWidth, h = host.clientHeight;
if (!w || !h) return;
const q = this.state.q;
const pr = Math.min(window.devicePixelRatio || 1, q === 'alta' ? 1.5 : (q === 'media' ? 1 : 0.75));
renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
composer.setPixelRatio(pr); composer.setSize(w, h);
bloom.resolution.set(w * pr * 0.5, h * pr * 0.5);
camera.aspect = w / h; camera.updateProjectionMatrix();
partU.pr.value = pr * (h / 900);
gg.instanceCount = q === 'alta' ? MAXG : Math.floor(MAXG * (q === 'media' ? 0.5 : 0.3));
const rf = q === 'alta' ? 0.6 : (q === 'media' ? 0.4 : 0.3); lake.getRenderTarget().setSize(Math.round(w * pr * rf), Math.round(h * pr * rf));
g.boost = q === 'alta' ? 0 : 1; fakeBloom.visible = q !== 'alta';
bloom.enabled = q === 'alta';
};
g.size = size;
size();
g.ro = new ResizeObserver(size); g.ro.observe(host);

const frame = () => {
g.raf = 0;
if (this.dead || this.state.q === 'off') return;
const t = reduce ? 4.0 : (performance.now() - g.t0) / 1000;
const m = this.m;
m.x += (m.tx - m.x) * 0.045; m.y += (m.ty - m.y) * 0.045;
const dtc = Math.min(0.1, Math.max(0.001, t - (g.lt || t))); g.lt = t;
const stp = this.state.step;
const sinceStrike = strikeT === null ? -1 : t - strikeT;
const levels = [0.02, 0.4];
const Lt = stp < 2 ? levels[stp] : (sinceStrike > 0.3 ? 1 : levels[1]);
Lv += (Lt - Lv) * (1 - Math.exp(-dtc * (stp >= 2 && sinceStrike > 0.3 ? 1.6 : 0.8)));
for (let i = 0; i < 2; i++) { const tg = (i === 0 ? stp > 0 : sinceStrike > 0.05) ? 1 : 0; litS[i] += (tg - litS[i]) * (1 - Math.exp(-dtc * (i === 0 ? 1.4 : 0.9))); const fl = i === 0 ? (0.85 + 0.15 * Math.sin(t * 9.0) * Math.sin(t * 5.3)) : 1; glowMats[i].forEach((mt) => mt.color.copy(mt.userData.base).multiplyScalar((0.04 + litS[i] * 2.6) * fl)); statueLights[i].forEach((lp) => { lp[0].intensity = lp[1] * litS[i] * fl; }); statueHalos[i].quaternion.copy(camera.quaternion); statueHalos[i].material.uniforms.amt.value = 0.32 * litS[i] * fl; }
runes.forEach((r) => { const k = Math.min(1, Math.max(0, litS[1] * 13 - (r.y - 1.6) * 1.4)); r.mt.color.copy(r.mt.userData.base).multiplyScalar(0.03 + k * 2.4); });
shards.forEach((sh) => { const u = sh.userData; const lift = 0.25 + 0.75 * litS[1]; sh.position.set(Math.cos(u.a + t * u.sp) * u.r, 1.4 + (u.h - 1.4) * lift + Math.sin(t * 0.8 + u.ph) * 0.18 * lift, Math.sin(u.a + t * u.sp) * u.r); sh.rotation.set(t * 0.3 + u.ph, t * 0.2, 0); });
if (sinceStrike >= 0 && sinceStrike < 2.2) { ringM.visible = true; ringM.scale.setScalar(1 + sinceStrike * 9); ringM.material.color.setRGB(3, 2.8, 3.4).multiplyScalar(Math.max(0, 1 - sinceStrike / 2.2)); } else ringM.visible = false;
const eOn = litS[0];
const eSpawn = eOn > 0.2 ? (Math.random() < 0.6 ? 2 : 1) : 0;
for (let k = 0; k < eSpawn; k++) { const i = eHead++ % NE, j = i * 3, src = emberSrc[Math.random() < 0.55 ? 0 : 1]; ePos[j] = src.x + (Math.random() - 0.5) * 0.4; ePos[j + 1] = src.y; ePos[j + 2] = src.z + (Math.random() - 0.5) * 0.3; eVel[j] = (Math.random() - 0.5) * 0.012; eVel[j + 1] = 0.012 + Math.random() * 0.02; eVel[j + 2] = (Math.random() - 0.5) * 0.012; eMax[i] = eLife[i] = 1.2 + Math.random() * 1.6; }
for (let i = 0; i < NE; i++) { if (eLife[i] > 0) { const j = i * 3; eLife[i] -= dtc; eVel[j] += Math.sin(t * 2 + i) * 0.0004; ePos[j] += eVel[j]; ePos[j + 1] += eVel[j + 1]; ePos[j + 2] += eVel[j + 2]; eL[i] = Math.max(0, eLife[i] / eMax[i]) * eOn; } else eL[i] = 0; }
eGeo.attributes.position.needsUpdate = true; eGeo.attributes.aL.needsUpdate = true;
let flash = 0;
if (sinceStrike >= 0 && sinceStrike < 3) {
const on = sinceStrike < 0.12 || (sinceStrike > 0.2 && sinceStrike < 0.32) || (sinceStrike > 0.46 && sinceStrike < 0.58);
boltGrp.visible = on; flash = on ? 0.9 : Math.max(0, 0.5 - sinceStrike * 0.4);
if (!g.waved && sinceStrike > 0.1) { g.waved = true; grassU.wavePos.value.copy(posM); grassU.waveT.value = t; partU.wavePos.value.set(posM.x, 6, posM.z); partU.waveT.value = t; }
} else boltGrp.visible = false;
sky.material.uniforms.flash.value = flash;
sky.material.uniforms.top.value.lerpColors(nightC.top, dayC.top, Lv); sky.material.uniforms.mid.value.lerpColors(nightC.mid, dayC.mid, Lv); sky.material.uniforms.hor.value.lerpColors(nightC.hor, dayC.hor, Lv); sky.material.uniforms.gCol.value.lerpColors(nightC.gcol, dayC.gcol, Lv * Lv);
fogCol.lerpColors(nightC.fog, dayC.fog, Lv); scene.fog.color.copy(fogCol); lake.material.uniforms.fogC.value.copy(fogCol); lake.material.uniforms.color.value.lerpColors(nightC.lake, dayC.lake, Lv);
grassU.base.value.lerpColors(nightC.base, dayC.base, Lv); grassU.tipA.value.lerpColors(nightC.tipA, dayC.tipA, Lv); grassU.tipB.value.lerpColors(nightC.tipB, dayC.tipB, Lv);
rangeMats.forEach((rm) => rm.color.setScalar(0.07 + 0.93 * Math.pow(Lv, 1.2))); moon.intensity = 0.35 * (1 - Lv) + 0.1; hemi.intensity = 0.05 + 1.45 * Lv; dl.intensity = 0.02 + 1.58 * Lv; pl.intensity = 2 + 88 * Lv * Lv;
renderer.toneMappingExposure = 0.78 + 0.27 * Lv + flash * 0.6;
brainMat.uniforms.uDim.value = 0.025 + 0.975 * Math.pow(Lv, 1.7); partU.uL.value = 0.1 + 0.9 * Lv;
g.glowK = Math.pow(Lv, 1.4);
const si = stp >= 2 ? (sinceStrike > 2.6 ? 3 : 2) : ((t < 1.8) ? 0 : stp + 1);
const kk = 1 - Math.exp(-dtc * (si === 3 ? 0.7 : 1.0));
camP.lerp(stations[si].p, kk); camL.lerp(stations[si].l, kk);
camera.position.set(camP.x + m.x * 0.5 + Math.sin(t * 0.13) * 0.1, camP.y + m.y * 0.22 + Math.sin(t * 0.21) * 0.05, camP.z);
camera.lookAt(camL.x + m.x * 0.25, camL.y + m.y * 0.2, camL.z);
ndc.set(m.tx, m.ty);
ray.setFromCamera(ndc, camera);
if (m.has && ray.ray.intersectPlane(ground, hitG)) grassU.mouse.value.set(hitG.x, hitG.z); else grassU.mouse.value.set(99, 99);
if (m.has && ray.ray.intersectPlane(orbPlane, hitO)) partU.m3.value.copy(hitO); else partU.m3.value.set(0, -99, 0);
let gotT = false;
if (m.has && ray.ray.intersectPlane(ground, hitG) && hitG.z > -32 && hitG.distanceTo(camera.position) < 42) { curTgt.set(hitG.x, 0.55, hitG.z); gotT = true; }
else if (m.has && ray.ray.intersectPlane(orbPlane, hitO)) { curTgt.copy(hitO); gotT = true; }
curPos.lerp(curTgt, 0.2);
curAmt += ((gotT ? 1 : 0) - curAmt) * 0.06;
curL.position.copy(curPos); curL.intensity = 8 * curAmt;
curHalo.position.copy(curPos); curHalo.quaternion.copy(camera.quaternion); const cd = curPos.distanceTo(camera.position); curHalo.scale.setScalar(cd * 0.62); curInner.scale.setScalar(cd * 0.2);
curHalo.material.uniforms.amt.value = curAmt * (0.2 + Math.sin(t * 1.5) * 0.015);
curInner.position.copy(curPos); curInner.quaternion.copy(camera.quaternion); curInner.material.uniforms.amt.value = curAmt * (0.16 + Math.sin(t * 2.0) * 0.015);
curCore.visible = false;
grassU.cursor.value.copy(curPos); grassU.cAmt.value = curAmt;
lake.material.uniforms.cursor.value.copy(curPos); lake.material.uniforms.cAmt.value = curAmt;
const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
const moved = curPos.distanceTo(lastCur); lastCur.copy(curPos);
const spawn = curAmt > 0.15 ? Math.min(10, 1 + Math.floor(moved * 30)) : 0;
for (let k = 0; k < spawn; k++) {
const i = NORB + (tHead++ % (NT - NORB)), j = i * 3;
tPos[j] = curPos.x + (Math.random() - 0.5) * 0.15; tPos[j + 1] = curPos.y + (Math.random() - 0.5) * 0.15; tPos[j + 2] = curPos.z + (Math.random() - 0.5) * 0.15;
tVel[j] = (Math.random() - 0.5) * 0.035; tVel[j + 1] = Math.random() * 0.03 + 0.004; tVel[j + 2] = (Math.random() - 0.5) * 0.035;
tMax[i] = tLife[i] = 0.7 + Math.random() * 1.3;
}
for (let i = NORB; i < NT; i++) {
if (tLife[i] > 0) { const j = i * 3; tLife[i] -= dt; tVel[j] *= 0.96; tVel[j + 1] = tVel[j + 1] * 0.96 + 0.0007; tVel[j + 2] *= 0.96; tPos[j] += tVel[j]; tPos[j + 1] += tVel[j + 1]; tPos[j + 2] += tVel[j + 2]; tL[i] = Math.max(0, tLife[i] / tMax[i]); } else tL[i] = 0;
}
for (let i = 0; i < NORB; i++) {
const a = t * (1.4 + (i % 5) * 0.35) + i * 2.24, r = 0.5 + (i % 7) * 0.14, j = i * 3;
tPos[j] = curPos.x + Math.cos(a) * r; tPos[j + 1] = curPos.y + Math.sin(a * 0.7 + i) * r * 0.6; tPos[j + 2] = curPos.z + Math.sin(a) * r;
tL[i] = curAmt * (0.35 + 0.3 * Math.sin(t * 4.0 + i));
}
tGeo.attributes.position.needsUpdate = true; tGeo.attributes.aL.needsUpdate = true;
grassU.time.value = t; partU.time.value = t; stars.material.uniforms.time.value = t; stars.material.uniforms.vis.value = Math.max(0, 1 - Lv * 1.6); stars.material.uniforms.pr.value = partU.pr.value; lake.material.uniforms.time.value = t;
const br = 1 + Math.sin(t * 1.2) * 0.04;
orb.scale.setScalar(10 * (1 + (br - 1) * 0.15)); orb.rotateOnWorldAxis(spinAxis, Math.min(0.05, Math.max(0, t - lastSpin)) * 0.06); lastSpin = t; halo.quaternion.copy(camera.quaternion); const gk = g.glowK || 0; halo.material.uniforms.amt.value = (0.06 + Math.sin(t * 1.2) * 0.005) * gk; auraBig.quaternion.copy(camera.quaternion); auraMid.quaternion.copy(camera.quaternion); auraBig.material.uniforms.amt.value = (0.17 + Math.sin(t * 0.7) * 0.01) * gk; auraMid.material.uniforms.amt.value = (0.28 + Math.sin(t * 1.1) * 0.015) * gk; fakeBloom.quaternion.copy(camera.quaternion); fakeBloom.material.uniforms.amt.value = (0.25 + Math.sin(t * 1.2) * 0.015) * gk; haloWide.quaternion.copy(camera.quaternion); haloWide.material.uniforms.amt.value = (0.07 + Math.sin(t * 0.8) * 0.005) * gk;
composer.render(); g.frames = (g.frames || 0) + 1;
if (!reduce && !document.hidden) g.raf = requestAnimationFrame(frame);
};
g.frame = frame;
g.strike = () => { makeBolt(); strikeT = (performance.now() - g.t0) / 1000; g.waved = false; };
g.resetTour = () => { strikeT = null; g.waved = false; boltGrp.visible = false; };
g.wave = (nx, ny) => {
const t = (performance.now() - g.t0) / 1000;
ndc.set(nx, ny); ray.setFromCamera(ndc, camera);
if (ray.ray.intersectPlane(ground, hitG)) { grassU.wavePos.value.copy(hitG); grassU.waveT.value = t; }
if (ray.ray.intersectPlane(orbPlane, hitO)) { partU.wavePos.value.copy(hitO); partU.waveT.value = t; }
if (reduce) frame();
return ray.intersectObject(orb, true).length > 0;
};
g.onVis = () => { if (!document.hidden && !g.raf && !this.dead) g.raf = requestAnimationFrame(frame); };
document.addEventListener('visibilitychange', g.onVis);
cv.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); cancelAnimationFrame(g.raf); g.raf = 0; this.setState({ ready: false, err: 'Se perdió el contexto gráfico; recuperando…' }); });
cv.addEventListener('webglcontextrestored', () => { this.setState({ ready: true, err: '' }); g.size(); if (!g.raf) g.raf = requestAnimationFrame(frame); });
g.raf = requestAnimationFrame(frame);
this.setState({ ready: true });
},
setQ: function (q) {
this.setState({ q: q }, () => {
const g = this.g; if (!g) return;
g.size();
if (q !== 'off' && !g.raf) g.raf = requestAnimationFrame(g.frame);
});
}
  };
  var panelProto = {
initScene: function () {
const T = window.THREE;
const cv = this.cv, host = this.root;
const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new T.Scene();
const C = (h) => new T.Color(h);
const fogCol = C('#c79bf0');
scene.fog = new T.Fog(fogCol, 20, 120);
const camera = new T.PerspectiveCamera(40, 1, 0.1, 300);
camera.position.set(0, 1.55, 9);

const sky = new T.Mesh(new T.SphereGeometry(150, 32, 16), new T.ShaderMaterial({
side: T.BackSide, depthWrite: false, fog: false,
uniforms: { top: { value: C('#3a148f') }, mid: { value: C('#8257dc') }, hor: { value: C('#f0bdf6') }, gDir: { value: new T.Vector3(0, 0, -1) }, gCol: { value: C('#ffd9fb') } },
vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 gDir; uniform vec3 gCol; varying vec3 vD; void main(){ float gd = max(dot(normalize(vD), gDir), 0.0); float y = vD.y; vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, y)); c = mix(c, top, smoothstep(0.22, 0.75, y)); c = mix(c, hor * 0.7, smoothstep(0.0, -0.15, y)); c += gCol * (pow(gd, 40.0) * 0.45 + pow(gd, 10.0) * 0.3 + pow(gd, 3.0) * 0.14); gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
}));
scene.add(sky);

scene.add(new T.HemisphereLight(C('#e9cbff'), C('#2a0b63'), 1.5));
const dl = new T.DirectionalLight(C('#ffd0f6'), 1.6); dl.position.set(-8, 10, -25); scene.add(dl);
const orbPos = new T.Vector3(-14, 13, -70); sky.material.uniforms.gDir.value.copy(orbPos).normalize();
const pl = new T.PointLight(C('#ff9cf2'), 90, 180, 1.4); pl.position.copy(orbPos); scene.add(pl);

let s = 11; const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
const hsh = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
const vn = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy; const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy); const a = hsh(ix, iy), b = hsh(ix + 1, iy), c2 = hsh(ix, iy + 1), d = hsh(ix + 1, iy + 1); return a + (b - a) * ux + (c2 - a) * uy + (a - b - c2 + d) * ux * uy; };
const ridged = (x, y) => { let f = 0, amp = 0.55, fr = 1, w = 1; for (let o = 0; o < 6; o++) { let n = 1 - Math.abs(vn(x * fr, y * fr) * 2 - 1); n = n * n * w; w = Math.min(1, n * 1.6); f += n * amp; fr *= 2.03; amp *= 0.5; } return f; };
const cLow = C('#2a0b63'), cMid = C('#6a34c8'), cTop = C('#f3d4ff'), tmpC = new T.Color();
const makeRange = (zc, width, depth, hMax, freq, seed, segX, segZ) => {
const geo = new T.PlaneGeometry(width, depth, segX, segZ);
geo.rotateX(-Math.PI / 2);
const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
for (let i = 0; i < pos.count; i++) {
const x = pos.getX(i), z = pos.getZ(i);
const fz = (z + depth / 2) / depth;
const env = Math.sin(Math.min(1, Math.max(0, 1 - fz)) * Math.PI) * (0.55 + 0.45 * vn(x * 0.03 + seed, seed));
const h = Math.pow(ridged(x * freq + seed, z * freq + seed * 1.7), 1.6) * hMax * env;
pos.setY(i, h - 0.3);
const k = Math.min(1, h / hMax);
tmpC.copy(cLow).lerp(cMid, Math.min(1, k * 2.2));
if (k > 0.55) tmpC.lerp(cTop, Math.min(1, (k - 0.55) * 2.4));
cols[i * 3] = tmpC.r; cols[i * 3 + 1] = tmpC.g; cols[i * 3 + 2] = tmpC.b;
}
geo.setAttribute('color', new T.BufferAttribute(cols, 3));
geo.computeVertexNormals();
const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.0 }));
mesh.position.z = zc;
scene.add(mesh);
};
makeRange(-40, 150, 16, 7.5, 0.085, 3.1, 260, 40);
makeRange(-56, 190, 22, 15, 0.05, 8.7, 240, 40);
makeRange(-82, 260, 30, 26, 0.03, 15.3, 220, 36);

const waterShader = {
name: 'LakeShader',
uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, fogC: { value: fogCol }, cursor: { value: new T.Vector3(0, -99, 0) }, cAmt: { value: 0 }, glowC: { value: C('#ffb3f4') } },
vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix * vec4(position,1.0); vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
fragmentShader: 'uniform vec3 color; uniform sampler2D tDiffuse; uniform float time; uniform vec3 fogC; uniform vec3 cursor; uniform float cAmt; uniform vec3 glowC; varying vec4 vUv; varying vec3 vW;\nfloat h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat n2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y); }\nfloat fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * n2(p); p *= 2.03; a *= 0.5; } return v; }\nvoid main(){ float d = length(cameraPosition - vW); vec2 q = vW.xz * vec2(0.45, 1.1); vec2 fl = time * vec2(0.04, 0.10); float e = 0.08; float n0 = fbm(q + fl); vec2 g = vec2(fbm(q + vec2(e, 0.0) + fl) - n0, fbm(q + vec2(0.0, e) + fl) - n0) / e; float near = smoothstep(55.0, 4.0, d); vec4 uv = vUv; uv.xy += g * 0.010 * near * uv.w; vec3 refl = texture2DProj(tDiffuse, uv).rgb; vec3 V = normalize(cameraPosition - vW); float fr = pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0); vec3 c = mix(color * 0.6, refl, 0.6 + 0.35 * fr); float gl = pow(n2(vW.xz * vec2(0.9, 2.4) + time * vec2(0.06, 0.18)), 14.0) * near; c += vec3(1.0, 0.9, 1.0) * gl * 0.18; c = mix(c, color * 0.45, smoothstep(-3.0, -0.6, vW.z) * 0.18); float cg = smoothstep(15.0, 0.0, length(vW.xz - cursor.xz)) * cAmt; cg *= cg; c += glowC * cg * 0.12 + glowC * gl * cg * 1.5; c = mix(c, fogC, smoothstep(20.0, 120.0, d)); gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
};
const lake = new T.Reflector(new T.PlaneGeometry(160, 34), { textureWidth: 1024, textureHeight: 576, clipBias: 0.003, color: C('#a77cf0'), shader: waterShader, multisample: 2 });
lake.rotation.x = -Math.PI / 2; lake.position.set(0, 0.0, -17.6);
scene.add(lake);

const shore = new T.Mesh(new T.PlaneGeometry(160, 14), new T.MeshBasicMaterial({ color: C('#2e0d6e') }));
shore.rotation.x = -Math.PI / 2; shore.position.set(0, -0.04, 6.3); scene.add(shore);

const segs = 5, bp = [], bi = [], by = [];
for (let i = 0; i <= segs; i++) { const y = i / segs; const hw = 0.5 * Math.pow(1 - y, 0.85); bp.push(-hw, y, 0, hw, y, 0); by.push(y, y); }
for (let i = 0; i < segs; i++) { const a = i * 2; bi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
const MAXG = 110000;
const gg = new T.InstancedBufferGeometry();
gg.setAttribute('position', new T.Float32BufferAttribute(bp, 3));
gg.setIndex(bi);
const off = new Float32Array(MAXG * 3), prm = new Float32Array(MAXG * 4);
for (let i = 0; i < MAXG; i++) {
const z = -0.4 + Math.pow(rnd(), 0.8) * 9.5;
off[i * 3] = (rnd() - 0.5) * (40 + z * 4); off[i * 3 + 1] = 0; off[i * 3 + 2] = z;
prm[i * 4] = 0.35 + rnd() * 0.55 + (z < 0.6 ? -0.15 : 0); prm[i * 4 + 1] = rnd() * Math.PI; prm[i * 4 + 2] = rnd() * 6.28; prm[i * 4 + 3] = rnd();
}
gg.setAttribute('offset', new T.InstancedBufferAttribute(off, 3));
gg.setAttribute('params', new T.InstancedBufferAttribute(prm, 4));
gg.instanceCount = MAXG;
const grassU = { time: { value: 0 }, mouse: { value: new T.Vector2(99, 99) }, wavePos: { value: new T.Vector3(0, -99, 0) }, waveT: { value: -10 }, cursor: { value: new T.Vector3(0, -99, 0) }, cAmt: { value: 0 }, glowC: { value: C('#ffb3f4') }, base: { value: C('#3a137e') }, tipA: { value: C('#b48bff') }, tipB: { value: C('#f5a8ee') }, fogC: { value: fogCol } };
const grass = new T.Mesh(gg, new T.ShaderMaterial({
side: T.DoubleSide, uniforms: grassU,
vertexShader: 'attribute vec3 offset; attribute vec4 params; uniform float time; uniform vec2 mouse; uniform vec3 wavePos; uniform float waveT; uniform vec3 cursor; uniform float cAmt; varying float vY; varying float vH; varying float vF; varying float vS; varying float vG;\nvoid main(){ float h = params.x; float c = cos(params.y), s = sin(params.y); vec3 p = position; p.x *= 0.07; p.y *= h; p = vec3(p.x * c, p.y, p.x * s); vec3 wp = p + offset; float bend = position.y * position.y; float wind = sin(time*1.5 + offset.x*0.33 + offset.z*0.21 + params.z) * 0.55 + sin(time*0.6 + offset.x*0.11) * 0.45; wp.x += wind * 0.24 * bend * h; wp.z += wind * 0.07 * bend * h; vec2 d = offset.xz - mouse; float md = length(d); float push = smoothstep(2.4, 0.0, md); wp.xz += normalize(d + 0.0001) * push * 0.7 * bend * h; wp.y -= push * 0.3 * bend * h; float wt = time - waveT; float rd = length(offset.xz - wavePos.xz); float ring = smoothstep(1.2, 0.0, abs(rd - wt * 7.0)) * clamp(1.0 - wt / 1.6, 0.0, 1.0); wp.xz += normalize(offset.xz - wavePos.xz + 0.0001) * ring * 0.5 * bend * h; vG = smoothstep(11.0, 0.0, length(wp.xz - cursor.xz)) * cAmt; vY = position.y; vH = params.w; vS = 0.95 + 0.05 * wind + ring * 0.4; vec4 mv = modelViewMatrix * vec4(wp, 1.0); vF = smoothstep(20.0, 120.0, -mv.z); gl_Position = projectionMatrix * mv; }',
fragmentShader: 'uniform vec3 base; uniform vec3 tipA; uniform vec3 tipB; uniform vec3 fogC; uniform vec3 glowC; varying float vY; varying float vH; varying float vF; varying float vS; varying float vG;\nvoid main(){ vec3 tip = mix(tipA, tipB, vH * vH); vec3 c = mix(base, tip, pow(vY, 1.0)) * vS; c += glowC * vG * vG * (0.03 + 0.16 * vY); c = mix(c, fogC, vF); gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
}));
grass.frustumCulled = false; scene.add(grass);

const brainMat = new T.ShaderMaterial({
uniforms: { light: { value: C('#fbe6ff') }, deep: { value: C('#7f4ce0') }, rim: { value: C('#d68cff') } },
vertexShader: 'attribute float aCav; varying vec3 vN; varying vec3 vV; varying float vC; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vC = aCav; gl_Position = projectionMatrix * mv; }',
fragmentShader: 'uniform vec3 light; uniform vec3 deep; uniform vec3 rim; varying vec3 vN; varying vec3 vV; varying float vC; void main(){ vec3 L = normalize(vec3(-0.35, 0.75, 0.6)); float dif = max(dot(vN, L), 0.0) * 0.65 + 0.35; float f = pow(1.0 - max(dot(vN, vV), 0.0), 2.2); vec3 base = mix(light, deep, smoothstep(0.35, 0.85, vC)); float ao = 1.0 - 0.35 * smoothstep(0.5, 1.0, vC); vec3 R = reflect(-L, vN); float sp = pow(max(dot(R, vV), 0.0), 28.0) * 0.12 * (1.0 - vC); vec3 c = (base * dif * ao * 0.92 + rim * f * 1.3 + vec3(1.0, 0.95, 1.0) * f * 1.1 + sp); c = mix(c, vec3(0.92, 0.8, 1.0), 0.12); gl_FragColor = vec4(c, 1.0); }'
});
const orb = new T.Group();
const b64 = (s2) => { const bin = atob(s2); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
Promise.resolve(window.BRAIN_DATA).then((data) => {
if (this.dead) return;
data.hemis.forEach((hm) => {
const q = new Int16Array(b64(hm.pos)), idx = new Uint16Array(b64(hm.idx)), sl = new Uint8Array(b64(hm.sulc));
const n = q.length / 3, pos = new Float32Array(n * 3), cv = new Float32Array(n);
const S = 1.1 / 32767;
for (let i = 0; i < n; i++) { pos[i * 3] = -q[i * 3] * S; pos[i * 3 + 1] = q[i * 3 + 2] * S; pos[i * 3 + 2] = q[i * 3 + 1] * S; cv[i] = sl[i] / 255; }
const geo = new T.BufferGeometry();
geo.setAttribute('position', new T.BufferAttribute(pos, 3));
geo.setAttribute('aCav', new T.BufferAttribute(cv, 1));
geo.setIndex(new T.BufferAttribute(idx, 1));
geo.computeVertexNormals();
orb.add(new T.Mesh(geo, brainMat));
});
}).catch((err) => console.warn('No se pudo cargar el cerebro', err));
orb.scale.setScalar(10);
orb.position.copy(orbPos); scene.add(orb);
const spinAxis = new T.Vector3((Math.random() - 0.5) * 0.5, 1, (Math.random() - 0.5) * 0.5).normalize();
if (Math.random() < 0.5) spinAxis.negate();
orb.rotation.set(0, -1.15, 0); orb.rotateOnWorldAxis(new T.Vector3(1, 0, 0), 0.32);
let lastSpin = 0;
const halo = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { col: { value: C('#e79bff') }, amt: { value: 1 }, pw: { value: 2.2 } },
vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
fragmentShader: 'uniform vec3 col; uniform float amt; uniform float pw; varying vec2 vU; void main(){ float d = length(vU - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), pw) * amt; gl_FragColor = vec4(col * a, 1.0); }'
}));
halo.position.copy(orbPos); halo.scale.setScalar(30); halo.material.uniforms.pw.value = 2.6; halo.renderOrder = 10; scene.add(halo);
const haloWide = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone());
halo.material.uniforms.col.value = C('#ffffff');
const camBase = new T.Vector3(0, 1.55, 9), dirB = orbPos.clone().sub(camBase).normalize(), auraPos = camBase.clone().addScaledVector(dirB, 118);
const auraBig = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone()); auraBig.material.depthTest = true;
auraBig.material.uniforms.col.value = C('#fbe8ff'); auraBig.material.uniforms.pw.value = 1.05; auraBig.position.copy(auraPos); auraBig.scale.setScalar(300); auraBig.renderOrder = 1; scene.add(auraBig);
const auraMid = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone()); auraMid.material.depthTest = true;
auraMid.material.uniforms.col.value = C('#ffffff'); auraMid.material.uniforms.pw.value = 1.7; auraMid.position.copy(auraPos); auraMid.scale.setScalar(120); auraMid.renderOrder = 2; scene.add(auraMid);
haloWide.material.uniforms.col.value = C('#f0c4ff');
const fakeBloom = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone());
fakeBloom.material.uniforms.col.value = C('#ffffff'); fakeBloom.material.uniforms.pw.value = 1.7; fakeBloom.position.copy(orbPos); fakeBloom.scale.setScalar(62); fakeBloom.renderOrder = 11; scene.add(fakeBloom); haloWide.material.uniforms.pw.value = 1.15; haloWide.position.copy(orbPos); haloWide.scale.setScalar(95); haloWide.renderOrder = 9; scene.add(haloWide);

const NP = 3200, pPos = new Float32Array(NP * 3), pSeed = new Float32Array(NP * 4), pCol = new Float32Array(NP * 3), pKind = new Float32Array(NP);
const pal = ['#ffffff', '#f7dcff', '#e3b2ff', '#c88dff', '#a46bff', '#ff9fe6', '#d8c6ff'].map(C);
for (let i = 0; i < NP; i++) {
const orbit = i < NP * 0.6;
pKind[i] = orbit ? 0 : 1;
pPos[i * 3] = (rnd() - 0.5) * 46; pPos[i * 3 + 1] = rnd() * 7; pPos[i * 3 + 2] = -28 + rnd() * 34;
pSeed[i * 4] = orbit ? 2.3 + Math.pow(rnd(), 1.6) * 3.6 : 0.3 + rnd() * 0.7;
pSeed[i * 4 + 1] = (orbit ? 0.15 + rnd() * 0.45 : 0.2 + rnd() * 0.6) * (rnd() < 0.5 ? -1 : 1);
pSeed[i * 4 + 2] = rnd() * 6.283; pSeed[i * 4 + 3] = rnd();
const c = pal[Math.floor(rnd() * pal.length)]; pCol[i * 3] = c.r; pCol[i * 3 + 1] = c.g; pCol[i * 3 + 2] = c.b;
}
const pg = new T.BufferGeometry();
pg.setAttribute('position', new T.BufferAttribute(pPos, 3));
pg.setAttribute('aSeed', new T.BufferAttribute(pSeed, 4));
pg.setAttribute('aColor', new T.BufferAttribute(pCol, 3));
pg.setAttribute('aKind', new T.BufferAttribute(pKind, 1));
const partU = { time: { value: 0 }, orb: { value: orbPos }, m3: { value: new T.Vector3(0, -99, 0) }, wavePos: { value: new T.Vector3(0, -99, 0) }, waveT: { value: -10 }, pr: { value: 1 } };
const parts = new T.Points(pg, new T.ShaderMaterial({
transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: partU,
vertexShader: 'attribute vec4 aSeed; attribute vec3 aColor; attribute float aKind; uniform float time; uniform vec3 orb; uniform vec3 m3; uniform vec3 wavePos; uniform float waveT; uniform float pr; varying vec3 vC; varying float vA;\nvoid main(){ vec3 p; float a = aSeed.z + time * aSeed.y; float fade = 1.0; if (aKind < 0.5) { float r = (aSeed.x + sin(time * 0.8 + aSeed.z * 3.0) * 0.15) * 4.6; float tilt = (aSeed.w - 0.5) * 1.6; p = orb + vec3(cos(a) * r, sin(a + tilt) * r * 0.45 + tilt * 2.2, sin(a) * r); } else { float rise = mod(time * aSeed.x * 0.35 + aSeed.z * 2.0, 7.0); p = position; p.y = 0.2 + rise; p.x += sin(time * 0.4 + aSeed.z) * 0.6; p.z += cos(time * 0.3 + aSeed.z) * 0.4; fade = smoothstep(0.0, 1.0, rise) * smoothstep(7.0, 5.0, rise); } vec3 d = p - m3; float l = length(d); p += normalize(d + 0.0001) * smoothstep(2.6, 0.0, l) * 1.3; float wt = time - waveT; vec3 dw = p - wavePos; float ring = smoothstep(1.4, 0.0, abs(length(dw) - wt * 6.0)) * clamp(1.0 - wt / 1.8, 0.0, 1.0); p += normalize(dw + 0.0001) * ring * 1.2; vec4 mv = modelViewMatrix * vec4(p, 1.0); float tw = 0.55 + 0.45 * sin(time * (1.5 + abs(aSeed.y) * 4.0) + aSeed.z * 17.0); vA = tw * fade * (1.0 + ring * 1.5 + smoothstep(2.6, 0.0, l) * 0.6) * (aKind < 0.5 ? 1.15 : 1.0); vC = aKind < 0.5 ? mix(aColor, vec3(1.0), 0.45) : aColor; gl_PointSize = min(64.0, (aKind < 0.5 ? (2.0 + aSeed.w * 5.0) * 6.0 : 1.5 + aSeed.w * 3.5) * pr * (14.0 / max(0.5, -mv.z)) * (1.0 + ring)); gl_Position = projectionMatrix * mv; }',
fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a = a * a; gl_FragColor = vec4(vC * a * vA * 1.8, a * vA); }'
}));
parts.frustumCulled = false; scene.add(parts);

const curL = new T.PointLight(C('#e6b0ff'), 0, 45, 1.0); scene.add(curL);
const curHalo = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone());
curHalo.material.uniforms.col.value = C('#f0b8ff'); curHalo.material.uniforms.pw.value = 1.7; curHalo.renderOrder = 11;
const curInner = new T.Mesh(new T.PlaneGeometry(1, 1), halo.material.clone());
curInner.material.uniforms.col.value = C('#ffe2ff'); curInner.material.uniforms.pw.value = 2.4; curInner.renderOrder = 12; scene.add(curInner); scene.add(curHalo);
const curCore = new T.Mesh(new T.SphereGeometry(0.045, 16, 8), new T.MeshBasicMaterial({ color: C('#ffffff') }));
curCore.material.color.multiplyScalar(2); scene.add(curCore);
const curPos = new T.Vector3(0, 1, 0), curTgt = new T.Vector3(0, 1, 0);
let curAmt = 0;
const NT = 520, NORB = 30;
const tPos = new Float32Array(NT * 3), tVel = new Float32Array(NT * 3), tLife = new Float32Array(NT), tMax = new Float32Array(NT), tL = new Float32Array(NT), tCol = new Float32Array(NT * 3), tSz = new Float32Array(NT);
for (let i = 0; i < NT; i++) { tPos[i * 3 + 1] = -99; const c = pal[Math.floor(Math.random() * pal.length)]; tCol[i * 3] = c.r; tCol[i * 3 + 1] = c.g; tCol[i * 3 + 2] = c.b; tSz[i] = 0.6 + Math.random() * 1.6; }
const tGeo = new T.BufferGeometry();
tGeo.setAttribute('position', new T.BufferAttribute(tPos, 3));
tGeo.setAttribute('aL', new T.BufferAttribute(tL, 1));
tGeo.setAttribute('aColor', new T.BufferAttribute(tCol, 3));
tGeo.setAttribute('aSize', new T.BufferAttribute(tSz, 1));
const trail = new T.Points(tGeo, new T.ShaderMaterial({
transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { pr: partU.pr },
vertexShader: 'attribute float aL; attribute vec3 aColor; attribute float aSize; uniform float pr; varying vec3 vC; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aL; vC = aColor; gl_PointSize = min(64.0, aSize * (0.5 + aL) * pr * (24.0 / max(0.5, -mv.z))); gl_Position = projectionMatrix * mv; }',
fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a *= a; gl_FragColor = vec4(vC * a * vA * 1.3, a * vA * 0.8); }'
}));
trail.frustumCulled = false; scene.add(trail);
let tHead = 0, lastT = 0; const lastCur = new T.Vector3();
const noRefl = [grass, trail, curHalo, curInner, curCore, shore, halo, haloWide, auraBig, auraMid, fakeBloom];
const lakeBR = lake.onBeforeRender;
lake.onBeforeRender = function (r, s2, cam) { const v = noRefl.map((o) => o.visible); noRefl.forEach((o) => { o.visible = false; }); lakeBR.call(this, r, s2, cam); noRefl.forEach((o, i) => { o.visible = v[i]; }); };
const composer = new T.EffectComposer(renderer);
composer.addPass(new T.RenderPass(scene, camera));
const bloom = new T.UnrealBloomPass(new T.Vector2(512, 512), 0.75, 0.6, 0.93);
composer.addPass(bloom);
composer.addPass(new T.OutputPass());

const ray = new T.Raycaster(), ground = new T.Plane(new T.Vector3(0, 1, 0), 0), orbPlane = new T.Plane(new T.Vector3(0, 0, 1), 13);
const hitG = new T.Vector3(), hitO = new T.Vector3(), ndc = new T.Vector2();
const g = { renderer, scene, camera, composer, bloom, grass, gg, MAXG, partU, grassU, lake, halo, orb, raf: 0, reduce, t0: performance.now(), lastW: 0, lastH: 0 };
this.g = g;

const size = () => {
const w = host.clientWidth, h = host.clientHeight;
if (!w || !h) return;
const q = this.state.q;
const pr = Math.min(window.devicePixelRatio || 1, q === 'alta' ? 1.5 : (q === 'media' ? 1 : 0.75));
renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
composer.setPixelRatio(pr); composer.setSize(w, h);
bloom.resolution.set(w * pr * 0.5, h * pr * 0.5);
camera.aspect = w / h; camera.updateProjectionMatrix();
partU.pr.value = pr * (h / 900);
gg.instanceCount = q === 'alta' ? MAXG : Math.floor(MAXG * (q === 'media' ? 0.5 : 0.3));
const rf = q === 'alta' ? 0.6 : (q === 'media' ? 0.4 : 0.3); lake.getRenderTarget().setSize(Math.round(w * pr * rf), Math.round(h * pr * rf));
g.boost = q === 'alta' ? 0 : 1; fakeBloom.visible = q !== 'alta';
bloom.enabled = q === 'alta';
};
g.size = size;
size();
g.ro = new ResizeObserver(size); g.ro.observe(host);

const frame = () => {
g.raf = 0;
if (this.dead || this.state.q === 'off') return;
const t = reduce ? 4.0 : (performance.now() - g.t0) / 1000;
const m = this.m;
m.x += (m.tx - m.x) * 0.045; m.y += (m.ty - m.y) * 0.045;
camera.position.set(m.x * 0.75 + Math.sin(t * 0.13) * 0.12, 1.55 + m.y * 0.3 + Math.sin(t * 0.21) * 0.05, 9 - Math.abs(m.x) * 0.15);
camera.lookAt(-0.6 + m.x * 0.35, 2.4 + m.y * 0.25, -13);
ndc.set(m.tx, m.ty);
ray.setFromCamera(ndc, camera);
if (m.has && ray.ray.intersectPlane(ground, hitG)) grassU.mouse.value.set(hitG.x, hitG.z); else grassU.mouse.value.set(99, 99);
if (m.has && ray.ray.intersectPlane(orbPlane, hitO)) partU.m3.value.copy(hitO); else partU.m3.value.set(0, -99, 0);
let gotT = false;
if (m.has && ray.ray.intersectPlane(ground, hitG) && hitG.z > -32 && hitG.distanceTo(camera.position) < 42) { curTgt.set(hitG.x, 0.55, hitG.z); gotT = true; }
else if (m.has && ray.ray.intersectPlane(orbPlane, hitO)) { curTgt.copy(hitO); gotT = true; }
curPos.lerp(curTgt, 0.2);
curAmt += ((gotT ? 1 : 0) - curAmt) * 0.06;
curL.position.copy(curPos); curL.intensity = 8 * curAmt;
curHalo.position.copy(curPos); curHalo.quaternion.copy(camera.quaternion); const cd = curPos.distanceTo(camera.position); curHalo.scale.setScalar(cd * 0.62); curInner.scale.setScalar(cd * 0.2);
curHalo.material.uniforms.amt.value = curAmt * (0.2 + Math.sin(t * 1.5) * 0.015);
curInner.position.copy(curPos); curInner.quaternion.copy(camera.quaternion); curInner.material.uniforms.amt.value = curAmt * (0.16 + Math.sin(t * 2.0) * 0.015);
curCore.visible = false;
grassU.cursor.value.copy(curPos); grassU.cAmt.value = curAmt;
lake.material.uniforms.cursor.value.copy(curPos); lake.material.uniforms.cAmt.value = curAmt;
const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
const moved = curPos.distanceTo(lastCur); lastCur.copy(curPos);
const spawn = curAmt > 0.15 ? Math.min(10, 1 + Math.floor(moved * 30)) : 0;
for (let k = 0; k < spawn; k++) {
const i = NORB + (tHead++ % (NT - NORB)), j = i * 3;
tPos[j] = curPos.x + (Math.random() - 0.5) * 0.15; tPos[j + 1] = curPos.y + (Math.random() - 0.5) * 0.15; tPos[j + 2] = curPos.z + (Math.random() - 0.5) * 0.15;
tVel[j] = (Math.random() - 0.5) * 0.035; tVel[j + 1] = Math.random() * 0.03 + 0.004; tVel[j + 2] = (Math.random() - 0.5) * 0.035;
tMax[i] = tLife[i] = 0.7 + Math.random() * 1.3;
}
for (let i = NORB; i < NT; i++) {
if (tLife[i] > 0) { const j = i * 3; tLife[i] -= dt; tVel[j] *= 0.96; tVel[j + 1] = tVel[j + 1] * 0.96 + 0.0007; tVel[j + 2] *= 0.96; tPos[j] += tVel[j]; tPos[j + 1] += tVel[j + 1]; tPos[j + 2] += tVel[j + 2]; tL[i] = Math.max(0, tLife[i] / tMax[i]); } else tL[i] = 0;
}
for (let i = 0; i < NORB; i++) {
const a = t * (1.4 + (i % 5) * 0.35) + i * 2.24, r = 0.5 + (i % 7) * 0.14, j = i * 3;
tPos[j] = curPos.x + Math.cos(a) * r; tPos[j + 1] = curPos.y + Math.sin(a * 0.7 + i) * r * 0.6; tPos[j + 2] = curPos.z + Math.sin(a) * r;
tL[i] = curAmt * (0.35 + 0.3 * Math.sin(t * 4.0 + i));
}
tGeo.attributes.position.needsUpdate = true; tGeo.attributes.aL.needsUpdate = true;
grassU.time.value = t; partU.time.value = t; lake.material.uniforms.time.value = t;
const br = 1 + Math.sin(t * 1.2) * 0.04;
orb.scale.setScalar(10 * (1 + (br - 1) * 0.15)); orb.rotateOnWorldAxis(spinAxis, Math.min(0.05, Math.max(0, t - lastSpin)) * 0.06); lastSpin = t; halo.quaternion.copy(camera.quaternion); halo.material.uniforms.amt.value = 0.06 + Math.sin(t * 1.2) * 0.005; auraBig.quaternion.copy(camera.quaternion); auraMid.quaternion.copy(camera.quaternion); auraBig.material.uniforms.amt.value = 0.17 + Math.sin(t * 0.7) * 0.01; auraMid.material.uniforms.amt.value = 0.28 + Math.sin(t * 1.1) * 0.015; fakeBloom.quaternion.copy(camera.quaternion); fakeBloom.material.uniforms.amt.value = 0.25 + Math.sin(t * 1.2) * 0.015; haloWide.quaternion.copy(camera.quaternion); haloWide.material.uniforms.amt.value = 0.07 + Math.sin(t * 0.8) * 0.005;
composer.render(); g.frames = (g.frames || 0) + 1;
if (!reduce && !document.hidden) g.raf = requestAnimationFrame(frame);
};
g.frame = frame;
g.wave = (nx, ny) => {
const t = (performance.now() - g.t0) / 1000;
ndc.set(nx, ny); ray.setFromCamera(ndc, camera);
if (ray.ray.intersectPlane(ground, hitG)) { grassU.wavePos.value.copy(hitG); grassU.waveT.value = t; }
if (ray.ray.intersectPlane(orbPlane, hitO)) { partU.wavePos.value.copy(hitO); partU.waveT.value = t; }
if (reduce) frame();
return ray.intersectObject(orb, true).length > 0;
};
g.onVis = () => { if (!document.hidden && !g.raf && !this.dead) g.raf = requestAnimationFrame(frame); };
document.addEventListener('visibilitychange', g.onVis);
cv.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); cancelAnimationFrame(g.raf); g.raf = 0; this.setState({ ready: false, err: 'Se perdió el contexto gráfico; recuperando…' }); });
cv.addEventListener('webglcontextrestored', () => { this.setState({ ready: true, err: '' }); g.size(); if (!g.raf) g.raf = requestAnimationFrame(frame); });
g.raf = requestAnimationFrame(frame);
this.setState({ ready: true });
},
setQ: function (q) {
this.setState({ q: q }, () => {
const g = this.g; if (!g) return;
g.size();
if (q !== 'off' && !g.raf) g.raf = requestAnimationFrame(g.frame);
});
}
  };
  window.BSScenes = { setup: makeHost(setupProto), panel: makeHost(panelProto) };
})();
