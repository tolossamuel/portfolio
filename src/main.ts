import './styles.css';
import { $, still } from './instruments/util';
import { farm } from './instruments/farm';
import { leaf } from './instruments/leaf';
import { food } from './instruments/food';
import { kyc } from './instruments/kyc';
import { grid } from './instruments/grid';
import { kit } from './instruments/kit';
import type { World } from './scene/world';

const root = document.documentElement;
[farm, leaf, food, kyc, grid, kit].forEach((start) => start());

/* ---------- the descent ---------- */
const LAYERS: [number, string][] = [
  [30000, 'Geostationary orbit'], [12000, 'Outer Van Allen belt'], [2000, 'Medium Earth orbit'], [600, 'Low Earth orbit'],
  [100, 'Thermosphere'], [50, 'Mesosphere'], [15, 'Stratosphere'], [2.9, 'Troposphere'], [0, 'Ground, Addis Ababa'],
];
const TOP = 35786;
const EDGE = 90; // where the picture changes from orbit to city
const GROUND = 2.355; // Addis Ababa's height above the sea, in km

const contact = $('#contact');
const altOut = document.querySelectorAll('[data-alt]');
const layerOut = $('[data-layer]');
const rail = $('.line');
const links = [...document.querySelectorAll<HTMLAnchorElement>('.line a')];
const sections = links.map((a) => $(a.hash));
const clamp = (x: number) => Math.min(1, Math.max(0, x));

let world: World | null = null;
let tops: number[] = [];
let landing = 1;
let max = 1;
let vh = 1;

function measure() {
  vh = window.innerHeight;
  tops = sections.map((s) => s.getBoundingClientRect().top + scrollY);
  max = Math.max(1, root.scrollHeight - vh);
  landing = contact.getBoundingClientRect().top + scrollY - vh * 0.92;
  update();
}

function update() {
  const y = scrollY;
  const d = clamp(y / landing);
  const l = clamp((y - landing) / Math.max(1, max - landing));
  world?.set(d, l, y > landing);

  const km = y <= landing
    ? Math.exp(Math.log(TOP) + (Math.log(EDGE) - Math.log(TOP)) * d)
    : Math.exp(Math.log(EDGE) + (Math.log(GROUND) - Math.log(EDGE)) * l);
  const text = km > 100 ? `${Math.round(km).toLocaleString('en-US')} km`
    : km > 10 ? `${km.toFixed(1)} km` : `${Math.round(km * 1000).toLocaleString('en-US')} m`;
  altOut.forEach((n) => { n.textContent = text; });
  layerOut.textContent = LAYERS.find(([floor]) => km >= floor)![1];

  // Cloud hides the cut between the two scenes.
  const near = Math.abs(y - landing) / (vh * 0.5);
  root.style.setProperty('--mist', String(clamp(1.25 - near * 1.25)));
  root.style.setProperty('--scrim', String(Math.min(clamp((y - vh * 0.35) / (vh * 0.5)), clamp((landing - y) / (vh * 0.35)))));

  // The car stops exactly at the section being read.
  let i = 0;
  while (i < tops.length - 1 && y + vh * 0.42 >= tops[i + 1]!) i++;
  const span = (tops[i + 1] ?? max + vh) - tops[i]!;
  const part = i === tops.length - 1 ? 0 : clamp((y + vh * 0.42 - tops[i]!) / span);
  const centre = (k: number) => { const a = links[Math.min(k, links.length - 1)]!; return a.offsetTop + a.offsetHeight / 2; };
  const car = centre(i) + (centre(i + 1) - centre(i)) * Math.max(0, part - 0.7) / 0.3;
  rail.style.setProperty('--car', String(car));
  links.forEach((a, k) => {
    const on = k === i;
    a.style.opacity = String(clamp((Math.abs(centre(k) - car) - 22) / 12));
    if (on) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
  const show = y > vh * 0.45 && y < landing + vh * 0.25;
  root.classList.toggle('at-ground', y > landing);
  root.style.setProperty('--rail-on', show ? '1' : '0');
  root.style.setProperty('--rail-vis', show ? 'visible' : 'hidden');
}

let queued = false;
addEventListener('scroll', () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; update(); });
}, { passive: true });
addEventListener('resize', measure);
new ResizeObserver(measure).observe(document.body);
measure();

/* ---------- 3D, loaded after the text ---------- */
import('./scene/world').then(async ({ createWorld }) => {
  world = createWorld($<HTMLCanvasElement>('#world'), still);
  update();
  await world.ready;
  root.classList.add('is-ready');
}).catch((e) => {
  console.warn('3D view unavailable, showing the page without it.', e);
  root.classList.add('no-gl');
});

/* ---------- small things ---------- */
const menu = $<HTMLDetailsElement>('.menu');
document.addEventListener('click', (e) => {
  const t = e.target as Element;
  if (menu.open && (!menu.contains(t) || t.closest('nav'))) menu.open = false;
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.open = false; });

const clock = $('[data-clock]');
const tellTime = () => {
  clock.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Addis_Ababa' });
};
tellTime();
setInterval(tellTime, 10_000);

const pass = $('[data-tilt]');
if (!still && matchMedia('(pointer: fine)').matches) {
  pass.addEventListener('pointermove', (e) => {
    const r = pass.getBoundingClientRect();
    pass.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 13}deg`);
    pass.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 9}deg`);
  });
  pass.addEventListener('pointerleave', () => { pass.style.removeProperty('--rx'); pass.style.removeProperty('--ry'); });
}

const copy = $<HTMLButtonElement>('[data-copy]');
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('tolossamuel1@gmail.com');
    copy.textContent = 'Address copied';
  } catch {
    copy.textContent = 'Copy blocked, use the link';
  }
  setTimeout(() => { copy.textContent = 'Copy address'; }, 2200);
});
