import * as THREE from 'three';
import { NOISE } from './glsl';

/**
 * Addis Ababa, 2280, just after sunrise. The city keeps its real setting: a
 * high basin with the Entoto ridge along the north. The anchor spire holds
 * the bottom of the line seen from orbit.
 */

const SKY = /* glsl */ `
  uniform vec3 uSun;
  vec3 skyColor(vec3 d){
    float h = max(d.y, 0.);
    float s = max(dot(d, uSun), 0.);
    vec3 zenith = vec3(.012,.026,.078);
    vec3 mid = vec3(.075,.105,.205);
    vec3 low = mix(vec3(.21,.145,.17), vec3(.98,.40,.145), pow(s, 3.));
    vec3 c = mix(low, mid, smoothstep(0., .2, h));
    c = mix(c, zenith, smoothstep(.1, .62, h));
    c += vec3(1.,.5,.2) * pow(s, 14.) * .5 * (1. - smoothstep(0., .5, h));
    return c;
  }
`;
const HAZE = /* glsl */ `
  vec3 haze(vec3 col, vec3 wp){
    vec3 v = wp - cameraPosition;
    float dist = length(v);
    vec3 d = v / dist;
    // Mist pools in the basin and thins with height.
    float ground = exp(-max(wp.y, 0.) * .034);
    float f = 1. - exp(-dist * (.0007 + .0026 * ground));
    vec3 h = skyColor(normalize(vec3(d.x, max(d.y, 0.) * .35, d.z)));
    return mix(col, h, clamp(f, 0., 1.));
  }
`;

export interface CityScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(t: number, time: number, pointer: THREE.Vector2): void;
}

function ridge(x: number, z: number) {
  const n = (a: number, b: number) => Math.sin(a * 1.7 + Math.sin(b * 1.3) * 1.9) * Math.cos(b * 1.1 + Math.sin(a * 0.7));
  const base = n(x * 0.006, z * 0.006) * 0.55 + n(x * 0.017 + 4, z * 0.015) * 0.28 + n(x * 0.05, z * 0.047 + 9) * 0.1;
  const d = Math.hypot(x * 0.82, z);
  const wall = Math.min(1, Math.max(0, (d - 330) / 520));
  return base * (6 + wall * 74) + wall * wall * 176 + (z < -300 ? Math.min(1, (-z - 300) / 420) * 52 : 0);
}

export function createCity(small: boolean): CityScene {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 1, 4000);
  const sun = new THREE.Vector3(0.62, 0.135, -0.77).normalize();
  const uSun = { value: sun };
  const uTime = { value: 0 };

  /* sky */
  scene.add(new THREE.Mesh(
    new THREE.SphereGeometry(3000, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uSun, uTime },
      vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec3 vD;
        ${NOISE} ${SKY}
        void main(){
          vec3 d = normalize(vD);
          vec3 c = skyColor(d);
          float s = max(dot(d, uSun), 0.);
          c += vec3(1.,.82,.55) * (smoothstep(.99955, .9998, s) * 7. + pow(s, 260.) * 1.1);
          // Thin high cloud, lit from below.
          if (d.y > .015) {
            vec2 p = d.xz / (d.y + .1);
            float n = fbm(vec3(p * vec2(1.1, 3.4) + uTime * .004, 1.));
            float cl = smoothstep(.47, .82, n) * smoothstep(.02, .16, d.y) * (1. - smoothstep(.3, .75, d.y));
            c = mix(c, vec3(.62,.25,.17) * (.32 + 1.1 * pow(s, 2.5)), cl * .62);
          }
          float st = step(.9988, hash31(floor(d * 230.))) * smoothstep(.34, .8, d.y);
          c += st * .5;
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  ));

  /* highland terrain */
  const seg = small ? 130 : 230;
  const ground = new THREE.PlaneGeometry(2600, 2600, seg, seg).rotateX(-Math.PI / 2);
  const gp = ground.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gp.count; i++) gp.setY(i, ridge(gp.getX(i), gp.getZ(i)));
  ground.computeVertexNormals();
  scene.add(new THREE.Mesh(ground, new THREE.ShaderMaterial({
    uniforms: { uSun },
    vertexShader: `varying vec3 vW, vN; void main(){ vW = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN;
      ${NOISE} ${SKY} ${HAZE}
      void main(){
        float n = fbm(vW * .06), m = fbm(vW * .5);
        vec3 forest = vec3(.030,.058,.030), grass = vec3(.13,.125,.045), earth = vec3(.15,.085,.05);
        vec3 c = mix(forest, grass, smoothstep(.38,.66,n));
        c = mix(c, earth, smoothstep(.55,.8,m) * .45);
        c *= .6 + .8 * m;
        float l = max(dot(normalize(vN), uSun), 0.);
        vec3 col = c * (vec3(2.6,1.55,.85) * l + vec3(.26,.32,.46) * .8);
        // Street light threading the basin floor.
        float flat_ = 1. - smoothstep(260., 430., length(vW.xz));
        vec2 g = abs(fract(vW.xz / 26.) - .5);
        float road = smoothstep(.475, .497, max(g.x, g.y));
        float cars = step(.62, hash21(floor(vW.xz * .55)));
        col += vec3(1.,.6,.24) * road * cars * flat_ * .75;
        gl_FragColor = vec4(haze(col, vW), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));

  /* towers */
  const facade = (kind: 'box' | 'round') => new THREE.ShaderMaterial({
    uniforms: { uSun, uTime },
    vertexShader: /* glsl */ `
      attribute vec4 aS; // seed, green roof, tint, taper
      varying vec3 vW, vN, vL, vSize; varying vec4 vS;
      void main(){
        vec3 sz = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec3 p = position;
        p.xz *= 1. - aS.w * smoothstep(0., 1., p.y);
        vec4 w = instanceMatrix * vec4(p, 1.);
        vW = w.xyz; vL = p * sz; vSize = sz; vS = aS;
        vN = normalize(mat3(instanceMatrix) * (normal / (sz * sz)));
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vW, vN, vL, vSize; varying vec4 vS;
      ${NOISE} ${SKY} ${HAZE}
      void main(){
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        float top = step(.6, N.y);
        ${kind === 'box'
          ? 'float u = abs(N.x) > abs(N.z) ? vL.z : vL.x;'
          : 'float u = atan(vL.z, vL.x) * vSize.x * .5;'}
        float floorH = 2.1;
        vec2 cell = vec2(floor(u / 1.35), floor(vL.y / floorH));
        vec2 f = vec2(fract(u / 1.35), fract(vL.y / floorH));
        // Fade fine detail to its average with distance, so it never shimmers.
        float dist = length(cameraPosition - vW);
        float fine = 1. - smoothstep(170., 520., dist);
        float pane = smoothstep(.06,.12,f.x) * smoothstep(.94,.88,f.x) * smoothstep(.2,.28,f.y) * smoothstep(.92,.84,f.y);
        pane = mix(.52, pane, fine);

        vec3 warm = vec3(.36,.29,.235), cool = vec3(.20,.225,.26), pale = vec3(.46,.43,.39);
        vec3 wall = vS.z < .45 ? warm : (vS.z < .75 ? cool : pale);
        wall *= .75 + .4 * hash21(cell * .13 + vS.x);
        float band = step(.93, fract(vL.y / (floorH * 9.) + vS.x));
        wall = mix(wall, wall * .4, band);

        float l = max(dot(N, uSun), 0.);
        float ao = mix(.3, 1., smoothstep(0., 46., vW.y));
        vec3 amb = mix(vec3(.08,.08,.105), vec3(.11,.15,.25), N.y * .5 + .5) * ao;
        vec3 sunL = vec3(2.3,1.08,.46) * smoothstep(4., 60., vW.y);
        vec3 col = wall * (sunL * l + amb);

        // Glass takes the sky and flares toward the sun.
        vec3 R = reflect(-V, N);
        float fres = .1 + .9 * pow(1. - max(dot(N, V), 0.), 4.);
        vec3 refl = skyColor(normalize(vec3(R.x, abs(R.y), R.z))) * ao;
        refl += vec3(3.4,1.9,.9) * pow(max(dot(R, uSun), 0.), 60.) * 2.;
        vec3 glass = mix(vec3(.018,.024,.036), refl, clamp(fres + .16, 0., 1.));

        float r = hash21(cell + vS.x * 91.7);
        float on = step(.70, r) * step(.02, fract(r * 57. + uTime * .002));
        vec3 lamp = mix(vec3(1.,.62,.27), vec3(.72,.86,1.), step(.94, r)) * (.5 + 1.1 * fract(r * 13.7));
        glass += lamp * mix(.27, on, fine) * 1.15;

        col = mix(col, glass, pane * (1. - top) * (1. - band));

        // Planted terraces.
        vec3 leaf = vec3(.05,.095,.035) * (.6 + .9 * vnoise(vW * .8));
        float green = max(top * step(.35, vS.y), band * step(.6, vS.y) * step(.3, vnoise(vW * .9)));
        col = mix(col, leaf * (vec3(3.,1.8,1.) * max(l, .25) + amb * 1.4), green);

        // Edge light on the tallest.
        float crown = smoothstep(vSize.y - 1.1, vSize.y - .4, vL.y) * step(70., vSize.y) * (1. - top);
        col += vec3(1.,.77,.32) * crown * .95;

        gl_FragColor = vec4(haze(col, vW), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  let s = 20280;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  type Tower = { x: number; z: number; w: number; d: number; h: number; r: number; taper: number };
  const boxes: Tower[] = [];
  const rounds: Tower[] = [];
  const want = small ? 1300 : 2700;
  for (let i = 0; i < want * 2 && boxes.length < want; i++) {
    const a = rnd() * Math.PI * 2;
    const d = 24 + Math.pow(rnd(), 0.72) * 470;
    const x = Math.cos(a) * d * 1.18;
    const z = Math.sin(a) * d;
    if (z > 262) continue;
    const core = Math.exp(-(d * d) / (2 * 120 * 120));
    const pocket = Math.exp(-(((x - 210) ** 2 + (z + 90) ** 2) / 5200)) + Math.exp(-(((x + 240) ** 2 + (z + 40) ** 2) / 6800));
    const tall = core * 0.8 + pocket * 0.7;
    const h = 5 + rnd() * 15 + Math.pow(rnd(), 2.2) * (20 + tall * 150);
    const w = 6 + rnd() * 9 + h * 0.035;
    const t: Tower = { x, z, w, d: w * (0.65 + rnd() * 0.7), h, r: rnd() < 0.7 ? 0.18 : rnd() * Math.PI, taper: h > 60 ? rnd() * 0.42 : 0 };
    if (h > 44 && rnd() < 0.4) { t.d = t.w; rounds.push(t); } else boxes.push(t);
    // Setback crowns give the tall ones a stepped profile.
    if (h > 58 && t.taper < 0.15) boxes.push({ ...t, w: t.w * 0.62, d: t.d * 0.62, h: h * (1.14 + rnd() * 0.16), taper: 0.1 });
  }
  const place = (list: Tower[], geo: THREE.BufferGeometry, kind: 'box' | 'round') => {
    const mesh = new THREE.InstancedMesh(geo, facade(kind), list.length);
    const seeds = new Float32Array(list.length * 4);
    const o = new THREE.Object3D();
    list.forEach((t, i) => {
      o.position.set(t.x, ridge(t.x, t.z) - 2, t.z);
      o.rotation.y = t.r;
      o.scale.set(t.w, t.h + 2, t.d);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      seeds.set([rnd(), rnd(), rnd(), t.taper], i * 4);
    });
    geo.setAttribute('aS', new THREE.InstancedBufferAttribute(seeds, 4));
    mesh.frustumCulled = false;
    scene.add(mesh);
  };
  place(boxes, new THREE.BoxGeometry(1, 1, 1, 1, 4, 1).translate(0, 0.5, 0), 'box');
  place(rounds, new THREE.CylinderGeometry(0.5, 0.5, 1, 22, 8).translate(0, 0.5, 0), 'round');

  /* anchor spire */
  const H = 300;
  const flare: THREE.Vector2[] = [];
  for (let i = 0; i <= 70; i++) {
    const k = i / 70;
    flare.push(new THREE.Vector2(1.1 + 25 * Math.pow(1 - k, 5.2) + 3.4 * (1 - k), k * H));
  }
  const spire = new THREE.Mesh(new THREE.LatheGeometry(flare, 72), new THREE.ShaderMaterial({
    uniforms: { uSun, uTime },
    vertexShader: `varying vec3 vW, vN; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec3 vW, vN;
      ${NOISE} ${SKY} ${HAZE}
      void main(){
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
        float a = atan(vW.z, vW.x);
        float ribs = smoothstep(.72, .96, abs(sin(a * 12.)));
        float hoops = smoothstep(.93, .97, fract(vW.y / 7.));
        vec3 base = mix(vec3(.42,.41,.41), vec3(.16,.17,.2), max(ribs * .75, hoops));
        float l = max(dot(N, uSun), 0.);
        vec3 col = base * (vec3(2.3,1.08,.46) * l * smoothstep(0., 60., vW.y) + vec3(.11,.15,.25));
        vec3 R = reflect(-V, N);
        col += skyColor(normalize(vec3(R.x, abs(R.y), R.z))) * (.06 + .6 * pow(1. - max(dot(N,V),0.), 4.));
        // Light climbing between the ribs.
        float run = smoothstep(.9, 1., fract(vW.y / 74. - uTime * .13 + floor(a * 12. / 3.14159) * .17));
        col += vec3(1.,.76,.32) * (1. - ribs) * (run * 1.5 + .045);
        float lounge = smoothstep(.0,.02, .5 - abs(vW.y - 128.) / 9.) ;
        col += vec3(1.,.72,.36) * lounge * step(.35, hash21(vec2(floor(a * 26.), floor(vW.y / 2.)))) * 1.1;
        gl_FragColor = vec4(haze(col, vW), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(spire);

  const metal = (geo: THREE.BufferGeometry, glow = 0) => {
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uSun },
      vertexShader: `varying vec3 vW, vN; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN; ${SKY} ${HAZE}
        void main(){
          vec3 N = normalize(vN);
          vec3 c = vec3(.34,.34,.36) * (vec3(2.3,1.08,.46) * max(dot(N,uSun),0.) + vec3(.11,.15,.25));
          c += vec3(1.,.76,.34) * ${glow.toFixed(2)};
          gl_FragColor = vec4(haze(c, vW), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    scene.add(m);
    return m;
  };
  // Sky decks around the spire.
  for (const [y, r] of [[88, 16], [128, 21], [186, 10]] as const) {
    metal(new THREE.CylinderGeometry(r, r * 0.72, 3.4, 64).translate(0, y, 0));
    metal(new THREE.TorusGeometry(r + 0.1, 0.34, 8, 96).rotateX(Math.PI / 2).translate(0, y + 1.9, 0), 2.4);
  }

  /* the line, rising out of sight */
  const line = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 2400, 8, 1, true).translate(0, H + 1190, 0),
    new THREE.ShaderMaterial({
      uniforms: { uTime },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying float vY;
        void main(){
          float car = smoothstep(.965, 1., fract(vY / 210. + uTime * .06));
          gl_FragColor = vec4(vec3(1.1,.9,.72) + vec3(3.,1.9,.7) * car, .8 * (1. - smoothstep(700., 2100., vY)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  scene.add(line);

  /* air lanes */
  const lanes: THREE.CatmullRomCurve3[] = [];
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  lanes.push(new THREE.CatmullRomCurve3([v(-420, 62, 40), v(-190, 74, -40), v(-46, 92, 26), v(60, 96, 60), v(230, 82, -30), v(470, 70, -120)]));
  lanes.push(new THREE.CatmullRomCurve3([v(420, 118, 90), v(190, 128, 80), v(36, 140, -34), v(-150, 122, -90), v(-430, 104, -170)]));
  lanes.push(new THREE.CatmullRomCurve3([v(-300, 44, 200), v(-120, 52, 120), v(90, 50, 130), v(300, 58, 60), v(460, 66, 30)]));
  lanes.push(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => v(Math.cos(i / 12 * 6.283) * 62, 160 + Math.sin(i) * 3, Math.sin(i / 12 * 6.283) * 62))));
  const per = small ? 34 : 64;
  const carsN = lanes.length * per;
  const carPos = new Float32Array(carsN * 3);
  const carGeo = new THREE.BufferGeometry();
  carGeo.setAttribute('position', new THREE.BufferAttribute(carPos, 3));
  carGeo.setAttribute('aD', new THREE.BufferAttribute(Float32Array.from({ length: carsN }, (_, i) => (i * 0.618) % 1), 1));
  carGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2000);
  const cars = new THREE.Points(carGeo, new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float aD; uniform float uPx; varying float vD; void main(){ vD = aD; vec4 m = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(uPx * 620. / -m.z, 1.4, 7.); }`,
    fragmentShader: /* glsl */ `
      varying float vD;
      void main(){
        float d = length(gl_PointCoord - .5);
        vec3 c = vD < .5 ? vec3(1.6,1.35,1.) : (vD < .8 ? vec3(1.6,.42,.2) : vec3(.8,1.2,1.7));
        gl_FragColor = vec4(c * 1.5, smoothstep(.5, .06, d) * .9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(cars);

  const drift = new THREE.Vector2();
  const look = new THREE.Vector3();
  const p3 = new THREE.Vector3();
  return {
    scene,
    camera,
    update(t, time, pointer) {
      uTime.value = time;
      drift.lerp(pointer, 0.04);
      const portrait = camera.aspect < 0.9;
      const k = 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 2.4);
      // Drop out of the haze and settle over the southern edge of the city.
      camera.position.set(
        THREE.MathUtils.lerp(-150, portrait ? 0 : -96, k) + drift.x * 7 + Math.sin(time * 0.05) * 4,
        THREE.MathUtils.lerp(330, 92, k) + drift.y * 4,
        THREE.MathUtils.lerp(520, 372, k),
      );
      camera.fov = portrait ? 56 : 42;
      camera.updateProjectionMatrix();
      look.set(portrait ? 0 : -72, THREE.MathUtils.lerp(70, 122, k), 0);
      camera.lookAt(look);
      (cars.material as THREE.ShaderMaterial).uniforms.uPx!.value = Math.min(2, window.devicePixelRatio);
      for (let l = 0; l < lanes.length; l++) for (let i = 0; i < per; i++) {
        const q = (((i + Math.sin(i * 9.1) * 0.35) / per + time * (0.0052 + l * 0.0008)) % 1 + 1) % 1;
        lanes[l]!.getPoint(q, p3);
        const n = (l * per + i) * 3;
        carPos[n] = p3.x;
        carPos[n + 1] = p3.y + Math.sin(i * 3.3) * 1.6;
        carPos[n + 2] = p3.z + Math.cos(i * 5.7) * 2.4;
      }
      carGeo.attributes.position!.needsUpdate = true;
    },
  };
}
