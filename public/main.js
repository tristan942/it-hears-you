import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as Rules from './rules.js';
import { makeEye, finalPass, HULL, hullTest } from './eye.js';
import { makeAudio } from './audio.js';
import { makeSignals, tuneBreath, BREATH } from './signals.js';
import { GAMES, simple } from './minigames.js';
import { makePanel } from './panel.js';
import { makeDirector, SCARES, HIT, FELT } from './director.js';
import { BADGES, record, empty } from './records.js';

const $ = id => document.getElementById(id), V = (x, y, z) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp;
const debug = new URLSearchParams(location.search).has('debug');
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(66, 1, .03, 60); camera.rotation.order = 'YXZ'; scene.add(camera);
scene.background = new THREE.Color(.0012, .0035, .0045); scene.fog = new THREE.FogExp2(scene.background.clone(), .11);
{ const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .11; p.dispose(); }
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .42, .55, .82), post = new ShaderPass(finalPass), pu = post.uniforms;
composer.addPass(new RenderPass(scene, camera)); const panelPass = new RenderPass(new THREE.Scene(), camera); panelPass.clear = false; panelPass.clearDepth = true; panelPass.enabled = false; composer.addPass(panelPass); composer.addPass(bloom); composer.addPass(new OutputPass()); composer.addPass(post);
let resScale = 1; function resize() { const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio, 1.5) * resScale; renderer.setPixelRatio(r); renderer.setSize(w, h, false); composer.setPixelRatio(r); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); panelPass.camera.aspect = w / h; panelPass.camera.updateProjectionMatrix(); pu.uAspect.value = w / h; }
addEventListener('resize', resize); resize();

// ---------- loading ----------
const manager = new THREE.LoadingManager(), tl = new THREE.TextureLoader(manager), gl = new GLTFLoader(manager);
manager.onProgress = (_, a, b) => { $('play').textContent = `Loading ${Math.round(a / b * 100)}%`; };
manager.onError = u => { $('play').textContent = 'A file is missing: ' + u.split('/').pop() + '. Reload to try again.'; };
const tex = (n, s = 1, srgb) => { const t = tl.load('/textures/' + n + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(s); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const pbr = (n, s, o = {}) => { const arm = tex(n + '_arm', s); return new THREE.MeshStandardMaterial({ map: tex(n + '_diff', s, true), normalMap: tex(n + '_nor', s), roughnessMap: arm, metalnessMap: arm, metalness: 1, roughness: 1, ...o }); };
const glow = (c, i) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: i, roughness: .4 });
const mats = {
  paint: pbr('green_metal_rust', 1.1, { color: 0x8d9a92 }), steel: pbr('rusty_metal_02', 2.2, { color: 0x6c7274 }), floor: pbr('metal_grate_rusty', 1.4), rust: pbr('rusty_metal_02', 1.5), leather: pbr('brown_leather', 1.8, { metalness: 0, color: 0x6b5a4c }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: .75 }), brass: new THREE.MeshStandardMaterial({ color: 0x8a6a34, metalness: 1, roughness: .38 }), dark: new THREE.MeshStandardMaterial({ color: 0x0d0f10, roughness: .5, metalness: .3 }), red: pbr('rusty_painted_metal', 2, { color: 0xb3221a, metalness: .2 }),
  dial: new THREE.MeshStandardMaterial({ color: 0xb9ad8a, roughness: .5, emissive: 0x5c5233, emissiveIntensity: .16 }), glowgreen: glow(0x37ff8a, .1), glowamber: glow(0xffa030, .1), glowred: glow(0xff2a18, 2.2), wireR: new THREE.MeshStandardMaterial({ color: 0x5a0f0c, roughness: .6 }), wireY: new THREE.MeshStandardMaterial({ color: 0x6d5a14, roughness: .6 }) };

const cabin = new THREE.Group(), outside = new THREE.Group(), monster = new THREE.Group(); scene.add(cabin, outside, monster);
const parts = {}, loadGL = u => gl.loadAsync(u).then(g => g.scene);
const shadows = o => o.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
const prop = async (n, p, ry = 0, s = 1, parent = cabin) => { const o = await loadGL(`/props/${n}/${n}.gltf`); o.position.copy(p); o.rotation.y = ry; o.scale.setScalar(s); shadows(o); parent.add(o); return o; };

// skin: the sculpt's painted colours plus close-up pores, wrapped from three sides so nothing stretches
const uSkin = { uHull: HULL, uT: { value: 0 }, uPore: { value: null }, uSwim: { value: 1 } };
function skinMaterial(o) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, metalness: 0, clearcoat: .55, clearcoatRoughness: .22, envMapIntensity: .6, ...o });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, uSkin);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP, vSN, vHW; uniform float uT, uSwim;').replace('#include <project_vertex>', '#include <project_vertex>\nvHW=(modelMatrix*vec4(transformed,1.)).xyz;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP=position; vSN=normal; float sw=max(0.,-position.z-1.2)*uSwim; transformed.x+=sin(position.z*.55+uT*1.7)*.055*sw; transformed.y+=sin(position.z*.4+uT*1.1)*.02*sw;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP, vSN, vHW; uniform sampler2D uPore; uniform float uHull;').replace('void main() {', 'void main() { ' + hullTest('vHW'))
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 b=pow(abs(normalize(vSN+1e-4)),vec3(4.)); b/=b.x+b.y+b.z; vec3 d=vec3(0.); for(int i=0;i<2;i++){ float k=i==0?1.3:4.1; vec2 x=texture2D(uPore,vSP.zy*k).xy*2.-1., y=texture2D(uPore,vSP.xz*k).xy*2.-1., z=texture2D(uPore,vSP.xy*k).xy*2.-1.;
          d+=(vec3(0.,x.y,x.x)*b.x+vec3(y.x,0.,y.y)*b.y+vec3(z.xy,0.)*b.z)*(i==0?.75:.5); } normal=normalize(normal+mat3(viewMatrix)*d*.9); }`)
      .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = normalize(mix(nonPerturbedNormal, normal, .6));'); };
  return m;
}

async function load() {
  uSkin.uPore.value = tex('rock_pitted_mossy_nor');
  const [cab, mon] = await Promise.all([loadGL('/models/cabin.glb'), loadGL('/models/monster.glb')]);
  cab.traverse(o => { if (o.isMesh) { o.material = mats[o.material.name] || mats.steel; o.castShadow = o.receiveShadow = true; } parts[o.name] = o; }); cabin.add(cab);
  for (const k in parts) if (parts[k].isObject3D) parts[k].userData.q = parts[k].quaternion.clone();
  const skin = skinMaterial({ side: THREE.DoubleSide }), flesh = skinMaterial({ side: THREE.DoubleSide, roughness: .5 }), tooth = new THREE.MeshPhysicalMaterial({ vertexColors: true, color: 0xa89f8c, roughness: .24, clearcoat: .8, clearcoatRoughness: .1, emissive: 0x2a1c10, emissiveIntensity: .06 });
  tooth.onBeforeCompile = s => { s.uniforms.uHull = HULL; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW;').replace('#include <project_vertex>', '#include <project_vertex>\nvHW=(modelMatrix*vec4(transformed,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW; uniform float uHull;').replace('void main() {', 'void main() { ' + hullTest('vHW')); };
  mon.traverse(o => { parts[o.name] = o; if (o.isMesh) { o.material = /teeth/.test(o.name) ? tooth : /fins/.test(o.name) ? flesh : skin; o.frustumCulled = false; } });
  parts.eye = makeEye(.78); parts.eyePivot.add(parts.eye.mesh); monster.add(mon);
  await Promise.all([
    prop('power_box_01', V(-1.205, 1.3, -.93), Math.PI / 2, 1.15), prop('small_lpg_tank', V(-1.0, .795, .62), .6, .82).then(o => parts.tank = o), prop('korean_fire_extinguisher_01', V(.98, .345, 1.22), -2.2, .9),
    prop('vintage_radio_transceiver', V(-.66, .765, -1.36), .25, .8), prop('metal_toolbox', V(.42, .35, -.35), .5, .95), prop('medical_box', V(-1.0, .42, .95), Math.PI / 2, .7), prop('screwdriver', V(.2, .36, -.2), .9, 1).then(o => { o.rotation.z = Math.PI / 2; }),
    prop('caged_hanging_light', V(0, 2.02, -.15), Math.PI / 2, .62).then(o => { parts.lamp = o; o.traverse(m => { m.castShadow = false; }); }), prop('pipe_wrench', V(.24, -.3, -.42), 0, .75, camera).then(o => parts.wrench = o)]);
  buildOutside();
}

// ---------- lights ----------
const red = new THREE.PointLight(0xff2412, 2.2, 5, 1.8); red.position.set(.2, 2.15, .9); cabin.add(red);
const warm = new THREE.PointLight(0xffc587, 0, 6, 1.7); warm.position.set(0, 1.95, -.15); warm.castShadow = true; warm.shadow.mapSize.set(512, 512); warm.shadow.bias = -.004; cabin.add(warm);
const torch = new THREE.SpotLight(0xfff0d8, 7, 9, .46, .75, 1.5), torchT = new THREE.Object3D(); torch.position.set(.16, .13, 0); torchT.position.set(0, -.02, -2); torch.target = torchT; torch.castShadow = true; torch.shadow.mapSize.set(1024, 1024); torch.shadow.bias = -.0008; torch.shadow.camera.near = .12; camera.add(torch, torchT);
const desk = new THREE.PointLight(0x47ff9a, 0, 2.2, 2); desk.position.set(0, 1.0, -1.2); cabin.add(desk);
const lampL = V(-.95, .3, -2.05), lampR = V(.95, .1, -2.0), beams = [lampL, lampR].map((p, i) => { const s = new THREE.SpotLight(0xbfeaff, 40, 26, .5, .7, 1.45); s.position.copy(p); s.target.position.set(i ? 1.1 : -1.1, .5, -9); scene.add(s, s.target); return s; });
const sideL = [-1, 1].map(s => { const p = new THREE.SpotLight(0xa8dcff, 16, 9, 1.15, .6, 1.5); p.position.set(s * 1.62, .75, -.35); p.target.position.set(s * 4, 2, -.35); scene.add(p, p.target); return p; });

// ---------- outside ----------
let snow, snowV, steam, bubbles, flood; const windows = {};
const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.35, '#fff6'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const points = (n, size, color, op, parent) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ size, color, map: soft, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); p.frustumCulled = false; parent.add(p); return p; };
function buildOutside() {
  const g = new THREE.PlaneGeometry(60, 60, 160, 160).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, -1.15 + .28 * Math.sin(x * .7 + Math.sin(z * .5)) * Math.cos(z * .6) + .09 * Math.sin(x * 2.3 + z * 1.7) + .5 * Math.max(0, Math.hypot(x, z) - 8) * .12); }
  g.computeVertexNormals(); outside.add(new THREE.Mesh(g, pbr('coast_sand_01', 22, { color: 0x6d7a78, metalness: 0 })));
  const rock = pbr('rock_pitted_mossy', 2, { color: 0x56605e, metalness: 0 }); // scattered boulders
  for (let i = 0; i < 34; i++) { const a = rnd(0, 6.28), d = rnd(4, 15), s = rnd(.25, 1.5), q = new THREE.IcosahedronGeometry(1, 5), k = q.attributes.position, o = rnd(0, 99); for (let j = 0; j < k.count; j++) { const v = V().fromBufferAttribute(k, j), n = 1 + .22 * Math.sin(v.x * 3 + o) * Math.cos(v.y * 2.7 + o) + .1 * Math.sin(v.z * 7 + v.x * 5 + o); k.setXYZ(j, v.x * n, v.y * n * .7, v.z * n); } q.computeVertexNormals(); const m = new THREE.Mesh(q, rock); m.position.set(Math.cos(a) * d, -1.2 + s * .2, Math.sin(a) * d); m.scale.setScalar(s); m.rotation.y = o; outside.add(m); }
  snow = points(1600, .035, 0x9fc4cc, .55, scene); snowV = []; const s = snow.geometry.attributes.position; for (let i = 0; i < s.count; i++) { resetSnow(s, i); snowV.push(rnd(.02, .09), rnd(0, 6.28)); }
  bubbles = points(90, .05, 0xbfe4ea, .5, outside); bubbles.geometry.attributes.position.array.fill(-99);
  steam = points(160, .16, 0xc9d2d0, .1, cabin); steam.userData = { life: new Float32Array(160).fill(-1), v: Array.from({ length: 160 }, () => V()) }; steam.geometry.attributes.position.array.fill(-99);
  flood = points(2400, .045, 0x9fc8cc, .5, scene); flood.n = 2400; flood.life = new Float32Array(2400).fill(-9); flood.v = Array.from({ length: 2400 }, () => V()); flood.geometry.attributes.position.array.fill(-99);
  for (const b of beams) { const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 9, 40, 1, true).translate(0, -4.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { p: { value: 1 } }, vertexShader: 'varying float h; varying vec3 n,v; void main(){ h=-position.y/9.; vec4 q=modelViewMatrix*vec4(position,1.); v=normalize(-q.xyz); n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*q; }', fragmentShader: 'varying float h; varying vec3 n,v; uniform float p; void main(){ float f=pow(abs(dot(normalize(n+1e-5),normalize(v))),2.); gl_FragColor=vec4(vec3(.28,.5,.56)*f*pow(clamp(1.-h,0.,1.),2.2)*smoothstep(0.,.05,h)*.11*p,1.); }' }));
    cone.position.copy(b.position); cone.quaternion.setFromUnitVectors(V(0, -1, 0), b.target.position.clone().sub(b.position).normalize()); scene.add(cone); b.userData.cone = cone; }
  for (const [k, pos, ry, r] of [['front', V(0, 1.43, -1.76), 0, .6], ['left', V(-1.36, 1.5, -.35), Math.PI / 2, .24], ['right', V(1.36, 1.5, -.35), -Math.PI / 2, .24]]) {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const t = new THREE.CanvasTexture(c);
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: true })); m.position.copy(pos); m.rotation.y = ry; scene.add(m);
    windows[k] = { mesh: m, c, t, n: V(0, 0, -1).applyAxisAngle(V(0, 1, 0), ry), pos, hits: 0 }; drawGlass(windows[k]); }
}
const resetSnow = (s, i) => { const a = rnd(0, 6.28), d = rnd(2.5, 11); s.setXYZ(i, Math.cos(a) * d, rnd(-1, 4.5), Math.sin(a) * d); };
function drawGlass(w) { // scratches and dirt, plus a new set of cracks for every slam
  const g = w.c.getContext('2d'); if (!w.hits) { g.clearRect(0, 0, 1024, 1024); const r = g.createRadialGradient(512, 512, 330, 512, 512, 512); r.addColorStop(0, '#0b141200'); r.addColorStop(1, '#0b1412b0'); g.fillStyle = r; g.fillRect(0, 0, 1024, 1024); g.strokeStyle = '#cfe0dc0d'; for (let i = 0; i < 70; i++) { const x = rnd(0, 1024), y = rnd(0, 1024); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-120, 120), y + rnd(-60, 60)); g.stroke(); } }
  else { const x0 = rnd(330, 700), y0 = rnd(330, 700), n = 15, rays = []; g.lineCap = 'round';
    for (let i = 0; i < n; i++) { let a = i / n * 6.28 + rnd(-.15, .15), x = x0, y = y0; const pts = [[x, y]]; for (let j = 0; j < 14; j++) { a += rnd(-.2, .2); const L = rnd(16, 48); x += Math.cos(a) * L; y += Math.sin(a) * L; pts.push([x, y]); } rays.push(pts); }
    for (const [off, col, wd] of [[2, '#000000b0', 3.4], [0, '#dff6f5d0', 1.6]]) { g.strokeStyle = col; for (const p of rays) for (let j = 1; j < p.length; j++) { g.lineWidth = wd * (1.5 - j / 14); g.beginPath(); g.moveTo(p[j - 1][0] + off, p[j - 1][1] + off); g.lineTo(p[j][0] + off, p[j][1] + off); g.stroke(); }
      g.lineWidth = wd * .6; for (const j of [2, 4, 7, 11]) for (let i = 0; i < n; i++) if ((i * 7 + j) % 5) { const a = rays[i][j], b = rays[(i + 1) % n][j]; g.beginPath(); g.moveTo(a[0] + off, a[1] + off); g.lineTo(b[0] + off, b[1] + off); g.stroke(); } }
    g.fillStyle = '#e9ffff30'; g.beginPath(); g.arc(x0, y0, 26, 0, 7); g.fill(); }
  w.t.needsUpdate = true; }

const panel = makePanel(mats, scene.environment); panelPass.scene = panel.scene; panelPass.camera = panel.camera; resize();

// ---------- stations ----------
const ST = {
  power: { at: V(-1.14, 1.3, -.93), name: 'Breaker panel', todo: 'Reset the breakers', hint: 'Power is back.' },
  valve: { at: V(.93, 1.25, -.95), name: 'Burst pipe', todo: 'Close the burst pipe', hint: 'The leak has stopped.' },
  oxygen: { at: V(-1.0, 1.08, .62), name: 'Oxygen tank', todo: 'Fit the oxygen tank', hint: 'You are using air more slowly.' },
  pump: { at: V(.78, 1.02, .62), name: 'Ballast pump', todo: 'Pump out the ballast', hint: 'You are light enough to float.' },
  engine: { at: V(0, .9, -1.28), name: 'Engine lever', todo: 'Start the engine', hint: '' } };

// ---------- input ----------
const keys = new Set(); let yaw = 0, pitch = 0, mouse = false, audio = null, state = 'menu';
const stored = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } }, store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const settings = { vol: .8, sens: 1, bright: 1, gfx: 'high', level: 'normal', hideFace: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, ...stored('trench') };
const APPLY = { vol: v => audio?.setVolume(v), bright: v => { renderer.toneMappingExposure = 1.25 * v; }, gfx: v => { resScale = { low: .6, mid: .8, high: 1 }[v] ?? 1; const n = { low: 512, mid: 1024, high: 2048 }[v] ?? 1024; if (torch.shadow.mapSize.x !== n) { torch.shadow.mapSize.set(n, n); torch.shadow.map?.dispose(); torch.shadow.map = null; } resize(); },
  full: v => { if (window.desktop) desktop.fullscreen(v); else if (v !== !!document.fullscreenElement) (v ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => { $('full').checked = false; }); } };
for (const k of ['vol', 'sens', 'bright', 'gfx', 'level', 'noHold', 'calm', 'easy', 'flip', 'full', 'pip', 'hideFace']) { const el = $(k), box = el.type === 'checkbox'; if (box) el.checked = !!settings[k]; else el.value = settings[k];
  el.oninput = () => { settings[k] = box ? el.checked : el.type === 'range' ? +el.value : el.value; store('trench', settings); APPLY[k]?.(settings[k]); if (state === 'pause') frame(.001); }; if (k !== 'full' || (window.desktop && settings.full)) APPLY[k]?.(settings[k]); }
document.addEventListener('fullscreenchange', () => { $('full').checked = settings.full = !!document.fullscreenElement; });
addEventListener('keydown', e => { if (state !== 'play') { if (e.code === 'Escape' && !e.repeat) document.querySelector('.screen:not([hidden]) :is([data-back],#camBack,#resume)')?.click(); return; } if (!e.repeat) { if (e.code === 'KeyE' || e.code === 'Enter') hand.click = true; if (e.code === 'KeyQ') drop(); if (e.code === 'KeyC' && cam.keep && !cam.stop && !cam.busy) $('camOn').onclick(); const d = /^(?:Digit|Numpad)([1-4])$/.exec(e.code); if (d) hand.digit = +d[1]; } keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.code === 'Escape' && !document.pointerLockElement) pause(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); mouse = false; if (state === 'play') pause(); });
addEventListener('contextmenu', e => { if (state === 'play') e.preventDefault(); });
$('c').addEventListener('pointerdown', e => { if (state !== 'play') return; lock(); if (e.button) drop(); else mouse = hand.click = true; }); addEventListener('pointerup', () => { mouse = false; });
addEventListener('pointermove', e => { if (state !== 'play' || performance.now() - lockedAt < 120) return; if (job && !job.easy) { hand.x = clamp(hand.x + clamp(e.movementX, -150, 150) * .0019 * settings.sens, -.8, .8); hand.y = clamp(hand.y - clamp(e.movementY, -150, 150) * .0019 * settings.sens, -.49, .49); return; } if (!(document.pointerLockElement || mouse)) return; yaw -= clamp(e.movementX, -150, 150) * .0021 * settings.sens; pitch = clamp(pitch - clamp(e.movementY, -150, 150) * .0021 * settings.sens * (settings.flip ? -1 : 1), -1.1, 1.1); });
const lock = () => { try { $('c').requestPointerLock?.()?.catch?.(() => {}); } catch {} };
let lockedAt = 0; // browsers can report one big jump as the mouse is captured, so the first moments are ignored
document.addEventListener('pointerlockchange', () => { lockedAt = performance.now(); if (!document.pointerLockElement && state === 'play' && !debug) pause(); });

// ---------- controller ----------
// Held buttons become the matching keys; presses act once. In menus the stick or pad moves the focus and A picks.
const pad = { was: [], on: false }, PADKEY = { 0: 'KeyE', 6: 'Space', 7: 'KeyE' };
function controller(dt) {
  const p = [...(navigator.getGamepads?.() ?? [])].find(Boolean); if (!p || !document.hasFocus()) return; const b = p.buttons.map(x => x.pressed || x.value > .4), hit = i => b[i] && !pad.was[i], dead = v => Math.abs(v) < .16 ? 0 : v * Math.abs(v), [lx, ly, rx, ry] = [0, 1, 2, 3].map(i => dead(p.axes[i] ?? 0)), x = Math.abs(lx) > Math.abs(rx) ? lx : rx, y = Math.abs(ly) > Math.abs(ry) ? ly : ry;
  if (state === 'play') { for (const i in PADKEY) if (b[i] !== !!pad.was[i]) b[i] ? keys.add(PADKEY[i]) : keys.delete(PADKEY[i]); if (hit(0) || hit(7)) hand.click = true; if (hit(1)) drop();
    if (job && !job.easy) { hand.x = clamp(hand.x + x * dt * 1.5 * settings.sens, -.8, .8); hand.y = clamp(hand.y - y * dt * 1.5 * settings.sens, -.49, .49); } else { yaw -= x * dt * 2.4 * settings.sens; pitch = clamp(pitch - y * dt * 1.8 * settings.sens * (settings.flip ? -1 : 1), -1.1, 1.1); } if (hit(9)) pause(); }
  else { const step = (hit(13) || (y > .4 && !pad.y) ? 1 : 0) - (hit(12) || (y < -.4 && !pad.y) ? 1 : 0), f = [...document.querySelectorAll('.screen:not([hidden]) :is(button,input,select)')].filter(e => !e.disabled && e.offsetParent); pad.y = Math.abs(y) > .2; const at = f.indexOf(document.activeElement), e = f[at];
    if (step && f.length) f[(at + step + f.length) % f.length].focus(); const side = hit(15) - hit(14);
    if (side && e && (e.type === 'range' || e.tagName === 'SELECT')) { if (e.type === 'range') side > 0 ? e.stepUp() : e.stepDown(); else e.selectedIndex = clamp(e.selectedIndex + side, 0, e.length - 1); e.dispatchEvent(new Event('input')); } if (hit(0) && e) e.click(); if (hit(1)) document.querySelector('.screen:not([hidden]) :is([data-back],#camBack,#resume)')?.click(); }
  pad.was = b; }

// ---------- repairs ----------
// hand = where your hand is on the panel. job = the minigame you have open; its progress is kept in jobs when you walk away.
const hand = { x: 0, y: 0, down: false, pressed: false, key: false, digit: 0, beats: 0, phase: 0, beatLen: 1, click: false }; let job = null, jobs = {}, upset = 0, jolt = 0, slips = 0, dark = 0, burst = false, bluffed = false; // dark = seconds the lights stay out
function drop() { if (!job) return; job = null; mouse = false; hand.down = false; }
function pickUp(s) { const easy = $('easy').checked, g2 = jobs[s] ??= easy ? simple(ST[s].name) : GAMES[s](Math.random); job = { s, g: g2, easy }; hand.x = hand.y = 0; hand.armed = easy; if (!easy) panel.open(s, g2); audio.ratchet(.1, 0); }
const SOUND = { grab: () => audio.ratchet(.08), connect: () => audio.clank(.12), drop: () => audio.ratchet(.05), spark: () => { audio.spark(); slip(); }, shudder: () => audio.creak(.5, 0), kick: () => { audio.clank(.7); slip(); }, stroke: () => { audio.clank(.12); audio.ratchet(.1); }, miss: () => { audio.clank(.75); slip(); }, wrong: () => { audio.spark(); audio.clank(.5); slip(); }, round: () => audio.clank(.12) };
const LOOP = { hiss: [.45, () => audio.hiss()], tick: [.06, () => audio.ratchet(.05)], squeal: [.35, () => { audio.creak(.5, 0); loudly(); }], grind: [.2, () => { audio.clank(.3); audio.ratchet(.25); loudly(); }], screw: [.3, () => audio.ratchet(.07)], lever: [.4, () => audio.creak(.12, 0)] };
const loudly = () => { upset = Math.max(upset, 1.5); if (subT < 1) say('Too loud.', 1.5); }, slip = () => { upset = 3; jolt = 1; slips++; say('That was loud.', 2); };
function repair(dt) { // one frame of the open minigame; returns what the rules need
  const q = hand; if (keys.has('ArrowLeft')) q.x = Math.max(-.8, q.x - dt * .8); if (keys.has('ArrowRight')) q.x = Math.min(.8, q.x + dt * .8); if (keys.has('ArrowUp')) q.y = Math.min(.49, q.y + dt * .8); if (keys.has('ArrowDown')) q.y = Math.max(-.49, q.y - dt * .8);
  q.key = keys.has('KeyE') || keys.has('Enter'); if (!mouse && !q.key) q.armed = true; q.key &&= q.armed; q.down = q.armed && (mouse || q.key); q.pressed = q.click && q.armed; /* the press that opened the panel does not count */ q.beatLen = 60 / pulse; q.phase = Math.min(.999, (time - beatT) / q.beatLen);
  const r = job.g.update(dt, q); q.digit = 0; const hot = job.g.hot ? job.g.hot.x + ',' + job.g.hot.y : ''; if (hot !== job.hot) { if (hot && !q.down) audio.ratchet(.025); job.hot = hot; } 
  for (const e of r.ev) { if (e.startsWith('tone')) audio.tone(+e[4]); else if (SOUND[e]) SOUND[e](); else if ((next.loop = (next.loop ?? 0) - dt) < 0) { next.loop = LOOP[e][0]; LOOP[e][1](); } }
  if (job.s === 'valve' && r.active && !r.ev.length && (next.loop = (next.loop ?? 0) - dt) < 0) { next.loop = .25; audio.ratchet(.07); }
  return { station: r.active || job.g.progress >= 1 ? job.s : null, progress: job.g.progress, loud: r.loud, bang: r.bang };
}

// ---------- game ----------
let g, pulse = 68, baseline = 68, beatT = 0, beat = 0, shake = 0, hit = 0, fear = 0, time = 0, next = {}, tool = 0, trace = [], marks = [], subT = 0, M, held = 0, endT = 0, workT = 0, lean = 0;
const signal = { live: null }; // the webcam section below sets live = { pulse, baseline, holding, lost } once your resting pulse is known
const say = (t, s = 4) => { $('sub').textContent = t; subT = s; };
function start() {
  audio ??= makeAudio(); audio.resume(); audio.setVolume(+$('vol').value);
  g = Rules.newGame({ noHold: $('noHold').checked, level: settings.level }); pulse = signal.live?.pulse ?? 68; baseline = signal.live?.baseline ?? 68; yaw = pitch = shake = hit = fear = held = endT = 0; trace = []; marks = []; next = { drip: 2, creak: 6, moan: 12, amb: 5, breath: 1, scare: 14, alarm: 1 }; scared.clear(); resetWorld();
  for (const w of Object.values(windows)) { w.hits = 0; drawGlass(w); w.mesh.visible = true; }
  M = { d: 14, x: -9, y: 0, jaw: .12, lid: .9, pupil: .4, side: 'front', look: V(), lookT: 0, blink: 3, blinkV: 0, pass: 0 }; keys.clear(); mouse = hand.click = false; job = null; jobs = {}; upset = jolt = slips = 0;
  show(null); $('hud').hidden = false; pu.uBlack.value = 1; pu.uRed.value = 0; state = 'play'; lock(); $('c').focus?.();
  say('Depth 10,935 metres. Everything is broken. Work quietly.', 6);
}
// screens: show(id) opens one and puts the focus on its first button; Back returns to the screen you came from
let came = [];
function show(id, back) { const now = document.querySelector('.screen:not([hidden])'); $('hud').hidden = !!id; for (const e of document.querySelectorAll('.screen')) e.hidden = e.id !== id; if (!id || ['menu', 'pause', 'end'].includes(id)) came = []; else if (!back && now) came.push([now.id, document.activeElement]); lookNow(); if (id) ($(id).querySelector('button:not([disabled],[hidden])') ?? $(id)).focus(); }
const goBack = () => { const [id, el] = came.pop() ?? [state === 'pause' ? 'pause' : state === 'end' ? 'end' : 'menu']; show(id, true); el?.focus?.(); };
for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { if (b.dataset.go === 'records') drawRecords(); show(b.dataset.go); }; for (const b of document.querySelectorAll('[data-back]')) b.onclick = goBack;
for (const b of document.querySelectorAll('[data-menu]')) b.onclick = toMenu; for (const b of document.querySelectorAll('[data-quit]')) { b.hidden = !window.desktop; b.onclick = () => desktop.quit(); }
function toMenu() { drop(); g = null; state = 'menu'; shake = hit = fear = held = endT = lean = upset = jolt = 0; say('', 0); $('hud').hidden = true; pu.uRed.value = 0; pu.uBlack.value = 1; for (const w of Object.values(windows)) { w.hits = 0; drawGlass(w); w.mesh.visible = true; } resetWorld(); audio?.resume(); show('menu'); }
const LEVEL = { easy: 'Easy', normal: 'Normal', nightmare: 'Nightmare' }, clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function drawRecords() { const r = { ...empty(), ...stored('trench-records') }; $('rtext').textContent = r.dives ? `${r.dives} ${r.dives === 1 ? 'dive' : 'dives'}, ${r.escapes} ${r.escapes === 1 ? 'escape' : 'escapes'}. ${Object.keys(LEVEL).filter(k => r.best[k]).map(k => `Best on ${LEVEL[k]}: ${clock(r.best[k])}.`).join(' ')}` : 'Nothing yet. Finish a dive and it shows up here.';
  $('badges').replaceChildren(...Object.entries(BADGES).map(([k, [n, how]]) => { const li = document.createElement('li'), b = document.createElement('b'), has = r.badges.includes(k); b.textContent = n; li.append(b, has ? 'Earned. ' + how + '.' : how + '.'); li.className = has ? '' : 'no'; return li; })); }
function inside(v) { for (const o of cabin.children) if (!o.isLight) o.visible = v; outside.visible = v; for (const b of beams) b.userData.cone.visible = v; for (const w of Object.values(windows)) w.mesh.visible = v; } // lights stay: changing how many there are makes the game stutter
function resetWorld() { HULL.value = 1; burst = bluffed = false; dark = 0; inside(true); outside.position.y = 0; flood.life.fill(-9); flood.geometry.attributes.position.array.fill(-99); flood.geometry.attributes.position.needsUpdate = true; }
function pause() { if (state !== 'play') return; state = 'pause'; audio.suspend(); document.exitPointerLock?.(); show('pause'); }
$('play').onclick = start; $('again').onclick = start; $('quit').onclick = start; $('resume').onclick = () => { show(null); hand.click = mouse = false; audio.resume(); state = 'play'; lock(); };
// It tries every scare once, then leans on whatever moves your real pulse most. Without a live pulse it just picks at random.
const director = makeDirector(), KNOWS = { ram: 'It knows what that sound does to you.', dark: 'It knows you hate the dark.', breath: 'It knows you can feel it behind you.', face: 'It knows you are afraid to look.' };
const scare = { ram() { audio.slam(.55); audio.creak(.4, rnd(-.8, .8)); shake = Math.max(shake, .75); dark = Math.max(dark, .45); if (subT < 1) say('[Something hits the hull]', 2); if (job && !job.easy && !hand.down && !$('calm').checked) { hand.x = clamp(hand.x + rnd(-.1, .1), -.8, .8); hand.y = clamp(hand.y + rnd(-.08, .08), -.49, .49); } },
  dark() { dark = 4; audio.switchOff(); audio.growl(rnd(-.8, .8), .4, 3.5); if (subT < 1) say('[The lights die]', 2); },
  breath() { audio.behind(Math.random() < .5 ? -.8 : .8); if (subT < 1) say('[Something breathes behind you]', 3); },
  face() { const f = camera.getWorldDirection(V()); M.peekSide = Object.keys(windows).sort((a, b) => windows[b].pos.clone().sub(camera.position).normalize().dot(f) - windows[a].pos.clone().sub(camera.position).normalize().dot(f))[0]; M.peek = 1.5; M.pass = 0; M.d = 2.2; M.x = M.y = 0; audio.slam(.8); audio.screech(.45); shake = Math.max(shake, .9); } };
function frighten() { const s = director.next(); director.begin(s.kind, time); scare[s.kind](); if (s.learned && !scared.has(s.kind)) { scared.add(s.kind); say(KNOWS[s.kind], 4); } }
const scared = new Set(), sideX = () => ({ left: -.9, right: .9 })[M.side] || 0;

function on(ev) {
  const [k, s] = ev.split(':'); const at = t => marks.push([g.t, t]);
  if (k === 'fixed') { drop(); audio.switchOn(); say('Fixed. ' + ST[s].hint); at(ST[s].name); if (s === 'power') audio.clank(.4); if (s !== 'engine' && Rules.fixedCount(g) === 4) { say('It knows you are leaving. Start the engine.', 6); audio.klaxon(); dark = .8; } }
  if (k === 'gasp') { audio.gasp(); say('You gasp for air.', 2); }
  if (k === 'pass') { M.pass = 7; M.side = 'front'; M.x = -7; audio.growl(-.6, .35, 5); say('Something just swam past the window.', 4); }
  if (k === 'approach') { director.stop(time); M.side = g.side; M.d = 8; M.x = 0; M.peek = 0; bluffed = false; dark = 1.4; next.drum = .4; audio.clicks(sideX(), .3); next.amb = 1.4; say(g.visits === 1 ? 'It heard you. Stop working.' : 'It is coming back.', 4); at('It came'); }
  if (k === 'window') { drop(); hand.click = false; audio.growl(sideX(), .6, 4); say(g.noHold ? 'Stay still.' : '', 3); M.lid = 0; }
  if (k === 'leaving') { audio.moan(); say('It is leaving.', 3); }
  if (k === 'attack') { drop(); audio.screech(1); say('', 0); at('It attacked'); M.struck = false; director.begin('hit', time); next.scare = Math.max(next.scare, 15); }
  if (k === 'dead') { state = 'ending'; document.exitPointerLock?.(); if (g.cause === 'eaten') { audio.slam(1); audio.crack(); audio.flood(); hit = 1; shake = 1.5; dark = 99; windows.front.mesh.visible = false; for (let i = 0; i < flood.n; i++) flood.life[i] = rnd(-.9, 0); } else audio.gasp(); }
  if (k === 'won') { state = 'ending'; document.exitPointerLock?.(); audio.slam(.7); say('The engine starts. Hold on.', 4); at('You escaped'); }
}

function end() {
  state = 'end'; $('hud').hidden = true; const won = g.phase === 'won';
  const done = record(stored('trench-records'), { won, level: g.level, time: g.t, hit: g.hits, slips, visits: g.visits, rise: Math.max(...trace.map(p => p[1])) - baseline, easy: $('easy').checked }); store('trench-records', done.records); $('new').replaceChildren(...[...(done.best ? ['Best time on ' + LEVEL[g.level]] : []), ...done.fresh.map(k => 'New badge: ' + BADGES[k][0])].flatMap((t, i) => { const b = document.createElement('b'); b.textContent = t; return i ? ['. ', b] : [b]; }));
  $('etitle').textContent = won ? 'You made it out' : g.cause === 'air' ? 'You ran out of air' : 'It got in';
  $('etext').textContent = `${LEVEL[g.level]}. ${clock(g.t)} at the bottom. ${Rules.fixedCount(g)} of 5 systems fixed. It came to the window ${g.visits} ${g.visits === 1 ? 'time' : 'times'}.`;
  const c = $('graph'), x = c.getContext('2d'), W = c.width, H = c.height, lo = Math.min(...trace.map(p => p[1])) - 6, hi = Math.max(...trace.map(p => p[1])) + 14, X = t => t / g.t * (W - 20) + 10, Y = b => H - 34 - (b - lo) / (hi - lo) * (H - 80);
  x.clearRect(0, 0, W, H); x.font = '24px Bahnschrift, sans-serif'; let lastX = -999;
  for (const [t, n] of marks) if (/It /.test(n)) { x.fillStyle = /attacked/.test(n) ? '#ff6a55' : '#f0a35a'; x.fillRect(X(t), 30, 2, H - 60); if (X(t) - lastX > 170 && X(t) < W - 150) { x.fillText(n, X(t) + 8, 48); lastX = X(t); } }
  x.strokeStyle = '#dfe6df'; x.lineWidth = 4; x.lineJoin = 'round'; x.beginPath(); trace.forEach(([t, b], i) => i ? x.lineTo(X(t), Y(b)) : x.moveTo(X(t), Y(b))); x.stroke();
  const top = trace.reduce((a, b) => b[1] > a[1] ? b : a, [0, 0]); $('gtext').textContent = `${signal.live && !cam.fake ? 'Your' : 'Simulated'} heartbeat for the whole dive. It peaked at ${Math.round(top[1])} beats a minute.`;
  const f = director.ranked(), top3 = f.filter(r => r.rise >= FELT).slice(0, 3); $('fears').textContent = !f.length ? '' : top3.length ? `It learned what gets to you: ${top3.map(r => `${SCARES[r.kind] ?? HIT} (+${Math.round(r.rise)})`).join(', ')}. That is how many beats a minute your heart rose after each one.` : 'It tried to scare you, but nothing raised your pulse by much.'; show('end');
}

// ---------- webcam ----------
// cam.stop is set while the camera runs. Nothing is stored: readings live in this page and end with it.
const cam = { stop: null, sig: null, hint: '', busy: false, fake: false }, fakecam = new URLSearchParams(location.search).has('fakecam');
const camSay = t => { if ($('camState').textContent !== t) $('camState').textContent = t; };
function camUi() { $('camNotes').hidden = !!cam.stop; $('camOn').hidden = !!cam.stop || !!cam.none; $('camOn').disabled = cam.busy; $('camOff').hidden = !cam.stop; $('camView').hidden = !cam.stop || !cam.fake; $('camPic').hidden = !cam.stop || cam.fake; $('camLive').hidden = $('camTest').hidden = !cam.stop; lookNow(); }
function lookNow() { const corner = !!cam.stop && !cam.fake && !!settings.pip && $('cam').hidden; $('pipView').hidden = !corner || !$('pipView').hasAttribute('src'); cam.stop?.look?.(corner || !$('cam').hidden, settings.hideFace); } // pictures are only made while something shows them
$('pip').addEventListener('input', lookNow); $('hideFace').addEventListener('input', () => { for (const k of ['camPic', 'pipView']) { $(k).removeAttribute('src'); } lookNow(); }); // drop the last clear picture at once
window.desktop?.webcam().then(has => { for (const b of document.querySelectorAll('[data-cam]')) b.hidden = !has; }); // the store build has no webcam kit
for (const b of document.querySelectorAll('[data-cam]')) b.onclick = async () => {
  show('cam');
  cam.key ||= fakecam ? 'test' : await window.desktop?.key();
  cam.none = cam.key ? '' : window.desktop ? 'No key yet. Save your Presage key in a file called presage-key.txt in the game folder, then open the game again. Until then the game uses a simulated pulse.' : 'This works in the desktop version of the game. Open Play.cmd in the game folder. Here in the browser the game uses a simulated pulse.';
  camUi(); if (!cam.stop) camSay(cam.none); $(cam.none || cam.stop ? 'camBack' : 'camOn').focus(); };
$('camBack').onclick = goBack;
async function camOff(why = '') { const stop = cam.stop; cam.stop = null; signal.live = null; test = null; $('camView').srcObject = null; camUi(); camSay(why || 'The camera is off.'); try { await stop?.(); } catch (e) { console.error(e); } }
$('camOff').onclick = () => { cam.keep = null; camOff(); };
// A guided minute of breathing and holding. The game tunes itself to you with it, and saves the numbers (no video) to heart-test.json.
let test = null; const STEPS = [[20, 'Breathe normally.'], [8, 'Hold your breath now. Breathe if you need to.', true], [12, 'Breathe normally.'], [8, 'Hold your breath again. Breathe if you need to.', true], [12, 'Breathe normally.']];
$('camTest').onclick = () => { test = { t0: performance.now() / 1000, got: [] }; $('camTest').disabled = true; };
function testStep(r, now) { let t = now - test.t0; for (let i = 0; i < STEPS.length; i++) { const [len, what] = STEPS[i]; if (t < len) { return `${what} ${Math.ceil(len - t)}`; } t -= len; }
  const got = test.got, { breath, score } = tuneBreath(got, STEPS), good = score >= .75; window.desktop?.saveTest(JSON.stringify({ steps: STEPS, breath, score, got })); test = null; $('camTest').disabled = false; cam.note = now + 25;
  if (good) { cam.sig.breath = breath; store('trench-breath', breath); }
  return cam.noteText = good ? 'Tuned to you. It caught your held breaths.' : 'It could not see you hold. Sit a metre back, chest in view, and try again. Holding Space always works.'; }
function chestGraph(r) { const c = $('chest'), x = c.getContext('2d'), p = r.trace, end = p.at(-1)?.[0] ?? 0; x.clearRect(0, 0, 480, 240); if (p.length > 3) { const v = p.map(q => q[1]), lo = Math.min(...v), hi = Math.max(...v); x.strokeStyle = r.holding ? '#7dffb0' : '#dfe6df'; x.lineWidth = 4; x.beginPath(); for (const [t, y] of p) x.lineTo(470 - (end - t) * 23, 220 - (y - lo) / (hi - lo || 1) * 200); x.stroke(); } $('still').textContent = p.length < 4 ? 'Not seen yet. Show your chest.' : r.holding ? 'Holding your breath' : 'Breathing'; }
$('camOn').onclick = async () => {
  cam.busy = true; cam.hint = ''; camUi(); camSay('Turning on the camera…'); /* after a fault, carry on with the resting pulse we had */ const sig = cam.sig = cam.keep ?? makeSignals({ ...BREATH, ...stored('trench-breath') }); cam.why = ''; let failed = '';
  try {
    const kit = await import(fakecam ? '/camera.fake.js' : '/camera.remote.js'); cam.fake = !!kit.fake;
    const stop = await kit.startCamera({ key: cam.key, onStream: s => { $('camView').srcObject = s; }, onPicture: ({ blob: b, hidden }) => { if (settings.hideFace && !hidden) return; const old = $('camPic').src; $('camPic').src = $('pipView').src = URL.createObjectURL(b); if ($('pipView').hidden) lookNow(); if (old) URL.revokeObjectURL(old); }, onHint: (h, why = '') => { cam.hint = h; cam.why = why; if (!cam.stop && h) camSay(h); }, onMetrics: m => { const t = performance.now() / 1000; sig.feed(m, t); test?.got.push([+(t - test.t0).toFixed(2), m]); }, onError: e => { failed = e; if (!cam.stop) return; camOff('The camera stopped: ' + e + '. You can turn it on again.'); cam.keep = sig; if (state === 'play') say('Your webcam stopped: ' + e + '. Press C to turn it back on.', 8); } });
    cam.stop = stop; cam.keep = null; if (failed) await camOff('The camera could not start: ' + failed);
  } catch (e) { console.error(e); $('camView').srcObject = null; camSay('The camera could not start: ' + (e.message || e) + '. Check that no other app is using it, then try again.'); }
  cam.busy = false; camUi(); if (cam.stop && !$('cam').hidden) $('camOff').focus(); };
setInterval(() => { if (!cam.stop) return; const r = cam.sig.read(performance.now() / 1000); signal.live = r.ready ? r : null; cam.holding = r.holding; cam.sees = r.sees; cam.late = r.late;
  if (!$('cam').hidden) chestGraph(r); if (test) return camSay(testStep(r, performance.now() / 1000)); if (cam.note > performance.now() / 1000) return camSay(cam.noteText);
  camSay(cam.hint && (r.lost || !r.ready) ? cam.hint : !r.ready ? r.progress ? `Finding your resting heartbeat: ${Math.round(r.progress * 100)}%. Sit still and breathe normally.` : 'Looking for your heartbeat. Face the camera in good light.' : r.lost ? 'The camera lost you. Face it in good light.' : `Ready. Resting: ${Math.round(r.baseline)} beats a minute. Now: ${Math.round(r.pulse)}.${r.holding ? ' You are holding your breath.' : ''}`); }, 250);

// ---------- creature ----------
const eyeOff = V(0, .62, .93), tmp = V(), qz = new THREE.Quaternion();
function creature(dt) {
  const p = g.phase, T = g.phaseT, ease = t => t * t * (3 - 2 * t); let tx = M.x, d = M.d, y = 0, jaw = .1, lid = .95, pupil = .25, k = 1.6;
  if (p === 'alone' && M.peek > 0) { M.side = M.peekSide; d = .07; k = 11; lid = 1; pupil = M.side === 'front' ? 1 : .2; if ((M.peek -= dt) <= 0) dark = Math.max(dark, .7); }
  else if (p === 'alone') { if (M.pass > 0) { M.pass -= dt; tx = 7; M.x += dt * 2; d = M.d = damp(M.d, 2.1, 2, dt); jaw = .2; } else { M.side = 'front'; d = M.d = 13 - 5 * g.attention; M.x = Math.sin(time * .13) * 6; y = Math.sin(time * .21) * 1.4; } }
  if (p === 'approach') { d = 8 - 6.6 * ease(clamp(T / 7, 0, 1)); tx = Math.sin(T * .8) * .5 * (1 - T / 7); lid = T > 5.2 ? 0 : .8; M.d = d; }
  if (p === 'window') { d = T < 1 ? 1.4 : .07; k = 1.5; tx = 0; lid = T < 1.3 ? 0 : .62 + .38 * g.suspicion; pupil = .08 + g.suspicion * .95; y = Math.sin(time * .9) * .02; }
  if (p === 'leaving') { d = .1 + T * T * .9; tx = T * .7; lid = T < .8 ? .25 : .9; k = 3;
    if (g.visits % 2 === 0 && T > 1.9) { tx = 0; if (T < 2.7) { M.x = damp(M.x, 0, 14, dt); d = .04; k = 16; y = .86; jaw = .9; lid = 1; pupil = 1; if (!bluffed && T > 2.05) { bluffed = true; audio.slam(.8); audio.screech(.5); shake = 1; hit = .7; dark = .5; } } else d = .3 + (T - 2.7) * 5; } } // every second visit it only pretends to go
  if (p === 'attack') { const strike = T > .75 && T < 2.1; d = T < .75 ? 2.6 : strike ? .02 + .4 * Math.abs(Math.sin((T - .75) * 7)) : 2 + (T - 2.1) * 4; k = strike ? 16 : 6; jaw = strike ? .5 + .25 * Math.sin(T * 24) : T < .75 ? .72 : .3; y = strike || T < .75 ? (M.side === 'front' ? .86 : 1.02) : 0; lid = 1; pupil = 1; tx = 0;
    if (strike && !M.struck) { M.struck = true; const w = windows[M.side]; w.hits++; drawGlass(w); audio.slam(1); audio.crack(); audio.growl(sideX(), .9, 2); shake = 1.3; hit = 1; dark = 1.1; for (let i = 0; i < 90; i++) { const a = bubbles.geometry.attributes.position; a.setXYZ(i, w.pos.x + w.n.x * .15 + rnd(-.4, .4), w.pos.y + rnd(-.5, .4), w.pos.z + w.n.z * .15 + rnd(-.3, .1)); } } }
  if (p === 'dead' && g.cause === 'eaten') { M.side = 'front'; tx = 0; M.x = 0; lid = 1; pupil = 1; // the window goes, water comes in, the lights die; then it is in the dark with you and there is no hull left to swim through
    if (T < 1.15) { d = T < .25 ? .02 : .5; k = 14; y = .86; jaw = .7; shake = Math.max(shake, .8); }
    else { if (!burst) { burst = true; HULL.value = 0; inside(false); $('hud').hidden = true; audio.screech(1); }
      const q = clamp((T - 1.3) / 1.15, 0, 1); d = M.d = 3.4 - 4.7 * q * q * q; y = M.y = .95; jaw = .25 + q; k = 12; shake = Math.max(shake, .25 + q * .9); } }
  if (p === 'dead' && g.cause === 'air') { d = 3; lid = .6; }
  if (p === 'won') { M.side = 'front'; tx = 0; M.x = 0; lid = 1; pupil = 1; k = 9; outside.position.y = -T * T * .35; // it charges, hits the glass, then drops away below as you rise
    if (T < 1.6) { d = M.d = 10; y = .4; jaw = .4; } else if (T < 2.7) { const q = (T - 1.6) / 1.1; d = M.d = 10 - 9.97 * q * q; y = .86; jaw = .95; } else { const f = T - 2.7, away = Math.max(0, f - .5); d = .03 + away * 1.3; y = .86 - away * away * 1.7; jaw = .95 - f * .3; if (!burst) { burst = true; const w = windows.front; w.hits++; drawGlass(w); audio.slam(1); audio.crack(); audio.screech(.8); shake = 1.5; hit = 1; } } }
  M.d = damp(M.d, d, k, dt); if (!(p === 'alone')) M.x = damp(M.x, tx, 2, dt); M.y = damp(M.y, y, k, dt); M.jaw = damp(M.jaw, jaw, 12, dt); M.pupil = damp(M.pupil, pupil, 3.5, dt); M.lid = damp(M.lid, lid, 7, dt);
  const w = windows[M.side], across = V(-w.n.z, 0, w.n.x); monster.quaternion.setFromUnitVectors(V(0, 0, 1), w.n.clone().negate());
  if (p === 'alone' && !(M.peek > 0)) { const t = M.pass > 0 ? 1.35 : 1.1 * Math.cos(time * .13); monster.rotateY(t); }
  monster.position.copy(w.pos).addScaledVector(w.n, M.d + eyeOff.z + .83).addScaledVector(across, M.x).add(tmp.set(0, M.y - eyeOff.y, 0));
  // it looks at you, in quick nervous jumps
  M.lookT -= dt; if (M.lookT < 0) { M.lookT = rnd(.25, p === 'window' ? 1.3 : 2.5); const s = .34 * (1 - g.suspicion); M.look.set(rnd(-s, s), rnd(-s, s) * .7, 0); }
  parts.eyePivot.updateWorldMatrix(true, false); tmp.copy(camera.position); parts.eyePivot.worldToLocal(tmp).normalize(); qz.setFromUnitVectors(V(0, 0, 1), V(clamp(tmp.x, -.5, .5) + M.look.x, clamp(tmp.y, -.35, .35) + M.look.y, 1).normalize()); parts.eye.mesh.quaternion.slerp(qz, 1 - Math.exp(-28 * dt));
  M.blink -= dt; if (M.blink < 0) { M.blink = rnd(2.5, 6); M.blinkV = 1; } M.blinkV = Math.max(0, M.blinkV - dt * 4.5); const open = M.lid * (1 - Math.sin(M.blinkV * Math.PI));
  parts.lidUPivot.rotation.x = -open * .78; parts.lidLPivot.rotation.x = open * .62; parts.jawPivot.rotation.x = M.jaw * 1.05 + .03 * Math.sin(time * 1.3);
  const e = parts.eye.uniforms; e.uPupil.value = M.pupil; e.uTime.value = time; e.uGlow.value = p === 'window' ? g.suspicion : 0; e.uLampPower.value = beams[0].intensity / 40;
  const side = M.side === 'front' ? 0 : M.side === 'left' ? 1 : 2; e.uLamp.value.copy(side ? sideL[side - 1].position : lampL); e.uLamp2.value.copy(side ? sideL[side - 1].position : lampR); e.uCabin.value.set(0, 1.5, -.4);
}

// ---------- frame ----------
const last = { label: '' };
function play(dt) {
  const live = signal.live, button = keys.has('Space'), sees = !!cam.stop && !!cam.sees && !button, hold = button || (sees && cam.holding && g.phase === 'window'), rattled = (upset -= dt) > 0;
  if (!job || job.easy) { if (keys.has('ArrowLeft')) yaw += dt * 1.6; if (keys.has('ArrowRight')) yaw -= dt * 1.6; if (keys.has('ArrowUp')) pitch = Math.min(1.1, pitch + dt); if (keys.has('ArrowDown')) pitch = Math.max(-1.1, pitch - dt); }
  let near = null, best = .33; const f = camera.getWorldDirection(V()); for (const s in ST) { const a = ST[s].at.clone().sub(camera.position).normalize().angleTo(f); if (a < best) { best = a; near = s; } }
  if (!job && hand.click && near && Rules.canRepair(g, near) && g.phase !== 'attack') { pickUp(near); hand.click = false; }
  if (job?.easy && (near !== job.s || !(mouse || keys.has('KeyE')))) drop();
  const did = job ? repair(dt) : {}, work = did.station; hand.click = false;
  if (live) { pulse = damp(pulse, live.pulse, 2, dt); baseline = live.baseline; } else pulse = Rules.simPulse(pulse, dt, g, rattled);
  // real hearts move less than the simulated one when you sit still, so each real beat counts double
  for (const e of Rules.step(g, dt, { ...did, hold, late: sees ? cam.late : 0, pulseDelta: (pulse - baseline) * (live ? 2 : 1) })) on(e);
  if (state !== 'play') return; held = damp(held, hold && !g.gasping ? 1 : 0, 6, dt); tool = damp(tool, 0, 8, dt);
  if (!trace.length || g.t - trace.at(-1)[0] > .5) trace.push([g.t, pulse]);
  // it makes noise too
  const n = next, tick = (k, t, fn) => { if ((n[k] -= dt) < 0) { n[k] = t; fn(); } };
  tick('drip', rnd(1, 4), audio.drip); director.feed(time, live?.steady ? live.pulse : null); tick('creak', rnd(6, 15) * (1 - .6 * g.attention), () => audio.creak(.1 + .2 * g.attention)); tick('moan', rnd(14, 30), audio.moan);
  const near2 = g.phase === 'approach' || g.phase === 'window'; tick('amb', near2 ? rnd(1.3, 2.4) : rnd(9, 18), () => { const x = sideX(); if (g.phase === 'approach') { audio.scrape(rnd(-.9, .9), .45); if (Math.random() < .6) audio.clicks(x, .25); if (!$('sub').textContent) say('[Scraping on the hull]', 2); } else if (g.phase === 'window') { Math.random() < .5 ? audio.clicks(x, .34) : audio.growl(x, .3 + .4 * g.suspicion, 1.6); } else if (g.attention > .4) audio.clicks(rnd(-1, 1), .07); });
  const left = Rules.fixedCount(g) === 4, close = clamp(g.phaseT / 7, 0, 1);
  if (g.phase === 'approach') tick('drum', 1.05 - .7 * close, () => { audio.boom(.35 + .4 * close); shake = Math.max(shake, .1 + .16 * close); });
  if (g.phase === 'alone') tick('scare', left ? rnd(10, 14) : rnd(14, 22), frighten);
  if (left || g.air < .25) tick('alarm', g.air < .12 ? 1.1 : 2.2, audio.alarm);
  if (!hold) tick('breath', 2 - .9 * Math.max(fear, g.air < .25 ? .9 : 0), () => audio.breath(n.out = !n.out));
}
function hud() {
  const a = g, f = camera.getWorldDirection(V()); let near = null, best = .33; for (const s in ST) { const x = ST[s].at.clone().sub(camera.position).normalize().angleTo(f); if (x < best) { best = x; near = s; } }
  const risk = ['approach', 'window'].includes(a.phase); if (state === 'ending' || a.phase === 'attack' || risk) near = null; if (job) near = job.s; const open = !!job && !job.easy; $('label').className = open ? 'up' : ''; $('dot').hidden = open; $('leave').hidden = !open; const L = open ? job.g.hint : near ? (a.repairs[near] >= 1 ? ST[near].name + ': fixed' : near === 'engine' && !Rules.canRepair(a, near) ? 'Engine lever: fix the other four first' : ST[near].name) : ''; if (L !== last.label) $('lname').textContent = last.label = L;
  $('bar').style.visibility = near && Rules.canRepair(a, near) ? 'visible' : 'hidden'; if (near) $('bar').firstElementChild.style.transform = `scaleX(${a.repairs[near]})`;
  const todo = Rules.STATIONS.map(s => `${s}${a.repairs[s] >= 1}`).join(); if (todo !== last.todo) { last.todo = todo; $('tasks').replaceChildren(...Rules.STATIONS.map(s => { const d = document.createElement('div'); d.textContent = ST[s].todo; if (a.repairs[s] >= 1) d.className = 'done'; return d; })); }
  const air = Math.ceil(a.air * 100); if (air !== last.air) { last.air = air; $('air').textContent = `Air ${air}%`; $('air').className = air < 25 ? 'bad' : ''; } if (a.hull !== last.hull) { last.hull = a.hull; $('hull').textContent = ['', 'Hull: one more hit will break it', 'Hull: cracked', 'Hull: holding'][a.hull]; $('hull').className = a.hull < 2 ? 'bad' : ''; }
  const show = a.lungs < .99 || (risk && !a.noHold); $('breath').style.visibility = show ? 'visible' : 'hidden'; if (show) { const t = a.gasping ? 'Catching your breath' : held > .5 ? (cam.sees && cam.stop && !keys.has('Space') ? 'It can tell you are holding' : 'Holding your breath') : risk ? (!cam.stop ? 'Hold Space to hold your breath' : !cam.sees ? 'The camera cannot see your chest. Hold Space' : a.phase === 'window' ? 'Hold your breath' : 'Get ready to hold your breath') : 'Breathing'; if (t !== last.bt) $('btext').textContent = last.bt = t; $('breath').querySelector('i').style.transform = `scaleX(${a.lungs})`; }
  const b = Math.round(pulse); if (b !== last.b) { last.b = b; $('bpm').textContent = b; $('bpm').className = b > baseline + (signal.live ? 10 : 20) ? 'bad' : ''; } const sr = !signal.live ? cam.stop ? 'simulated, ' + (cam.why || 'still finding your pulse') : cam.busy ? 'simulated, webcam starting' : cam.keep ? 'simulated, press C for webcam' : 'simulated, webcam is off' : signal.live.lost ? (cam.why || 'camera lost you') + ', counting you as calm' : cam.fake ? 'test readings' : 'from your webcam'; if (sr !== last.sr) $('src').textContent = last.sr = sr;
  $('src').className = signal.live ? '' : 'sim'; const c = $('ecg'), x = c.getContext('2d'); last.h ??= new Float32Array(110); last.h.copyWithin(0, 1); const q = (time - beatT) * 9; last.h[109] = q < 1 ? Math.sin(q * 6.28) * (1 - q) * 1.4 : 0; x.clearRect(0, 0, 220, 64); x.strokeStyle = b > baseline + (signal.live ? 10 : 20) ? '#ff6a55' : '#9fd3a8'; x.lineWidth = 2; x.beginPath(); last.h.forEach((v, i) => x.lineTo(i * 2, 34 - v * 26)); x.stroke();
}
function animateParts(dt) {
  const R = g.repairs, set = (n, axis, a) => { const o = parts[n]; if (o) o.quaternion.copy(o.userData.q).multiply(qz.setFromAxisAngle(axis, a)); }, X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
  for (let i = 0; i < 6; i++) set('breaker' + i, Z, (R.power * 6 > i + .5 ? -.45 : .45)); set('valveWheel', Y, R.valve * 26); set('pumpLever', Z, R.pump >= 1 ? 0 : Math.sin(R.pump * 70) * .28); set('engineLever', X, -.5 + R.engine * 1.05);
  set('o2dialN', Y, 2 - 4 * g.air); set('pdialN', Y, 1.8 - 3.4 * R.pump + .05 * Math.sin(time * 9)); for (let i = 0; i < 4; i++) set(`dial${i}N`, Y, (i === 1 ? g.hull - 2 : Math.sin(time * .4 + i * 2)) * .8 + .06 * Math.sin(time * 13 + i));
  const t = parts.tank, o = R.oxygen; t.position.set(-1.0 + .16 * (1 - o), .795 + .1 * Math.sin(Math.min(1, o) * Math.PI), .62); t.rotation.set(0, .6 + o * 5, -.32 * (1 - o));
  const w = parts.wrench; w.visible = tool > .02; w.position.set(.21, -.62 + tool * .34, -.42); w.rotation.set(-.6, .4, .5 + .3 * Math.sin(workT * 6));
  // light: red alarm until the power is back, and it all dips when the thing is close
  dark = Math.max(0, dark - dt); const left = state === 'play' && Rules.fixedCount(g) === 4, out = dark > 8 ? 0 : dark <= 0 ? 1 : $('calm').checked ? .5 : dark < .4 && Math.random() < .5 ? .7 : .08; panel.light(R.power >= 1, out);
  const on = R.power >= 1, soft = $('calm').checked, scare = { approach: .55, window: .32, attack: .25 }[g.phase] ?? 1, fl = soft ? 1 : (Math.random() < (g.phase === 'approach' ? .22 : .02) ? rnd(.1, .7) : 1);
  red.intensity = damp(red.intensity, out * (left ? 2.4 + (soft ? 0 : 2.2 * Math.max(0, Math.sin(time * 4.4))) : on ? .4 : 3 + (soft ? 0 : 1.6 * Math.sin(time * 3.1))) * (g.phase === 'window' ? .6 : 1), 8, dt); warm.intensity = damp(warm.intensity, on ? 8 * scare * fl * out * (left ? .45 : 1) : 0, 22, dt); desk.intensity = on ? .5 * out : 0; torch.intensity = damp(torch.intensity, (dark > 8 ? (burst ? (soft || Math.random() < .75 ? 5 : .4) : 1.5) : (g.phase === 'window' ? 2.2 : 7) * (.35 + .65 * out)) * fl, 18, dt);
  if (parts.lamp) { parts.lamp.rotation.z = .05 * Math.sin(time * .9) + .14 * shake * Math.sin(time * 17); parts.lamp.traverse(m => { if (m.isMesh && m.material.emissive) m.material.emissiveIntensity = warm.intensity * .25; }); }
  mats.glowgreen.emissiveIntensity = on ? 2.2 : .05; mats.glowamber.emissiveIntensity = on ? 1.8 : .05; const bp = (g.phase === 'window' ? .5 : 1) * (soft ? 1 : .93 + .07 * Math.sin(time * 31)); for (const b of beams) { b.intensity = damp(b.intensity, 40 * bp, 8, dt); b.userData.cone.material.uniforms.p.value = b.intensity / 40; }
}
function particles(dt) {
  if (g.cause === 'eaten') { const a = flood.geometry.attributes.position; // water through the broken window
    for (let i = 0; i < flood.n; i++) { if (burst) a.setY(i, -99); else if (flood.life[i] <= 0) { flood.life[i] += dt; if (flood.life[i] > 0) { const r = Math.sqrt(Math.random()) * .5, t = rnd(0, 6.28); a.setXYZ(i, Math.cos(t) * r, 1.43 + Math.sin(t) * r, -1.7); flood.v[i].set(rnd(-.7, .7), rnd(-.5, .6), rnd(3, 6.5)); } } else { const v = flood.v[i]; v.y -= 3.2 * dt; a.setXYZ(i, a.getX(i) + v.x * dt, a.getY(i) + v.y * dt, a.getZ(i) + v.z * dt); if (a.getZ(i) > .4) flood.life[i] = 0; } } a.needsUpdate = true; }
  const s = snow.geometry.attributes.position; for (let i = 0; i < s.count; i++) { const v = snowV[i * 2], o = snowV[i * 2 + 1]; let x = s.getX(i) + Math.sin(time * .3 + o) * .03 * dt, y = s.getY(i) - v * dt + (g.phase === 'won' ? -dt * g.phaseT * 2.2 : 0); s.setX(i, x); s.setY(i, y); if (y < -1.1) s.setY(i, 4.5); } s.needsUpdate = true;
  const b = bubbles.geometry.attributes.position; for (let i = 0; i < b.count; i++) if (b.getY(i) > -50) { b.setY(i, b.getY(i) + dt * (1.2 + (i % 7) * .16)); b.setX(i, b.getX(i) + Math.sin(time * 5 + i) * dt * .2); if (b.getY(i) > 6) b.setY(i, -99); } b.needsUpdate = true;
  const p = steam.geometry.attributes.position, { life, v } = steam.userData, leak = 1 - g.repairs.valve; for (let i = 0; i < life.length; i++) { life[i] -= dt; if (life[i] < 0) { if (leak > .02 && Math.random() < leak * .5) { life[i] = rnd(.4, 1.1); p.setXYZ(i, 1.06, 1.5, -.93); v[i].set(rnd(-1.5, -.7), rnd(.1, .7), rnd(-.1, .6)); } else p.setY(i, -99); } else { v[i].multiplyScalar(1 - 1.8 * dt); v[i].y += .5 * dt; p.setXYZ(i, p.getX(i) + v[i].x * dt, p.getY(i) + v[i].y * dt, p.getZ(i) + v[i].z * dt); } } p.needsUpdate = true;
}
function frame(dt) {
  time += dt; uSkin.uT.value = time; pu.uTime.value = time % 1000;
  if (!g) { g = Rules.newGame(); M = { d: 6, x: 0, y: 0, jaw: .2, lid: .9, pupil: .3, side: 'front', look: V(), lookT: 0, blink: 3, blinkV: 0, pass: 0 }; }
  const menu = state === 'menu';
  if (menu) { yaw = .13 * Math.sin(time * .2) + .18; pitch = .02; g.phase = 'window'; g.phaseT = 5; g.suspicion = .25 + .25 * Math.sin(time * .5); M.d = .5; }
  if (state === 'play') play(dt);
  if (state === 'ending') { g.phaseT += dt; endT += dt; const won = g.phase === 'won'; pu.uRed.value = g.cause === 'eaten' ? clamp((endT - 2.3) * 5, 0, .9) : 0; if (won) shake = Math.max(shake, .35); if (endT > (won ? 6 : g.cause === 'eaten' ? 2.75 : 4)) { pu.uBlack.value = 1; end(); } }
  fear = damp(fear, { alone: g.attention * .35 + .06 * Rules.fixedCount(g), approach: .72, window: .8 + .25 * g.suspicion, attack: 1, dead: 1, won: .5 }[g.phase] ?? .2, 1.6, dt);
  if (!menu && time - beatT > 60 / pulse) { beatT = time; beat = 1; hand.beats++; audio?.heart(.16 + .6 * fear + .3 * held); } beat = Math.max(0, beat - dt * 4);
  const soft = $('calm').checked, k = soft ? .2 : 1; shake = Math.max(0, shake - dt * .9); hit = Math.max(0, hit - dt * 2.4);
  camera.rotation.set(pitch + (Math.sin(time * 41) * .03 * shake + Math.sin(time * .7) * .006) * k, yaw + Math.sin(time * 37) * .03 * shake * k, (Math.sin(time * .5) * .012 + Math.sin(time * 29) * .03 * shake) * k);
  lean = damp(lean, g.phase === 'window' && !menu ? 1 : 0, 1.1, dt); const fov = 66 - 15 * lean * (soft ? .4 : 1); if (Math.abs(fov - camera.fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.position.set(-Math.sin(yaw) * .14, 1.3 + (1 - held) * Math.sin(time * 1.7) * .006, .12 - Math.cos(yaw) * .14); camera.updateMatrixWorld();
  creature(dt); animateParts(dt); particles(dt); jolt = Math.max(0, jolt - dt * 2.5); panel.frame(dt, time, hand, !!job && !job.easy, jolt, soft);
  pu.uFear.value = menu ? .2 : fear * (soft ? .5 : 1); pu.uBeat.value = beat; pu.uHit.value = hit * (soft ? .15 : 1); pu.uHold.value = held; if (state !== 'end') { const dim = state === 'ending' && g.cause === 'air' ? clamp(endT / 3.5, 0, 1) : state === 'ending' && g.phase === 'won' ? clamp(endT - 5, 0, 1) : state === 'ending' && g.cause === 'eaten' && ((endT > 1 && endT < 1.3) || endT > 2.48) ? 1 : 0; pu.uBlack.value = damp(pu.uBlack.value, dim, g.cause === 'eaten' ? (dim ? 40 : 9) : dim ? 8 : 1.6, dt); }
  if (state === 'play' || state === 'ending') hud(); if (subT > 0 && (subT -= dt) <= 0) $('sub').textContent = '';
  audio?.levels({ leak: state === 'play' ? 1 - g.repairs.valve : 0, power: g.repairs.power >= 1, dread: state === 'end' ? 0 : fear, hold: held > .5, engine: g.phase === 'won' ? 1 : 0 });
  panelPass.enabled = panel.root.visible; composer.render(dt);
}
load().then(() => { manager.onProgress = () => {}; for (const k in GAMES) { panel.open(k, GAMES[k](Math.random)); panel.root.visible = panelPass.enabled = true; composer.render(.001); } panel.root.visible = false; // draw each panel once now so none stutters when first opened
  $('play').disabled = false; $('play').textContent = 'Start the dive'; if (!$('menu').hidden) $('play').focus(); let t0 = performance.now(), fps = 60;
  const loop = t => { if (cam.stop && t - t0 < 15.5) return requestAnimationFrame(loop); /* leave room for the camera */ const raw = (t - t0) / 1000; t0 = t; controller(Math.min(.05, raw)); fps = fps * .95 + .05 / Math.max(raw, .001); if (!window.__freeze && state !== 'pause') frame(Math.min(.05, Math.max(.001, raw))); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  if (debug) window.__trench = { get g() { return g; }, get M() { return M; }, get state() { return state; }, get fps() { return fps; }, look: (y, p) => { yaw = y; pitch = p; }, keys, signal, run: (s, cb) => { for (let i = 0; i < s * 30; i++) { cb?.(); frame(1 / 30); } }, start, parts, camera, info: renderer.info, hand, panel, pickUp, drop, get job() { return job; }, director, scare, get pulse() { return pulse; }, set mouse(v) { mouse = v; } };
}).catch(e => { console.error(e); $('play').textContent = 'The game could not load. Reload the page to try again.'; });
