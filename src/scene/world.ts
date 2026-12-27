import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createOrbit } from './orbit';
import { createCity } from './city';

export interface World {
  /** descent: 0 at the station, 1 at the edge of the air. landing: 0 to 1 over the city. */
  set(descent: number, landing: number, showCity: boolean): void;
  ready: Promise<void>;
}

export function createWorld(canvas: HTMLCanvasElement, still: boolean): World {
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const orbit = createOrbit(renderer, small);
  const city = createCity(small);

  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: small ? 2 : 4 });
  const composer = new EffectComposer(renderer, target);
  const pass = new RenderPass(orbit.scene, orbit.camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.55, 0.92);
  composer.addPass(pass);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let ratio = Math.min(window.devicePixelRatio || 1, small ? 1.6 : 1.75);
  const resize = () => {
    const w = window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    for (const c of [orbit.camera, city.camera]) {
      c.aspect = w / h;
      c.updateProjectionMatrix();
    }
    dirty = true;
  };
  let dirty = true;
  window.addEventListener('resize', resize);

  const pointer = new THREE.Vector2();
  if (!still && matchMedia('(pointer: fine)').matches) {
    window.addEventListener('pointermove', (e) => {
      pointer.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
    }, { passive: true });
  }

  const goal = { d: 0, l: 0, city: false };
  const now = { d: 0, l: 0 };
  let last = performance.now();
  let clock = 0;
  let slow = 0;
  let first = true;

  const frame = (t: number) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    if (document.hidden) return;
    const k = still || first ? 1 : 1 - Math.exp(-dt * 5.5);
    first = false;
    const moved = Math.abs(goal.d - now.d) + Math.abs(goal.l - now.l) > 1e-5;
    now.d += (goal.d - now.d) * k;
    now.l += (goal.l - now.l) * k;
    if (still && !moved && !dirty) return;
    dirty = false;
    if (!still) clock += dt;

    if (goal.city) {
      city.update(now.l, clock, pointer);
      pass.scene = city.scene;
      pass.camera = city.camera;
      bloom.strength = 0.24;
    } else {
      orbit.update(now.d, clock, pointer);
      pass.scene = orbit.scene;
      pass.camera = orbit.camera;
      bloom.strength = 0.42;
    }
    composer.render();

    // Give up resolution before giving up frame rate.
    if (!still && dt > 1 / 32) slow++;
    else slow = Math.max(0, slow - 0.5);
    if (slow > 50 && ratio > 0.75) {
      ratio = Math.max(0.75, ratio * 0.8);
      slow = 0;
      resize();
    }
  };
  resize();
  const ready = orbit.ready.then(() => { dirty = true; });
  requestAnimationFrame(frame);

  return {
    set(d, l, c) {
      if (c !== goal.city) {
        now.d = d;
        now.l = l;
        dirty = true;
      }
      goal.d = d;
      goal.l = l;
      goal.city = c;
    },
    ready,
  };
}
