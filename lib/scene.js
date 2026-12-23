// 오르골 입체카드: 표지(글자)를 누르면 표지가 앞으로 내려와 눈밭이 되고, 그 위로 오르골이 솟아난다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const W = 11, H = 11.5;            // 카드 너비·높이
const CZ = 5.9;                    // 오르골이 놓이는 자리(앞뒤)
const TAU = Math.PI * 2;
const C = {
  red: '#b3202c', deep: '#8c1420', gold: '#e2b355', cream: '#fff3dc', snow: '#f7f9fc',
  pine: '#1f6b4a', pine2: '#2c8259', skin: '#ffd9bd', wood: '#8a5a3a', navy: '#20386b',
};

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const outBack = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const lerp = (a, b, t) => a + (b - a) * t;

export function createCard(host, { name, fonts, onOpened }) {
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
  glow.position.set(0, 5.5, CZ + 3);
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

  /* ---------- 뒤판: 겹겹이 쌓은 종이 밤하늘 ---------- */
  const back = G(card);
  add(back, box(W, H, 0.12), C.deep, 0, H / 2, -0.06);
  const skyTex = canvasTex(512, 512, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, 0, h);
    l.addColorStop(0, '#172a57'); l.addColorStop(0.6, '#33558f'); l.addColorStop(1, '#7f9cc6');
    g.fillStyle = l; g.fillRect(0, 0, w, h);
    [[210, 0.10], [150, 0.13], [100, 0.18]].forEach(([r, a]) => {
      g.fillStyle = `rgba(255,240,200,${a})`; g.beginPath(); g.arc(365, 165, r, 0, TAU); g.fill();
    });
  });
  add(back, new THREE.PlaneGeometry(W - 1, H - 1), new THREE.MeshStandardMaterial({ map: skyTex, roughness: 0.95 }), 0, H / 2, 0.02);
  add(back, cyl(0.95, 0.95, 0.08, 48), new THREE.MeshStandardMaterial({ color: '#ffe9ae', emissive: '#ffd77a', emissiveIntensity: 0.45 }), 2.15, 7.55, 0.12).rotation.x = Math.PI / 2;

  const stars = [];
  const starGeo = paper(starShape(0.13), 0.03);
  for (let i = 0; i < 40; i++) {
    const s = add(back, starGeo, lit, (Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1) * 8 - 4, 5.4 + (Math.abs(Math.sin(i * 78.233) * 12543.7) % 1) * 3.7, 0.1);
    if (Math.hypot(s.position.x - 2.15, s.position.y - 7.55) < 1.25 || Math.hypot(s.position.x, s.position.y - 5) > 4.3) s.visible = false;
    s.castShadow = false;
    stars.push(s);
  }
  ticks.push((t) => stars.forEach((s, i) => s.scale.setScalar(0.65 + 0.5 * Math.abs(Math.sin(t * 1.3 + i * 1.7)))));

  const hill = (pts, y0, color, z) => {
    const s = new THREE.Shape();
    s.moveTo(-5, 0.4); s.lineTo(-5, y0);
    s.splineThru(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    s.lineTo(5, 0.4);
    add(back, paper(s, 0.06), color, 0, 0, z);
  };
  hill([[-3.6, 5.2], [-2.2, 4.1], [-0.6, 5.6], [1.2, 4.2], [3, 5.1], [5, 4]], 4, '#8fa9cf', 0.1);
  hill([[-3.5, 3.2], [-1, 4.1], [1.6, 3.2], [3.6, 3.9], [5, 3.2]], 3.7, '#bccde6', 0.2);
  hill([[-3, 2.8], [0, 2.3], [3, 2.9], [5, 2.4]], 2.4, '#e4ecf7', 0.3);

  // 붉은 창틀(둥근 창)
  const frame = poly([[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]]);
  const hole = new THREE.Path();
  const hw = 4.65, spring = 5.0;
  hole.moveTo(-hw, 0.4); hole.lineTo(-hw, spring);
  hole.absellipse(0, spring, hw, 4.45, Math.PI, 0, true);
  hole.lineTo(hw, 0.4); hole.closePath();
  frame.holes.push(hole);
  add(back, paper(frame, 0.1), C.red, 0, 0, 0.4);
  const trim = new THREE.CatmullRomCurve3([...Array(41)].map((_, i) => {
    const a = Math.PI - (i / 40) * Math.PI;
    return new THREE.Vector3(Math.cos(a) * (hw + 0.02), spring + Math.sin(a) * 4.47, 0.5);
  }));
  add(back, new THREE.TubeGeometry(trim, 60, 0.045, 6), gold);
  [-1, 1].forEach((s) => add(back, cyl(0.045, 0.045, spring - 0.4, 8), gold, s * (hw + 0.02), (spring + 0.4) / 2, 0.5));

  // 창틀을 두른 전나무 가지와 열매
  const leafGeo = new THREE.ConeGeometry(0.11, 0.62, 5);
  const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ roughness: 0.85 }), 170);
  const berries = new THREE.InstancedMesh(sph(0.11, 12, 8), new THREE.MeshStandardMaterial({ roughness: 0.35 }), 30);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < 170; i++) {
    const a = Math.PI * (0.06 + 0.88 * (i / 169)), j = (i * 0.618) % 1;
    dummy.position.set(Math.cos(a) * (hw + 0.12), spring + Math.sin(a) * 4.55, 0.56 + j * 0.12);
    dummy.rotation.set(0.35 * (j - 0.5), 0, a + (i % 2 ? 0.75 : -0.75) + (a > Math.PI / 2 ? 0 : Math.PI) + (j - 0.5) * 0.7);
    dummy.scale.setScalar(0.85 + j * 0.45);
    dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(i, col.set(i % 3 ? C.pine : C.pine2));
  }
  for (let i = 0; i < 30; i++) {
    const a = Math.PI * (0.08 + 0.84 * (i / 29));
    dummy.position.set(Math.cos(a) * (hw + (i % 2 ? 0.02 : 0.24)), spring + Math.sin(a) * 4.55, 0.78);
    dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(i % 3 ? 0.8 : 1.25);
    dummy.updateMatrix(); berries.setMatrixAt(i, dummy.matrix);
    berries.setColorAt(i, col.set(i % 3 ? '#d92b34' : C.gold));
  }
  leaves.castShadow = berries.castShadow = true;
  const garland = G(back); garland.add(leaves, berries);
  pop(garland, 1.5, 'fade');

  /* ---------- 표지(열리면 눈밭) ---------- */
  const flap = G(card, 0, 0, 0.98);
  const coverMat = new THREE.MeshStandardMaterial({ roughness: 0.8, emissive: '#ffffff', emissiveIntensity: 0.2 });
  const floorMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const edge = mat(C.deep);
  const panel = add(flap, box(W, H, 0.12), [edge, edge, edge, edge, coverMat, floorMat], 0, H / 2, 0);
  panel.name = 'cover';
  add(card, box(W, 0.05, 0.96), '#eef3fb', 0, 0.035, 0.44); // 접히는 자리(뒤판과 눈밭 사이)
  // 닫혔을 때 옆면이 비지 않도록 두께를 채운 상자
  const spine = G(card);
  [-1, 1].forEach((s) => add(spine, box(0.1, H, 0.44), C.deep, s * (W / 2 - 0.05), H / 2, 0.72));
  add(spine, box(W, 0.1, 0.44), C.deep, 0, H - 0.05, 0.72);

  floorMat.map = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#f3f7fd'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      g.fillStyle = i % 3 ? 'rgba(190,208,234,.35)' : 'rgba(255,255,255,.9)';
      g.beginPath(); g.arc(((i * 0.618) % 1) * w, ((i * 0.7548) % 1) * h, 1 + (i % 4), 0, TAU); g.fill();
    }
    g.strokeStyle = '#d9ab4e'; g.lineWidth = 6; g.strokeRect(22, 22, w - 44, h - 44);
  });

  function flake(g, x, y, r) {
    g.save(); g.translate(x, y); g.lineWidth = Math.max(2, r * 0.09); g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      g.rotate(TAU / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r);
      [0.5, 0.75].forEach((k) => { g.moveTo(-r * 0.22, -r * (k + 0.2)); g.lineTo(0, -r * k); g.lineTo(r * 0.22, -r * (k + 0.2)); });
      g.stroke();
    }
    g.restore();
  }
  function coverArt(nm) {
    return canvasTex(1100, 1150, (g, w, h) => {
      const l = g.createRadialGradient(w / 2, h * 0.45, 100, w / 2, h / 2, 800);
      l.addColorStop(0, '#c82a36'); l.addColorStop(1, '#961722');
      g.fillStyle = l; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,225,200,.13)';
      for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) flake(g, 100 + x * 190 + (y % 2 ? 95 : 0) - 40, 100 + y * 190, y % 2 ? 34 : 50);
      g.strokeStyle = '#e2b355'; g.lineWidth = 7; g.strokeRect(38, 38, w - 76, h - 76);
      g.lineWidth = 2.5; g.strokeRect(54, 54, w - 108, h - 108);
      // 어린이집 이름
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff3dc';
      fitText(g, nm, w - 260, 84, fonts.ko);
      g.shadowColor = 'rgba(60,0,8,.55)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
      g.fillText(nm, w / 2, h * 0.775);
      const tw = Math.min(g.measureText(nm).width, w - 260);
      g.shadowColor = 'transparent'; g.strokeStyle = '#e2b355'; g.lineWidth = 3;
      const uy = h * 0.835;
      g.beginPath(); g.moveTo(w / 2 - tw / 2, uy); g.lineTo(w / 2 - 26, uy); g.moveTo(w / 2 + 26, uy); g.lineTo(w / 2 + tw / 2, uy); g.stroke();
      flake(g, w / 2, uy, 16);
    });
  }

  // 표지 위 장식: 종이 호랑가시 잎과 열매
  const holly = G(flap, 0, 9.35, 0.1);
  const hs = new THREE.Shape();
  hs.moveTo(0, 0);
  [[0.35, 0.34], [0.75, 0.28], [1.1, 0.36], [1.75, 0]].forEach(([x, y], i, arr) => {
    const [px, py] = i ? arr[i - 1] : [0, 0];
    hs.quadraticCurveTo((px + x) / 2, Math.min(py, y) - 0.02, x, y);
  });
  [[1.1, -0.36], [0.75, -0.28], [0.35, -0.34], [0, 0]].forEach(([x, y], i, arr) => {
    const [px, py] = i ? arr[i - 1] : [1.75, 0];
    hs.quadraticCurveTo((px + x) / 2, Math.max(py, y) + 0.02, x, y);
  });
  [[0.25, C.pine2], [Math.PI - 0.25, C.pine2], [-0.35, C.pine], [Math.PI + 0.35, C.pine]].forEach(([r, c], i) => {
    const m = add(holly, paper(hs, 0.05), c, 0, 0, i < 2 ? 0.08 : 0); m.rotation.z = r;
  });
  [[-0.2, 0.08], [0.2, 0.08], [0, -0.22]].forEach(([x, y]) => add(holly, sph(0.21), new THREE.MeshStandardMaterial({ color: '#e23540', roughness: 0.3 }), x, y, 0.24));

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
  const coverEm = 8.9 / w2.userData.w;
  const gap = 0.32, endEm = 8.3 / (w1.userData.w + w2.userData.w + gap);
  const total = (w1.userData.w + w2.userData.w + gap) * endEm;
  const wordPose = [
    { g: w1, a: [-0.9, 7.25, 1.2, coverEm], b: [-total / 2 + (w1.userData.w * endEm) / 2, 10.42, 0.68, endEm] },
    { g: w2, a: [0, 5.05, 1.2, coverEm], b: [total / 2 - (w2.userData.w * endEm) / 2, 10.42, 0.68, endEm] },
  ];

  /* ---------- 눈밭 위 풍경 ---------- */
  const stage = G(card, 0, 0.07, 0);

  // 마을 집
  function house(x, z, w, h, rh, color, church) {
    const g = G(stage, x, 0, z);
    add(g, box(w, h, 0.55), color, 0, h / 2, 0);
    add(g, paper(poly([[-w / 2, 0], [w / 2, 0], [0, rh]]), 0.55), color, 0, h, -0.275);
    const L = Math.hypot(w / 2 + 0.18, rh * (1 + 0.36 / w)), ang = Math.atan2(rh, w / 2);
    [-1, 1].forEach((s) => {
      const r = add(g, box(L, 0.15, 0.8), C.snow, (s * (w / 2 + 0.18)) / 2, h + rh / 2 + 0.02, 0);
      r.rotation.z = -s * ang;
    });
    if (church) {
      add(g, box(0.07, 0.6, 0.07), gold, 0, h + rh + 0.36, 0); add(g, box(0.34, 0.07, 0.07), gold, 0, h + rh + 0.44, 0);
      add(g, cyl(0.24, 0.24, 0.06, 24), lit, 0, h - 0.35, 0.27).rotation.x = Math.PI / 2;
    } else {
      add(g, box(0.16, 0.5, 0.2), C.wood, w * 0.28, h + rh * 0.75, 0);
      add(g, box(0.22, 0.1, 0.26), C.snow, w * 0.28, h + rh * 0.75 + 0.28, 0);
    }
    const rows = h > 1.7 ? 2 : 1;
    for (let r = 0; r < rows; r++) [-1, 1].forEach((s) => {
      const wx = s * w * 0.24, wy = h - 0.55 - r * 0.75 - (church ? 0.4 : 0);
      add(g, box(0.3, 0.38, 0.06), lit, wx, wy, 0.28);
      add(g, box(0.04, 0.38, 0.08), C.cream, wx, wy, 0.29); add(g, box(0.3, 0.04, 0.08), C.cream, wx, wy, 0.29);
    });
    add(g, box(0.32, 0.5, 0.06), C.wood, 0, 0.25, 0.28);
    return g;
  }
  pop(house(-4.5, 1.32, 1.35, 1.35, 0.85, '#d9574f'), 2.0, 'fold');
  pop(house(-3.0, 1.3, 1.1, 2.3, 1.35, '#f0dcb8', true), 2.12, 'fold');
  pop(house(-1.6, 1.32, 1.3, 1.25, 0.8, '#e0a141'), 2.24, 'fold');
  pop(house(1.55, 1.32, 1.3, 1.3, 0.8, '#7fa8b8'), 2.24, 'fold');
  pop(house(3.0, 1.3, 1.25, 2.0, 0.9, '#3f8379'), 2.12, 'fold');
  pop(house(4.5, 1.32, 1.35, 1.35, 0.85, '#c9434a'), 2.0, 'fold');

  // 눈 덮인 나무
  function pine(x, z, s) {
    const g = G(stage, x, 0, z), k = G(g);
    k.scale.setScalar(s);
    add(k, cyl(0.12, 0.15, 0.4, 10), C.wood, 0, 0.2, 0);
    [[0.78, 1.0, 0.75], [0.6, 0.9, 1.3], [0.4, 0.8, 1.85]].forEach(([r, h, y]) => {
      add(k, new THREE.ConeGeometry(r, h, 14), C.pine, 0, y, 0);
      add(k, new THREE.ConeGeometry(r * 0.56, h * 0.54, 14), C.snow, 0, y + h * 0.25, 0);
    });
    return g;
  }
  [[-4.95, 2.75, 0.85], [4.95, 2.75, 0.85], [-4.95, 9.2, 0.62], [4.98, 8.9, 0.55]].forEach(([x, z, s], i) => pop(pine(x, z, s), 2.4 + i * 0.1));

  /* ---------- 오르골 ---------- */
  const mb = pop(G(stage, 0, 0, CZ), 2.2, 'rise');
  const R = 2.75;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; add(mb, sph(0.2), gold, Math.sin(a) * 2.5, 0.14, Math.cos(a) * 2.5); }
  add(mb, cyl(R + 0.12, R + 0.2, 0.16, 64), gold, 0, 0.32, 0);
  add(mb, cyl(R, R, 0.95, 64), C.red, 0, 0.85, 0);
  add(mb, cyl(R + 0.14, R + 0.1, 0.14, 64), gold, 0, 1.36, 0);
  // 옆면의 금빛 별 장식
  const deco = paper(starShape(0.2), 0.04);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + TAU / 32;
    if (Math.abs(Math.sin(a / 2)) < 0.28) continue;
    const s = add(mb, deco, gold, Math.sin(a) * R, 0.85, Math.cos(a) * R); s.rotation.y = a;
  }
  // 깜빡이는 전구
  const bulbs = new THREE.InstancedMesh(sph(0.085, 10, 8), new THREE.MeshBasicMaterial(), 36);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    dummy.position.set(Math.sin(a) * (R + 0.14), 1.47, Math.cos(a) * (R + 0.14)); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
    dummy.updateMatrix(); bulbs.setMatrixAt(i, dummy.matrix); bulbs.setColorAt(i, col.set('#fff'));
  }
  mb.add(bulbs);
  const on = new THREE.Color('#ffe69a'), off = new THREE.Color('#a8742c');
  let lastBlink = -1;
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

  // 도는 판
  const disc = G(mb, 0, 1.43, 0);
  add(disc, cyl(R - 0.02, R - 0.02, 0.08, 64), C.snow);
  ticks.push((t) => { disc.rotation.y = t * 0.38; });

  // 큰 트리
  const tree = G(disc, 0, 0.04, 0);
  add(tree, cyl(0.22, 0.28, 0.5, 14), C.wood, 0, 0.25, 0);
  const tiers = [[1.35, 1.6, 1.15], [1.12, 1.45, 1.95], [0.86, 1.3, 2.75], [0.58, 1.15, 3.5]];
  tiers.forEach(([r, h, y], i) => {
    add(tree, new THREE.ConeGeometry(r, h, 28), i % 2 ? C.pine2 : C.pine, 0, y, 0);
    for (let k = 0; k < 14; k++) { // 가지 끝에 쌓인 눈
      const a = (k / 14) * TAU + i * 0.2;
      const s = add(tree, sph(0.13 * (0.7 + r * 0.35), 8, 6), C.snow, Math.sin(a) * r * 0.95, y - h / 2 + 0.05, Math.cos(a) * r * 0.95);
      s.scale.y = 0.6; s.castShadow = false;
    }
  });
  const topStar = add(tree, paper(starShape(0.42), 0.14), lit, 0, 4.3, -0.07);
  topStar.geometry.translate(0, 0, 0);
  const orn = new THREE.InstancedMesh(sph(0.115, 12, 10), new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.2, envMap: env }), 44);
  const bulbs2 = new THREE.InstancedMesh(sph(0.06, 8, 6), new THREE.MeshBasicMaterial(), 60);
  const place = (mesh, i, n, turn) => {
    const u = (i + 0.5) / n, tier = tiers[Math.min(3, Math.floor(u * 4))], v = (u * 4) % 1;
    const [r, h, y] = tier, yy = 0.12 + v * 0.42, rr = r * (1 - yy) + 0.03, a = u * TAU * turn;
    dummy.position.set(Math.sin(a) * rr, y - h / 2 + yy * h, Math.cos(a) * rr);
    dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
  };
  const oc = ['#e23540', C.gold, '#4f8fd0', '#ffffff', '#e8839a'];
  for (let i = 0; i < 44; i++) { place(orn, i, 44, 17.3); orn.setColorAt(i, col.set(oc[i % 5])); }
  for (let i = 0; i < 60; i++) { place(bulbs2, i, 60, 9.2); bulbs2.setColorAt(i, col.set('#fff')); }
  tree.add(orn, bulbs2);
  ticks.push((t) => {
    topStar.rotation.y = t * 0.9;
    const b = Math.floor(t * 2.2);
    if (b === lastBlink) return;
    lastBlink = b;
    for (let i = 0; i < 36; i++) bulbs.setColorAt(i, (i + b) % 3 ? on : off);
    for (let i = 0; i < 60; i++) bulbs2.setColorAt(i, (i + b) % 3 ? on : off);
    bulbs.instanceColor.needsUpdate = bulbs2.instanceColor.needsUpdate = true;
  });

  // 손잡고 도는 아이들
  const kidLook = [
    { coat: '#d8434b', hat: '#fff3dc', hair: '#4a2f22', scarf: '#2c8259' },
    { coat: '#3f7fc1', hat: '#e2b355', hair: '#2b2220', scarf: '#fff3dc', pig: 1 },
    { coat: '#e9a63a', hat: '#c1303a', hair: '#6b4128', scarf: '#c1303a', santa: 1 },
    { coat: '#3d9470', hat: '#e8839a', hair: '#2b2220', scarf: '#e2b355' },
    { coat: '#e8839a', hat: '#ffffff', hair: '#5a3726', scarf: '#8a67b0', pig: 1 },
    { coat: '#7d68b3', hat: '#3f7fc1', hair: '#2b2220', scarf: '#e9a63a' },
    { coat: '#f3ead8', hat: '#c1303a', hair: '#4a2f22', scarf: '#3f7fc1', santa: 1 },
  ];
  const legGeo = cyl(0.085, 0.085, 0.3, 10), bootGeo = sph(0.13, 12, 8), headGeo = sph(0.35), eyeGeo = sph(0.04, 10, 8), cheekGeo = sph(0.065, 10, 8);
  kidLook.forEach((k, i) => {
    const a = (i / 7) * TAU, g = G(disc, Math.sin(a) * 2.05, 0.04, Math.cos(a) * 2.05);
    g.rotation.y = a;
    const body = G(g);
    const legs = [-1, 1].map((s) => {
      const l = G(body, s * 0.15, 0.42, 0);
      add(l, legGeo, '#4b4f63', 0, -0.14, 0); add(l, bootGeo, C.wood, 0, -0.33, 0.05).scale.set(0.9, 0.7, 1.25);
      return l;
    });
    add(body, cyl(0.2, 0.39, 0.6, 20), k.coat, 0, 0.65, 0);
    [0.52, 0.68].forEach((y) => add(body, sph(0.035, 8, 6), C.cream, 0, y, 0.36 - (y - 0.45) * 0.3));
    add(body, new THREE.TorusGeometry(0.2, 0.08, 10, 20), k.scarf, 0, 0.95, 0).rotation.x = Math.PI / 2;
    const tail = add(body, box(0.13, 0.32, 0.06), k.scarf, 0.12, 0.8, 0.29); tail.rotation.x = -0.25;
    const head = G(body, 0, 1.24, 0);
    add(head, headGeo, C.skin);
    add(head, sph(0.37), k.hair, 0, 0.05, -0.06);
    [-1, 1].forEach((s) => {
      add(head, eyeGeo, '#2b2220', s * 0.125, 0.0, 0.325);
      add(head, cheekGeo, '#f7a08f', s * 0.2, -0.09, 0.275).scale.z = 0.4;
      if (k.pig) add(head, sph(0.13, 12, 8), k.hair, s * 0.38, -0.12, -0.04);
    });
    const smile = add(head, new THREE.TorusGeometry(0.06, 0.014, 6, 12, Math.PI), '#b5473f', 0, -0.09, 0.325); smile.rotation.z = Math.PI;
    if (k.santa) {
      const c = add(head, new THREE.ConeGeometry(0.33, 0.6, 18), k.hat, 0.02, 0.48, -0.03); c.rotation.z = -0.2;
      add(head, sph(0.1, 10, 8), C.snow, 0.09, 0.78, -0.03);
    } else {
      add(head, new THREE.SphereGeometry(0.385, 20, 10, 0, TAU, 0, Math.PI / 2), k.hat, 0, 0.13, -0.03);
      add(head, sph(0.12, 10, 8), C.snow, 0, 0.57, -0.03);
    }
    const rim = add(head, new THREE.TorusGeometry(0.34, 0.07, 8, 22), k.santa ? C.snow : k.hat, 0, 0.17, -0.03); rim.rotation.x = Math.PI / 2;
    const arms = [-1, 1].map((s) => {
      const p = G(body, s * 0.19, 0.84, 0); p.rotation.y = s * 0.45;
      const q = G(p); add(q, cyl(0.075, 0.095, 0.62, 10), k.coat, s * 0.31, 0, 0).rotation.z = Math.PI / 2;
      add(q, sph(0.1, 10, 8), k.scarf, s * 0.65, 0, 0);
      return q;
    });
    ticks.push((t) => {
      const p = t * 4.2 + (i % 2) * Math.PI;
      legs[0].rotation.z = Math.sin(p) * 0.32; legs[1].rotation.z = Math.sin(p + 0.9) * 0.32;
      legs[0].rotation.x = Math.sin(p) * 0.35; legs[1].rotation.x = -Math.sin(p) * 0.35;
      body.position.y = Math.abs(Math.sin(p)) * 0.14;
      head.rotation.z = Math.sin(t * 2.1 + i) * 0.13;
      arms[0].rotation.z = 0.18 + Math.sin(t * 2.1) * 0.22; arms[1].rotation.z = -0.18 - Math.sin(t * 2.1) * 0.22;
    });
  });

  /* ---------- 오르골을 도는 기차 ---------- */
  const rail = pop(G(stage, 0, 0, CZ), 1.95, 'grow');
  const TR = 4.15;
  [-0.2, 0.2].forEach((d) => { add(rail, new THREE.TorusGeometry(TR + d, 0.035, 6, 90), gold, 0, 0.1, 0).rotation.x = Math.PI / 2; });
  const ties = new THREE.InstancedMesh(box(0.7, 0.06, 0.16), mat(C.wood), 52);
  for (let i = 0; i < 52; i++) {
    const a = (i / 52) * TAU; dummy.position.set(Math.sin(a) * TR, 0.04, Math.cos(a) * TR); dummy.rotation.set(0, a + Math.PI / 2, 0); dummy.scale.setScalar(1);
    dummy.updateMatrix(); ties.setMatrixAt(i, dummy.matrix);
  }
  ties.receiveShadow = true; rail.add(ties);
  const train = pop(G(stage, 0, 0, CZ), 2.8, 'rise');
  const wheels = [];
  const car = (len) => {
    const g = G(train);
    [-1, 1].forEach((s) => [-1, 1].forEach((f) => {
      const w = G(g, s * 0.29, 0.24, f * len * 0.3);
      add(w, cyl(0.15, 0.15, 0.08, 16), '#2f3550').rotation.z = Math.PI / 2;
      add(w, box(0.1, 0.24, 0.045), gold); wheels.push(w);
    }));
    add(g, box(0.56, 0.12, len), '#2f3550', 0, 0.34, 0);
    return g;
  };
  const engine = car(1.15);
  add(engine, cyl(0.26, 0.26, 0.72, 20), C.red, 0, 0.66, 0.2).rotation.x = Math.PI / 2;
  add(engine, cyl(0.27, 0.27, 0.08, 20), gold, 0, 0.66, 0.56).rotation.x = Math.PI / 2;
  add(engine, sph(0.1), lit, 0, 0.72, 0.63);
  add(engine, box(0.58, 0.74, 0.44), C.pine, 0, 0.77, -0.32); add(engine, box(0.7, 0.09, 0.56), C.snow, 0, 1.18, -0.32);
  [-1, 1].forEach((s) => add(engine, box(0.03, 0.26, 0.24), lit, s * 0.29, 0.88, -0.32));
  add(engine, cyl(0.13, 0.08, 0.34, 14), gold, 0, 1.05, 0.38);
  const cars = [engine];
  const gift = (p, s, c, r, x, y, z, ry = 0) => {
    const g = G(p, x, y, z); g.rotation.y = ry;
    add(g, box(s, s, s), c, 0, s / 2, 0); add(g, box(s * 1.02, s * 1.02, s * 0.2), r, 0, s / 2, 0); add(g, box(s * 0.2, s * 1.02, s * 1.02), r, 0, s / 2, 0);
    [-1, 1].forEach((k) => { const b = add(g, new THREE.TorusGeometry(s * 0.16, s * 0.055, 8, 14), r, k * s * 0.15, s * 1.12, 0); b.rotation.z = k * 0.5; });
    return g;
  };
  ['#3f7fc1', '#e9a63a', '#3d9470'].forEach((c, i) => {
    const g = car(0.88); add(g, box(0.58, 0.32, 0.86), c, 0, 0.54, 0);
    if (i === 0) { gift(g, 0.34, C.red, C.cream, 0, 0.66, 0.2); gift(g, 0.3, C.cream, C.pine, 0, 0.66, -0.2, 0.3); }
    if (i === 1) { // 곰인형
      add(g, sph(0.24), '#a8713f', 0, 0.82, 0); const h = G(g, 0, 1.16, 0); add(h, sph(0.21), '#b97f4a');
      [-1, 1].forEach((s) => { add(h, sph(0.08), '#a8713f', s * 0.15, 0.17, 0); add(h, sph(0.028, 8, 6), '#2b2220', s * 0.18, 0.04, 0.12); });
      ticks.push((t) => { h.rotation.z = Math.sin(t * 3) * 0.16; });
    }
    if (i === 2) { add(g, new THREE.ConeGeometry(0.28, 0.5, 14), C.pine, 0, 0.92, 0); add(g, new THREE.ConeGeometry(0.2, 0.42, 14), C.pine2, 0, 1.2, 0); add(g, sph(0.07), gold, 0, 1.44, 0); }
    cars.push(g);
  });
  const puffs = [...Array(7)].map(() => { const p = add(stage, sph(0.2, 12, 8), new THREE.MeshStandardMaterial({ color: '#fff', transparent: true, opacity: 0.8 })); p.castShadow = false; p.visible = false; return p; });
  const puffState = puffs.map((_, i) => ({ age: i / 7, x: 0, z: 0, born: false }));
  ticks.push((t, dt) => {
    const th = t * 0.42;
    cars.forEach((c, i) => {
      const a = th - (i ? 0.265 + (i - 1) * 0.245 : 0);
      c.position.set(Math.sin(a) * TR, 0, Math.cos(a) * TR); c.rotation.y = a + Math.PI / 2;
    });
    wheels.forEach((w) => { w.rotation.x = t * 5; });
    const fa = th + 0.09;
    puffState.forEach((p, i) => {
      p.age += dt * 0.55;
      if (p.age > 1) { p.age %= 1; p.x = Math.sin(fa) * TR; p.z = CZ + Math.cos(fa) * TR; p.born = train.visible && train.scale.y > 0.95; }
      const m = puffs[i]; m.visible = p.born;
      m.position.set(p.x, 1.3 + p.age * 1.5, p.z); m.scale.setScalar(0.45 + p.age * 1.1); m.material.opacity = 0.75 * (1 - p.age);
    });
  });

  /* ---------- 눈사람·선물·가로등 ---------- */
  const sm = pop(G(stage, 4.15, 0, 10.55), 2.9);
  add(sm, sph(0.66), C.snow, 0, 0.55, 0); add(sm, sph(0.48), C.snow, 0, 1.35, 0);
  const smh = G(sm, 0, 2.0, 0); smh.rotation.y = -0.4;
  add(smh, sph(0.36), C.snow);
  [-1, 1].forEach((s) => { add(smh, sph(0.045, 10, 8), '#22252f', s * 0.13, 0.07, 0.33); add(smh, cheekGeo, '#f7b0a5', s * 0.22, -0.05, 0.28).scale.z = 0.4; });
  const nose = add(smh, new THREE.ConeGeometry(0.065, 0.34, 10), '#ee8434', 0, -0.01, 0.48); nose.rotation.x = Math.PI / 2;
  add(smh, cyl(0.42, 0.42, 0.06, 24), '#2b2f42', 0, 0.28, 0); add(smh, cyl(0.26, 0.28, 0.42, 24), '#2b2f42', 0, 0.5, 0); add(smh, cyl(0.285, 0.285, 0.1, 24), C.red, 0, 0.36, 0);
  add(sm, new THREE.TorusGeometry(0.33, 0.1, 10, 24), C.red, 0, 1.7, 0).rotation.x = Math.PI / 2;
  add(sm, box(0.18, 0.5, 0.08), C.red, -0.16, 1.42, 0.45).rotation.x = -0.15;
  [1.2, 1.42].forEach((y) => add(sm, sph(0.05, 8, 6), '#22252f', 0.06, y, 0.47));
  const wave = [-1, 1].map((s) => { const p = G(sm, s * 0.42, 1.45, 0); add(p, cyl(0.035, 0.045, 0.75, 8), C.wood, 0, 0.36, 0); const f = add(p, cyl(0.025, 0.03, 0.26, 6), C.wood, 0.07, 0.62, 0); f.rotation.z = -0.7; add(p, sph(0.1, 10, 8), C.pine2, 0, 0.74, 0); return p; });
  ticks.push((t) => { wave[0].rotation.z = 0.75 + Math.sin(t * 4.5) * 0.35; wave[1].rotation.z = -1.25; smh.rotation.z = Math.sin(t * 2.2) * 0.1; });

  const gifts = pop(G(stage, -4.2, 0, 10.5), 2.9);
  gift(gifts, 0.85, '#3d9470', C.gold, -0.3, 0, -0.15, 0.2); gift(gifts, 0.62, C.red, C.cream, 0.52, 0, 0.2, -0.35); gift(gifts, 0.5, '#3f7fc1', C.cream, -0.3, 0.86, -0.15, 0.5);

  /* ---------- 하늘을 나는 산타 ---------- */
  function deer(p, nose) {
    const g = G(p), b = '#a5693c';
    const bd = add(g, new THREE.CapsuleGeometry(0.2, 0.42, 6, 14), b); bd.rotation.x = Math.PI / 2;
    const nk = add(g, cyl(0.09, 0.13, 0.42, 10), b, 0, 0.24, 0.34); nk.rotation.x = 0.5;
    const hd = G(g, 0, 0.48, 0.48); add(hd, sph(0.15, 14, 10), b).scale.z = 1.35; add(hd, sph(nose ? 0.07 : 0.05, 10, 8), nose ? '#ff3b3b' : '#2b2220', 0, -0.02, 0.21);
    [-1, 1].forEach((s) => {
      const an = add(hd, cyl(0.02, 0.028, 0.42, 6), '#e6cfa6', s * 0.13, 0.27, -0.05); an.rotation.z = -s * 0.45;
      const tw = add(hd, cyl(0.016, 0.02, 0.2, 6), '#e6cfa6', s * 0.21, 0.32, 0.05); tw.rotation.set(0.7, 0, -s * 0.2);
      add(hd, sph(0.022, 6, 5), '#2b2220', s * 0.12, 0.04, 0.1);
    });
    add(g, new THREE.TorusGeometry(0.14, 0.035, 8, 16), C.red, 0, 0.2, 0.3).rotation.x = Math.PI / 2 + 0.5;
    add(g, sph(0.07, 8, 6), C.cream, 0, 0.08, -0.44);
    const legs = [[-0.11, 0.24], [0.11, 0.24], [-0.11, -0.24], [0.11, -0.24]].map(([x, z]) => { const l = G(g, x, -0.12, z); add(l, cyl(0.045, 0.035, 0.42, 8), b, 0, -0.2, 0); add(l, sph(0.045, 8, 6), '#2b2220', 0, -0.41, 0); return l; });
    return { g, legs };
  }
  const fly = pop(G(stage), 3.3, 'grow');
  const d1 = deer(fly, true), d2 = deer(fly, false), sl = G(fly);
  const sp = new THREE.Shape();
  sp.moveTo(-0.62, 0); sp.lineTo(0.42, 0); sp.quadraticCurveTo(0.8, 0.02, 0.74, 0.42); sp.quadraticCurveTo(0.6, 0.3, 0.3, 0.3); sp.lineTo(-0.2, 0.34); sp.quadraticCurveTo(-0.42, 0.4, -0.5, 0.78); sp.quadraticCurveTo(-0.86, 0.6, -0.62, 0);
  const sb = add(sl, paper(sp, 0.6), C.red, 0.3, -0.2, 0); sb.rotation.y = -Math.PI / 2;
  [-1, 1].forEach((s) => { const r = add(sl, cyl(0.03, 0.03, 1.4, 8), gold, s * 0.27, -0.36, 0.05); r.rotation.x = Math.PI / 2; add(sl, cyl(0.02, 0.02, 0.18, 6), gold, s * 0.27, -0.27, 0.3); add(sl, cyl(0.02, 0.02, 0.18, 6), gold, s * 0.27, -0.27, -0.3); });
  add(sl, sph(0.3), '#c9a36a', 0, 0.32, -0.34);
  add(sl, sph(0.26), '#d5333d', 0, 0.28, 0.08); add(sl, sph(0.17), C.skin, 0, 0.62, 0.1); add(sl, sph(0.16), C.snow, 0, 0.53, 0.17);
  const sh = add(sl, new THREE.ConeGeometry(0.17, 0.36, 14), '#d5333d', 0, 0.86, 0.06); sh.rotation.x = -0.25; add(sl, sph(0.06, 8, 6), C.snow, 0, 1.03, 0.0);
  const sa = G(sl, 0.22, 0.4, 0.1); add(sa, cyl(0.06, 0.07, 0.36, 8), '#d5333d', 0, 0.18, 0); add(sa, sph(0.07, 8, 6), C.snow, 0, 0.38, 0);
  const orbit = (a) => [Math.sin(a) * 4.0, 7.35 + Math.sin(a * 2) * 0.35, 5.0 + Math.cos(a) * 2.9];
  const ahead = new THREE.Vector3();
  ticks.push((t) => {
    const a = -t * 0.36;
    [[d1.g, 0.62], [d2.g, 0.36], [sl, 0]].forEach(([g, o]) => {
      const p = orbit(a - o), q = orbit(a - o - 0.05);
      g.position.set(...p); ahead.set(...q); stage.localToWorld(ahead); g.lookAt(ahead);
    });
    [d1, d2].forEach((d, k) => d.legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 8 + k + (i < 2 ? 0 : 2.4)) * 0.75; }));
    sa.rotation.z = -0.5 + Math.sin(t * 5) * 0.4;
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
    open: { target: new THREE.Vector3(0, 4.3, 5), pitch: 0.4, edge: 0.9, pts: [[-W / 2, 0, 12.5], [W / 2, 0, 12.5], [-W / 2, H + 0.2, 0.5], [W / 2, H + 0.2, 0.5], [-W / 2, 0, 1], [W / 2, 0, 1]] },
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
    views.open.pitch = vw / vh < 0.75 ? 0.54 : 0.36; // 세로 화면은 조금 더 위에서 내려다본다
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
    holly.visible = fold < 0.95;
    wordPose.forEach(({ g, a, b }, i) => {
      const k = o < 0 ? 0 : inOut(clamp((o - i * 0.28) / 1.6)), arc = Math.sin(k * Math.PI);
      const bob = o < 0 ? Math.sin(clock * 1.6 + i) * 0.05 : 0;
      g.position.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k) + arc * 1.4, lerp(a[2], b[2], k) + arc * 3 + bob + 0.05);
      g.scale.setScalar(lerp(a[3], b[3], k)); g.rotation.x = -arc * 0.4;
    });
    pops.forEach(({ obj, at, kind }) => {
      const k = o < 0 ? 0 : clamp((o - at) / 0.95), s = Math.max(0.001, outBack(k));
      obj.visible = k > 0;
      if (kind === 'fold') { obj.rotation.x = (1 - s) * (Math.PI / 2); }
      else if (kind === 'rise') { obj.scale.set(lerp(0.75, 1, Math.min(1, s)), s, lerp(0.75, 1, Math.min(1, s))); }
      else obj.scale.setScalar(kind === 'fade' ? 1 : s);
    });
    glow.intensity = clamp((o - 2.4) / 1.2) * 13;
    const c = o < 0 ? 0 : inOut(clamp((o - 0.2) / 2.5)), A = views.closed, B = views.open;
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
    if (openAt !== null) { openAt += dt; o = openAt; if (o > 3.3 && !told) { told = true; onOpened?.(); } }
    if (o > 4 && !drag) { idle += dt; if (idle > 3) { yawT += (Math.sin(clock * 0.35) * (vw < 700 ? 0.1 : 0.2) - yawT) * dt * 0.8; pitchT += (0 - pitchT) * dt * 0.8; } }
    yaw += (yawT - yaw) * Math.min(1, dt * 7); pitchAdd += (pitchT - pitchAdd) * Math.min(1, dt * 7);
    if (o > 1.5) ticks.forEach((f) => f(clock, dt)); else if (o < 0) ticks[0](clock, dt);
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
