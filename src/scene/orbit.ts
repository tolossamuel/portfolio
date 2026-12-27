import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { NOISE } from './glsl';
import { buildStation, type Station } from './station';

/**
 * Everything seen from space. One unit is one Earth radius (6,371 km), so the
 * camera heights below are true to scale. The station and climber are not:
 * at real size they would be invisible.
 */

const DEG = Math.PI / 180;

/** Matches the UV layout of THREE.SphereGeometry, so cities land on the map. */
export function latLon(lat: number, lon: number, r = 1): THREE.Vector3 {
  const phi = (90 - lat) * DEG;
  const theta = (lon + 180) * DEG;
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta),
  );
}

const ADDIS: [number, number] = [9.02, 38.75];

/** Real coordinates; the lines between them are the 2280 part. */
const CITIES: Record<string, [number, number]> = {
  addis: ADDIS,
  nairobi: [-1.29, 36.82],
  khartoum: [15.5, 32.56],
  cairo: [30.04, 31.24],
  djibouti: [11.59, 43.15],
  mogadishu: [2.05, 45.32],
  kampala: [0.35, 32.58],
  kigali: [-1.94, 30.06],
  dar: [-6.79, 39.21],
  kinshasa: [-4.44, 15.27],
  lagos: [6.52, 3.38],
  accra: [5.6, -0.19],
  abidjan: [5.36, -4.01],
  dakar: [14.72, -17.47],
  joburg: [-26.2, 28.05],
  lusaka: [-15.39, 28.32],
  luanda: [-8.84, 13.23],
  ndjamena: [12.13, 15.06],
  tunis: [36.81, 10.18],
  riyadh: [24.71, 46.68],
  dubai: [25.2, 55.27],
  mumbai: [19.08, 72.88],
  antananarivo: [-18.88, 47.51],
};

const ROUTES: [string, string][] = [
  ['addis', 'nairobi'], ['addis', 'khartoum'], ['addis', 'djibouti'], ['addis', 'mogadishu'],
  ['addis', 'kampala'], ['addis', 'lagos'], ['addis', 'riyadh'], ['addis', 'cairo'],
  ['khartoum', 'cairo'], ['nairobi', 'dar'], ['nairobi', 'kampala'], ['kampala', 'kigali'],
  ['kigali', 'kinshasa'], ['kinshasa', 'luanda'], ['kinshasa', 'lagos'], ['lagos', 'accra'],
  ['accra', 'abidjan'], ['abidjan', 'dakar'], ['lusaka', 'joburg'], ['lusaka', 'dar'],
  ['khartoum', 'ndjamena'], ['ndjamena', 'lagos'], ['cairo', 'tunis'], ['riyadh', 'dubai'],
  ['dubai', 'mumbai'], ['dar', 'antananarivo'], ['lusaka', 'luanda'],
];

export interface OrbitScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** t: 0 at the station, 1 at the top of the atmosphere. */
  update(t: number, time: number, pointer: THREE.Vector2): void;
  ready: Promise<void>;
}

const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function createOrbit(renderer: THREE.WebGLRenderer, small: boolean): OrbitScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020305);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.004, 90);

  // Local frame at Addis Ababa.
  const up = latLon(...ADDIS).normalize();
  const north = new THREE.Vector3(0, 1, 0).addScaledVector(up, -up.y).normalize();
  const east = new THREE.Vector3().crossVectors(north, up).normalize();

  // First light over the highlands: night to the west, morning on the ocean.
  const sun = new THREE.Vector3()
    .addScaledVector(east, 1)
    .addScaledVector(up, 0.02)
    .addScaledVector(north, -0.12)
    .normalize();

  /* ---------- textures ---------- */
  const loader = new THREE.TextureLoader();
  const pending: Promise<void>[] = [];
  const tex = (file: string, srgb = false) => {
    const t = new THREE.Texture();
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    pending.push(
      loader.loadAsync(`/tex/${file}.webp`).then((loaded) => {
        t.image = loaded.image;
        t.needsUpdate = true;
      }),
    );
    return t;
  };
  const size = small ? '-2k' : '';
  const maps = {
    day: tex(`day${size}`, true),
    night: tex(`night${size}`),
    clouds: tex(`clouds${size}`),
    topo: tex('topo'),
    water: tex('water'),
  };

  /* ---------- planet ---------- */
  const earthMat = new THREE.ShaderMaterial({
    uniforms: {
      tDay: { value: maps.day },
      tNight: { value: maps.night },
      tClouds: { value: maps.clouds },
      tTopo: { value: maps.topo },
      tWater: { value: maps.water },
      uSun: { value: sun },
      uTime: { value: 0 },
      uAddis: { value: up.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){ vUv = uv; vN = normalize(position); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDay, tNight, tClouds, tTopo, tWater;
      uniform vec3 uSun, uAddis; uniform float uTime;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      ${NOISE}
      void main(){
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vP);
        vec3 T = normalize(cross(vec3(0.,1.,0.), N));
        vec3 B = cross(N, T);

        // Relief from the height map.
        vec2 px = vec2(1./2048., 1./1024.);
        float hl = texture2D(tTopo, vUv - vec2(px.x,0.)).r, hr = texture2D(tTopo, vUv + vec2(px.x,0.)).r;
        float hd = texture2D(tTopo, vUv - vec2(0.,px.y)).r, hu = texture2D(tTopo, vUv + vec2(0.,px.y)).r;
        vec3 Nb = normalize(N - T*(hr-hl)*2.6 - B*(hu-hd)*2.6);

        float sunN = dot(N, uSun);
        float diff = max(dot(Nb, uSun), 0.);
        float day = smoothstep(-.08, .22, sunN);

        float water = texture2D(tWater, vUv).r;
        vec3 land = texture2D(tDay, vUv).rgb;
        float grain = fbm(N * 420.);
        land *= .82 + .36 * grain;

        vec2 cUv = vUv + vec2(uTime * .00035, 0.);
        float cloud = texture2D(tClouds, cUv).r;
        cloud *= .72 + .5 * fbm(N * 160. + 3.);
        float shadow = texture2D(tClouds, cUv - vec2(dot(uSun,T), dot(uSun,B)) * .0024).r;

        // Low sun reddens through more air.
        vec3 sunCol = mix(vec3(1.45,.68,.36), vec3(1.28,1.2,1.1), smoothstep(0., .3, sunN));
        vec3 col = land * sunCol * (diff * 1.35 + .02 * day) * (1. - .6 * shadow);

        vec3 H = normalize(uSun + V);
        float spec = pow(max(dot(N, H), 0.), 90.) * 1.1 + pow(max(dot(N, H), 0.), 14.) * .16;
        col += water * spec * sunCol * smoothstep(-.02, .1, sunN) * (1. - cloud);

        vec3 cloudCol = vec3(1.) * sunCol * (max(sunN, 0.) * 1.15 + .05 * day);
        col = mix(col, cloudCol, clamp(cloud * 1.05, 0., .94));

        // City light, grown for 2280: old lights brighter, new ones seeded near them.
        float n0 = texture2D(tNight, vUv).r;
        float spread = textureLod(tNight, vUv, 3.5).r;
        float seeds = step(.86, hash31(floor(N * 900.))) * smoothstep(.01, .12, spread) * (1. - water);
        float lights = pow(n0, 1.25) * 3. + seeds * 1.1 * smoothstep(.02,.2,spread) + spread * .5;
        lights *= mix(.22, .62, smoothstep(.1, 1.6, length(cameraPosition) - 1.));
        float nightK = 1. - smoothstep(-.16, .04, sunN);
        float twinkle = .85 + .15 * sin(uTime * 2. + hash31(floor(N*500.)) * 40.);
        vec3 lightCol = mix(vec3(1.,.52,.18), vec3(1.,.86,.62), smoothstep(.1, .9, n0));
        col += lightCol * lights * nightK * twinkle * (1. - cloud * .7);

        // The anchor city.
        float toAddis = acos(clamp(dot(N, uAddis), -1., 1.));
        col += vec3(1., .74, .3) * (exp(-toAddis * 140.) * 2.4 + exp(-toAddis * 30.) * .16);

        // Moonlit ground so the night side is dark, not void.
        col += (land * .035 + vec3(.004,.008,.018) + cloud * .012) * (1. - day);

        // Air between the surface and the eye.
        float rim = pow(1. - max(dot(N, V), 0.), 3.2);
        vec3 air = mix(vec3(1.,.36,.12), vec3(.24,.5,1.), smoothstep(-.02, .3, sunN));
        col += air * rim * smoothstep(-.2, .3, sunN) * 1.15;
        col += vec3(.03,.07,.16) * rim * .5;

        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, small ? 128 : 256, small ? 96 : 192), earthMat);
  scene.add(earth);

  const airMat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sun } },
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; varying vec3 vP;
      void main(){
        // Closest approach of the view ray to the planet gives the depth of air.
        vec3 rd = normalize(vP - cameraPosition);
        float tca = dot(-cameraPosition, rd);
        vec3 near = cameraPosition + rd * max(tca, 0.);
        float h = length(near) - 1.;
        float a = exp(-max(h, 0.) * 62.) * exp(min(tca, 0.) * 9.);
        float s = dot(normalize(near), uSun);
        vec3 blue = vec3(.22,.48,1.), gold = vec3(1.,.42,.14);
        vec3 c = mix(gold, blue, smoothstep(-.05, .32, s) * .9 + smoothstep(.0, .02, h) * .1);
        c = mix(c, blue * .5, smoothstep(0., -.22, tca));
        float lit = smoothstep(-.34, .2, s);
        float forward = pow(max(dot(rd, uSun), 0.), 8.) * 1.2;
        gl_FragColor = vec4(c * a * (lit * 1.3 + forward) + vec3(.02,.05,.12) * a * .35, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.09, 128, 96), airMat));

  /* ---------- transit lines between real cities ---------- */
  const linePos: number[] = [];
  const lineK: number[] = [];
  const lineSeed: number[] = [];
  ROUTES.forEach(([from, to], ri) => {
    const a = latLon(...CITIES[from]!).normalize();
    const b = latLon(...CITIES[to]!).normalize();
    const angle = a.angleTo(b);
    const steps = Math.max(24, Math.round(angle * 160));
    const point = (k: number) => {
      const s = Math.sin(angle);
      return a.clone().multiplyScalar(Math.sin((1 - k) * angle) / s)
        .addScaledVector(b, Math.sin(k * angle) / s)
        .multiplyScalar(1.0016 + Math.sin(k * Math.PI) * angle * 0.03);
    };
    for (let i = 0; i < steps; i++) {
      for (const k of [i / steps, (i + 1) / steps]) {
        linePos.push(...point(k).toArray());
        lineK.push(k * angle);
        lineSeed.push(ri * 0.37);
      }
    }
  });
  const routeGeo = new THREE.BufferGeometry();
  routeGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
  routeGeo.setAttribute('aK', new THREE.Float32BufferAttribute(lineK, 1));
  routeGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(lineSeed, 1));
  const routeMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aK, aSeed; varying float vK, vS;
      void main(){ vK = aK; vS = aSeed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; varying float vK, vS;
      void main(){
        float p = fract(vK * 3.2 - uTime * .09 - vS);
        float pulse = smoothstep(.94, 1., p);
        gl_FragColor = vec4(vec3(1.,.74,.38) * (.16 + pulse * 1.7), 1.);
      }
    `,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  scene.add(new THREE.LineSegments(routeGeo, routeMat));

  /* ---------- low orbit traffic ---------- */
  const N = small ? 260 : 620;
  const axis = new Float32Array(N * 3);
  const orb = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const v = new THREE.Vector3().randomDirection();
    v.toArray(axis, i * 3);
    orb[i * 3] = 1.05 + Math.pow(Math.random(), 2.4) * 1.1;
    orb[i * 3 + 1] = Math.random() * Math.PI * 2;
    orb[i * 3 + 2] = 0.014 + Math.random() * 0.02;
  }
  const trafficGeo = new THREE.BufferGeometry();
  trafficGeo.setAttribute('position', new THREE.BufferAttribute(axis, 3));
  trafficGeo.setAttribute('aOrb', new THREE.BufferAttribute(orb, 3));
  trafficGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
  const trafficMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 aOrb; uniform float uTime, uPx; varying float vA;
      void main(){
        vec3 ax = normalize(position);
        vec3 u = normalize(cross(ax, abs(ax.y) < .9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.)));
        vec3 w = cross(ax, u);
        float a = aOrb.y + uTime * aOrb.z;
        vec4 mv = modelViewMatrix * vec4((u*cos(a) + w*sin(a)) * aOrb.x, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uPx * 5. / -mv.z, 1., 3.5) ;
        vA = smoothstep(.03, .4, -mv.z);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.82,.9,1.), smoothstep(.5,.1,d) * .75 * vA); }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(trafficGeo, trafficMat));

  /* ---------- stars ---------- */
  const SN = small ? 2600 : 5200;
  const sp = new Float32Array(SN * 3);
  const sc = new Float32Array(SN * 4);
  const galactic = new THREE.Vector3(0.35, 0.8, 0.48).normalize();
  for (let i = 0; i < SN; i++) {
    const v = new THREE.Vector3().randomDirection();
    // A third of the stars gather along the galactic plane.
    if (i % 3 === 0) v.addScaledVector(galactic, -v.dot(galactic) * (0.82 + Math.random() * 0.18)).normalize();
    v.multiplyScalar(60).toArray(sp, i * 3);
    const mag = Math.pow(Math.random(), 5);
    const warm = Math.random();
    sc.set([0.78 + warm * 0.22, 0.86 + warm * 0.04, 1 - warm * 0.3, 0.16 + mag * 0.84], i * 4);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute('aC', new THREE.BufferAttribute(sc, 4));
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aC; uniform float uPx; varying vec4 vC;
      void main(){ vC = aC; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_PointSize = uPx * (1. + aC.a * 2.1); }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 vC;
      void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vC.rgb, smoothstep(.5,.05,d) * vC.a); }
    `,
    transparent: true,
    depthWrite: false,
  });
  scene.add(new THREE.Points(starGeo, starMat));

  /* ---------- the line itself ---------- */
  const TOP = 6.35;
  const tetherMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying float vH;
      void main(){ vH = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; varying float vH;
      void main(){
        float h = vH * ${(TOP - 1).toFixed(3)};
        float down = smoothstep(.965, 1., fract(h * 2.2 + uTime * .22));
        float lift = smoothstep(.985, 1., fract(h * 3.1 - uTime * .16 + .4));
        float marks = step(.93, fract(h * 26.)) * .35;
        vec3 c = vec3(.62,.72,.86) * (.42 + marks) + vec3(1.,.78,.32) * down * 3.2 + vec3(.6,.85,1.) * lift * 3.;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const strands = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const g = new THREE.CylinderGeometry(0.0011, 0.0011, TOP - 1, 5, 1, true);
    const m = new THREE.Mesh(g, tetherMat);
    const a = (i / 3) * Math.PI * 2;
    m.position.set(Math.cos(a) * 0.0052, (TOP - 1) / 2 + 1, Math.sin(a) * 0.0052);
    strands.add(m);
  }
  strands.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
  scene.add(strands);

  /* ---------- station, climber, light ---------- */
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.16;
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xfff0dc, 4.6);
  key.position.copy(sun).multiplyScalar(20);
  scene.add(key);
  const earthshine = new THREE.DirectionalLight(0x5f8fd8, 0.55);
  earthshine.position.copy(up).multiplyScalar(-20);
  scene.add(earthshine);

  const station: Station = buildStation(small);
  station.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
  station.group.rotateY(-2.2);
  station.group.position.copy(up).multiplyScalar(TOP);
  station.group.scale.setScalar(0.62);
  scene.add(station.group);

  const climber = station.climber;
  climber.quaternion.copy(station.group.quaternion);
  scene.add(climber);

  /* ---------- camera ---------- */
  const pos = new THREE.Vector3();
  const target = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const drift = new THREE.Vector2();

  return {
    scene,
    camera,
    ready: Promise.all(pending).then(() => undefined),
    update(t, time, pointer) {
      earthMat.uniforms.uTime!.value = time;
      routeMat.uniforms.uTime!.value = time;
      trafficMat.uniforms.uTime!.value = time;
      tetherMat.uniforms.uTime!.value = time;
      const px = renderer.getPixelRatio();
      trafficMat.uniforms.uPx!.value = px;
      starMat.uniforms.uPx!.value = px;
      station.update(time);

      const portrait = camera.aspect < 0.9;
      const h = Math.exp(lerp(Math.log(6.5), Math.log(0.085), smooth(0, 1, t) * 0.35 + t * 0.65));
      const pitch = smooth(0.42, 0.95, t); // from looking down the line to facing the horizon

      // Stand beside the line, on the night side, a little to the south.
      const side = lerp(0.225, 0.25, smooth(0, 0.2, t)) * Math.min(1, h * 1.3 + 0.03);
      drift.lerp(pointer, 0.04);
      pos.copy(up).multiplyScalar(1 + h)
        .addScaledVector(east, -side * (portrait ? 0.35 : 1) + drift.x * 0.02 * h)
        .addScaledVector(north, -side * 0.62 + drift.y * 0.014 * h);

      // Looking down: aim left of the anchor so the planet sits right of the text.
      const shift = portrait ? 0 : lerp(0.95, 0.42, smooth(0, 0.6, t));
      const down = up.clone()
        .addScaledVector(east, -shift * Math.min(1, h * 0.42 + 0.1))
        .addScaledVector(north, lerp(portrait ? -0.75 : 0.1, 0.12, smooth(0, 0.35, t)))
        .sub(pos).normalize();
      const out = new THREE.Vector3().copy(north).multiplyScalar(0.93)
        .addScaledVector(east, portrait ? 0.3 : 0.06)
        .addScaledVector(up, -0.3);
      down.lerp(out.normalize(), pitch).normalize();
      camUp.copy(north).lerp(up, smooth(0.3, 0.8, t)).normalize();

      camera.position.copy(pos);
      camera.up.copy(camUp);
      camera.lookAt(target.copy(pos).add(down));
      camera.fov = lerp(portrait ? 40 : 27, 46, smooth(0.2, 0.9, t));
      camera.near = Math.max(0.002, Math.min(0.02, h * 0.05));
      camera.updateProjectionMatrix();

      const ch = lerp(h * 0.86, h * 0.985, pitch) + Math.sin(time * 0.3) * 0.004 * h;
      climber.position.copy(up).multiplyScalar(1 + ch);
      climber.scale.setScalar(Math.min(0.7, 0.1 + h * 0.3));
      climber.visible = t > 0.03;
    },
  };
}
