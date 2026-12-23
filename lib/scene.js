// 오르골 입체카드: 표지(글자)를 누르면 표지가 앞으로 내려와 눈밭이 되고, 그 위로 오르골이 솟아난다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const W = 11, H = 11.5;            // 카드 너비·높이
const FZ = 2.7;                    // 창틀이 서는 자리(앞뒤)
const CZ = 7.3;                    // 오르골이 놓이는 자리(앞뒤)
const TAU = Math.PI * 2;
const C = {
  red: '#b3202c', deep: '#8c1420', gold: '#e2b355', cream: '#fff3dc', snow: '#f7f9fc',
  pine: '#1f6b4a', pine2: '#2c8259', skin: '#ffd9bd', wood: '#8a5a3a', navy: '#20386b',
};

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const outBack = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const lerp = (a, b, t) => a + (b - a) * t;

const SPRITES = ['cover', 'sky', 'frame', 'village', 'tree', 'wheel', 'stand', 'cabinA', 'cabinB', 'pineA', 'pineB', 'rider1', 'rider2', 'rider3', 'rider4', 'rider5', 'rider6',
  'engine', 'car1', 'car2', 'car3', 'trainWheel', 'snowman', 'arm', 'gifts', 'lamp', 'penguin1', 'penguin2', 'penguin3', 'bunny', 'sleigh', 'deer1', 'deer2'];

// 종이 그림을 모두 받아 온다
export async function loadArt() {
  const loader = new THREE.TextureLoader();
  const list = await Promise.all(SPRITES.map(async (k) => {
    const t = await loader.loadAsync(`/art/${k}.webp`);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    // 투명한 정도만 따로 뽑아 종이 단면에 쓴다
    const c = document.createElement('canvas'), s = 256 / Math.max(t.image.width, t.image.height);
    c.width = Math.round(t.image.width * s); c.height = Math.round(t.image.height * s);
    const g = c.getContext('2d'); g.drawImage(t.image, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = d.data[i + 3]; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    t.userData.alpha = new THREE.CanvasTexture(c);
    return [k, t];
  }));
  return Object.fromEntries(list);
}

export function createCard(host, { name, fonts, art, onOpened }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 200);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  /* ---------- 빛 ---------- */
  scene.add(new THREE.HemisphereLight('#eef3ff', '#a9b8d6', 1.65));
  const sun = new THREE.DirectionalLight('#fff4e4', 1.9);
  sun.position.set(-7, 17, 17);
  sun.target.position.set(0, 3, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 11, bottom: -10, near: 4, far: 45 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const glow = new THREE.PointLight('#ffc46b', 0, 14, 1.6);
  glow.position.set(0, 5.5, CZ + 3.5);
  scene.add(glow);

  /* ---------- 재료·도형 도우미 ---------- */
  const mats = {};
  const mat = (color) => (mats[color] ||= new THREE.MeshStandardMaterial({ color, roughness: 0.82 }));
  const gold = new THREE.MeshStandardMaterial({ color: C.gold, metalness: 0.75, roughness: 0.32, envMap: env, envMapIntensity: 1.3 });
  const lit = new THREE.MeshStandardMaterial({ color: '#ffd77a', emissive: '#ffb63d', emissiveIntensity: 0.9 });
  const add = (parent, geo, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const G = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const sph = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
  const cyl = (a, b, h, s = 20) => new THREE.CylinderGeometry(a, b, h, s);
  const box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
  const paper = (shape, d = 0.07) => new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 24 });
  const poly = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const starShape = (R, r = R * 0.45, n = 5) => {
    const p = [];
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * TAU + Math.PI / 2, k = i % 2 ? r : R;
      p.push([Math.cos(a) * k, Math.sin(a) * k]);
    }
    return poly(p);
  };
  // 이름이 길면 글자를 줄여 칸에 맞춘다
  const fitText = (g, text, maxW, px, font, weight = '') => {
    let s = px;
    do { g.font = `${weight} ${s}px ${font}`; s -= 2; } while (g.measureText(text).width > maxW && s > 14);
  };

  const ticks = [];                // 매 순간 움직이는 것들
  const pops = [];                 // 차례로 솟아나는 것들
  const pop = (obj, at, kind = 'rise') => { obj.visible = false; pops.push({ obj, at, kind }); return obj; };

  const card = G(scene);

  /* ---------- 챗GPT가 그린 종이 조각 ---------- */
  const PAPER = mat('#f3e6cf');
  const imgMat = (tex, extra = {}) => new THREE.MeshStandardMaterial({
    map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.3, roughness: 0.9, alphaTest: 0.5, side: THREE.DoubleSide, ...extra,
  });
  const faceMats = {}, edgeMats = {};
  // 두께가 있는 종이 조각: 앞뒤는 그림, 가운데는 종이 단면. 바닥 가운데가 기준점이다.
  function cut(parent, key, height, x = 0, y = 0, z = 0, { thick = 0.09, center = false } = {}) {
    const tex = art[key], w = (height * tex.image.width) / tex.image.height;
    const geo = new THREE.PlaneGeometry(w, height);
    if (!center) geo.translate(0, height / 2, 0);
    faceMats[key] ||= imgMat(tex, { alphaToCoverage: true });
    edgeMats[key] ||= new THREE.MeshStandardMaterial({ color: '#e9d8bb', alphaMap: tex.userData.alpha, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1 });
    const g = G(parent, x, y, z);
    const n = Math.max(1, Math.round(thick / 0.03));
    for (let i = 0; i <= n; i++) {
      const outer = i === 0 || i === n;
      const m = add(g, geo, outer ? faceMats[key] : edgeMats[key], 0, 0, -thick / 2 + (thick * i) / n);
      m.castShadow = i === n;
    }
    g.userData.w = w;
    return g;
  }
  // 도는 길을 따라 종이 그림이 너무 얇아 보이지 않게 방향을 잡아 준다
  const turn = (a, k) => Math.atan2(k * Math.sin(a), Math.cos(a));

  /* ---------- 뒤판: 달밤 하늘 ---------- */
  const back = G(card);
  add(back, box(W, H, 0.12), C.deep, 0, H / 2, -0.06);
  // 달이 둥근 창 안에 오도록 그림을 조금 내린다(위쪽은 거울처럼 이어 붙임)
  art.sky.wrapS = art.sky.wrapT = THREE.MirroredRepeatWrapping; art.sky.offset.set(0.07, 0.14);
  add(back, new THREE.PlaneGeometry(W - 0.3, H - 0.3), new THREE.MeshBasicMaterial({ map: art.sky }), 0, H / 2, 0.02);

  const dummy = new THREE.Object3D(), col = new THREE.Color();

  /* ---------- 표지(열리면 눈밭) ---------- */
  const flap = G(card, 0, 0, 0.98);
  const coverMat = new THREE.MeshStandardMaterial({ roughness: 0.8, emissive: '#ffffff', emissiveIntensity: 0.2 });
  const floorMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const edge = mat(C.deep);
  const panel = add(flap, box(W, H, 0.12), [edge, edge, edge, edge, coverMat, floorMat], 0, H / 2, 0);
  panel.name = 'cover';
  add(card, box(W, 0.05, 0.96), '#fcf4e6', 0, 0.035, 0.44); // 접히는 자리(뒤판과 눈밭 사이)
  // 닫혔을 때 옆면이 비지 않도록 두께를 채운 상자
  const spine = G(card);
  [-1, 1].forEach((s) => add(spine, box(0.1, H, 0.44), C.deep, s * (W / 2 - 0.05), H / 2, 0.72));
  add(spine, box(W, 0.1, 0.44), C.deep, 0, H - 0.05, 0.72);

  floorMat.map = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#fcf4e6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      g.fillStyle = i % 3 ? 'rgba(226,208,178,.3)' : 'rgba(255,255,255,.9)';
      g.beginPath(); g.arc(((i * 0.618) % 1) * w, ((i * 0.7548) % 1) * h, 1 + (i % 4), 0, TAU); g.fill();
    }
    g.strokeStyle = '#d9ab4e'; g.lineWidth = 6; g.strokeRect(22, 22, w - 44, h - 44);
  });

  function coverArt(nm) {
    return canvasTex(1100, 1150, (g, w, h) => {
      g.drawImage(art.cover.image, 0, 0, w, h);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff6e2';
      fitText(g, nm, w - 380, 84, fonts.ko);
      g.shadowColor = 'rgba(60,0,8,.6)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
      g.fillText(nm, w / 2, h * 0.765);
    });
  }

  /* ---------- 두께가 있는 금빛 영어 글자 ---------- */
  const EM = 256;
  function word(text) {
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = `${EM}px ${fonts.en}`;
    const tw = probe.measureText(text).width, pad = 40;
    const w = Math.ceil(tw + pad * 2), h = Math.ceil(EM * 1.5);
    const tex = canvasTex(w, h, (g) => {
      g.font = `${EM}px ${fonts.en}`; g.textBaseline = 'alphabetic';
      const l = g.createLinearGradient(0, h * 0.2, 0, h * 0.8);
      l.addColorStop(0, '#fff0bd'); l.addColorStop(0.5, '#f3c767'); l.addColorStop(1, '#d99a35');
      g.fillStyle = l; g.fillText(text, pad, h * 0.7);
    });
    const geo = new THREE.PlaneGeometry(w / EM, h / EM);
    const side = new THREE.MeshStandardMaterial({ map: tex, color: '#a8701c', alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 });
    const face = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, alphaToCoverage: true, roughness: 0.42, metalness: 0.25, envMap: env, side: THREE.DoubleSide });
    const g = G(card);
    for (let i = 0; i < 8; i++) {
      const m = add(g, geo, i === 7 ? face : side, 0, 0, i * 0.012);
      m.castShadow = i === 7; m.receiveShadow = false; m.name = 'cover';
    }
    g.userData.w = tw / EM;
    return g;
  }
  const w1 = word('Merry'), w2 = word('Christmas');
  const coverEm = 8.2 / w2.userData.w;
  const gap = 0.32, endEm = 9.4 / (w1.userData.w + w2.userData.w + gap);
  const total = (w1.userData.w + w2.userData.w + gap) * endEm;
  const wordPose = [
    { g: w1, a: [-0.75, 6.75, 1.2, coverEm], b: [-total / 2 + (w1.userData.w * endEm) / 2, 12.45, FZ, endEm] },
    { g: w2, a: [0, 4.75, 1.2, coverEm], b: [total / 2 - (w2.userData.w * endEm) / 2, 12.45, FZ, endEm] },
  ];

  /* ---------- 뒤에서 앞으로 차례로 일어서는 종이 풍경 ---------- */
  const stage = G(card, 0, 0.07, 0);

  // 대관람차
  const FR = 1.75, ferris = pop(G(stage, 0, 0.35, 1.0), 1.95, 'fold');
  const wheel = cut(ferris, 'wheel', FR * 2, -2.55, 5.35, 0, { center: true, thick: 0.06 });
  cut(ferris, 'stand', 5.4, -2.55, 0, -0.14, { thick: 0.06 });
  const cabins = [...Array(8)].map((_, i) => cut(ferris, i % 2 ? 'cabinB' : 'cabinA', 0.68, 0, 0, 0.2, { center: true, thick: 0.06 }));
  ticks.push((t) => {
    wheel.rotation.z = t * 0.28;
    cabins.forEach((c, i) => {
      const a = t * 0.28 + (i / 8) * TAU;
      c.position.set(-2.55 + Math.cos(a) * FR * 0.94, 5.35 + Math.sin(a) * FR * 0.94 - 0.22, 0.2);
      c.rotation.z = Math.sin(t * 1.6 + i) * 0.09;
    });
  });

  pop(cut(stage, 'village', 4.15, 0, 0.35, 1.75), 2.15, 'fold');
  pop(cut(stage, 'frame', 11, 0, 0, FZ, { thick: 0.12 }), 2.4, 'fold');
  pop(cut(stage, 'pineA', 3.1, -4.75, 0, 3.15), 3.0, 'fold');
  pop(cut(stage, 'pineB', 2.3, 4.85, 0, 3.15), 3.08, 'fold');

  /* ---------- 오르골 ---------- */
  const mb = pop(G(stage, 0, 0, CZ), 2.75, 'rise');
  const R = 2.75;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; add(mb, sph(0.2), gold, Math.sin(a) * 2.5, 0.14, Math.cos(a) * 2.5); }
  add(mb, cyl(R + 0.12, R + 0.2, 0.16, 64), gold, 0, 0.32, 0);
  add(mb, cyl(R, R, 0.95, 64), C.red, 0, 0.85, 0);
  add(mb, cyl(R + 0.14, R + 0.1, 0.14, 64), gold, 0, 1.36, 0);
  const deco = paper(starShape(0.2), 0.04);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + TAU / 32;
    if (Math.abs(Math.sin(a / 2)) < 0.28) continue;
    const s = add(mb, deco, gold, Math.sin(a) * R, 0.85, Math.cos(a) * R); s.rotation.y = a;
  }
  const bulbs = new THREE.InstancedMesh(sph(0.085, 10, 8), new THREE.MeshBasicMaterial(), 36);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    dummy.position.set(Math.sin(a) * (R + 0.14), 1.47, Math.cos(a) * (R + 0.14));
    dummy.updateMatrix(); bulbs.setMatrixAt(i, dummy.matrix); bulbs.setColorAt(i, col.set('#fff'));
  }
  mb.add(bulbs);
  const on = new THREE.Color('#ffe69a'), off = new THREE.Color('#a8742c');
  let lastBlink = -1;
  ticks.push((t) => {
    const b = Math.floor(t * 2.2);
    if (b === lastBlink) return;
    lastBlink = b;
    for (let i = 0; i < 36; i++) bulbs.setColorAt(i, (i + b) % 3 ? on : off);
    bulbs.instanceColor.needsUpdate = true;
  });
  // 이름표
  const plateMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  add(mb, box(2.75, 0.74, 0.1), gold, 0, 0.84, R + 0.02);
  add(mb, new THREE.PlaneGeometry(2.6, 0.6), plateMat, 0, 0.84, R + 0.08);
  function plateArt(nm) {
    return canvasTex(780, 180, (g, w, h) => {
      g.fillStyle = '#fff6e2'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#8c1420'; g.textAlign = 'center'; g.textBaseline = 'middle';
      fitText(g, nm, w - 60, 108, fonts.ko); g.fillText(nm, w / 2, h / 2 + 4);
    });
  }
  // 태엽 손잡이
  const key = G(mb, R + 0.05, 0.86, 0);
  add(key, cyl(0.07, 0.07, 0.5, 12), gold, 0.25, 0, 0).rotation.z = Math.PI / 2;
  [-1, 1].forEach((s) => { const k = add(key, new THREE.TorusGeometry(0.23, 0.075, 10, 24), gold, 0.52, 0, s * 0.27); k.rotation.y = Math.PI / 2; });
  ticks.push((t) => { key.rotation.x = t * 1.5; });
  add(mb, cyl(R - 0.02, R - 0.02, 0.08, 64), '#fbf3e4', 0, 1.43, 0);

  // 트리와 반짝이는 불빛
  const TOP = 1.47, TH = 5.3;
  const tree = pop(cut(stage, 'tree', TH, 0, TOP, CZ, { thick: 0.15 }), 3.2, 'fold');
  const glint = canvasTex(64, 64, (g) => { const l = g.createRadialGradient(32, 32, 0, 32, 32, 32); l.addColorStop(0, 'rgba(255,250,220,1)'); l.addColorStop(0.25, 'rgba(255,214,110,.75)'); l.addColorStop(1, 'rgba(255,190,70,0)'); g.fillStyle = l; g.fillRect(0, 0, 64, 64); });
  const glints = [...Array(20)].map((_, i) => {
    const v = 0.12 + ((i * 0.618) % 1) * 0.74, half = (1 - v) * tree.userData.w * 0.42;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glint, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.set((((i * 0.377) % 1) * 2 - 1) * half, v * TH, 0.14); tree.add(s); return s;
  });
  ticks.push((t) => glints.forEach((s, i) => { const k = Math.max(0, Math.sin(t * 2.1 + i * 1.9)); s.scale.setScalar(0.01 + k * 0.4); }));

  // 회전목마: 아이들이 오르내리며 트리를 돈다
  ['rider1', 'rider4', 'rider2', 'rider5', 'rider3', 'rider6'].forEach((k, i) => {
    const slot = G(stage), rider = pop(G(slot), 3.55 + i * 0.13, 'drop');
    const fig = cut(rider, k, 2.0, 0, 0, 0.05, { center: true });
    const pole = pop(add(slot, cyl(0.04, 0.04, 2.8, 10), gold, 0, 1.4, -0.05), 3.4 + i * 0.13, 'rise');
    add(pole, sph(0.09, 12, 8), gold, 0, 1.43, 0);
    ticks.push((t) => {
      const a = t * 0.42 + (i / 6) * TAU;
      slot.position.set(Math.sin(a) * 2.12, TOP, CZ + Math.cos(a) * 2.12);
      slot.rotation.y = turn(a, 0.15);
      fig.position.y = 1.22 + Math.sin(t * 2.2 + i * 2.1) * 0.24;
      fig.rotation.z = Math.cos(t * 2.2 + i * 2.1) * 0.07;
    });
  });

  /* ---------- 오르골을 도는 기차 ---------- */
  const rail = pop(G(stage, 0, 0, CZ), 2.6, 'grow');
  const TR = 4.15;
  [-0.2, 0.2].forEach((d) => { add(rail, new THREE.TorusGeometry(TR + d, 0.035, 6, 90), gold, 0, 0.1, 0).rotation.x = Math.PI / 2; });
  const ties = new THREE.InstancedMesh(box(0.7, 0.06, 0.16), mat(C.wood), 52);
  for (let i = 0; i < 52; i++) {
    const a = (i / 52) * TAU; dummy.position.set(Math.sin(a) * TR, 0.04, Math.cos(a) * TR); dummy.rotation.set(0, a + Math.PI / 2, 0); dummy.scale.setScalar(1);
    dummy.updateMatrix(); ties.setMatrixAt(i, dummy.matrix);
  }
  ties.receiveShadow = true; rail.add(ties);
  const wheels = [];
  const cars = [['engine', 1.85], ['car1', 1.5], ['car2', 1.5], ['car3', 1.5]].map(([k, w], i) => {
    const slot = G(stage), g = pop(G(slot), 4.1 + i * 0.12, 'drop');
    const im = art[k].image, body = cut(g, k, (w * im.height) / im.width, 0, 0.27, 0);
    [-1, 1].forEach((f) => { const wh = cut(g, 'trainWheel', 0.52, f * w * 0.27, 0.32, 0.1, { center: true, thick: 0.06 }); const bk = cut(g, 'trainWheel', 0.52, f * w * 0.27, 0.32, -0.1, { center: true, thick: 0.06 }); wheels.push(wh, bk); });
    return { slot, body };
  });
  const puffs = [...Array(7)].map(() => { const p = add(stage, sph(0.2, 12, 8), new THREE.MeshStandardMaterial({ color: '#fff', transparent: true, opacity: 0.8 })); p.castShadow = false; p.visible = false; return p; });
  const puffState = puffs.map((_, i) => ({ age: i / 7, x: 0, z: 0, born: false }));
  ticks.push((t, dt) => {
    const th = t * 0.36;
    cars.forEach(({ slot, body }, i) => {
      const a = th - (i ? 0.43 + (i - 1) * 0.385 : 0);
      slot.position.set(Math.sin(a) * TR, 0.1, CZ + Math.cos(a) * TR); slot.rotation.y = turn(a, 0.35);
      body.position.y = 0.27 + Math.abs(Math.sin(t * 7 + i)) * 0.03;
    });
    wheels.forEach((w) => { w.rotation.z = -t * 5; });
    const fa = th + 0.12;
    puffState.forEach((p, i) => {
      p.age += dt * 0.55;
      if (p.age > 1) { p.age %= 1; p.x = Math.sin(fa) * TR; p.z = CZ + Math.cos(fa) * TR; p.born = openAt > 5.2; }
      const m = puffs[i]; m.visible = p.born;
      m.position.set(p.x, 1.7 + p.age * 1.4, p.z); m.scale.setScalar(0.4 + p.age); m.material.opacity = 0.75 * (1 - p.age);
    });
  });

  /* ---------- 앞쪽 친구들 ---------- */
  const sm = pop(G(stage, 4.2, 0, 11.35), 4.3, 'fold');
  const arms = [-1, 1].map((s) => { const p = G(sm, s * 0.5, 1.15, -0.08); const a = cut(p, 'arm', 1.2); if (s < 0) a.scale.x = -1; return p; });
  const smb = cut(sm, 'snowman', 2.35);
  ticks.push((t) => { arms[0].rotation.z = 0.75 + Math.sin(t * 4.5) * 0.35; arms[1].rotation.z = -1.0 + Math.sin(t * 2.2) * 0.08; smb.rotation.z = Math.sin(t * 2.2) * 0.035; });
  pop(cut(stage, 'gifts', 0.95, 2.75, 0, 11.9), 4.45, 'fold');
  pop(cut(stage, 'lamp', 3.0, -4.95, 0, 9.7), 4.2, 'fold');
  ['penguin1', 'penguin2', 'penguin3'].forEach((k, i) => {
    const p = pop(cut(stage, k, 1.15, -4.55 + i * 0.95, 0, 11.75 + (i % 2) * 0.12), 4.35 + i * 0.12, 'fold');
    ticks.push((t) => { p.rotation.z = Math.sin(t * 5 + i * 1.3) * 0.13; p.position.y = Math.abs(Math.cos(t * 5 + i * 1.3)) * 0.06; });
  });
  const bunny = pop(cut(stage, 'bunny', 1.05, 1.75, 0, 12.0), 4.5, 'fold');
  ticks.push((t) => { const k = (t * 0.9) % 2; bunny.position.y = k < 1 ? Math.sin(((k * 2) % 1) * Math.PI) * 0.4 : 0; });

  /* ---------- 하늘을 나는 산타 ---------- */
  const fly = pop(G(stage), 4.6, 'grow');
  const sleigh = G(fly); cut(sleigh, 'sleigh', 1.75, 0, 0, 0, { center: true });
  const deers = [0, 1].map(() => { const g = G(fly); return { g, f: [cut(g, 'deer1', 1.25, 0, 0, 0, { center: true }), cut(g, 'deer2', 1.35, 0, 0, 0, { center: true })] }; });
  const reinGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const rein = new THREE.Line(reinGeo, new THREE.LineBasicMaterial({ color: '#c58f3a' })); rein.frustumCulled = false; fly.add(rein);
  const orbit = (a) => [Math.sin(a) * 3.7, 8.25 + Math.sin(a * 2) * 0.25, 5.4 + Math.cos(a) * 1.9];
  ticks.push((t) => {
    const a = t * 0.34, set = (g, o) => { g.position.set(...orbit(a + o)); g.rotation.y = turn(a + o, 0.15); };
    set(sleigh, 0); sleigh.rotation.z = Math.sin(t * 1.7) * 0.05;
    deers.forEach((d, i) => {
      set(d.g, 0.5 + i * 0.36); d.g.position.y += Math.sin(t * 8 + i) * 0.08; d.g.rotation.z = Math.cos(t * 8 + i) * 0.06;
      const k = Math.sin(t * 8 + i) > 0; d.f[0].visible = k; d.f[1].visible = !k;
    });
    [deers[1].g, deers[0].g, sleigh].forEach((g, i) => reinGeo.attributes.position.setXYZ(i, g.position.x, g.position.y - 0.05, g.position.z));
    reinGeo.attributes.position.needsUpdate = true;
  });


  /* ---------- 내리는 눈 ---------- */
  const SN = 320, sg = new THREE.BufferGeometry(), sPos = new Float32Array(SN * 3), sSeed = [];
  for (let i = 0; i < SN; i++) { sPos[i * 3] = (Math.random() - 0.5) * 20; sPos[i * 3 + 1] = Math.random() * 16; sPos[i * 3 + 2] = Math.random() * 15 - 1; sSeed.push(Math.random()); }
  sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const dot = canvasTex(64, 64, (g) => { const l = g.createRadialGradient(32, 32, 2, 32, 32, 30); l.addColorStop(0, '#fff'); l.addColorStop(0.5, 'rgba(255,255,255,.8)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, 64, 64); });
  const snow = new THREE.Points(sg, new THREE.PointsMaterial({ map: dot, size: 0.3, transparent: true, depthWrite: false, opacity: 0.9 }));
  snow.frustumCulled = false;
  scene.add(snow);

  // 바닥 그림자
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.08 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.14; ground.receiveShadow = true; scene.add(ground);

  /* ---------- 이름 바꾸기 ---------- */
  function setName(nm) {
    const n = nm || '우리 어린이집';
    coverMat.map?.dispose(); plateMat.map?.dispose();
    coverMat.map = coverMat.emissiveMap = coverArt(n); plateMat.map = plateArt(n);
    coverMat.needsUpdate = plateMat.needsUpdate = true;
  }
  setName(name);

  /* ---------- 화면에 꼭 맞추기 ---------- */
  const views = {
    closed: { target: new THREE.Vector3(0, H / 2, 0.5), pitch: 0.03, edge: 0.93, pts: [[-W / 2, 0, 1], [W / 2, 0, 1], [-W / 2, H, 1], [W / 2, H, 1]] },
    open: { target: new THREE.Vector3(0, 5.4, 5.5), pitch: 0.4, edge: 0.9, pts: [[-W / 2, 0, 12.5], [W / 2, 0, 12.5], [-W / 2, 13.3, FZ], [W / 2, 13.3, FZ], [-W / 2, 0, 1], [W / 2, 0, 1]] },
  };
  let vw = 1, vh = 1, bottom = { closed: 90, open: 190 };
  const v3 = new THREE.Vector3();
  const setCam = (target, pitch, yaw, dist) => {
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(target); camera.updateMatrixWorld();
  };
  function fit(v, bot, top = 0) {
    // 카드가 (아래 글 자리를 뺀) 화면 안에 다 들어오는 거리·높이를 찾는다
    camera.clearViewOffset(); camera.aspect = vw / vh; camera.updateProjectionMatrix();
    const availH = 2 * (1 - (bot + top) / vh);
    let lo = 14, hi = 120, box2 = null;
    for (let i = 0; i < 22; i++) {
      const d = (lo + hi) / 2; setCam(v.target, v.pitch, 0, d);
      let x = 0, y0 = 9, y1 = -9;
      v.pts.forEach((p) => { v3.set(...p).project(camera); x = Math.max(x, Math.abs(v3.x)); y0 = Math.min(y0, v3.y); y1 = Math.max(y1, v3.y); });
      if (x < v.edge && y1 - y0 < availH * 0.93) { hi = d; box2 = [y0, y1]; } else lo = d;
    }
    v.dist = hi;
    const mid = (box2[0] + box2[1]) / 2, want = 1 - (2 * top) / vh - availH / 2;
    v.shift = ((want - mid) * vh) / 2; // 화면에서 위로 올릴 픽셀
  }
  function resize() {
    vw = host.clientWidth || 1; vh = host.clientHeight || 1;
    renderer.setSize(vw, vh);
    views.open.pitch = vw / vh < 0.75 ? 0.4 : 0.3; // 세로 화면은 조금 더 위에서 내려다본다
    fit(views.closed, Math.min(bottom.closed, vh * 0.3)); fit(views.open, Math.min(bottom.open, vh * 0.42), vw < 700 ? 54 : 0); // 좁은 화면은 위쪽 단추 자리도 비운다
  }
  const ro = new ResizeObserver(resize); ro.observe(host); resize();

  /* ---------- 손가락으로 돌려 보기 / 누르기 ---------- */
  let yaw = 0, pitchAdd = 0, yawT = 0, pitchT = 0, drag = null, idle = 0;
  const el = renderer.domElement, ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const hit = (e) => {
    const r = el.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    return ray.intersectObjects([panel, ...w1.children.slice(-1), ...w2.children.slice(-1)], false).length > 0;
  };
  const down = (e) => { drag = { x: e.clientX, y: e.clientY, yaw: yawT, p: pitchT, moved: 0 }; el.setPointerCapture?.(e.pointerId); };
  const move = (e) => {
    if (!drag) { if (e.pointerType === 'mouse') el.style.cursor = openAt === null ? (hit(e) ? 'pointer' : '') : 'grab'; return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
    if (openAt === null) return;
    yawT = clamp(drag.yaw - dx * 0.005, -0.75, 0.75); pitchT = clamp(drag.p + dy * 0.003, -0.3, 0.45); idle = 0;
  };
  const up = (e) => { if (drag && drag.moved < 12 && openAt === null && hit(e)) api.onTap?.(); drag = null; };
  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
  const cancel = () => { drag = null; }; el.addEventListener('pointercancel', cancel);

  /* ---------- 시간 흐름 ---------- */
  let openAt = null, clock = 0, last = performance.now(), raf = 0, told = false;
  const tgt = new THREE.Vector3();
  function pose(o) { // o: 누른 뒤 흐른 초(안 눌렀으면 -1)
    const fold = o < 0 ? 0 : clamp((o - 0.55) / 1.5);
    let ang = inOut(fold); if (fold >= 1) ang = 1 - Math.sin(clamp((o - 2.05) / 0.35) * Math.PI) * 0.018;
    flap.rotation.x = ang * (Math.PI / 2);
    spine.visible = fold < 0.02;
    ground.visible = fold < 0.4;
    wordPose.forEach(({ g, a, b }, i) => {
      const k = o < 0 ? 0 : inOut(clamp((o - i * 0.28) / 1.6)), arc = Math.sin(k * Math.PI);
      const bob = o < 0 ? Math.sin(clock * 1.6 + i) * 0.05 : 0;
      g.position.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k) + arc * 1.2, lerp(a[2], b[2], k) + arc * 3 + bob + 0.05);
      g.scale.setScalar(lerp(a[3], b[3], k)); g.rotation.x = -arc * 0.4;
      g.children[7].castShadow = k < 0.1;
    });
    pops.forEach(({ obj, at, kind }) => {
      const k = o < 0 ? 0 : clamp((o - at) / 0.95), s = Math.max(0.001, outBack(k));
      obj.visible = k > 0;
      if (kind === 'fold') { obj.rotation.x = (1 - s) * (Math.PI / 2); }
      else if (kind === 'rise') { obj.scale.set(lerp(0.75, 1, Math.min(1, s)), s, lerp(0.75, 1, Math.min(1, s))); }
      else if (kind === 'drop') { obj.position.y = (1 - inOut(k)) * 5 + Math.abs(Math.sin(clamp((k - 0.8) / 0.2) * Math.PI)) * 0.12; obj.scale.setScalar(clamp(k * 4, 0.001)); }
      else obj.scale.setScalar(s);
    });
    glow.intensity = clamp((o - 2.4) / 1.2) * 13;
    const c = o < 0 ? 0 : inOut(clamp((o - 0.2) / 3)), A = views.closed, B = views.open;
    tgt.lerpVectors(A.target, B.target, c);
    const sway = o < 0 ? Math.sin(clock * 0.8) * 0.09 : 0;
    camera.aspect = vw / vh;
    camera.setViewOffset(vw, vh, 0, lerp(A.shift, B.shift, c), vw, vh);
    setCam(tgt, clamp(lerp(A.pitch, B.pitch, c) + pitchAdd * c, 0.03, 1.1), yaw * c + sway, lerp(A.dist, B.dist, c));
  }
  function frameStep(now) {
    raf = requestAnimationFrame(frameStep);
    const dt = Math.min(0.1, (now - last) / 1000); last = now; clock += dt;
    let o = -1;
    if (openAt !== null) { openAt += dt; o = openAt; if (o > 5.2 && !told) { told = true; onOpened?.(); } }
    if (o > 6 && !drag) { idle += dt; if (idle > 3) { yawT += (Math.sin(clock * 0.35) * (vw < 700 ? 0.1 : 0.2) - yawT) * dt * 0.8; pitchT += (0 - pitchT) * dt * 0.8; } }
    yaw += (yawT - yaw) * Math.min(1, dt * 7); pitchAdd += (pitchT - pitchAdd) * Math.min(1, dt * 7);
    if (o > 1.5) ticks.forEach((f) => f(clock, dt)); 
    for (let i = 0; i < SN; i++) {
      const s = sSeed[i]; sPos[i * 3 + 1] -= dt * (0.7 + s * 0.9); sPos[i * 3] += Math.sin(clock * 0.9 + s * 30) * dt * 0.35;
      if (sPos[i * 3 + 1] < 0) sPos[i * 3 + 1] = 16;
    }
    sg.attributes.position.needsUpdate = true;
    pose(o);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frameStep);

  const api = {
    onTap: null,
    setName,
    setBottom(b) { bottom = { ...bottom, ...b }; resize(); },
    open() { if (openAt === null) { openAt = 0; told = false; } },
    close() { openAt = null; told = false; yawT = pitchT = yaw = pitchAdd = 0; puffState.forEach((p) => { p.born = false; }); puffs.forEach((p) => { p.visible = false; }); },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect();
      scene.traverse((o) => { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m?.map?.dispose(); m?.dispose?.(); }); });
      env.dispose(); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss(); el.remove();
    },
  };
  return api;
}
