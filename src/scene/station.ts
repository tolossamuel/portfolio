import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The dock at the top of the line, built entirely from code: a spun habitat
 * ring, a counter-rotating service ring, truss booms, solar wings, radiators
 * and docked shuttles. Local +Y points away from Earth.
 */

export interface Station {
  group: THREE.Group;
  climber: THREE.Group;
  update(time: number): void;
}

/** Hull plating: panel seams, tone shifts, rivets and hatches. */
function plating(seed: number, light: string, seams = 'rgba(12,16,22,.85)') {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = light;
  g.fillRect(0, 0, 512, 512);
  const split = (x: number, y: number, w: number, h: number, d: number) => {
    if (d > 0 && (w > 46 || h > 46) && rnd() > 0.12) {
      const k = 0.3 + rnd() * 0.4;
      if (w > h) { split(x, y, w * k, h, d - 1); split(x + w * k, y, w * (1 - k), h, d - 1); }
      else { split(x, y, w, h * k, d - 1); split(x, y + h * k, w, h * (1 - k), d - 1); }
      return;
    }
    const tone = rnd();
    g.fillStyle = tone > 0.5 ? `rgba(255,255,255,${(tone - 0.5) * 0.22})` : `rgba(0,0,0,${tone * 0.42})`;
    g.fillRect(x, y, w, h);
    g.strokeStyle = seams;
    g.lineWidth = 1.6;
    g.strokeRect(x, y, w, h);
    if (rnd() > 0.72) {
      g.fillStyle = 'rgba(20,25,33,.7)';
      g.fillRect(x + w * 0.25, y + h * 0.3, w * 0.5, Math.min(6, h * 0.3));
    }
    g.fillStyle = 'rgba(0,0,0,.35)';
    for (const [a, b] of [[4, 4], [w - 5, 4], [4, h - 5], [w - 5, h - 5]] as const) g.fillRect(x + a, y + b, 1.6, 1.6);
  };
  split(0, 0, 512, 512, 7);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function solarCells() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0a1530';
  g.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 16; x++) for (let y = 0; y < 8; y++) {
    const l = 13 + ((x * 7 + y * 13) % 5) * 2;
    g.fillStyle = `hsl(${218 + ((x + y) % 3) * 5} 62% ${l}%)`;
    g.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29);
    g.strokeStyle = 'rgba(190,205,235,.22)';
    g.lineWidth = 0.7;
    for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x * 32 + k * 8, y * 32 + 2); g.lineTo(x * 32 + k * 8, y * 32 + 30); g.stroke(); }
  }
  g.fillStyle = '#b98a3c';
  for (let x = 0; x <= 512; x += 128) g.fillRect(x - 2, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function windowsTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 64);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 128; i++) {
    const r = Math.abs(Math.sin(i * 91.7 + row * 37.1) * 43758.5) % 1;
    if (r < 0.34) continue;
    g.fillStyle = r > 0.9 ? '#cfe4ff' : `rgba(255,${190 + r * 40},${120 + r * 60},${0.45 + r * 0.55})`;
    g.fillRect(i * 8 + 1.5, 10 + row * 18, 5, 7);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A square lattice boom along +X, starting at the origin. */
function truss(length: number, w: number, bays: number) {
  const parts: THREE.BufferGeometry[] = [];
  const strut = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const g = new THREE.CylinderGeometry(r, r, d.length(), 5, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    parts.push(g);
  };
  const corner = (x: number, i: number) =>
    new THREE.Vector3(x, (i === 0 || i === 3 ? -1 : 1) * w / 2, (i < 2 ? -1 : 1) * w / 2);
  for (let i = 0; i < 4; i++) strut(corner(0, i), corner(length, i), w * 0.05);
  for (let b = 0; b <= bays; b++) {
    const x = (b / bays) * length;
    for (let i = 0; i < 4; i++) {
      strut(corner(x, i), corner(x, (i + 1) % 4), w * 0.03);
      if (b < bays) strut(corner(x, i), corner(x + length / bays, (i + 1) % 4), w * 0.026);
    }
  }
  return mergeGeometries(parts)!;
}

export function buildStation(small: boolean): Station {
  const group = new THREE.Group();
  const hullMap = plating(77, '#b9bec6');
  const darkMap = plating(1312, '#4b525d');
  hullMap.repeat.set(6, 2);
  darkMap.repeat.set(4, 2);

  const hull = new THREE.MeshStandardMaterial({ map: hullMap, bumpMap: hullMap, bumpScale: 0.6, metalness: 0.55, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ map: darkMap, bumpMap: darkMap, bumpScale: 0.6, metalness: 0.75, roughness: 0.42 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc8923a, metalness: 1, roughness: 0.36 });
  const frame = new THREE.MeshStandardMaterial({ color: 0x8b929c, metalness: 0.9, roughness: 0.38 });
  const white = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, metalness: 0.1, roughness: 0.62, side: THREE.DoubleSide });
  const cells = solarCells();
  cells.repeat.set(3, 1);
  const solar = new THREE.MeshStandardMaterial({ map: cells, metalness: 0.7, roughness: 0.24, side: THREE.DoubleSide, emissive: 0x0a1a3c, emissiveIntensity: 0.4 });
  const glass = windowsTexture();
  const windows = new THREE.MeshStandardMaterial({ color: 0x11151b, emissive: 0xffffff, emissiveMap: glass, emissiveIntensity: 2.4, metalness: 0.4, roughness: 0.3 });
  const lamp = (color: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2), toneMapped: false });

  /* spine */
  const profile: [number, number][] = [
    [0.004, -0.2], [0.013, -0.2], [0.02, -0.176], [0.02, -0.13], [0.034, -0.12], [0.034, -0.085], [0.024, -0.078],
    [0.024, -0.04], [0.046, -0.03], [0.046, 0.03], [0.028, 0.04], [0.028, 0.085], [0.038, 0.093], [0.038, 0.128],
    [0.022, 0.14], [0.022, 0.19], [0.012, 0.2], [0.012, 0.25], [0.003, 0.254], [0.002, 0.33],
  ];
  group.add(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 40), hull));
  for (const [y, r] of [[-0.1, 0.0346], [0.11, 0.0386], [0, 0.0466]] as const) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.012, 40, 1, true), windows);
    band.position.y = y;
    group.add(band);
  }
  for (const y of [-0.15, 0.06, 0.165]) {
    const foil = new THREE.Mesh(new THREE.CylinderGeometry(0.0245 + (y > 0 ? 0.004 : 0), 0.0245 + (y > 0 ? 0.004 : 0), 0.02, 32), gold);
    foil.position.y = y;
    group.add(foil);
  }

  /* habitat ring: 40 modules, each with its own window strip */
  const habitat = new THREE.Group();
  const R = 0.172;
  const MOD = 40;
  const arc = (2 * Math.PI * R) / MOD;
  const modules = new THREE.InstancedMesh(new THREE.BoxGeometry(arc * 0.93, 0.038, 0.034), hull, MOD);
  const joints = new THREE.InstancedMesh(new THREE.BoxGeometry(arc * 0.2, 0.031, 0.028), dark, MOD);
  const strips = new THREE.InstancedMesh(new THREE.BoxGeometry(arc * 0.8, 0.02, 0.0352), windows, MOD);
  const roof = new THREE.InstancedMesh(new THREE.BoxGeometry(arc * 0.5, 0.045, 0.012), dark, MOD);
  const o = new THREE.Object3D();
  for (let i = 0; i < MOD; i++) {
    const a = (i / MOD) * Math.PI * 2;
    o.position.set(Math.cos(a) * R, 0, Math.sin(a) * R);
    o.rotation.y = -a + Math.PI / 2;
    o.scale.set(1, i % 5 === 0 ? 1.28 : 1, i % 5 === 0 ? 1.18 : 1);
    o.updateMatrix();
    modules.setMatrixAt(i, o.matrix);
    o.scale.setScalar(1);
    o.updateMatrix();
    strips.setMatrixAt(i, o.matrix);
    roof.setMatrixAt(i, o.matrix);
    const b = a + Math.PI / MOD;
    o.position.set(Math.cos(b) * R, 0, Math.sin(b) * R);
    o.rotation.y = -b + Math.PI / 2;
    o.updateMatrix();
    joints.setMatrixAt(i, o.matrix);
  }
  habitat.add(modules, joints, strips, roof);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(truss(R - 0.055, 0.014, 9), frame);
    spoke.rotation.y = -a;
    spoke.position.set(Math.cos(a) * 0.045, 0, Math.sin(a) * 0.045);
    habitat.add(spoke);
    if (i % 2 === 0) {
      const lift = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, R - 0.055, 12), hull);
      lift.rotation.set(0, -a, Math.PI / 2);
      lift.position.set(Math.cos(a) * (R / 2 + 0.015), 0, Math.sin(a) * (R / 2 + 0.015));
      habitat.add(lift);
    }
  }
  group.add(habitat);

  /* service ring */
  const service = new THREE.Group();
  service.add(new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.0062, 14, 90).rotateX(Math.PI / 2), dark));
  service.add(new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.0022, 8, 90).rotateX(Math.PI / 2), gold));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.0072, 0.02, 6, 12), i % 3 ? hull : gold);
    tank.position.set(Math.cos(a) * 0.096, 0.013, Math.sin(a) * 0.096);
    service.add(tank);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.07, 6), frame);
    arm.rotation.set(0, -a, Math.PI / 2);
    arm.position.set(Math.cos(a) * 0.062, 0, Math.sin(a) * 0.062);
    service.add(arm);
  }
  service.position.y = -0.102;
  group.add(service);

  /* solar wings and radiators on four booms */
  for (let i = 0; i < 4; i++) {
    const boom = new THREE.Group();
    boom.rotation.y = (i * Math.PI) / 2 + 0.35;
    const wing = i % 2 === 0;
    const len = wing ? 0.5 : 0.27;
    boom.add(new THREE.Mesh(truss(len, 0.016, Math.round(len * 46)), frame));
    if (wing) {
      for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.0014, 0.155), solar);
        panel.position.set(0.16 + k * 0.118, 0, s * 0.092);
        panel.rotation.x = 0.42;
        boom.add(panel);
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.103, 0.0034, 0.0034), gold);
        for (const e of [-1, 1]) {
          const edge = rib.clone();
          edge.position.set(panel.position.x, panel.position.y - Math.sin(0.42) * 0.078 * e, panel.position.z + Math.cos(0.42) * 0.078 * e);
          boom.add(edge);
        }
      }
    } else {
      for (let k = 0; k < 5; k++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.105, 0.0014), white);
        fin.position.set(0.11 + k * 0.034, 0, 0);
        boom.add(fin);
      }
    }
    boom.position.y = 0.066;
    group.add(boom);
  }

  /* docked shuttles */
  const shuttle = () => {
    const s = new THREE.Group();
    const body = new THREE.LatheGeometry(
      ([[0, 0.05], [0.004, 0.045], [0.0085, 0.03], [0.0105, 0.01], [0.0105, -0.026], [0.0082, -0.032], [0, -0.032]] as [number, number][])
        .map(([x, y]) => new THREE.Vector2(x, y)), 20);
    s.add(new THREE.Mesh(body, white));
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.017, 0.0014), dark);
    wing.position.y = -0.018;
    s.add(wing);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0072, 0.004, 14), lamp(0x74b6ff));
    glow.position.y = -0.034;
    s.add(glow);
    return s;
  };
  for (let i = 0; i < 5; i++) {
    const s = shuttle();
    const a = i * 1.26 + 0.3;
    s.position.set(Math.cos(a) * 0.066, 0.112, Math.sin(a) * 0.066);
    s.rotation.set(0, -a, Math.PI / 2);
    group.add(s);
  }

  /* dishes and masts */
  const dish = new THREE.Mesh(
    new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => new THREE.Vector2(i * 0.0042, (i * i) * 0.00022)), 32), white);
  dish.position.set(0.03, 0.2, 0.012);
  dish.rotation.set(0.5, 0, -0.9);
  group.add(dish);

  /* surface greebles on the spine */
  const greebles = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), dark, small ? 80 : 190);
  for (let i = 0; i < greebles.count; i++) {
    const r1 = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    const r2 = Math.abs(Math.sin(i * 78.233) * 12543.123) % 1;
    const a = r1 * Math.PI * 2;
    const y = -0.07 + r2 * 0.25;
    const r = Math.abs(y) < 0.03 ? 0.0465 : y > 0.093 && y < 0.128 ? 0.0385 : 0.0262;
    o.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    o.rotation.set(0, -a, 0);
    o.scale.set(0.004 + r2 * 0.004, 0.003 + r1 * 0.01, 0.003 + ((r1 * 7) % 1) * 0.008);
    o.updateMatrix();
    greebles.setMatrixAt(i, o.matrix);
  }
  group.add(greebles);

  /* running lights */
  const blinkers: { mesh: THREE.Mesh; phase: number }[] = [];
  const bulb = new THREE.SphereGeometry(0.0021, 8, 8);
  const addLight = (parent: THREE.Object3D, color: number, p: [number, number, number], phase: number) => {
    const m = new THREE.Mesh(bulb, lamp(color));
    m.position.set(...p);
    parent.add(m);
    blinkers.push({ mesh: m, phase });
  };
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addLight(habitat, i % 2 ? 0xff4a36 : 0xffd27a, [Math.cos(a) * R, 0.027, Math.sin(a) * R], i * 0.4);
  }
  addLight(group, 0xff4a36, [0, 0.333, 0], 0);
  addLight(group, 0x6dff9e, [0, -0.2, 0.014], 1);

  /* ---------- climber ---------- */
  const climber = new THREE.Group();
  const cab = new THREE.LatheGeometry(
    ([[0.008, 0.036], [0.017, 0.03], [0.0215, 0.016], [0.0215, -0.016], [0.017, -0.03], [0.008, -0.036]] as [number, number][])
      .map(([x, y]) => new THREE.Vector2(x, y)), 28);
  const cabMap = plating(4242, '#c9cdd3');
  cabMap.repeat.set(3, 1);
  climber.add(new THREE.Mesh(cab, new THREE.MeshStandardMaterial({ map: cabMap, metalness: 0.5, roughness: 0.42 })));
  const cabGlass = windowsTexture();
  cabGlass.repeat.set(0.5, 1);
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0218, 0.0218, 0.013, 28, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x0c0f14, emissive: 0xffffff, emissiveMap: cabGlass, emissiveIntensity: 1.5 }));
  climber.add(belt);
  for (const s of [-1, 1]) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.0128, 0.0026, 10, 28).rotateX(Math.PI / 2), gold);
    collar.position.y = s * 0.037;
    climber.add(collar);
    const ringLamp = new THREE.Mesh(new THREE.TorusGeometry(0.0195, 0.0008, 6, 40).rotateX(Math.PI / 2), lamp(0xffc861));
    ringLamp.position.y = s * 0.0245;
    climber.add(ringLamp);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.003, 14), dark);
      wheel.position.set(Math.cos(a) * 0.0095, s * 0.045, Math.sin(a) * 0.0095);
      wheel.rotation.set(Math.PI / 2, 0, a);
      climber.add(wheel);
    }
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.0009), solar);
    fin.position.set(Math.cos(a) * 0.039, 0, Math.sin(a) * 0.039);
    fin.rotation.y = -a;
    climber.add(fin);
  }

  return {
    group,
    climber,
    update(time) {
      habitat.rotation.y = time * 0.045;
      service.rotation.y = -time * 0.08;
      climber.rotation.y = 0;
      for (const { mesh, phase } of blinkers) mesh.visible = (time * 0.7 + phase) % 1.6 < 0.22 || phase === 1;
    },
  };
}
